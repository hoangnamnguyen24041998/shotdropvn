import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import { pickMedia, type Asset as MediaPickerAsset } from 'react-native-media-picker-kit';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as FileSystem from 'expo-file-system/legacy';
import type { ActiveSession, LocalPhotoItem } from '../types';
import {
  encodeBase64ForUpload,
  resolveRemotePhotoUriForDisplay,
} from '../lib/mediaCodec';
import {
  clearOfflineQueueForSession,
  enqueueOfflinePhoto,
  loadOfflineQueue,
  removeOfflinePhotoById,
  toLocalPhotoItem,
  type OfflineQueuedPhoto,
} from '../lib/offlineUploadQueue';
import { getBackendConfig, updateBackendConfig } from '../config/backendConfig';
import { getSupabaseClient, isSupabaseReady } from '../lib/supabase';
import { getStorageAdapter } from '../services/storageRepository';
import {
  createUploadThumbnailBase64,
  getCameraPhotosSummary,
  importCameraHandles,
  isNativeUsbOtgAvailable,
  listOtgDirectoryJpegs,
  syncUsbCamera,
  type CameraCardPhotoItem,
  type ImportedOtgPhoto,
  type UsbCameraStatus,
} from '../lib/usbOtg';
import type { ReceivedWifiFtpPhoto } from '../lib/wifiFtp';
import { SupabaseNotConfiguredError } from './useActiveSession';
import { isSameUsbCameraStatus } from './useUsbCamera';

const ACTIVE_PHOTOS_FILE = 'shotdrop_active_photos.json';

async function readOtgJpegFiles(directoryUri: string): Promise<string[]> {
  if (Platform.OS === 'ios') {
    return listOtgDirectoryJpegs(directoryUri);
  }
  const files =
    await FileSystem.StorageAccessFramework.readDirectoryAsync(directoryUri);
  return files.filter((f) => /\.(jpe?g)$/i.test(decodeURIComponent(f)));
}

function mapImportedOtgPhoto(p: ImportedOtgPhoto): LocalPhotoItem {
  return {
    id: p.id,
    uri: p.uri,
    filename: p.filename,
    creationTime: p.creationTime,
    cameraHandle: p.handle,
    cameraKey: p.cameraKey,
    fileSize: p.size,
  };
}

function collectOtgIdentityTokens(item: {
  handle?: number;
  filename: string;
  size?: number;
  cameraKey?: string;
}): string[] {
  const lower = item.filename.trim().toLowerCase();
  const tokens: string[] = [];
  if (item.cameraKey) tokens.push(`key:${item.cameraKey}`);
  if (item.handle !== undefined) tokens.push(`h:${item.handle}:${lower}`);
  if (item.size && item.size > 0) tokens.push(`sz:${lower}#${item.size}`);
  return tokens;
}

function resolvePickedPhotoFilename(
  asset: MediaPickerAsset,
  idx: number
): string {
  const fallback = `PHOTO_${Date.now()}_${idx + 1}.jpg`;
  const rawName = (asset.fileName || fallback).trim();
  const uriLower = (asset.uri || '').toLowerCase();
  const isJpegAsset =
    asset.type === 'image/jpeg' ||
    uriLower.endsWith('.jpg') ||
    uriLower.endsWith('.jpeg');

  if (isJpegAsset && /\.(heic|heif)$/i.test(rawName)) {
    return rawName.replace(/\.(heic|heif)$/i, '.jpg');
  }
  if (!/\.[a-z0-9]{2,5}$/i.test(rawName)) {
    return `${rawName}.jpg`;
  }
  return rawName;
}

