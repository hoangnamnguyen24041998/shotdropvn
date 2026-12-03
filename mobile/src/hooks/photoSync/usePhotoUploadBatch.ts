import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { ActiveSession, LocalPhotoItem } from '../../types';
import { encodeBase64ForUpload } from '../../lib/mediaCodec';
import {
  enqueueOfflinePhoto,
  removeOfflinePhotoById,
  type OfflineQueuedPhoto,
} from '../../lib/offlineUploadQueue';
import { updateBackendConfig } from '../../config/backendConfig';
import { getStorageAdapter } from '../../services/storageRepository';
import { createUploadThumbnailBase64 } from '../../lib/usbOtg';
import { SupabaseNotConfiguredError } from '../useActiveSession';
import {
  isItemTrackedUploaded,
  readPhotoItemAsBase64,
  runWithConcurrency,
  type UploadedTrackingRefs,
} from './photoSyncUtils';

export interface WifiSyncBridge {
  offlineQueueRef: MutableRefObject<OfflineQueuedPhoto[]>;
  setOfflineQueue: Dispatch<SetStateAction<OfflineQueuedPhoto[]>>;
  removeFailedWifiPhotoById: (id: string) => void;
  addFailedWifiPhoto: (item: LocalPhotoItem) => void;
  addFailedWifiPhotos: (items: LocalPhotoItem[]) => void;
}

interface UsePhotoUploadBatchOptions {
  webOriginRef: MutableRefObject<string>;
  ensureActiveSession: (forceNew?: boolean) => Promise<ActiveSession>;
  recentPhotosRef: MutableRefObject<LocalPhotoItem[]>;
  setRecentPhotos: Dispatch<SetStateAction<LocalPhotoItem[]>>;
  setSelectedPhotoIds: Dispatch<SetStateAction<string[]>>;
  setLongPressedPhotoId: Dispatch<SetStateAction<string | null>>;
  setStatusMessage: Dispatch<SetStateAction<string>>;
  maxPhotosRef: MutableRefObject<number | null>;
  showPhotoLimitAlert: (limit: number, currentCount: number) => void;
  onShowToastRef: MutableRefObject<
    (type: 'success' | 'error' | 'info', message: string) => void
  >;
  trackingRefs: UploadedTrackingRefs;
  wifiSyncBridgeRef: MutableRefObject<WifiSyncBridge | null>;
}

export function usePhotoUploadBatch({
  webOriginRef,
  ensureActiveSession,
  recentPhotosRef,
  setRecentPhotos,
  setSelectedPhotoIds,
  setLongPressedPhotoId,
  setStatusMessage,
  maxPhotosRef,
  showPhotoLimitAlert,
  onShowToastRef,
  trackingRefs,
  wifiSyncBridgeRef,
}: UsePhotoUploadBatchOptions) {
  const [uploading, setUploading] = useState<boolean>(false);
  const uploadingRef = useRef<boolean>(uploading);
  const [uploadTick, setUploadTick] = useState<number>(0);
  const pendingUploadQueueRef = useRef<LocalPhotoItem[]>([]);

  useEffect(() => {
    uploadingRef.current = uploading;
  }, [uploading]);

  const uploadPhotosBatch = useCallback(
    async (
      itemsToUpload: LocalPhotoItem[],
      options?: { forceNewSession?: boolean }
    ) => {
      if (itemsToUpload.length === 0) return;

      const forceNew = Boolean(options?.forceNewSession);
      const dedupeAgainstUploaded = (items: LocalPhotoItem[]) =>
        items.filter(
          (item) => forceNew || !isItemTrackedUploaded(item, trackingRefs)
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
            if (next) workQueue.push(next);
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

            const bridge = wifiSyncBridgeRef.current;
            if (bridge?.offlineQueueRef.current.some((q) => q.id === item.id)) {
              void removeOfflinePhotoById(item.id).then((remaining) => {
                bridge.setOfflineQueue(remaining);
              });
            }

            const resetForNewSession = forceNew && !hasResetForNewSession;
            if (resetForNewSession) {
              hasResetForNewSession = true;
              trackingRefs.uploadedIdsSetRef.current.clear();
              trackingRefs.uploadedUrisSetRef.current.clear();
              trackingRefs.uploadedCameraKeysSetRef.current.clear();
              trackingRefs.uploadedMetaMapRef.current.clear();
            }

            trackingRefs.uploadedMetaMapRef.current.set(item.id, {
              storagePath,
            });
            trackingRefs.uploadedIdsSetRef.current.add(item.id);
            if (item.uri) trackingRefs.uploadedUrisSetRef.current.add(item.uri);
            if (item.cameraKey) {
              trackingRefs.uploadedCameraKeysSetRef.current.add(item.cameraKey);
            }
            if (item.id.startsWith('wifi-ftp-')) {
              bridge?.removeFailedWifiPhotoById(item.id);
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
            if (!trackingRefs.uploadedIdsSetRef.current.has(item.id)) {
              setRecentPhotos((prev) => prev.filter((p) => p.id !== item.id));
            }
            const bridge = wifiSyncBridgeRef.current;
            if (item.id.startsWith('wifi-ftp-')) {
              bridge?.addFailedWifiPhoto(item);
            }
            void enqueueOfflinePhoto(
              currentSession.id,
              item,
              lastItemError
            ).then((updated) => bridge?.setOfflineQueue(updated));
            console.warn('[ShotDropVN] Item upload failed:', lastItemError);
          } finally {
            completedCount += 1;
            pullQueuedIntoWorkQueue();
          }
        };

        await runWithConcurrency(
          workQueue,
          2,
          processSingleItem,
          pullQueuedIntoWorkQueue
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
            !trackingRefs.uploadedIdsSetRef.current.has(p.id)
        );
        wifiSyncBridgeRef.current?.addFailedWifiPhotos(queuedWifi);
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
    [
      ensureActiveSession,
      maxPhotosRef,
      onShowToastRef,
      recentPhotosRef,
      setLongPressedPhotoId,
      setRecentPhotos,
      setSelectedPhotoIds,
      setStatusMessage,
      showPhotoLimitAlert,
      trackingRefs,
      webOriginRef,
      wifiSyncBridgeRef,
    ]
  );

  return {
    uploading,
    uploadingRef,
    uploadTick,
    pendingUploadQueueRef,
    uploadPhotosBatch,
  };
}
