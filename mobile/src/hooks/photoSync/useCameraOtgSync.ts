import { useCallback, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { Alert } from 'react-native';
import type { LocalPhotoItem } from '../../types';
import {
  getCameraPhotosSummary,
  importCameraHandles,
  type CameraCardPhotoItem,
  type UsbCameraStatus,
} from '../../lib/usbOtg';
import {
  isCardPhotoMatchInSession,
  isItemTrackedUploaded,
  mapImportedOtgPhoto,
  mapSafFilesToLocalPhotoItems,
  readOtgJpegFiles,
  type UploadedTrackingRefs,
} from './photoSyncUtils';
import { useOtgPolling } from './useOtgPolling';

interface UseCameraOtgSyncOptions {
  isOtgLiveEnabled: boolean;
  otgDirectoryUri: string | null;
  usbCameraConnected: boolean;
  setUsbCameraStatus: Dispatch<SetStateAction<UsbCameraStatus>>;
  recentPhotosRef: MutableRefObject<LocalPhotoItem[]>;
  trackingRefs: Pick<
    UploadedTrackingRefs,
    'uploadedIdsSetRef' | 'uploadedUrisSetRef' | 'uploadedCameraKeysSetRef'
  >;
  uploadPhotosBatch: (
    itemsToUpload: LocalPhotoItem[],
    options?: { forceNewSession?: boolean }
  ) => Promise<void>;
  setStatusMessage: Dispatch<SetStateAction<string>>;
  onShowToastRef: MutableRefObject<
    (type: 'success' | 'error' | 'info', message: string) => void
  >;
}

export function useCameraOtgSync({
  isOtgLiveEnabled,
  otgDirectoryUri,
  usbCameraConnected,
  setUsbCameraStatus,
  recentPhotosRef,
  trackingRefs,
  uploadPhotosBatch,
  setStatusMessage,
  onShowToastRef,
}: UseCameraOtgSyncOptions) {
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

  const knownSafFilesSetRef = useRef<Set<string>>(new Set());
  const usbCameraConnectedRef = useRef<boolean>(usbCameraConnected);
  usbCameraConnectedRef.current = usbCameraConnected;
  const isSyncingCameraRef = useRef<boolean>(false);

  const {
    isItemInBaseline,
    awaitBaselineRefresh,
    handlePullLatestFromOtgCard,
    resetOtgBaselineOnSessionClear,
  } = useOtgPolling({
    isOtgLiveEnabled,
    otgDirectoryUri,
    usbCameraConnected,
    setUsbCameraStatus,
    uploadPhotosBatch,
    setStatusMessage,
    knownSafFilesSetRef,
    uploadedCameraKeysSetRef: trackingRefs.uploadedCameraKeysSetRef,
  });

  const isCardPhotoUploaded = useCallback(
    (cardItem: CameraCardPhotoItem): boolean =>
      isCardPhotoMatchInSession(
        cardItem,
        recentPhotosRef.current,
        trackingRefs.uploadedCameraKeysSetRef.current
      ),
    [recentPhotosRef, trackingRefs.uploadedCameraKeysSetRef]
  );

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
  }, [isCardPhotoUploaded, onShowToastRef]);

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
          .filter((p) => !isItemTrackedUploaded(p, trackingRefs));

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
    [onShowToastRef, setStatusMessage, trackingRefs, uploadPhotosBatch]
  );

  const syncCameraUnsyncedBatch = useCallback(
    async (limit = 0, onlySinceBaseline = false) => {
      if (isSyncingCameraRef.current) return;
      isSyncingCameraRef.current = true;
      setIsSyncingCamera(true);
      try {
        if (usbCameraConnectedRef.current) {
          await awaitBaselineRefresh();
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
              !trackingRefs.uploadedUrisSetRef.current.has(f) &&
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
          const safItems = mapSafFilesToLocalPhotoItems(
            toPull,
            'otg-saf-sync',
            knownSafFilesSetRef.current
          );
          setIsCameraPickerVisible(false);
          await uploadPhotosBatch(safItems);
        }
      } finally {
        isSyncingCameraRef.current = false;
        setIsSyncingCamera(false);
      }
    },
    [
      awaitBaselineRefresh,
      importAndUploadCardTargets,
      isCardPhotoUploaded,
      isItemInBaseline,
      onShowToastRef,
      otgDirectoryUri,
      setStatusMessage,
      trackingRefs.uploadedUrisSetRef,
      uploadPhotosBatch,
    ]
  );

  const handleSyncCameraPhotos = useCallback(async () => {
    if (isSyncingCameraRef.current) return;

    if (usbCameraConnectedRef.current) {
      isSyncingCameraRef.current = true;
      setIsSyncingCamera(true);
      try {
        await awaitBaselineRefresh();
        setStatusMessage('Đang đối chiếu ảnh mới trên thẻ nhớ máy ảnh...');
        const summary = await getCameraPhotosSummary(0);

        if (summary.error) {
          onShowToastRef.current('error', summary.error);
          return;
        }
        if (summary.totalCount === 0) {
          onShowToastRef.current(
            'info',
            'Chưa có ảnh JPEG nào trên thẻ nhớ máy ảnh.'
          );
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
    awaitBaselineRefresh,
    importAndUploadCardTargets,
    isCardPhotoUploaded,
    isItemInBaseline,
    onShowToastRef,
    openCameraPhotoPicker,
    otgDirectoryUri,
    setStatusMessage,
    syncCameraUnsyncedBatch,
  ]);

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
          onShowToastRef.current(
            'error',
            'Không chép được ảnh đã chọn từ máy ảnh.'
          );
        }
      } finally {
        isSyncingCameraRef.current = false;
        setIsSyncingCamera(false);
      }
    },
    [onShowToastRef, setStatusMessage, uploadPhotosBatch]
  );

  return {
    isCameraPickerVisible,
    setIsCameraPickerVisible,
    isLoadingCameraPhotos,
    cameraCardPhotos,
    cameraCardTotalCount,
    cameraCardUnsyncedCount,
    isSyncingCamera,
    openCameraPhotoPicker,
    handleSyncCameraPhotos,
    syncCameraUnsyncedBatch,
    handleImportSelectedCameraHandles,
    handlePullLatestFromOtgCard,
    resetOtgBaselineOnSessionClear,
  };
}
