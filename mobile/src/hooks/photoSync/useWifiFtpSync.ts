import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { AppState } from 'react-native';
import type { ActiveSession, LocalPhotoItem } from '../../types';
import {
  loadOfflineQueue,
  toLocalPhotoItem,
  type OfflineQueuedPhoto,
} from '../../lib/offlineUploadQueue';
import type { ReceivedWifiFtpPhoto } from '../../lib/wifiFtp';

interface UseWifiFtpSyncOptions {
  activeSessionId: string | null;
  activeSessionRef: MutableRefObject<ActiveSession | null>;
  uploadingRef: MutableRefObject<boolean>;
  uploadPhotosBatch: (
    itemsToUpload: LocalPhotoItem[],
    options?: { forceNewSession?: boolean }
  ) => Promise<void>;
  setStatusMessage: Dispatch<SetStateAction<string>>;
}

export function useWifiFtpSync({
  activeSessionId,
  activeSessionRef,
  uploadingRef,
  uploadPhotosBatch,
  setStatusMessage,
}: UseWifiFtpSyncOptions) {
  const [failedWifiPhotos, setFailedWifiPhotos] = useState<LocalPhotoItem[]>(
    []
  );
  const failedWifiPhotosRef = useRef<LocalPhotoItem[]>([]);
  failedWifiPhotosRef.current = failedWifiPhotos;

  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedPhoto[]>([]);
  const offlineQueueRef = useRef<OfflineQueuedPhoto[]>([]);
  offlineQueueRef.current = offlineQueue;

  const removeFailedWifiPhotoById = useCallback((id: string) => {
    setFailedWifiPhotos((prev) =>
      prev.some((p) => p.id === id) ? prev.filter((p) => p.id !== id) : prev
    );
  }, []);

  const addFailedWifiPhoto = useCallback((item: LocalPhotoItem) => {
    setFailedWifiPhotos((prev) =>
      prev.some((p) => p.id === item.id) ? prev : [...prev, item]
    );
  }, []);

  const addFailedWifiPhotos = useCallback((items: LocalPhotoItem[]) => {
    if (items.length === 0) return;
    setFailedWifiPhotos((prev) => {
      const merged = [...prev];
      for (const item of items) {
        if (!merged.some((m) => m.id === item.id)) {
          merged.push(item);
        }
      }
      return merged;
    });
  }, []);

  const clearFailedWifiPhotos = useCallback(() => {
    setFailedWifiPhotos([]);
  }, []);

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
    [setStatusMessage, uploadPhotosBatch]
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
    [activeSessionRef, uploadingRef, uploadPhotosBatch]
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
    failedWifiCount: failedWifiPhotos.length,
    offlineQueueCount: activeOfflineCount,
    offlineQueueRef,
    setOfflineQueue,
    removeFailedWifiPhotoById,
    addFailedWifiPhoto,
    addFailedWifiPhotos,
    clearFailedWifiPhotos,
    handleIncomingWifiFtpPhotos,
    handleRetryFailedWifiPhotos,
    handleRetryOfflineQueue,
  };
}
