import { useCallback, useEffect, useRef } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { Alert } from 'react-native';
import type { LocalPhotoItem } from '../../types';
import {
  getCameraPhotosSummary,
  isNativeUsbOtgAvailable,
  syncUsbCamera,
  type CameraCardPhotoItem,
  type UsbCameraStatus,
} from '../../lib/usbOtg';
import { isSameUsbCameraStatus } from '../useUsbCamera';
import {
  collectOtgIdentityTokens,
  mapImportedOtgPhoto,
  mapSafFilesToLocalPhotoItems,
  readOtgJpegFiles,
} from './photoSyncUtils';

interface UseOtgPollingOptions {
  isOtgLiveEnabled: boolean;
  otgDirectoryUri: string | null;
  usbCameraConnected: boolean;
  setUsbCameraStatus: Dispatch<SetStateAction<UsbCameraStatus>>;
  uploadPhotosBatch: (
    itemsToUpload: LocalPhotoItem[],
    options?: { forceNewSession?: boolean }
  ) => Promise<void>;
  setStatusMessage: Dispatch<SetStateAction<string>>;
  knownSafFilesSetRef: MutableRefObject<Set<string>>;
  uploadedCameraKeysSetRef: MutableRefObject<Set<string>>;
}

export function useOtgPolling({
  isOtgLiveEnabled,
  otgDirectoryUri,
  usbCameraConnected,
  setUsbCameraStatus,
  uploadPhotosBatch,
  setStatusMessage,
  knownSafFilesSetRef,
  uploadedCameraKeysSetRef,
}: UseOtgPollingOptions) {
  const seededOtgDirectoryRef = useRef<string | null>(null);
  const isOtgPollingRef = useRef<boolean>(false);
  const otgDirectoryUriRef = useRef<string | null>(otgDirectoryUri);
  otgDirectoryUriRef.current = otgDirectoryUri;
  const sessionBaselineTokensRef = useRef<Set<string>>(new Set());
  const baselineCapturedRef = useRef<boolean>(false);
  const baselineRefreshPromiseRef = useRef<Promise<boolean> | null>(null);
  const usbCameraConnectedRef = useRef<boolean>(usbCameraConnected);
  usbCameraConnectedRef.current = usbCameraConnected;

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

  const awaitBaselineRefresh = useCallback(async () => {
    if (baselineRefreshPromiseRef.current) {
      await baselineRefreshPromiseRef.current;
    }
  }, []);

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
    [setStatusMessage, setUsbCameraStatus, uploadPhotosBatch]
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

            if (seededOtgDirectoryRef.current !== otgDirectoryUri) {
              seededOtgDirectoryRef.current = otgDirectoryUri;
              knownSafFilesSetRef.current = new Set(jpegFiles);
              return;
            }

            const newSafFiles = jpegFiles.filter(
              (f) => !knownSafFilesSetRef.current.has(f)
            );

            if (newSafFiles.length > 0) {
              const safItems = mapSafFilesToLocalPhotoItems(
                newSafFiles,
                'otg-saf',
                knownSafFilesSetRef.current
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
    knownSafFilesSetRef,
    otgDirectoryUri,
    setUsbCameraStatus,
    uploadPhotosBatch,
  ]);

  const resetOtgBaselineOnSessionClear = useCallback(
    (currentRecentPhotos: LocalPhotoItem[]) => {
      addCardItemsToBaseline(
        currentRecentPhotos.map((p) => ({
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
    },
    [
      addCardItemsToBaseline,
      knownSafFilesSetRef,
      refreshOtgBaselineFromCard,
      uploadedCameraKeysSetRef,
    ]
  );

  return {
    isItemInBaseline,
    awaitBaselineRefresh,
    handlePullLatestFromOtgCard,
    resetOtgBaselineOnSessionClear,
  };
}
