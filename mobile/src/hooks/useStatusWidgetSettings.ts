import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import {
  getLiveSessionWidgetCapabilities,
  requestPinHomeWidget,
  requestStatusNotificationPermission,
  syncLiveSessionWidget,
  type LiveSessionWidgetCapabilities,
  type LiveSessionWidgetPayload,
} from '../lib/liveSessionWidget';
import type { ActiveSession } from '../types';

const PREF_FILENAME = 'shotdrop_status_widget_pref.json';

export interface StatusWidgetPreferences {
  statusMenuEnabled: boolean;
  widgetEnabled: boolean;
}

const DEFAULT_PREFS: StatusWidgetPreferences = {
  statusMenuEnabled: true,
  widgetEnabled: true,
};

interface UseStatusWidgetSettingsParams {
  activeSession: ActiveSession | null;
  currentUserId: string | null;
  webOrigin: string;
  photoCount: number;
  teamMemberCount: number;
  onShowToast?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function useStatusWidgetSettings({
  activeSession,
  currentUserId,
  webOrigin,
  photoCount,
  teamMemberCount,
  onShowToast,
}: UseStatusWidgetSettingsParams) {
  const [prefs, setPrefs] = useState<StatusWidgetPreferences>(DEFAULT_PREFS);
  const [loaded, setLoaded] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [capabilities, setCapabilities] =
    useState<LiveSessionWidgetCapabilities>({
      platform:
        Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web',
      nativeAvailable: false,
      notificationsGranted: Platform.OS === 'ios',
      supportsLiveActivity: Platform.OS === 'ios',
      liveActivityEnabled: false,
      canPinWidget: false,
    });

  const prefPath = FileSystem.documentDirectory
    ? `${FileSystem.documentDirectory}${PREF_FILENAME}`
    : '';

  const persistPrefs = useCallback(
    (next: StatusWidgetPreferences) => {
      setPrefs(next);
      if (prefPath) {
        void FileSystem.writeAsStringAsync(prefPath, JSON.stringify(next)).catch(
          () => undefined
        );
      }
    },
    [prefPath]
  );

  const refreshCapabilities = useCallback(async () => {
    const cap = await getLiveSessionWidgetCapabilities();
    setCapabilities(cap);
    return cap;
  }, []);

  useEffect(() => {
    let alive = true;
    async function hydrate() {
      if (prefPath) {
        try {
          const info = await FileSystem.getInfoAsync(prefPath);
          if (info.exists && alive) {
            const raw = await FileSystem.readAsStringAsync(prefPath);
            const parsed = JSON.parse(raw) as Partial<StatusWidgetPreferences>;
            setPrefs({
              statusMenuEnabled:
                typeof parsed.statusMenuEnabled === 'boolean'
                  ? parsed.statusMenuEnabled
                  : DEFAULT_PREFS.statusMenuEnabled,
              widgetEnabled:
                typeof parsed.widgetEnabled === 'boolean'
                  ? parsed.widgetEnabled
                  : DEFAULT_PREFS.widgetEnabled,
            });
          }
        } catch {
          // Keep default preferences
        }
      }
      if (alive) {
        setLoaded(true);
        void refreshCapabilities();
      }
    }
    void hydrate();

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshCapabilities();
      }
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [prefPath, refreshCapabilities]);

  const payload = useMemo<LiveSessionWidgetPayload>(() => {
    if (!activeSession) {
      return {
        hasSession: false,
        sessionId: '',
        eventName: '',
        qrHash: '',
        sessionCode: '',
        qrUrl: '',
        photoCount: 0,
        teamCount: 1,
        isCollaborator: false,
        statusMenuEnabled: prefs.statusMenuEnabled,
        widgetEnabled: prefs.widgetEnabled,
        updatedAt: Date.now(),
      };
    }

    const cleanOrigin = (webOrigin || '').replace(/\/+$/, '');
    const qrHash = activeSession.qr_code_hash || '';
    const sessionCode = (
      activeSession.pairing_code || activeSession.qr_code_hash || ''
    ).toUpperCase();
    const isCollaborator = Boolean(
      activeSession.joined_via_code ||
        (activeSession.owner_id &&
          currentUserId &&
          activeSession.owner_id !== currentUserId)
    );

    return {
      hasSession: true,
      sessionId: activeSession.id,
      eventName: activeSession.event_name || `Phiên #${qrHash}`,
      qrHash,
      sessionCode,
      qrUrl: qrHash ? `${cleanOrigin}/s/${qrHash}` : cleanOrigin,
      photoCount: Math.max(0, photoCount),
      teamCount: Math.max(1, teamMemberCount),
      isCollaborator,
      statusMenuEnabled: prefs.statusMenuEnabled,
      widgetEnabled: prefs.widgetEnabled,
      updatedAt: Date.now(),
    };
  }, [
    activeSession,
    currentUserId,
    photoCount,
    prefs.statusMenuEnabled,
    prefs.widgetEnabled,
    teamMemberCount,
    webOrigin,
  ]);

  const lastSignatureRef = useRef<string>('');

  useEffect(() => {
    if (!loaded) return;
    const signature = JSON.stringify({
      ...payload,
      updatedAt: 0,
    });
    if (signature === lastSignatureRef.current) return;
    lastSignatureRef.current = signature;
    void syncLiveSessionWidget(payload);
  }, [loaded, payload]);

  const setStatusMenuEnabled = useCallback(
    async (enabled: boolean) => {
      if (enabled && Platform.OS === 'android') {
        const granted = await requestStatusNotificationPermission();
        await refreshCapabilities();
        if (!granted) {
          onShowToast?.(
            'info',
            'Vui lòng cấp quyền Thông báo cho ShotDropVN để hiện phiên trên thanh trạng thái.'
          );
        }
      }
      persistPrefs({ ...prefs, statusMenuEnabled: enabled });
    },
    [onShowToast, persistPrefs, prefs, refreshCapabilities]
  );

  const setWidgetEnabled = useCallback(
    (enabled: boolean) => {
      persistPrefs({ ...prefs, widgetEnabled: enabled });
    },
    [persistPrefs, prefs]
  );

  const syncNow = useCallback(async () => {
    setSyncing(true);
    try {
      const ok = await syncLiveSessionWidget({
        ...payload,
        updatedAt: Date.now(),
      });
      await refreshCapabilities();
      onShowToast?.(
        ok ? 'success' : 'info',
        ok
          ? 'Đã đồng bộ trạng thái phiên ra Widget & Status Menu.'
          : 'Đã cập nhật dữ liệu phiên hiện tại.'
      );
    } finally {
      setSyncing(false);
    }
  }, [onShowToast, payload, refreshCapabilities]);

  const requestNotificationAccess = useCallback(async () => {
    const granted = await requestStatusNotificationPermission();
    await refreshCapabilities();
    onShowToast?.(
      granted ? 'success' : 'info',
      granted
        ? 'Đã bật quyền thông báo thanh trạng thái.'
        : 'Hãy mở Cài đặt hệ thống để cho phép thông báo từ ShotDropVN.'
    );
    return granted;
  }, [onShowToast, refreshCapabilities]);

  const pinHomeWidget = useCallback(async () => {
    const ok = await requestPinHomeWidget();
    if (ok) {
      onShowToast?.(
        'success',
        'Đã gửi yêu cầu ghim Widget ShotDropVN ra màn hình chính.'
      );
    } else {
      onShowToast?.(
        'info',
        Platform.OS === 'ios'
          ? 'Chạm giữ màn hình chính → bấm dấu + → tìm ShotDropVN.'
          : 'Chạm giữ màn hình chính → Widget → chọn ShotDropVN Phiên QR.'
      );
    }
    return ok;
  }, [onShowToast]);

  return {
    prefs,
    capabilities,
    payload,
    syncing,
    setStatusMenuEnabled,
    setWidgetEnabled,
    syncNow,
    refreshCapabilities,
    requestNotificationAccess,
    pinHomeWidget,
  };
}
