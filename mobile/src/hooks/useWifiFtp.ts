import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  DeviceEventEmitter,
  NativeEventEmitter,
  Platform,
} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import {
  DEFAULT_WIFI_FTP_STATUS,
  WIFI_FTP_PHOTO_EVENT,
  WIFI_FTP_STATUS_EVENT,
  clearWifiFtpInbox,
  drainPendingWifiFtpPhotos,
  getWifiFtpStatus,
  isNativeWifiFtpAvailable,
  nativeWifiFtpModule,
  startWifiFtpServer,
  stopWifiFtpServer,
  type ReceivedWifiFtpPhoto,
  type WifiFtpStatus,
} from '../lib/wifiFtp';

const WIFI_FTP_PREF_FILE = 'shotdrop_wifi_ftp_pref.json';

interface UseWifiFtpOptions {
  onPhotoReceived: (photos: ReceivedWifiFtpPhoto[]) => void;
  onStatusMessage?: (msg: string) => void;
}

export function useWifiFtp({
  onPhotoReceived,
  onStatusMessage,
}: UseWifiFtpOptions) {
  const onPhotoReceivedRef = useRef(onPhotoReceived);
  onPhotoReceivedRef.current = onPhotoReceived;
  const onStatusMessageRef = useRef(onStatusMessage);
  onStatusMessageRef.current = onStatusMessage;

  // Start OFF on fresh launch so unconnected empty UI stays clean until user turns Wi-Fi connect mode ON
  const [isWifiFtpEnabled, setIsWifiFtpEnabled] = useState<boolean>(false);
  const isWifiFtpEnabledRef = useRef<boolean>(isWifiFtpEnabled);
  isWifiFtpEnabledRef.current = isWifiFtpEnabled;
  const [prefLoaded, setPrefLoaded] = useState<boolean>(false);
  const [wifiFtpStatus, setWifiFtpStatus] = useState<WifiFtpStatus>(
    DEFAULT_WIFI_FTP_STATUS
  );
  const seenIdsRef = useRef<Set<string>>(new Set());

  const forwardBatch = useCallback((items: ReceivedWifiFtpPhoto[]) => {
    if (items.length === 0) return;
    const fresh: ReceivedWifiFtpPhoto[] = [];
    for (const item of items) {
      if (!item?.id || seenIdsRef.current.has(item.id)) continue;
      seenIdsRef.current.add(item.id);
      fresh.push(item);
    }
    if (seenIdsRef.current.size > 400) {
      const recentSlice = Array.from(seenIdsRef.current).slice(-200);
      seenIdsRef.current = new Set(recentSlice);
    }
    if (fresh.length > 0) {
      onPhotoReceivedRef.current(fresh);
    }
  }, []);

  const drainInbox = useCallback(async () => {
    if (!isNativeWifiFtpAvailable) return;
    const pending = await drainPendingWifiFtpPhotos();
    forwardBatch(pending);
  }, [forwardBatch]);

  // Restore saved ON/OFF preference (defaults to ON so Canon Wi-Fi FTP works immediately)
  useEffect(() => {
    let mounted = true;
    const prefPath = `${FileSystem.documentDirectory ?? ''}${WIFI_FTP_PREF_FILE}`;
    (async () => {
      if (prefPath) {
        try {
          const info = await FileSystem.getInfoAsync(prefPath);
          if (info.exists) {
            const raw = await FileSystem.readAsStringAsync(prefPath);
            const parsed = JSON.parse(raw) as { enabled?: boolean } | null;
            if (mounted && typeof parsed?.enabled === 'boolean') {
              setIsWifiFtpEnabled(parsed.enabled);
            }
          }
        } catch {
          // Ignore corrupt pref
        }
      }
      if (mounted) {
        setPrefLoaded(true);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  // Synchronize native FTP server lifecycle with enabled state & app foreground
  useEffect(() => {
    if (!prefLoaded || !isNativeWifiFtpAvailable) {
      return;
    }

    let cancelled = false;

    const syncServer = async () => {
      if (isWifiFtpEnabled) {
        const status = await startWifiFtpServer();
        if (!cancelled) {
          setWifiFtpStatus(status);
        }
        await drainInbox();
      } else {
        const status = await stopWifiFtpServer();
        if (!cancelled) {
          setWifiFtpStatus(status);
        }
      }
    };

    void syncServer();

    const onPhotoReceived = (payload: ReceivedWifiFtpPhoto) => {
      if (!isWifiFtpEnabled) return;
      // Drain native queue cleanly instead of relying purely on single event delivery
      forwardBatch([payload]);
      void drainInbox();
    };
    const onStatusChanged = (status: WifiFtpStatus) => {
      if (!cancelled && status) {
        setWifiFtpStatus(status);
      }
    };

    const iosEmitter =
      Platform.OS === 'ios' && nativeWifiFtpModule
        ? new NativeEventEmitter(
            nativeWifiFtpModule as unknown as ConstructorParameters<
              typeof NativeEventEmitter
            >[0]
          )
        : null;

    const photoSub = iosEmitter
      ? iosEmitter.addListener(WIFI_FTP_PHOTO_EVENT, (payload) =>
          onPhotoReceived(payload as unknown as ReceivedWifiFtpPhoto)
        )
      : DeviceEventEmitter.addListener(WIFI_FTP_PHOTO_EVENT, onPhotoReceived);

    const statusSub = iosEmitter
      ? iosEmitter.addListener(WIFI_FTP_STATUS_EVENT, (status) =>
          onStatusChanged(status as unknown as WifiFtpStatus)
        )
      : DeviceEventEmitter.addListener(WIFI_FTP_STATUS_EVENT, onStatusChanged);

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void syncServer();
      }
    });

    return () => {
      cancelled = true;
      photoSub.remove();
      statusSub.remove();
      appStateSub.remove();
    };
  }, [drainInbox, forwardBatch, isWifiFtpEnabled, prefLoaded]);

  const toggleWifiFtpEnabled = useCallback(() => {
    const next = !isWifiFtpEnabledRef.current;
    isWifiFtpEnabledRef.current = next;
    setIsWifiFtpEnabled(next);

    const prefPath = `${FileSystem.documentDirectory ?? ''}${WIFI_FTP_PREF_FILE}`;
    if (prefPath) {
      void FileSystem.writeAsStringAsync(
        prefPath,
        JSON.stringify({ enabled: next })
      ).catch(() => undefined);
    }
    onStatusMessageRef.current?.(
      next
        ? 'Đã bật nhận ảnh Wi-Fi Canon (FTP Server port 2121).'
        : 'Đã tắt nhận ảnh Wi-Fi Canon (FTP).'
    );
  }, []);

  const refreshWifiFtpStatus = useCallback(async () => {
    if (!isNativeWifiFtpAvailable) return;
    const status = isWifiFtpEnabled
      ? await startWifiFtpServer()
      : await getWifiFtpStatus();
    setWifiFtpStatus(status);
    if (isWifiFtpEnabled) {
      await drainInbox();
    }
    if (status.primaryIp) {
      onStatusMessageRef.current?.(
        `Địa chỉ FTP máy ảnh: ${status.primaryIp}:${status.port}`
      );
    } else {
      onStatusMessageRef.current?.(
        'Chưa thấy IP Wi-Fi/Hotspot — hãy bật Điểm phát sóng hoặc kết nối Wi-Fi.'
      );
    }
  }, [drainInbox, isWifiFtpEnabled]);

  const clearWifiFtpReceiverInbox = useCallback(() => {
    seenIdsRef.current.clear();
    void clearWifiFtpInbox();
  }, []);

  return {
    wifiFtpStatus,
    isWifiFtpEnabled,
    isNativeWifiFtpAvailable,
    toggleWifiFtpEnabled,
    refreshWifiFtpStatus,
    clearWifiFtpReceiverInbox,
  };
}
