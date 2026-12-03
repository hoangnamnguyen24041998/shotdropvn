import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Alert, FlatList, Platform } from 'react-native';
import type { ConnectionMode } from '../components/ConnectionGuideModal';
import { APP_BUILD, APP_VERSION } from '../constants/appInfo';
import { useActiveSession } from '../hooks/useActiveSession';
import { useAppLayoutMetrics } from '../hooks/useAppLayoutMetrics';
import { useAppNavigationAndPulse } from '../hooks/useAppNavigationAndPulse';
import { useAuthAndPlan } from '../hooks/useAuthAndPlan';
import { useLoadingOverlay } from '../hooks/useLoadingOverlay';
import { useOtaUpdates } from '../hooks/useOtaUpdates';
import { usePhotoSync } from '../hooks/usePhotoSync';
import { useStatusWidgetSettings } from '../hooks/useStatusWidgetSettings';
import { useThemeSettings } from '../hooks/useThemeSettings';
import { useToast } from '../hooks/useToast';
import { useUsbCamera } from '../hooks/useUsbCamera';
import { useWifiFtp } from '../hooks/useWifiFtp';
import {
  logAnalyticsEvent,
  logAnalyticsScreenView,
  setAnalyticsUser,
} from '../lib/analytics';
import {
  startBackgroundSyncService,
  stopBackgroundSyncService,
} from '../lib/usbOtg';
import type { LocalPhotoItem } from '../types';
import type {
  AppAuthContextValue,
  AppSessionSyncContextValue,
  AppUiContextValue,
  AppUpdatesWidgetContextValue,
} from './appContextTypes';

const AppUiContext = createContext<AppUiContextValue | null>(null);
const AppAuthContext = createContext<AppAuthContextValue | null>(null);
const AppUpdatesWidgetContext = createContext<AppUpdatesWidgetContextValue | null>(
  null
);
const AppSessionSyncContext = createContext<AppSessionSyncContextValue | null>(
  null
);

function useRequiredContext<T>(ctx: React.Context<T | null>, name: string): T {
  const val = useContext(ctx);
  if (!val) {
    throw new Error(`${name} must be used inside <AppProvider>`);
  }
  return val;
}

export const useAppUiContext = () =>
  useRequiredContext(AppUiContext, 'useAppUiContext');
export const useAppAuthContext = () =>
  useRequiredContext(AppAuthContext, 'useAppAuthContext');
export const useAppUpdatesWidgetContext = () =>
  useRequiredContext(AppUpdatesWidgetContext, 'useAppUpdatesWidgetContext');