async function readPhotoItemAsBase64(item: LocalPhotoItem): Promise<string> {
  if (item.base64) {
    return item.base64;
  }

  let sourceUri = item.uri;
  if (
    (sourceUri.startsWith('ph://') ||
      sourceUri.startsWith('assets-library://')) &&
    item.assetId
  ) {
    const assetInfo = await MediaLibrary.getAssetInfoAsync(item.assetId, {
      shouldDownloadFromNetwork: true,
    });
    if (assetInfo.localUri) {
      sourceUri = assetInfo.localUri;
    }
  }

  try {
    return await FileSystem.readAsStringAsync(sourceUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
  } catch (directErr) {
    if (!FileSystem.cacheDirectory) {
      throw directErr;
    }
    const tempReadPath = `${FileSystem.cacheDirectory}shotdrop_read_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 7)}.tmp`;
    try {
      await FileSystem.copyAsync({ from: sourceUri, to: tempReadPath });
      return await FileSystem.readAsStringAsync(tempReadPath, {
        encoding: FileSystem.EncodingType.Base64,
      });
    } finally {
      await FileSystem.deleteAsync(tempReadPath, { idempotent: true }).catch(
        () => undefined
      );
    }
  }
}

interface UsePhotoSyncOptions {
  activeSessionId?: string | null;
  activeSessionRef: React.MutableRefObject<ActiveSession | null>;
  webOriginRef: React.MutableRefObject<string>;
  ensureActiveSession: (forceNew?: boolean) => Promise<ActiveSession>;
  onShowToast: (type: 'success' | 'error' | 'info', message: string) => void;
  isOtgLiveEnabled: boolean;
  otgDirectoryUri: string | null;
  usbCameraConnected: boolean;
  setUsbCameraStatus: React.Dispatch<React.SetStateAction<UsbCameraStatus>>;
  maxPhotosPerSession?: number | null;
  onOpenProUpgrade?: () => void;
  dispatchLoading?: (action: { type: 'SHOW'; title: string; subtitle?: string } | { type: 'HIDE' }) => void;
}

export function usePhotoSync({
  activeSessionId = null,
  activeSessionRef,
  webOriginRef,
  ensureActiveSession,
  onShowToast,
  isOtgLiveEnabled,
  otgDirectoryUri,
  usbCameraConnected,
  setUsbCameraStatus,
  maxPhotosPerSession = null,
  onOpenProUpgrade,
  dispatchLoading,
}: UsePhotoSyncOptions) {
  const onShowToastRef = useRef(onShowToast);
  onShowToastRef.current = onShowToast;
  const dispatchLoadingRef = useRef(dispatchLoading);
  dispatchLoadingRef.current = dispatchLoading;
  const maxPhotosRef = useRef<number | null>(maxPhotosPerSession);
  maxPhotosRef.current = maxPhotosPerSession;
  const onOpenProUpgradeRef = useRef(onOpenProUpgrade);
  onOpenProUpgradeRef.current = onOpenProUpgrade;
  const lastLimitAlertAtRef = useRef<number>(0);

  const showPhotoLimitAlert = useCallback(
    (limit: number, currentCount: number) => {
      const now = Date.now();
      if (now - lastLimitAlertAtRef.current < 3000) return;
      lastLimitAlertAtRef.current = now;
      Alert.alert(
        `Đã đạt giới hạn ${limit} ảnh/phiên`,
        `Gói Free hỗ trợ tối đa ${limit} ảnh cho 1 phiên chụp (hiện có ${currentCount}/${limit} ảnh). Nâng cấp gói Pro để tăng dung lượng upload không giới hạn.`,
        [
          { text: 'Để sau', style: 'cancel' },
          {
            text: 'Đổi gói Pro',
            onPress: () => onOpenProUpgradeRef.current?.(),
          },
        ]
      );
    },
    []
  );

  // Strictly contains ONLY photos verified as uploaded in the current session
  const [recentPhotos, setRecentPhotos] = useState<LocalPhotoItem[]>([]);
  const recentPhotosRef = useRef<LocalPhotoItem[]>(recentPhotos);
  recentPhotosRef.current = recentPhotos;
  const [uploadTick, setUploadTick] = useState<number>(0);

  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const uploadedPhotoIds = useMemo(
    () =>
      recentPhotos
        .filter((p) => uploadedIdsSetRef.current.has(p.id))
        .map((p) => p.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recentPhotos, uploadTick]
  );
  const sessionPhotosCount = recentPhotos.length;
  const [longPressedPhotoId, setLongPressedPhotoId] = useState<string | null>(
    null
  );
  const [uploading, setUploading] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Chọn ảnh để upload và tạo mã QR'
  );

  // Deleting Photos State (Loading Spinner & Toast notification)
  const [isDeletingPhotos, setIsDeletingPhotos] = useState<boolean>(false);
  const [deletingCount, setDeletingCount] = useState<number>(0);

  // Failed Wi-Fi FTP uploads queued for 1-tap retry if cellular/Wi-Fi drops mid-shoot
  const [failedWifiPhotos, setFailedWifiPhotos] = useState<LocalPhotoItem[]>(
    []
  );
  const failedWifiPhotosRef = useRef<LocalPhotoItem[]>([]);
  failedWifiPhotosRef.current = failedWifiPhotos;

  // Persistent Offline-First upload queue (survives network drops & app restarts)
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedPhoto[]>([]);
  const offlineQueueRef = useRef<OfflineQueuedPhoto[]>([]);
  offlineQueueRef.current = offlineQueue;

  // Refs to prevent stale closures and race conditions
  const uploadingRef = useRef<boolean>(uploading);
  const uploadedIdsSetRef = useRef<Set<string>>(new Set());
  const uploadedUrisSetRef = useRef<Set<string>>(new Set());
  const uploadedCameraKeysSetRef = useRef<Set<string>>(new Set());
  const uploadedMetaMapRef = useRef<Map<string, { storagePath?: string }>>(
    new Map()
  );
  const knownSafFilesSetRef = useRef<Set<string>>(new Set());
  const seededOtgDirectoryRef = useRef<string | null>(null);
  const otgDirectoryUriRef = useRef<string | null>(otgDirectoryUri);
  otgDirectoryUriRef.current = otgDirectoryUri;
  const sessionBaselineTokensRef = useRef<Set<string>>(new Set());
  const baselineCapturedRef = useRef<boolean>(false);
  const baselineRefreshPromiseRef = useRef<Promise<boolean> | null>(null);
  const isOtgPollingRef = useRef<boolean>(false);
  const pendingUploadQueueRef = useRef<LocalPhotoItem[]>([]);
  const usbCameraConnectedRef = useRef<boolean>(usbCameraConnected);
  usbCameraConnectedRef.current = usbCameraConnected;

  // Camera OTG Card Browser & Sync State
  const [isCameraPickerVisible, setIsCameraPickerVisible] =
    useState<boolean>(false);
  const [isLoadingCameraPhotos, setIsLoadingCameraPhotos] =
    useState<boolean>(false);
  const [cameraCardPhotos, setCameraCardPhotos] = useState<
    CameraCardPhotoItem[]
  >([]);
  const [cameraCardTotalCount, setCameraCardTotalCount] = useState<number>(0);
  const [cameraCardUnsyncedCount, setCameraCardUnsyncedCount] =
    useState<number>(0);
  const [isSyncingCamera, setIsSyncingCamera] = useState<boolean>(false);
  const isSyncingCameraRef = useRef<boolean>(false);
  const restoreSeqRef = useRef<number>(0);

  useEffect(() => {
    uploadingRef.current = uploading;
  }, [uploading]);

  // Persist current session's uploaded photo list (metadata + cameraKeys) without base64 blobs
  useEffect(() => {
    const photosPath = `${FileSystem.documentDirectory ?? ''}${ACTIVE_PHOTOS_FILE}`;
    if (!photosPath) return;

    const sessionId = activeSessionRef.current?.id;
    if (!sessionId || recentPhotos.length === 0) {
      if (!sessionId) {
        void FileSystem.deleteAsync(photosPath, { idempotent: true }).catch(
          () => undefined
        );
      }
      return;
    }

    const compact = recentPhotos.map((p) => ({
      id: p.id,
      uri: p.uri,
      filename: p.filename,
      creationTime: p.creationTime,
      cameraHandle: p.cameraHandle,
      cameraKey: p.cameraKey,
      fileSize: p.fileSize,
    }));
    void FileSystem.writeAsStringAsync(
      photosPath,
      JSON.stringify({ sessionId, photos: compact })
    ).catch(() => undefined);
  }, [activeSessionRef, recentPhotos]);

  const addCardItemsToBaseline = useCallback(
    (
      items: Array<{
        handle?: number;
        filename: string;
        size?: number;
        cameraKey?: string;
      }>
    ) => {
      for (const item of items) {
        for (const token of collectOtgIdentityTokens(item)) {
          sessionBaselineTokensRef.current.add(token);
        }
      }
    },
    []
  );

  const isItemInBaseline = useCallback((item: CameraCardPhotoItem): boolean => {
    const tokens = collectOtgIdentityTokens(item);
    return tokens.some((t) => sessionBaselineTokensRef.current.has(t));
  }, []);

  const refreshOtgBaselineFromCard = useCallback((): Promise<boolean> => {
    const task = (async (): Promise<boolean> => {
      const summary = await getCameraPhotosSummary(0);
      if (summary.error) {
        return false;
      }
      addCardItemsToBaseline(summary.photos);
      baselineCapturedRef.current = true;
      return true;
    })().finally(() => {
      if (baselineRefreshPromiseRef.current === task) {
        baselineRefreshPromiseRef.current = null;
      }
    });

    baselineRefreshPromiseRef.current = task;
    return task;
  }, [addCardItemsToBaseline]);

  // Capture initial card photo baseline when OTG camera connects (retry briefly if MTP/PTP bus is still initializing)
  useEffect(() => {
    if (!usbCameraConnected) {
      baselineCapturedRef.current = false;
      sessionBaselineTokensRef.current.clear();
      baselineRefreshPromiseRef.current = null;
      return;
    }
    if (baselineCapturedRef.current) return;

    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const captureAttempt = async () => {
      if (cancelled || !usbCameraConnectedRef.current) return;
      const ok = await refreshOtgBaselineFromCard();
      if (!ok && !cancelled && usbCameraConnectedRef.current) {
        retryTimer = setTimeout(() => {
          void captureAttempt();
        }, 1200);
      }
    };

    void captureAttempt();

    return () => {
      cancelled = true;
      if (retryTimer) {
        clearTimeout(retryTimer);
      }
    };
  }, [refreshOtgBaselineFromCard, usbCameraConnected]);

  const isPhotoUploaded = useCallback((item: LocalPhotoItem) => {
    return (
      uploadedIdsSetRef.current.has(item.id) ||
      (Boolean(item.uri) && uploadedUrisSetRef.current.has(item.uri)) ||
      (item.cameraKey ? uploadedCameraKeysSetRef.current.has(item.cameraKey) : false)
    );
  }, []);

  // Compare camera card item against current uploaded list in this session
  const isCardPhotoUploaded = useCallback(
    (cardItem: CameraCardPhotoItem): boolean => {
      if (
        cardItem.cameraKey &&
        uploadedCameraKeysSetRef.current.has(cardItem.cameraKey)
      ) {
        return true;
      }
      const lowerCardName = cardItem.filename.toLowerCase();
      return recentPhotosRef.current.some((uploaded) => {
        if (
          uploaded.cameraKey &&
          cardItem.cameraKey &&
          uploaded.cameraKey === cardItem.cameraKey
        ) {
          return true;
        }
        if (
          uploaded.cameraHandle !== undefined &&
          uploaded.cameraHandle === cardItem.handle &&
          uploaded.filename.toLowerCase() === lowerCardName
        ) {
          return true;
        }
        if (uploaded.filename.toLowerCase() === lowerCardName) {
          if (cardItem.size > 0 && uploaded.fileSize && uploaded.fileSize > 0) {
            return uploaded.fileSize === cardItem.size;
          }
          return true;
        }
        return false;
      });
    },
    []
  );

  // Restore session's uploaded photos on app relaunch (reconciling local metadata with Supabase)
  const restoreSessionPhotos = useCallback(
    async (session: ActiveSession) => {
      const seq = ++restoreSeqRef.current;
      const photosPath = `${FileSystem.documentDirectory ?? ''}${ACTIVE_PHOTOS_FILE}`;
      const localById = new Map<string, LocalPhotoItem>();
      try {
        const info = await FileSystem.getInfoAsync(photosPath);
        if (info.exists) {
          const raw = await FileSystem.readAsStringAsync(photosPath);
          const parsed = JSON.parse(raw) as {
            sessionId?: string;
            photos?: LocalPhotoItem[];
          } | null;
          if (parsed?.sessionId === session.id && Array.isArray(parsed.photos)) {
            for (const p of parsed.photos) {
              if (p?.id) localById.set(p.id, p);
            }
          }
        }
      } catch {
        // Ignore corrupt cache
      }

      if (seq !== restoreSeqRef.current) return;

      try {
        const rows = await getStorageAdapter().listSessionPhotos(session.id);
        if (seq !== restoreSeqRef.current) return;

        const restored: LocalPhotoItem[] = [];
        const CHUNK_SIZE = 6;

        for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
          const chunk = rows.slice(i, i + CHUNK_SIZE);
          const chunkItems = await Promise.all(
            chunk.map(async (row, offset) => {
              const id = row.clientPhotoId || row.id;
              const localMatch = localById.get(id);
              let validLocalUri: string | null = null;
              if (localMatch?.uri) {
                try {
                  const localInfo = await FileSystem.getInfoAsync(localMatch.uri);
                  if (localInfo.exists && !localInfo.isDirectory) {
                    validLocalUri = localMatch.uri;
                  }
                } catch {
                  validLocalUri = null;
                }
              }
              const displayUri =
                validLocalUri ||
                (await resolveRemotePhotoUriForDisplay(row.imageUrl, id));
              const item: LocalPhotoItem = localMatch
                ? {
                    ...localMatch,
                    uri: displayUri,
                  }
                : {
                    id,
                    uri: displayUri,
                    filename:
                      row.storagePath?.split('/').pop() ||
                      `PHOTO_${i + offset + 1}.JPG`,
                    creationTime: row.createdAt
                      ? Date.parse(row.createdAt) || Date.now()
                      : Date.now(),
                  };
              return { item, storagePath: row.storagePath ?? undefined };
            })
          );

          if (seq !== restoreSeqRef.current) return;
          for (const entry of chunkItems) {
            restored.push(entry.item);
          }
        }

        if (seq !== restoreSeqRef.current) return;

        uploadedIdsSetRef.current.clear();
        uploadedUrisSetRef.current.clear();
        uploadedCameraKeysSetRef.current.clear();
        uploadedMetaMapRef.current.clear();

        for (let idx = 0; idx < restored.length; idx++) {
          const item = restored[idx];
          const row = rows[idx];
          uploadedIdsSetRef.current.add(item.id);
          if (item.uri) uploadedUrisSetRef.current.add(item.uri);
          if (item.cameraKey) uploadedCameraKeysSetRef.current.add(item.cameraKey);
          uploadedMetaMapRef.current.set(item.id, {
            storagePath: row?.storagePath ?? undefined,
          });
        }

        setRecentPhotos(restored);
        if (restored.length > 0) {
          setStatusMessage(
            `Đang tiếp tục phiên #${session.qr_code_hash} (${restored.length} ảnh đã lên QR)`
          );
        }
      } catch {
        if (seq !== restoreSeqRef.current) return;
        const fallbackList = Array.from(localById.values());
        if (fallbackList.length > 0) {
          setRecentPhotos(fallbackList);
        }
      }
    },
    []
  );

  // Upload a batch of LocalPhotoItem to Supabase AND relay to Web Server.
  // Queues rapid subsequent photos seamlessly so OTG bursts never drop shots,
  // and ALWAYS appends into the current active QR session (or creates one if none exists yet).
  const uploadPhotosBatch = useCallback(
    async (
      itemsToUpload: LocalPhotoItem[],
      options?: { forceNewSession?: boolean }
    ) => {
      if (itemsToUpload.length === 0) return;

      const forceNew = Boolean(options?.forceNewSession);
      const dedupeAgainstUploaded = (items: LocalPhotoItem[]) =>
        items.filter(
          (item) =>
            forceNew ||
            (!uploadedIdsSetRef.current.has(item.id) &&
              !(item.uri && uploadedUrisSetRef.current.has(item.uri)) &&
              !(
                item.cameraKey &&
                uploadedCameraKeysSetRef.current.has(item.cameraKey)
              ))
        );

      if (uploadingRef.current) {
        if (forceNew) return;
        const freshItems = dedupeAgainstUploaded(itemsToUpload).filter(
          (item) =>
            !pendingUploadQueueRef.current.some(
              (q) =>
                q.id === item.id ||
                (Boolean(item.uri) && q.uri === item.uri) ||
                (Boolean(item.cameraKey) && q.cameraKey === item.cameraKey)
            )
        );
        if (freshItems.length > 0) {
          const limit = maxPhotosRef.current;
          if (limit != null) {
            const occupied =
              recentPhotosRef.current.length +
              pendingUploadQueueRef.current.length;
            const remaining = Math.max(0, limit - occupied);
            if (remaining <= 0) {
              showPhotoLimitAlert(limit, recentPhotosRef.current.length);
              return;
            }
            if (freshItems.length > remaining) {
              pendingUploadQueueRef.current.push(
                ...freshItems.slice(0, remaining)
              );
              showPhotoLimitAlert(limit, limit);
              setStatusMessage(
                `Đang xếp hàng +${pendingUploadQueueRef.current.length} ảnh vào phiên QR...`
              );
              return;
            }
          }
          pendingUploadQueueRef.current.push(...freshItems);
          setRecentPhotos((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const toPrepend = freshItems.filter((w) => !existingIds.has(w.id));
            return toPrepend.length > 0 ? [...toPrepend, ...prev] : prev;
          });
          setStatusMessage(
            `Đang xếp hàng +${pendingUploadQueueRef.current.length} ảnh vào phiên QR...`
          );
        }
        return;
      }

      const workQueue = dedupeAgainstUploaded(itemsToUpload);
      if (workQueue.length === 0) return;

      const limit = maxPhotosRef.current;
      if (limit != null) {
        const baseCount = forceNew ? 0 : recentPhotosRef.current.length;
        const remaining = Math.max(0, limit - baseCount);
        if (remaining <= 0) {
          showPhotoLimitAlert(limit, baseCount);
          return;
        }
        if (workQueue.length > remaining) {
          workQueue.splice(remaining);
          showPhotoLimitAlert(limit, limit);
        }
      }

      uploadingRef.current = true;
      setUploading(true);
      setLongPressedPhotoId(null);

      // Optimistic UI: show queued photos on the grid immediately while uploading in background
      if (!forceNew) {
        setRecentPhotos((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const toPrepend = workQueue.filter((w) => !existingIds.has(w.id));
          return toPrepend.length > 0 ? [...toPrepend, ...prev] : prev;
        });
      }

      try {
        updateBackendConfig({ webOrigin: webOriginRef.current });
        setStatusMessage('Đang chuẩn bị mã QR phiên chụp...');
        const currentSession = await ensureActiveSession(forceNew);

        let successCount = 0;
        let failedCount = 0;
        let completedCount = 0;
        let lastItemError = '';
        let hasResetForNewSession = false;

        const pullQueuedIntoWorkQueue = () => {
          while (pendingUploadQueueRef.current.length > 0) {
            const next = pendingUploadQueueRef.current.shift();
            if (next) {
              workQueue.push(next);
            }
          }
        };

        const processSingleItem = async (item: LocalPhotoItem) => {
          setStatusMessage(
            `Đang đẩy nền ${Math.min(completedCount + 1, workQueue.length)}/${workQueue.length} ảnh → #${currentSession.qr_code_hash}...`
          );

          try {
            let base64Data: string;
            try {
              base64Data = await readPhotoItemAsBase64(item);
            } catch (readErr) {
              const readMsg =
                readErr instanceof Error ? readErr.message : String(readErr);
              throw new Error(
                `Không đọc được file "${item.filename}": ${readMsg}`
              );
            }

            const cleanFilename = (
              item.filename || `PHOTO_${Date.now()}.JPG`
            ).replace(/[^a-zA-Z0-9._-]/g, '_');

            const [encodedPayload, thumbBase64] = await Promise.all([
              Promise.resolve(encodeBase64ForUpload(base64Data, cleanFilename)),
              createUploadThumbnailBase64(item.uri, 640, 0.78),
            ]);

            const { storagePath } = await getStorageAdapter().uploadPhoto({
              session: currentSession,
              clientPhotoId: item.id,
              cleanFilename,
              payload: encodedPayload,
              thumbBase64,
            });

            // Remove from durable offline queue once upload succeeds
            if (offlineQueueRef.current.some((q) => q.id === item.id)) {
              void removeOfflinePhotoById(item.id).then((remaining) => {
                setOfflineQueue(remaining);
              });
            }

            // Clear previous session photo tracking once on the first succeeded upload when detaching into a new QR
            const resetForNewSession = forceNew && !hasResetForNewSession;
            if (resetForNewSession) {
              hasResetForNewSession = true;
              uploadedIdsSetRef.current.clear();
              uploadedUrisSetRef.current.clear();
              uploadedCameraKeysSetRef.current.clear();
              uploadedMetaMapRef.current.clear();
            }

            uploadedMetaMapRef.current.set(item.id, { storagePath });
            uploadedIdsSetRef.current.add(item.id);
            if (item.uri) {
              uploadedUrisSetRef.current.add(item.uri);
            }
            if (item.cameraKey) {
              uploadedCameraKeysSetRef.current.add(item.cameraKey);
            }
            if (item.id.startsWith('wifi-ftp-')) {
              setFailedWifiPhotos((prev) =>
                prev.some((p) => p.id === item.id)
                  ? prev.filter((p) => p.id !== item.id)
                  : prev
              );
            }
            successCount += 1;
            setUploadTick((t) => t + 1);

            setRecentPhotos((prev) => {
              const baseList = resetForNewSession ? [] : prev;
              const alreadyPresent = baseList.some(
                (p) =>
                  p.id === item.id ||
                  (Boolean(item.uri) && p.uri === item.uri) ||
                  (Boolean(item.cameraKey) && p.cameraKey === item.cameraKey)
              );
              return alreadyPresent ? baseList : [item, ...baseList];
            });
          } catch (itemErr) {
            failedCount += 1;
            lastItemError =
              itemErr instanceof Error ? itemErr.message : String(itemErr);
            if (!uploadedIdsSetRef.current.has(item.id)) {
              setRecentPhotos((prev) => prev.filter((p) => p.id !== item.id));
            }
            if (item.id.startsWith('wifi-ftp-')) {
              setFailedWifiPhotos((prev) =>
                prev.some((p) => p.id === item.id) ? prev : [...prev, item]
              );
            }
            // Persist failed upload to durable offline queue so shots are never lost on 4G drop
            void enqueueOfflinePhoto(currentSession.id, item, lastItemError).then(
              (updated) => setOfflineQueue(updated)
            );
            console.warn('[ShotDropVN] Item upload failed:', lastItemError);
          } finally {
            completedCount += 1;
            pullQueuedIntoWorkQueue();
          }
        };

        const UPLOAD_CONCURRENCY = 2;
        let nextIndex = 0;
        const workerCount = Math.min(UPLOAD_CONCURRENCY, workQueue.length);
        const runWorker = async () => {
          while (true) {
            pullQueuedIntoWorkQueue();
            if (nextIndex >= workQueue.length) break;
            const currentItem = workQueue[nextIndex++];
            if (currentItem) {
              await processSingleItem(currentItem);
            }
          }
        };
        await Promise.all(
          Array.from({ length: workerCount }, () => runWorker())
        );

        if (successCount > 0) {
          setSelectedPhotoIds([]);
        }

        if (successCount > 0 && failedCount === 0) {
          setStatusMessage(
            `Đã đồng bộ ${successCount} ảnh lên QR #${currentSession.qr_code_hash}`
          );
          onShowToastRef.current(
            'success',
            `Đã upload ${successCount} ảnh vào mã QR #${currentSession.qr_code_hash}!`
          );
        } else if (successCount > 0 && failedCount > 0) {
          setStatusMessage(
            `Đã lên ${successCount} ảnh, còn ${failedCount} ảnh lỗi — bấm Sync để thử lại.`
          );
          onShowToastRef.current(
            'error',
            `Đã lên ${successCount} ảnh, ${failedCount} ảnh lỗi — bấm "Sync ảnh mới nhất" để đẩy lại.`
          );
        } else if (failedCount > 0) {
          setStatusMessage(`Upload thất bại: ${lastItemError}`);
          onShowToastRef.current(
            'error',
            lastItemError
              ? `Upload thất bại: ${lastItemError}`
              : 'Upload thất bại, vui lòng thử lại.'
          );
        }
      } catch (err) {
        const queuedWifi = [
          ...workQueue.slice(0),
          ...pendingUploadQueueRef.current,
        ].filter(
          (p) =>
            p.id.startsWith('wifi-ftp-') &&
            !uploadedIdsSetRef.current.has(p.id)
        );
        if (queuedWifi.length > 0) {
          setFailedWifiPhotos((prev) => {
            const merged = [...prev];
            for (const q of queuedWifi) {
              if (!merged.some((m) => m.id === q.id)) merged.push(q);
            }
            return merged;
          });
        }
        pendingUploadQueueRef.current = [];
        const msg = err instanceof Error ? err.message : String(err);
        console.error('[ShotDropVN] Upload to Supabase failed:', err);
        setStatusMessage(`Lỗi: ${msg}`);
        if (err instanceof SupabaseNotConfiguredError) {
          onShowToastRef.current(
            'error',
            'Không thể kết nối máy chủ lưu trữ. Vui lòng thử lại sau.'
          );
        } else {
          onShowToastRef.current('error', `Lỗi tạo phiên/upload: ${msg}`);
        }
      } finally {
        uploadingRef.current = false;
        setUploading(false);
      }
    },
    [ensureActiveSession, webOriginRef]
  );

  // Delete one or multiple uploaded photos and sync removal across remote and local states
  const executeDeletePhotos = useCallback(
    async (idsToRemove: string[]) => {
      if (idsToRemove.length === 0) return;

      const count = idsToRemove.length;
      setDeletingCount(count);
      setIsDeletingPhotos(true);
      setLongPressedPhotoId(null);

      try {
        const idSet = new Set(idsToRemove);
        const itemsToDelete = recentPhotosRef.current.filter((p) =>
          idSet.has(p.id)
        );
        const urisToDelete = new Set(itemsToDelete.map((p) => p.uri));
        const keysToDelete = new Set(
          itemsToDelete
            .map((p) => p.cameraKey)
            .filter((k): k is string => Boolean(k))
        );

        for (const id of idsToRemove) {
          uploadedIdsSetRef.current.delete(id);
        }
        for (const uri of urisToDelete) {
          uploadedUrisSetRef.current.delete(uri);
        }
        for (const key of keysToDelete) {
          uploadedCameraKeysSetRef.current.delete(key);
        }

        // Delete from active Storage & DB adapter (Supabase or Custom REST)
        updateBackendConfig({ webOrigin: webOriginRef.current });
        const knownPaths: string[] = [];
        for (const id of idsToRemove) {
          const meta = uploadedMetaMapRef.current.get(id);
          if (meta?.storagePath && !knownPaths.includes(meta.storagePath)) {
            knownPaths.push(meta.storagePath);
          }
          uploadedMetaMapRef.current.delete(id);
        }
        await getStorageAdapter().deletePhotos(idsToRemove, knownPaths);

        // 3. Update local uploaded photos list cleanly
        setRecentPhotos((prev) => {
          const remaining = prev.filter(
            (item) => !idSet.has(item.id) && !urisToDelete.has(item.uri)
          );

          if (remaining.length === 0) {
            uploadedIdsSetRef.current.clear();
            uploadedUrisSetRef.current.clear();
            uploadedCameraKeysSetRef.current.clear();
          }

          return remaining;
        });

        setSelectedPhotoIds((prev) => prev.filter((id) => !idSet.has(id)));

        setStatusMessage(`Đã xoá ${count} ảnh.`);
        onShowToastRef.current(
          'success',
          count > 1 ? `Đã xoá ${count} ảnh thành công!` : 'Đã xoá ảnh thành công!'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        onShowToastRef.current('error', `Xoá ảnh thất bại: ${msg}`);
      } finally {
        setIsDeletingPhotos(false);
        setDeletingCount(0);
      }
    },
    [webOriginRef]
  );

  // Pick photos strictly from phone library using react-native-media-picker-kit (no gallery permission prompt needed)
  const handlePickFromPhoneGallery = useCallback(async () => {
    try {
      const result = await pickMedia({
        mediaType: 'photo',
        selectionLimit: 20,
        quality: 0.88,
        forceJpg: true,
        includeBase64: false,
        includeExtra: true,
      });

      if (result.errorMessage) {
        Alert.alert('Lỗi chọn ảnh', result.errorMessage);
        return;
      }

      if (result.didCancel || !result.assets || result.assets.length === 0) {
        return;
      }

      const now = Date.now();
      const pickedItems: LocalPhotoItem[] = [];
      for (let idx = 0; idx < result.assets.length; idx++) {
        const asset = result.assets[idx];
        if (!asset.uri) continue;
        const itemId = asset.id || asset.originalPath || `pick-${now}-${idx}`;
        pickedItems.push({
          id: itemId,
          uri: asset.uri,
          assetId: asset.id ?? null,
          filename: resolvePickedPhotoFilename(asset, idx),
          creationTime: now + idx,
          fileSize: asset.fileSize > 0 ? asset.fileSize : undefined,
          base64: asset.base64,
        });
      }

      if (pickedItems.length === 0) {
        return;
      }

      // Let iOS PHPickerViewController / Android picker finish dismissing before mounting overlay & grid updates
      await new Promise<void>((resolve) => setTimeout(resolve, 150));

      dispatchLoadingRef.current?.({
        type: 'SHOW',
        title: 'Đang chuẩn bị ảnh...',
        subtitle: `Đang đưa ${pickedItems.length} ảnh vào hàng đợi đẩy nền`,
      });
      try {
        // Enqueue into background upload queue and return immediately for Optimistic UI
        void uploadPhotosBatch(pickedItems).catch((err) => {
          const msg = err instanceof Error ? err.message : String(err);
          onShowToastRef.current('error', `Lỗi đẩy ảnh: ${msg}`);
        });
        await new Promise<void>((resolve) => setTimeout(resolve, 180));
      } finally {
        dispatchLoadingRef.current?.({ type: 'HIDE' });
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể mở thư viện ảnh điện thoại';
      Alert.alert('Lỗi chọn ảnh', msg);
    }
  }, [uploadPhotosBatch]);

  // Open camera card photo picker modal with accurate compare-derived badges
  const openCameraPhotoPicker = useCallback(async () => {
    setIsCameraPickerVisible(true);
    setIsLoadingCameraPhotos(true);
    try {
      const summary = await getCameraPhotosSummary(150);
      const hydrated: CameraCardPhotoItem[] = summary.photos.map((item) => ({
        ...item,
        alreadyUploaded: isCardPhotoUploaded(item),
      }));
      const unsynced = hydrated.filter((item) => !item.alreadyUploaded).length;
      setCameraCardTotalCount(summary.totalCount);
      setCameraCardUnsyncedCount(unsynced);
      setCameraCardPhotos(hydrated);
      if (summary.error) {
        onShowToastRef.current('error', summary.error);
      }
    } finally {
      setIsLoadingCameraPhotos(false);
    }
  }, [isCardPhotoUploaded]);

  // Shared helper: import selected card photo targets in manageable chunks and push to active/new QR
  const importAndUploadCardTargets = useCallback(
    async (targets: CameraCardPhotoItem[]) => {
      if (targets.length === 0) return;

      const chunkSize = 15;
      let totalImported = 0;

      for (let i = 0; i < targets.length; i += chunkSize) {
        const chunk = targets.slice(i, i + chunkSize);
        const handles = chunk.map((item) => item.handle);
        setStatusMessage(
          `Đang chép ${Math.min(i + chunk.length, targets.length)}/${targets.length} ảnh mới từ máy ảnh...`
        );

        const res = await importCameraHandles(handles);
        if (res.error) {
          onShowToastRef.current('error', res.error);
        }

        const importedItems = res.photos
          .map(mapImportedOtgPhoto)
          .filter(
            (p) =>
              !uploadedIdsSetRef.current.has(p.id) &&
              !(p.uri && uploadedUrisSetRef.current.has(p.uri)) &&
              !(p.cameraKey && uploadedCameraKeysSetRef.current.has(p.cameraKey))
          );

        if (importedItems.length > 0) {
          totalImported += importedItems.length;
          await uploadPhotosBatch(importedItems);
        }
      }

      if (totalImported === 0) {
        onShowToastRef.current(
          'info',
          'Không có ảnh mới nào cần upload từ thẻ nhớ máy ảnh.'
        );
      }
    },
    [uploadPhotosBatch]
  );

  // Auto-sync un-uploaded photos comparing card photo list against current session's recentPhotos
  const syncCameraUnsyncedBatch = useCallback(
    async (limit = 0, onlySinceBaseline = false) => {
      if (isSyncingCameraRef.current) return;
      isSyncingCameraRef.current = true;
      setIsSyncingCamera(true);
      try {
        if (usbCameraConnectedRef.current) {
          if (baselineRefreshPromiseRef.current) {
            await baselineRefreshPromiseRef.current;
          }
          setStatusMessage('Đang so sánh danh sách ảnh thẻ nhớ với phiên QR...');
          const summary = await getCameraPhotosSummary(0);
          if (summary.error) {
            onShowToastRef.current('error', summary.error);
            return;
          }

          const missing = summary.photos.filter(
            (item) =>
              !isCardPhotoUploaded(item) &&
              (!onlySinceBaseline || !isItemInBaseline(item))
          );
          if (missing.length === 0) {
            onShowToastRef.current(
              'info',
              onlySinceBaseline
                ? 'Không có ảnh mới chụp nào chưa đồng bộ từ máy ảnh.'
                : 'Tất cả ảnh trên máy ảnh đã có trong phiên QR hiện tại!'
            );
            setStatusMessage('Mọi ảnh từ máy ảnh đã được đồng bộ.');
            return;
          }

          const targets = limit > 0 ? missing.slice(0, limit) : missing;
          setIsCameraPickerVisible(false);
          await importAndUploadCardTargets(targets);
          return;
        }

        if (otgDirectoryUri) {
          const allJpegs = await readOtgJpegFiles(otgDirectoryUri);
          const jpegFiles = allJpegs.filter(
            (f) =>
              !uploadedUrisSetRef.current.has(f) &&
              (!onlySinceBaseline || !knownSafFilesSetRef.current.has(f))
          );
          const toPull = limit > 0 ? jpegFiles.slice(-limit) : jpegFiles;
          if (toPull.length === 0) {
            onShowToastRef.current(
              'info',
              onlySinceBaseline
                ? 'Không có ảnh mới nào trong thư mục OTG.'
                : 'Tất cả ảnh trong thư mục OTG đã được đẩy lên QR!'
            );
            return;
          }
          const safItems: LocalPhotoItem[] = toPull.map((fileUri, idx) => {
            knownSafFilesSetRef.current.add(fileUri);
            const decoded = decodeURIComponent(fileUri);
            const namePart =
              decoded.split('/').pop()?.split(':').pop() ||
              `OTG_${Date.now()}_${idx}.JPG`;
            return {
              id: `otg-saf-sync-${Date.now()}-${idx}`,
              uri: fileUri,
              filename: namePart,
              creationTime: Date.now() + idx,
            };
          });
          setIsCameraPickerVisible(false);
          await uploadPhotosBatch(safItems);
        }
      } finally {
        isSyncingCameraRef.current = false;
        setIsSyncingCamera(false);
      }
    },
    [
      importAndUploadCardTargets,
      isCardPhotoUploaded,
      isItemInBaseline,
      otgDirectoryUri,
      uploadPhotosBatch,
    ]
  );

  // Sync button on OtgTetherConsole: compares card photos vs current session + post-End-Session baseline and uploads ONLY new un-uploaded shots
  const handleSyncCameraPhotos = useCallback(async () => {
    if (isSyncingCameraRef.current) return;

    if (usbCameraConnectedRef.current) {
      isSyncingCameraRef.current = true;
      setIsSyncingCamera(true);
      try {
        if (baselineRefreshPromiseRef.current) {
          await baselineRefreshPromiseRef.current;
        }
        setStatusMessage('Đang đối chiếu ảnh mới trên thẻ nhớ máy ảnh...');
        const summary = await getCameraPhotosSummary(0);

        if (summary.error) {
          onShowToastRef.current('error', summary.error);
          return;
        }
        if (summary.totalCount === 0) {
          onShowToastRef.current('info', 'Chưa có ảnh JPEG nào trên thẻ nhớ máy ảnh.');
          setStatusMessage('Thẻ nhớ máy ảnh hiện chưa có ảnh JPEG.');
          return;
        }

        const newlyShotMissing = summary.photos.filter(
          (item) => !isCardPhotoUploaded(item) && !isItemInBaseline(item)
        );

        if (newlyShotMissing.length === 0) {
          Alert.alert(
            'Không có ảnh mới chưa đồng bộ',
            `Chưa có ảnh mới chụp nào kể từ lúc kết nối hoặc kết thúc phiên (thẻ có ${summary.totalCount} ảnh trước đó).\n\nChụp ảnh mới trên máy ảnh để tự động đẩy, hoặc bấm "Chọn ảnh trên thẻ" nếu muốn lấy thủ công ảnh cũ.`,
            [
              { text: 'Đóng', style: 'cancel' },
              {
                text: 'Chọn ảnh trên thẻ',
                onPress: () => void openCameraPhotoPicker(),
              },
            ]
          );
          setStatusMessage('Không có ảnh mới nào kể từ lúc kết thúc phiên.');
          return;
        }

        if (newlyShotMissing.length <= 30) {
          await importAndUploadCardTargets(newlyShotMissing);
          return;
        }

        Alert.alert(
          `Phát hiện ${newlyShotMissing.length} ảnh mới chưa lên QR`,
          'Chọn cách đồng bộ vào phiên QR hiện tại (nếu chưa có QR app sẽ tự tạo mới):',
          [
            { text: 'Huỷ', style: 'cancel' },
            {
              text: 'Chọn từng ảnh',
              onPress: () => void openCameraPhotoPicker(),
            },
            {
              text: 'Sync 20 ảnh mới nhất',
              onPress: () => void syncCameraUnsyncedBatch(20, true),
            },
            {
              text: `Sync tất cả (${newlyShotMissing.length})`,
              onPress: () => void syncCameraUnsyncedBatch(0, true),
            },
          ]
        );
      } finally {
        isSyncingCameraRef.current = false;
        setIsSyncingCamera(false);
      }
      return;
    }

    if (otgDirectoryUri) {
      await syncCameraUnsyncedBatch(25, true);
    }
  }, [
    importAndUploadCardTargets,
    isCardPhotoUploaded,
    isItemInBaseline,
    openCameraPhotoPicker,
    otgDirectoryUri,
    syncCameraUnsyncedBatch,
  ]);

  // Import specifically chosen handles from CameraOtgPickerModal and auto-upload to active/new QR
  const handleImportSelectedCameraHandles = useCallback(
    async (handles: number[]) => {
      if (handles.length === 0 || isSyncingCameraRef.current) return;
      isSyncingCameraRef.current = true;
      setIsSyncingCamera(true);
      try {
        setStatusMessage(`Đang chép ${handles.length} ảnh từ máy ảnh USB OTG...`);
        const res = await importCameraHandles(handles);
        if (res.error) {
          onShowToastRef.current('error', res.error);
        }
        const items = res.photos.map(mapImportedOtgPhoto);
        setIsCameraPickerVisible(false);
        if (items.length > 0) {
          await uploadPhotosBatch(items);
        } else {
          onShowToastRef.current('error', 'Không chép được ảnh đã chọn từ máy ảnh.');
        }
      } finally {
        isSyncingCameraRef.current = false;
        setIsSyncingCamera(false);
      }
    },
    [uploadPhotosBatch]
  );

  // Unified Upload Button handler:
  // - OTG USB connected: defaults to Camera source (with phone gallery option inside modal)
  // - No OTG USB connected: opens Phone Gallery strictly
  const handlePickUploadPhotos = useCallback(() => {
    if (usbCameraConnectedRef.current) {
      void openCameraPhotoPicker();
      return;
    }
    if (otgDirectoryUri) {
      Alert.alert(
        'Chọn nguồn ảnh Upload',
        'Đang kết nối bộ nhớ/thư mục USB OTG — chọn nguồn lấy ảnh:',
        [
          { text: 'Huỷ', style: 'cancel' },
          {
            text: 'Thư viện điện thoại',
            onPress: () => void handlePickFromPhoneGallery(),
          },
          {
            text: 'Thư mục USB OTG',
            onPress: () => void handleSyncCameraPhotos(),
          },
        ]
      );
      return;
    }
    void handlePickFromPhoneGallery();
  }, [
    handlePickFromPhoneGallery,
    handleSyncCameraPhotos,
    openCameraPhotoPicker,
    otgDirectoryUri,
  ]);

  // Pull N latest photos from connected USB OTG camera and upload immediately
  const handlePullLatestFromOtgCard = useCallback(
    async (count = 5) => {
      setStatusMessage(
        `Đang đọc ${count} ảnh mới nhất từ thẻ nhớ máy ảnh qua cáp OTG...`
      );
      const { status, newPhotos: imported } = await syncUsbCamera({
        manualRequest: true,
        fetchRecentCount: count,
      });
      setUsbCameraStatus((prev) =>
        isSameUsbCameraStatus(prev, status) ? prev : status
      );
      if (imported.length === 0) {
        Alert.alert(
          'Không tìm thấy ảnh JPEG trên máy ảnh',
          'Hãy kiểm tra máy ảnh đã bật nguồn, tắt Wi-Fi máy ảnh (nếu có), cắm cáp OTG chắc chắn và chụp ở định dạng JPEG.'
        );
        return;
      }

      const items = imported.map(mapImportedOtgPhoto);
      await uploadPhotosBatch(items);
    },
    [setUsbCameraStatus, uploadPhotosBatch]
  );

  // Continuous background polling strictly for physical USB OTG camera / SAF folder
  useEffect(() => {
    if (!isOtgLiveEnabled) return;

    const interval = setInterval(async () => {
      if (isOtgPollingRef.current) {
        return;
      }
      isOtgPollingRef.current = true;

      try {
        if (isNativeUsbOtgAvailable) {
          const { status, newPhotos } = await syncUsbCamera({
            manualRequest: false,
            fetchRecentCount: 0,
          });
          setUsbCameraStatus((prev) =>
            isSameUsbCameraStatus(prev, status) ? prev : status
          );

          if (status.connected && newPhotos.length > 0) {
            const newItems = newPhotos.map(mapImportedOtgPhoto);
            await uploadPhotosBatch(newItems);
            return;
          }
        }

        if (otgDirectoryUri) {
          try {
            const jpegFiles = await readOtgJpegFiles(otgDirectoryUri);

            // Establish baseline for newly selected SAF folder so only freshly shot photos upload automatically
            if (seededOtgDirectoryRef.current !== otgDirectoryUri) {
              seededOtgDirectoryRef.current = otgDirectoryUri;
              knownSafFilesSetRef.current = new Set(jpegFiles);
              return;
            }

            const newSafFiles = jpegFiles.filter(
              (f) => !knownSafFilesSetRef.current.has(f)
            );

            if (newSafFiles.length > 0) {
              const safItems: LocalPhotoItem[] = newSafFiles.map(
                (fileUri, idx) => {
                  knownSafFilesSetRef.current.add(fileUri);
                  const decoded = decodeURIComponent(fileUri);
                  const namePart =
                    decoded.split('/').pop()?.split(':').pop() ||
                    `OTG_${Date.now()}_${idx}.JPG`;
                  return {
                    id: `otg-saf-${Date.now()}-${idx}`,
                    uri: fileUri,
                    filename: namePart,
                    creationTime: Date.now() + idx,
                  };
                }
              );

              await uploadPhotosBatch(safItems);
              return;
            }
          } catch {
            // Ignore SAF read error if unplugged
          }
        }
      } finally {
        isOtgPollingRef.current = false;
      }
    }, 1800);

    return () => clearInterval(interval);
  }, [
    isOtgLiveEnabled,
    otgDirectoryUri,
    setUsbCameraStatus,
    uploadPhotosBatch,
  ]);

  const toggleSelectPhoto = useCallback((id: string) => {
    setLongPressedPhotoId(null);
    setSelectedPhotoIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const handleLongPressPhoto = useCallback((id: string) => {
    setLongPressedPhotoId((prev) => (prev === id ? null : id));
  }, []);

  const handleSelectAll = useCallback(() => {
    const allIds = recentPhotosRef.current.map((p) => p.id);
    setSelectedPhotoIds(allIds);
  }, []);

  const handleSelectAllUploaded = useCallback(() => {
    const uploadedInGrid = recentPhotosRef.current
      .filter((p) => isPhotoUploaded(p))
      .map((p) => p.id);
    setSelectedPhotoIds(uploadedInGrid);
  }, [isPhotoUploaded]);

  // Live Realtime sync for shared Team QR sessions: stream teammate photo inserts/deletes automatically
  useEffect(() => {
    if (
      !activeSessionId ||
      !isSupabaseReady() ||
      getBackendConfig().provider !== 'supabase'
    ) {
      return;
    }

    let cancelled = false;
    const client = getSupabaseClient();
    const photosTable = getBackendConfig().supabase.photosTable;

    const channel = client
      .channel(`mobile_team_photos_${activeSessionId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: photosTable,
          filter: `session_id=eq.${activeSessionId}`,
        },
        (payload) => {
          const newRow = (payload.new ?? null) as {
            id?: string;
            client_photo_id?: string | null;
            image_url?: string;
            storage_path?: string | null;
            created_at?: string | null;
          } | null;
          if (!newRow?.image_url) return;

          const itemId = newRow.client_photo_id || newRow.id;
          if (!itemId) return;

          // Skip if uploaded locally by this phone
          if (
            uploadedIdsSetRef.current.has(itemId) ||
            recentPhotosRef.current.some((p) => p.id === itemId)
          ) {
            return;
          }

          void (async () => {
            const displayUri = await resolveRemotePhotoUriForDisplay(
              newRow.image_url!,
              itemId
            );
            if (cancelled || activeSessionRef.current?.id !== activeSessionId) {
              return;
            }
            if (uploadedIdsSetRef.current.has(itemId)) {
              return;
            }
            uploadedIdsSetRef.current.add(itemId);
            if (displayUri) {
              uploadedUrisSetRef.current.add(displayUri);
            }
            uploadedMetaMapRef.current.set(itemId, {
              storagePath: newRow.storage_path ?? undefined,
            });

            const remoteItem: LocalPhotoItem = {
              id: itemId,
              uri: displayUri,
              filename:
                newRow.storage_path?.split('/').pop() ||
                `TEAM_${Date.now()}.JPG`,
              creationTime: newRow.created_at
                ? Date.parse(newRow.created_at) || Date.now()
                : Date.now(),
            };

            setRecentPhotos((prev) =>
              prev.some((p) => p.id === itemId) ? prev : [remoteItem, ...prev]
            );
          })();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: photosTable,
        },
        (payload) => {
          const oldRow = (payload.old ?? null) as {
            id?: string;
            client_photo_id?: string | null;
          } | null;
          if (!oldRow) return;
          const targetIds = new Set<string>(
            [oldRow.id, oldRow.client_photo_id].filter((v): v is string =>
              Boolean(v)
            )
          );
          if (targetIds.size === 0) return;

          for (const tid of targetIds) {
            uploadedIdsSetRef.current.delete(tid);
            uploadedMetaMapRef.current.delete(tid);
          }
          setRecentPhotos((prev) => {
            const hasMatch = prev.some((p) => targetIds.has(p.id));
            return hasMatch ? prev.filter((p) => !targetIds.has(p.id)) : prev;
          });
          setSelectedPhotoIds((prev) => {
            const hasMatch = prev.some((id) => targetIds.has(id));
            return hasMatch ? prev.filter((id) => !targetIds.has(id)) : prev;
          });
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      void client.removeChannel(channel);
    };
  }, [activeSessionId, activeSessionRef]);

  const clearSelection = useCallback(() => {
    setSelectedPhotoIds([]);
  }, []);

  const clearSessionPhotos = useCallback(() => {
    restoreSeqRef.current += 1;
    pendingUploadQueueRef.current = [];

    // Advance OTG baseline checkpoint to cover all photos already uploaded/on card before ending session,
    // so subsequent Sync only picks up NEW photos taken after End Session.
    addCardItemsToBaseline(
      recentPhotosRef.current.map((p) => ({
        handle: p.cameraHandle,
        filename: p.filename,
        size: p.fileSize,
        cameraKey: p.cameraKey,
      }))
    );
    for (const k of uploadedCameraKeysSetRef.current) {
      sessionBaselineTokensRef.current.add(`key:${k}`);
    }
    if (usbCameraConnectedRef.current) {
      void refreshOtgBaselineFromCard();
    }

    const activeSafDir = otgDirectoryUriRef.current;
    if (activeSafDir) {
      void readOtgJpegFiles(activeSafDir)
        .then((files) => {
          for (const f of files) {
            knownSafFilesSetRef.current.add(f);
          }
        })
        .catch(() => undefined);
    }

    setRecentPhotos([]);
    setSelectedPhotoIds([]);
    setFailedWifiPhotos([]);
    void clearOfflineQueueForSession(activeSessionRef.current?.id ?? null).then(
      (remaining) => setOfflineQueue(remaining)
    );
    uploadedIdsSetRef.current.clear();
    uploadedUrisSetRef.current.clear();
    uploadedCameraKeysSetRef.current.clear();
    uploadedMetaMapRef.current.clear();
    const photosPath = `${FileSystem.documentDirectory ?? ''}${ACTIVE_PHOTOS_FILE}`;
    if (photosPath) {
      void FileSystem.deleteAsync(photosPath, { idempotent: true }).catch(
        () => undefined
      );
    }
    setStatusMessage('Chọn ảnh để upload và tạo mã QR');
  }, [addCardItemsToBaseline, refreshOtgBaselineFromCard]);

  // Receive auto-pushed JPEG files from built-in Canon Wi-Fi FTP server and upload immediately to active/new QR
  const handleIncomingWifiFtpPhotos = useCallback(
    (incoming: ReceivedWifiFtpPhoto[]) => {
      if (incoming.length === 0) return;
      const items: LocalPhotoItem[] = incoming.map((p) => ({
        id: p.id,
        uri: p.uri,
        filename: p.filename,
        creationTime: p.creationTime,
        cameraKey: p.cameraKey,
        fileSize: p.size,
      }));
      setStatusMessage(
        `Đã nhận ${items.length} ảnh qua Wi-Fi Canon → đang đẩy lên QR...`
      );
      void uploadPhotosBatch(items);
    },
    [uploadPhotosBatch]
  );

  const handleRetryFailedWifiPhotos = useCallback(async () => {
    const retryItems = failedWifiPhotosRef.current;
    if (retryItems.length === 0) return;
    await uploadPhotosBatch(retryItems);
  }, [uploadPhotosBatch]);

  const flushOfflineQueue = useCallback(
    async (forceImmediate = false) => {
      if (uploadingRef.current) return;
      const activeId = activeSessionRef.current?.id;
      if (!activeId) return;
      const now = Date.now();
      const due = offlineQueueRef.current.filter(
        (entry) =>
          entry.sessionId === activeId &&
          (forceImmediate || entry.nextRetryAt <= now)
      );
      if (due.length === 0) return;
      await uploadPhotosBatch(due.map(toLocalPhotoItem));
    },
    [activeSessionRef, uploadPhotosBatch]
  );

  // Load persisted offline queue on mount / session change & auto-retry periodically + on app resume
  useEffect(() => {
    let alive = true;
    void loadOfflineQueue().then((items) => {
      if (!alive) return;
      setOfflineQueue(items);
    });
    return () => {
      alive = false;
    };
  }, [activeSessionId]);

  useEffect(() => {
    const timer = setInterval(() => {
      void flushOfflineQueue(false);
    }, 15000);
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void flushOfflineQueue(true);
      }
    });
    return () => {
      clearInterval(timer);
      appSub.remove();
    };
  }, [flushOfflineQueue]);

  const handleRetryOfflineQueue = useCallback(async () => {
    await flushOfflineQueue(true);
  }, [flushOfflineQueue]);

  const activeOfflineCount = useMemo(() => {
    if (!activeSessionId) return offlineQueue.length;
    return offlineQueue.filter((q) => q.sessionId === activeSessionId).length;
  }, [activeSessionId, offlineQueue]);

  return {
    recentPhotos,
    selectedPhotoIds,
    uploadedPhotoIds,
    longPressedPhotoId,
    setLongPressedPhotoId,
    uploading,
    isDeletingPhotos,
    deletingCount,
    failedWifiCount: failedWifiPhotos.length,
    offlineQueueCount: activeOfflineCount,
    statusMessage,
    sessionPhotosCount,
    isCameraPickerVisible,
    setIsCameraPickerVisible,
    isLoadingCameraPhotos,
    cameraCardPhotos,
    cameraCardTotalCount,
    cameraCardUnsyncedCount,
    isSyncingCamera,
    uploadPhotosBatch,
    executeDeletePhotos,
    handlePickUploadPhotos,
    handlePickFromPhoneGallery,
    openCameraPhotoPicker,
    handleSyncCameraPhotos,
    syncCameraUnsyncedBatch,
    handleImportSelectedCameraHandles,
    handlePullLatestFromOtgCard,
    handleIncomingWifiFtpPhotos,
    handleRetryFailedWifiPhotos,
    handleRetryOfflineQueue,
    toggleSelectPhoto,
    handleLongPressPhoto,
    handleSelectAll,
    handleSelectAllUploaded,
    clearSelection,
    clearSessionPhotos,
    restoreSessionPhotos,
    isPhotoUploaded,
  };
}
