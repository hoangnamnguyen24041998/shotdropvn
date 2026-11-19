import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Updates from 'expo-updates';
import {
  useInAppUpdate,
  type UpdateInfo,
  type UpdateStatus,
} from '@nameisjayant/react-native-in-app-update';

const MIN_AUTO_CHECK_INTERVAL_MS = 3 * 60 * 1000;

function formatStoreUpdateError(err: Error | null): string {
  const raw = err?.message || '';
  const lower = raw.toLowerCase();
  if (
    lower.includes('not owned') ||
    lower.includes('app not owned') ||
    lower.includes('play store') ||
    lower.includes('error_app_not_owned') ||
    lower.includes('error_api_not_available') ||
    lower.includes('-10') ||
    lower.includes('-9') ||
    lower.includes('-3')
  ) {
    return 'Bản cài đặt ngoài Google Play / App Store — cập nhật JS dùng OTA ngay phía trên.';
  }
  return raw || 'Không kiểm tra được bản Store lúc này.';
}

function formatOtaErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();

  if (
    lower.includes('unknownhost') ||
    lower.includes('network') ||
    lower.includes('offline') ||
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('nsurlerrordomain') ||
    lower.includes('failed to connect')
  ) {
    return 'Không kết nối được máy chủ cập nhật. Hãy kiểm tra mạng Internet (tắt tạm Wi-Fi máy ảnh nếu cần).';
  }
  if (lower.includes('not available in development') || lower.includes('devclient')) {
    return 'OTA Update chỉ khả dụng trên bản build Release.';
  }
  if (lower.includes('disabled')) {
    return 'OTA Update đang bị tắt trong cấu hình bản build này.';
  }
  if (lower.includes('404') || lower.includes('missing') || lower.includes('json')) {
    return 'Chưa có gói cập nhật OTA hợp lệ trên máy chủ. Thử lại sau ít phút.';
  }
  const cleaned = raw
    .replace(/^Call to function ['"][^'"]+['"] has been rejected\.?\s*(→|->)?\s*(Caused by:\s*)?/i, '')
    .trim();
  return cleaned || 'Không thể kiểm tra cập nhật lúc này.';
}

export interface OtaUpdateState {
  isOtaSupported: boolean;
  isChecking: boolean;
  isDownloading: boolean;
  isUpdateReady: boolean;
  runtimeVersion: string | null;
  updateId: string | null;
  isEmbeddedLaunch: boolean;
  storeUpdateStatus: UpdateStatus;
  storeUpdateInfo: UpdateInfo | null;
  storeProgress: number;
  checkForOtaUpdate: (manual?: boolean) => Promise<void>;
  applyOtaUpdate: () => Promise<void>;
  checkStoreUpdate: () => Promise<void>;
  completeStoreUpdate: () => Promise<void>;
}

/**
 * Combines expo-updates (instant JS OTA over Vercel) with
 * @nameisjayant/react-native-in-app-update (Google Play / App Store native updates).
 */