export const useAppSessionSyncContext = () =>
  useRequiredContext(AppSessionSyncContext, 'useAppSessionSyncContext');

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const theme = useThemeSettings();
  const sessionListRef = useRef<FlatList<LocalPhotoItem>>(null);
  const hasLivePulseRef = useRef<boolean>(false);
  const nav = useAppNavigationAndPulse(hasLivePulseRef.current);
  const toastState = useToast();
  const loadingOverlay = useLoadingOverlay();

  const { showToast } = toastState;
  const { dispatchLoading } = loadingOverlay;
  const { activeTab, activeTabRef, navigateToSettings } = nav;

  const showAuthToastIfNotSettings = useCallback(
    (type: 'success' | 'error' | 'info', message: string) => {
      if (activeTabRef.current === 'settings') return;
      showToast(type, message);
    },
    [activeTabRef, showToast]
  );

  const ota = useOtaUpdates({ onShowToast: showToast });
  const clearLocalSessionsRef = useRef<() => void>(() => {});

  useEffect(() => {
    logAnalyticsScreenView(`tab_${activeTab}`);
  }, [activeTab]);

  useEffect(() => {
    logAnalyticsEvent('app_launched', {
      app_version: APP_VERSION,
      app_build: APP_BUILD,
    });
  }, []);

  const auth = useAuthAndPlan({
    onShowToast: showAuthToastIfNotSettings,
    onSignedOut: () => clearLocalSessionsRef.current(),
    dispatchLoading,
  });

  const [isSelectionMenuExpanded, setIsSelectionMenuExpanded] = useState(false);
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('otg');
  const [isGuideVisible, setIsGuideVisible] = useState(false);
  const [isSessionSwitcherVisible, setIsSessionSwitcherVisible] =
    useState(false);
  const [isJoinModalVisible, setIsJoinModalVisible] = useState(false);
  const [isScheduleModalVisible, setIsScheduleModalVisible] = useState(false);
  const [isBrandingModalVisible, setIsBrandingModalVisible] = useState(false);

  const usb = useUsbCamera({
    enabled: Boolean(auth.user),
    onStatusMessage: useCallback((msg: string) => showToast('info', msg), [showToast]),
  });

  const isOtgConnected =
    usb.usbCameraStatus.connected || Boolean(usb.otgDirectoryUri);
  const hasUsbHardwareActivity =
    usb.usbCameraStatus.connected ||
    Boolean(usb.usbCameraStatus.usbAttached) ||
    Boolean(usb.otgDirectoryUri) ||
    (usb.usbCameraStatus.status !== 'NO_USB_DEVICE' &&
      usb.usbCameraStatus.status !== 'UNSUPPORTED_PLATFORM');
  const prevUsbActivityRef = useRef(false);

  useEffect(() => {
    if (hasUsbHardwareActivity && !prevUsbActivityRef.current) {
      setConnectionMode('otg');
    }
    prevUsbActivityRef.current = hasUsbHardwareActivity;
  }, [hasUsbHardwareActivity]);

  const clearSessionPhotosRef = useRef<() => void>(() => {});
  const clearWifiInboxRef = useRef<() => void>(() => {});
  const restoreSessionPhotosRef = useRef<
    (session: NonNullable<ReturnType<typeof useActiveSession>['activeSession']>) => Promise<void>
  >(async () => {});

  const sessionState = useActiveSession({
    ownerId: auth.user?.id ?? null,
    entitlements: auth.entitlements,
    onShowToast: showToast,
    onSessionEnded: useCallback(() => {
      clearSessionPhotosRef.current();
      clearWifiInboxRef.current();
    }, []),
    onSessionRestored: useCallback((restoredSession) => {
      void restoreSessionPhotosRef.current(restoredSession);
    }, []),
    dispatchLoading,
  });
  clearLocalSessionsRef.current = sessionState.clearLocalSessions;

  useEffect(() => {
    setAnalyticsUser(auth.user?.id ?? null, auth.entitlements.plan);
  }, [auth.entitlements.plan, auth.user?.id]);

  const openProUpgrade = useCallback(
    () => navigateToSettings('pro_upgrade'),
    [navigateToSettings]
  );

  const photoSync = usePhotoSync({
    activeSessionId: sessionState.activeSession?.id ?? null,
    activeSessionRef: sessionState.activeSessionRef,
    webOriginRef: sessionState.webOriginRef,
    ensureActiveSession: sessionState.ensureActiveSession,
    onShowToast: showToast,
    isOtgLiveEnabled: usb.isOtgLiveEnabled && Boolean(auth.user),
    otgDirectoryUri: usb.otgDirectoryUri,
    usbCameraConnected: usb.usbCameraStatus.connected && Boolean(auth.user),
    setUsbCameraStatus: usb.setUsbCameraStatus,
    maxPhotosPerSession: auth.entitlements.maxPhotosPerSession,
    onOpenProUpgrade: openProUpgrade,
    dispatchLoading,
  });

  const wifi = useWifiFtp({
    onPhotoReceived: useCallback(
      (incoming) => {
        if (!auth.user) return;
        photoSync.handleIncomingWifiFtpPhotos(incoming);
      },
      [auth.user, photoSync]
    ),
    onStatusMessage: useCallback((msg: string) => showToast('info', msg), [showToast]),
  });

  const widget = useStatusWidgetSettings({
    activeSession: sessionState.activeSession,
    currentUserId: auth.user?.id ?? null,
    webOrigin: sessionState.webOrigin,
    photoCount: Math.max(
      photoSync.sessionPhotosCount,
      photoSync.uploadedPhotoIds.length
    ),
    teamMemberCount: sessionState.teamMemberCount,
    onShowToast: showToast,
  });

  useEffect(() => {
    clearSessionPhotosRef.current = photoSync.clearSessionPhotos;
  }, [photoSync.clearSessionPhotos]);

  useEffect(() => {
    clearWifiInboxRef.current = wifi.clearWifiFtpReceiverInbox;
  }, [wifi.clearWifiFtpReceiverInbox]);

  useEffect(() => {
    restoreSessionPhotosRef.current = photoSync.restoreSessionPhotos;
  }, [photoSync.restoreSessionPhotos]);

  useEffect(() => {
    if (photoSync.selectedPhotoIds.length === 0) {
      setIsSelectionMenuExpanded(false);
    }
  }, [photoSync.selectedPhotoIds.length]);

  const isProAccount = Boolean(auth.user) && auth.entitlements.plan === 'pro';
  const isActionBusy =
    photoSync.uploading ||
    photoSync.isDeletingPhotos ||
    photoSync.isSyncingCamera ||
    sessionState.endingSession ||
    sessionState.leavingSession ||
    sessionState.joiningSession ||
    auth.signingOut;

  hasLivePulseRef.current =
    Boolean(sessionState.activeSession) ||
    isOtgConnected ||
    (wifi.isWifiFtpEnabled && wifi.wifiFtpStatus.running);

  const layout = useAppLayoutMetrics({
    themeVersion: theme.themeVersion,
    hasSelectedPhotos: photoSync.selectedPhotoIds.length > 0,
    activeSession: sessionState.activeSession,
    sessionPhotosCount: photoSync.sessionPhotosCount,
    uploadedCount: photoSync.uploadedPhotoIds.length,
    isOtgConnected,
    isWifiFtpRunning: wifi.isWifiFtpEnabled && wifi.wifiFtpStatus.running,
    isOtaUpdateReady: ota.isUpdateReady,
    storeUpdateStatus: ota.storeUpdateStatus,
  });

  // Android background sync notification
  const isBackgroundSyncNeeded =
    Platform.OS === 'android' &&
    Boolean(auth.user) &&
    (isOtgConnected ||
      (wifi.isWifiFtpEnabled && wifi.wifiFtpStatus.running) ||
      photoSync.offlineQueueCount > 0);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    if (isBackgroundSyncNeeded) {
      const modeLabel = isOtgConnected
        ? 'USB OTG'
        : wifi.isWifiFtpEnabled && wifi.wifiFtpStatus.running
          ? 'Wi-Fi FTP'
          : 'Hàng đợi ảnh';
      const title = sessionState.activeSession
        ? `ShotDropVN • Đang đồng bộ #${sessionState.activeSession.qr_code_hash}`
        : `ShotDropVN • Đang kết nối ${modeLabel}`;
      const subtitle =
        photoSync.offlineQueueCount > 0
          ? `Còn ${photoSync.offlineQueueCount} ảnh chờ mạng — tự đẩy bù khi có sóng`
          : `Giữ ${modeLabel} ổn định khi khóa màn hình`;
      void startBackgroundSyncService(title, subtitle);
    } else {
      void stopBackgroundSyncService();
    }
  }, [
    isBackgroundSyncNeeded,
    isOtgConnected,
    photoSync.offlineQueueCount,
    sessionState.activeSession,
    wifi.isWifiFtpEnabled,
    wifi.wifiFtpStatus.running,
  ]);

  const requireAuth = useCallback(
    (message: string): boolean => {
      if (auth.user) return true;
      Alert.alert('Yêu cầu đăng nhập', message, [
        { text: 'Để sau', style: 'cancel' },
        {
          text: 'Đăng nhập ngay',
          onPress: () => navigateToSettings('auth'),
        },
      ]);
      return false;
    },
    [auth.user, navigateToSettings]
  );

  const uiValue = useMemo<AppUiContextValue>(
    () => ({
      ...theme,
      ...toastState,
      ...loadingOverlay,
      ...nav,
      ...layout,
      sessionListRef,
      isSelectionMenuExpanded,
      setIsSelectionMenuExpanded,
      isGuideVisible,
      setIsGuideVisible,
      isSessionSwitcherVisible,
      setIsSessionSwitcherVisible,
      isJoinModalVisible,
      setIsJoinModalVisible,
      isScheduleModalVisible,
      setIsScheduleModalVisible,
      isBrandingModalVisible,
      setIsBrandingModalVisible,
      isActionBusy,
      requireAuth,
    }),
    [
      isActionBusy,
      isBrandingModalVisible,
      isGuideVisible,
      isJoinModalVisible,
      isScheduleModalVisible,
      isSelectionMenuExpanded,
      isSessionSwitcherVisible,
      layout,
      loadingOverlay,
      nav,
      requireAuth,
      theme,
      toastState,
    ]
  );

  const authValue = useMemo<AppAuthContextValue>(
    () => ({ ...auth, isProAccount }),
    [auth, isProAccount]
  );

  const updatesWidgetValue = useMemo<AppUpdatesWidgetContextValue>(
    () => ({ ...ota, ...widget }),
    [ota, widget]
  );

  const sessionSyncValue = useMemo<AppSessionSyncContextValue>(
    () => ({
      ...sessionState,
      ...usb,
      ...photoSync,
      ...wifi,
      connectionMode,
      setConnectionMode,
      isOtgConnected,
    }),
    [connectionMode, isOtgConnected, photoSync, sessionState, usb, wifi]
  );

  return (
    <AppUiContext.Provider value={uiValue}>
      <AppAuthContext.Provider value={authValue}>
        <AppUpdatesWidgetContext.Provider value={updatesWidgetValue}>
          <AppSessionSyncContext.Provider value={sessionSyncValue}>
            {children}
          </AppSessionSyncContext.Provider>
        </AppUpdatesWidgetContext.Provider>
      </AppAuthContext.Provider>
    </AppUiContext.Provider>
  );
};
