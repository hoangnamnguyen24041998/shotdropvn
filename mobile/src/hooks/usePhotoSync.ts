import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import type { ActiveSession, LocalPhotoItem } from '../types';
import { clearOfflineQueueForSession } from '../lib/offlineUploadQueue';
import { updateBackendConfig } from '../config/backendConfig';
import { getStorageAdapter } from '../services/storageRepository';
import type { UsbCameraStatus } from '../lib/usbOtg';
import {
  deleteActivePhotosMetadata,
  fetchRestoredSessionPhotos,
  isItemTrackedUploaded,
  loadLocalActivePhotosMap,
  persistActivePhotosMetadata,
  pickPhoneGalleryItems,
  showPhotoLimitAlertDialog,
  type UploadedTrackingRefs,
} from './photoSync/photoSyncUtils';
import { useCameraOtgSync } from './photoSync/useCameraOtgSync';
import { useWifiFtpSync } from './photoSync/useWifiFtpSync';
import { useTeamSessionRealtime } from './photoSync/useTeamSessionRealtime';
import {
  usePhotoUploadBatch,
  type WifiSyncBridge,
} from './photoSync/usePhotoUploadBatch';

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
  dispatchLoading?: (
    action: { type: 'SHOW'; title: string; subtitle?: string } | { type: 'HIDE' }
  ) => void;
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
      showPhotoLimitAlertDialog(
        limit,
        currentCount,
        lastLimitAlertAtRef,
        onOpenProUpgradeRef.current
      );
    },
    []
  );

  // Strictly contains ONLY photos verified as uploaded in the current session
  const [recentPhotos, setRecentPhotos] = useState<LocalPhotoItem[]>([]);
  const recentPhotosRef = useRef<LocalPhotoItem[]>(recentPhotos);
  recentPhotosRef.current = recentPhotos;

  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const uploadedIdsSetRef = useRef<Set<string>>(new Set());
  const uploadedUrisSetRef = useRef<Set<string>>(new Set());
  const uploadedCameraKeysSetRef = useRef<Set<string>>(new Set());
  const uploadedMetaMapRef = useRef<Map<string, { storagePath?: string }>>(
    new Map()
  );
  const trackingRefs = useMemo<UploadedTrackingRefs>(
    () => ({
      uploadedIdsSetRef,
      uploadedUrisSetRef,
      uploadedCameraKeysSetRef,
      uploadedMetaMapRef,
    }),
    []
  );

  const [longPressedPhotoId, setLongPressedPhotoId] = useState<string | null>(
    null
  );
  const [statusMessage, setStatusMessage] = useState<string>(
    'Chọn ảnh để upload và tạo mã QR'
  );
  const [isDeletingPhotos, setIsDeletingPhotos] = useState<boolean>(false);
  const [deletingCount, setDeletingCount] = useState<number>(0);

  const restoreSeqRef = useRef<number>(0);
  const usbCameraConnectedRef = useRef<boolean>(usbCameraConnected);
  usbCameraConnectedRef.current = usbCameraConnected;
  const wifiSyncBridgeRef = useRef<WifiSyncBridge | null>(null);

  const {
    uploading,
    uploadingRef,
    uploadTick,
    pendingUploadQueueRef,
    uploadPhotosBatch,
  } = usePhotoUploadBatch({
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
  });

  const uploadedPhotoIds = useMemo(
    () =>
      recentPhotos
        .filter((p) => uploadedIdsSetRef.current.has(p.id))
        .map((p) => p.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recentPhotos, uploadTick]
  );
  const sessionPhotosCount = recentPhotos.length;

  // Persist current session's uploaded photo list (metadata + cameraKeys) without base64 blobs
  useEffect(() => {
    persistActivePhotosMetadata(activeSessionRef.current?.id, recentPhotos);
  }, [activeSessionRef, recentPhotos]);

  const isPhotoUploaded = useCallback(
    (item: LocalPhotoItem) => isItemTrackedUploaded(item, trackingRefs),
    [trackingRefs]
  );

  // Restore session's uploaded photos on app relaunch (reconciling local metadata with Supabase)
  const restoreSessionPhotos = useCallback(async (session: ActiveSession) => {
    const seq = ++restoreSeqRef.current;
    const localById = await loadLocalActivePhotosMap(session.id);
    if (seq !== restoreSeqRef.current) return;

    try {
      const result = await fetchRestoredSessionPhotos(
        session.id,
        localById,
        () => seq !== restoreSeqRef.current
      );
      if (!result || seq !== restoreSeqRef.current) return;

      uploadedIdsSetRef.current.clear();
      uploadedUrisSetRef.current.clear();
      uploadedCameraKeysSetRef.current.clear();
      uploadedMetaMapRef.current.clear();

      for (let idx = 0; idx < result.restored.length; idx++) {
        const item = result.restored[idx];
        uploadedIdsSetRef.current.add(item.id);
        if (item.uri) uploadedUrisSetRef.current.add(item.uri);
        if (item.cameraKey) uploadedCameraKeysSetRef.current.add(item.cameraKey);
        uploadedMetaMapRef.current.set(item.id, {
          storagePath: result.storagePaths[idx],
        });
      }

      setRecentPhotos(result.restored);
      if (result.restored.length > 0) {
        setStatusMessage(
          `Đang tiếp tục phiên #${session.qr_code_hash} (${result.restored.length} ảnh đã lên QR)`
        );
      }
    } catch {
      if (seq !== restoreSeqRef.current) return;
      const fallbackList = Array.from(localById.values());
      if (fallbackList.length > 0) {
        setRecentPhotos(fallbackList);
      }
    }
  }, []);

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

        for (const id of idsToRemove) uploadedIdsSetRef.current.delete(id);
        for (const uri of urisToDelete) uploadedUrisSetRef.current.delete(uri);
        for (const key of keysToDelete) {
          uploadedCameraKeysSetRef.current.delete(key);
        }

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

  // Pick photos strictly from phone library using react-native-media-picker-kit
  const handlePickFromPhoneGallery = useCallback(async () => {
    try {
      const pickedItems = await pickPhoneGalleryItems();
      if (!pickedItems) return;

      await new Promise<void>((resolve) => setTimeout(resolve, 150));

      dispatchLoadingRef.current?.({
        type: 'SHOW',
        title: 'Đang chuẩn bị ảnh...',
        subtitle: `Đang đưa ${pickedItems.length} ảnh vào hàng đợi đẩy nền`,
      });
      try {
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

  const otgSync = useCameraOtgSync({
    isOtgLiveEnabled,
    otgDirectoryUri,
    usbCameraConnected,
    setUsbCameraStatus,
    recentPhotosRef,
    trackingRefs,
    uploadPhotosBatch,
    setStatusMessage,
    onShowToastRef,
  });

  const wifiSync = useWifiFtpSync({
    activeSessionId,
    activeSessionRef,
    uploadingRef,
    uploadPhotosBatch,
    setStatusMessage,
  });

  wifiSyncBridgeRef.current = {
    offlineQueueRef: wifiSync.offlineQueueRef,
    setOfflineQueue: wifiSync.setOfflineQueue,
    removeFailedWifiPhotoById: wifiSync.removeFailedWifiPhotoById,
    addFailedWifiPhoto: wifiSync.addFailedWifiPhoto,
    addFailedWifiPhotos: wifiSync.addFailedWifiPhotos,
  };

  useTeamSessionRealtime({
    activeSessionId,
    activeSessionRef,
    recentPhotosRef,
    trackingRefs,
    setRecentPhotos,
    setSelectedPhotoIds,
  });

  const handlePickUploadPhotos = useCallback(() => {
    if (usbCameraConnectedRef.current) {
      void otgSync.openCameraPhotoPicker();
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
            onPress: () => void otgSync.handleSyncCameraPhotos(),
          },
        ]
      );
      return;
    }
    void handlePickFromPhoneGallery();
  }, [handlePickFromPhoneGallery, otgDirectoryUri, otgSync]);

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
    setSelectedPhotoIds(recentPhotosRef.current.map((p) => p.id));
  }, []);

  const handleSelectAllUploaded = useCallback(() => {
    setSelectedPhotoIds(
      recentPhotosRef.current
        .filter((p) => isPhotoUploaded(p))
        .map((p) => p.id)
    );
  }, [isPhotoUploaded]);

  const clearSelection = useCallback(() => {
    setSelectedPhotoIds([]);
  }, []);

  const clearSessionPhotos = useCallback(() => {
    restoreSeqRef.current += 1;
    pendingUploadQueueRef.current = [];
    otgSync.resetOtgBaselineOnSessionClear(recentPhotosRef.current);

    setRecentPhotos([]);
    setSelectedPhotoIds([]);
    wifiSync.clearFailedWifiPhotos();
    void clearOfflineQueueForSession(activeSessionRef.current?.id ?? null).then(
      (remaining) => wifiSync.setOfflineQueue(remaining)
    );
    uploadedIdsSetRef.current.clear();
    uploadedUrisSetRef.current.clear();
    uploadedCameraKeysSetRef.current.clear();
    uploadedMetaMapRef.current.clear();
    deleteActivePhotosMetadata();
    setStatusMessage('Chọn ảnh để upload và tạo mã QR');
  }, [activeSessionRef, otgSync, pendingUploadQueueRef, wifiSync]);

  return {
    recentPhotos,
    selectedPhotoIds,
    uploadedPhotoIds,
    longPressedPhotoId,
    setLongPressedPhotoId,
    uploading,
    isDeletingPhotos,
    deletingCount,
    failedWifiCount: wifiSync.failedWifiCount,
    offlineQueueCount: wifiSync.offlineQueueCount,
    statusMessage,
    sessionPhotosCount,
    isCameraPickerVisible: otgSync.isCameraPickerVisible,
    setIsCameraPickerVisible: otgSync.setIsCameraPickerVisible,
    isLoadingCameraPhotos: otgSync.isLoadingCameraPhotos,
    cameraCardPhotos: otgSync.cameraCardPhotos,
    cameraCardTotalCount: otgSync.cameraCardTotalCount,
    cameraCardUnsyncedCount: otgSync.cameraCardUnsyncedCount,
    isSyncingCamera: otgSync.isSyncingCamera,
    uploadPhotosBatch,
    executeDeletePhotos,
    handlePickUploadPhotos,
    handlePickFromPhoneGallery,
    openCameraPhotoPicker: otgSync.openCameraPhotoPicker,
    handleSyncCameraPhotos: otgSync.handleSyncCameraPhotos,
    syncCameraUnsyncedBatch: otgSync.syncCameraUnsyncedBatch,
    handleImportSelectedCameraHandles: otgSync.handleImportSelectedCameraHandles,
    handlePullLatestFromOtgCard: otgSync.handlePullLatestFromOtgCard,
    handleIncomingWifiFtpPhotos: wifiSync.handleIncomingWifiFtpPhotos,
    handleRetryFailedWifiPhotos: wifiSync.handleRetryFailedWifiPhotos,
    handleRetryOfflineQueue: wifiSync.handleRetryOfflineQueue,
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