export function useOtaUpdates(options?: {
  onShowToast?: (type: 'success' | 'error' | 'info', message: string) => void;
}): OtaUpdateState {
  const onShowToastRef = useRef(options?.onShowToast);
  onShowToastRef.current = options?.onShowToast;

  const isOtaSupported = !__DEV__ && Updates.isEnabled;

  const [isChecking, setIsChecking] = useState<boolean>(false);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [isUpdateReady, setIsUpdateReady] = useState<boolean>(false);
  const lastCheckAtRef = useRef<number>(0);
  const inFlightRef = useRef<boolean>(false);
  const manualStoreCheckRef = useRef<boolean>(false);

  const {
    status: storeUpdateStatus,
    updateInfo: storeUpdateInfo,
    error: storeUpdateError,
    progress: storeProgress,
    checkNow: runStoreUpdateCheck,
    completeUpdate: completeStoreUpdate,
  } = useInAppUpdate({
    mandatory: false,
    type: 'flexible',
    checkOnMount: !__DEV__,
    checkOnResume: false,
    enabled: !__DEV__,
  });

  useEffect(() => {
    if (storeUpdateStatus === 'downloaded') {
      onShowToastRef.current?.(
        'success',
        'Đã tải bản Store mới — chạm "Cài bản Store mới" để cập nhật.'
      );
    }
  }, [storeUpdateStatus]);

  const checkForOtaUpdate = useCallback(
    async (manual = false) => {
      if (!isOtaSupported) {
        if (manual) {
          onShowToastRef.current?.(
            'info',
            __DEV__
              ? 'OTA Update chỉ hoạt động trên bản build Release.'
              : 'OTA Update chưa được bật cho bản build này.'
          );
        }
        return;
      }

      if (inFlightRef.current) return;
      const now = Date.now();
      if (!manual && now - lastCheckAtRef.current < MIN_AUTO_CHECK_INTERVAL_MS) {
        return;
      }

      inFlightRef.current = true;
      lastCheckAtRef.current = now;
      setIsChecking(true);

      try {
        const result = await Updates.checkForUpdateAsync();
        if (!result.isAvailable) {
          if (manual) {
            onShowToastRef.current?.('info', 'Ứng dụng đã ở phiên bản mới nhất.');
          }
          return;
        }

        setIsDownloading(true);
        const fetchRes = await Updates.fetchUpdateAsync();
        if (fetchRes.isNew) {
          setIsUpdateReady(true);
          onShowToastRef.current?.(
            'success',
            'Đã tải bản cập nhật OTA mới — chạm vào thanh phiên bản để khởi động lại.'
          );
        } else if (manual) {
          onShowToastRef.current?.('info', 'Đã đồng bộ bản cập nhật mới nhất.');
        }
      } catch (err) {
        if (manual) {
          onShowToastRef.current?.('error', `Lỗi OTA: ${formatOtaErrorMessage(err)}`);
        }
      } finally {
        setIsChecking(false);
        setIsDownloading(false);
        inFlightRef.current = false;
      }
    },
    [isOtaSupported]
  );

  const applyOtaUpdate = useCallback(async () => {
    if (!isOtaSupported) return;
    try {
      await Updates.reloadAsync();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể khởi động lại app.';
      onShowToastRef.current?.('error', msg);
    }
  }, [isOtaSupported]);

  const checkStoreUpdate = useCallback(async () => {
    if (__DEV__) {
      onShowToastRef.current?.(
        'info',
        'Kiểm tra Google Play / App Store chỉ chạy trên bản build Release.'
      );
      return;
    }
    manualStoreCheckRef.current = true;
    await runStoreUpdateCheck();
  }, [runStoreUpdateCheck]);

  useEffect(() => {
    if (!manualStoreCheckRef.current) return;
    if (storeUpdateStatus === 'checking' || storeUpdateStatus === 'prompting') {
      return;
    }
    manualStoreCheckRef.current = false;
    if (storeUpdateStatus === 'up_to_date') {
      onShowToastRef.current?.('info', 'Bản trên Store đã là mới nhất.');
    } else if (storeUpdateStatus === 'error') {
      onShowToastRef.current?.('info', formatStoreUpdateError(storeUpdateError));
    } else if (storeUpdateStatus === 'unsupported') {
      onShowToastRef.current?.('info', 'Nền tảng này không hỗ trợ cập nhật qua Store.');
    }
  }, [storeUpdateError, storeUpdateStatus]);

  useEffect(() => {
    if (!isOtaSupported) return;
    void checkForOtaUpdate(false);

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void checkForOtaUpdate(false);
      }
    });

    return () => {
      sub.remove();
    };
  }, [checkForOtaUpdate, isOtaSupported]);

  return {
    isOtaSupported,
    isChecking,
    isDownloading,
    isUpdateReady,
    runtimeVersion: Updates.runtimeVersion ?? null,
    updateId: Updates.updateId ?? null,
    isEmbeddedLaunch: Updates.isEmbeddedLaunch,
    storeUpdateStatus,
    storeUpdateInfo,
    storeProgress,
    checkForOtaUpdate,
    applyOtaUpdate,
    checkStoreUpdate,
    completeStoreUpdate,
  };
}
