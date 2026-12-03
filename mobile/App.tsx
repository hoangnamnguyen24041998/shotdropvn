import './src/lib/suppressWarnings';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Platform,
  Pressable,
  Text,
  View,
} from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { SmartBottomBar } from 'react-native-smart-bottom-bars';

// Modular Custom Hooks
import { useThemeSettings } from './src/hooks/useThemeSettings';
import { useToast } from './src/hooks/useToast';
import { useLoadingOverlay } from './src/hooks/useLoadingOverlay';
import { useAppNavigationAndPulse } from './src/hooks/useAppNavigationAndPulse';
import type { AppTabRoute } from './src/navigation/routes';
import { useAppLayoutMetrics } from './src/hooks/useAppLayoutMetrics';
import { useOtaUpdates } from './src/hooks/useOtaUpdates';
import { useAuthAndPlan } from './src/hooks/useAuthAndPlan';
import { useActiveSession } from './src/hooks/useActiveSession';
import { useUsbCamera } from './src/hooks/useUsbCamera';
import { usePhotoSync } from './src/hooks/usePhotoSync';
import { useWifiFtp } from './src/hooks/useWifiFtp';
import { useStatusWidgetSettings } from './src/hooks/useStatusWidgetSettings';
import {
  startBackgroundSyncService,
  stopBackgroundSyncService,
} from './src/lib/usbOtg';
import {
  logAnalyticsEvent,
  logAnalyticsScreenView,
  setAnalyticsUser,
} from './src/lib/analytics';

// Modular UI Components
import { AppHeader } from './src/components/AppHeader';
import { QrStudioDeck } from './src/components/QrStudioDeck';
import { ConnectCameraScreen } from './src/components/ConnectCameraScreen';
import { SettingsTabScreen } from './src/components/SettingsTabScreen';
import type { ConnectionMode } from './src/components/ConnectionGuideModal';
import { PhotoGridHeader } from './src/components/PhotoGridHeader';
import { PhotoTile } from './src/components/PhotoTile';
import { EmptyPhotoView } from './src/components/EmptyPhotoView';
import { SelectionFloatingBar } from './src/components/SelectionFloatingBar';
import { AppModalsHost } from './src/components/AppModalsHost';

// Styles & Tokens
import { styles } from './src/styles/appStyles';
import { colors } from './src/theme/tokens';
import type { LocalPhotoItem } from './src/types';

export const APP_VERSION = '1.6.2';
export const APP_BUILD = 40;

const photoKeyExtractor = (item: LocalPhotoItem) => item.id;

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { errorMessage: string | null }
> {
  state = { errorMessage: null as string | null };

  static getDerivedStateFromError(error: unknown) {
    return {
      errorMessage:
        error instanceof Error ? error.message : 'Đã xảy ra lỗi không mong muốn.',
    };
  }

  componentDidCatch(error: unknown) {
    console.warn('[ShotDropVN] Caught UI error:', error);
  }

  render() {
    if (this.state.errorMessage) {
      return (
        <View
          style={{
            flex: 1,
            backgroundColor: '#F7F7F5',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            gap: 12,
          }}
        >
          <Text style={{ fontSize: 17, fontWeight: '700', color: '#111110' }}>
            Ứng dụng gặp sự cố tạm thời
          </Text>
          <Text
            style={{
              fontSize: 13,
              color: '#57534E',
              textAlign: 'center',
              lineHeight: 19,
            }}
          >
            {this.state.errorMessage}
          </Text>
          <Pressable
            onPress={() => this.setState({ errorMessage: null })}
            style={{
              marginTop: 8,
              paddingHorizontal: 20,
              paddingVertical: 11,
              borderRadius: 999,
              backgroundColor: '#111110',
            }}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14 }}>
              Thử lại
            </Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppRoot />
    </AppErrorBoundary>
  );
}

function AppRoot() {
  useEffect(() => {
    const globalWithErrorUtils = globalThis as unknown as {
      ErrorUtils?: {
        getGlobalHandler?: () => ((err: unknown, isFatal?: boolean) => void) | undefined;
        setGlobalHandler?: (fn: (err: unknown, isFatal?: boolean) => void) => void;
      };
    };
    const errorUtils = globalWithErrorUtils.ErrorUtils;
    if (!errorUtils?.setGlobalHandler) return;
    const prev = errorUtils.getGlobalHandler?.();
    errorUtils.setGlobalHandler((err, isFatal) => {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[ShotDropVN] Global JS error:', msg, { isFatal });
      if (isFatal) {
        Alert.alert('Lỗi xử lý', msg || 'Đã xảy ra lỗi ngoài ý muốn.');
        return;
      }
      prev?.(err, isFatal);
    });
    return () => {
      if (prev) errorUtils.setGlobalHandler?.(prev);
    };
  }, []);
  const {
    themePref,
    themeVersion,
    isDarkTheme,
    setThemeMode,
    setThemeAccent,
    resetTheme,
  } = useThemeSettings();
  const sessionListRef = useRef<FlatList<LocalPhotoItem>>(null);
  const hasLivePulseRef = useRef<boolean>(false);
  const {
    activeTab,
    setActiveTab,
    activeTabRef,
    settingsSubHeader,
    setSettingsSubHeader,
    settingsInitialScreen,
    settingsScreenNonce,
    navigateToSettings,
    pulseAnim,
  } = useAppNavigationAndPulse(hasLivePulseRef.current);

  const { toast, showToast } = useToast();
  const { loadingState, dispatchLoading } = useLoadingOverlay();
  const showAuthToastIfNotSettings = useCallback(
    (type: 'success' | 'error' | 'info', message: string) => {
      if (activeTabRef.current === 'settings') return;
      showToast(type, message);
    },
    [activeTabRef, showToast]
  );

  const {
    isChecking: isCheckingOta,
    isDownloading: isDownloadingOta,
    isUpdateReady: isOtaUpdateReady,
    runtimeVersion: otaRuntimeVersion,
    updateId: otaUpdateId,
    isEmbeddedLaunch,
    storeUpdateStatus,
    storeUpdateInfo,
    storeProgress,
    checkForOtaUpdate,
    applyOtaUpdate,
    checkStoreUpdate,
    completeStoreUpdate,
  } = useOtaUpdates({ onShowToast: showToast });

  const clearLocalSessionsRef = useRef<() => void>(() => {});

  // Track active tab screen views & user identity in Firebase Analytics
  useEffect(() => {
    logAnalyticsScreenView(`tab_${activeTab}`);
  }, [activeTab]);

  useEffect(() => {
    logAnalyticsEvent('app_launched', {
      app_version: APP_VERSION,
      app_build: APP_BUILD,
    });
  }, []);

  const {
    user: authUser,
    entitlements,
    authLoading,
    oauthLoading,
    signingOut,
    authFeedback,
    clearAuthFeedback,
    refreshEntitlements,
    signInWithIdentifier,
    signUpAccount,
    sendPhoneOtp,
    verifyPhoneOtp,
    sendEmailOtp,
    verifyEmailOtp,
    sendPasswordReset,
    signInWithOAuth,
    updateProfile,
    signOut,
  } = useAuthAndPlan({
    onShowToast: showAuthToastIfNotSettings,
    onSignedOut: () => clearLocalSessionsRef.current(),
    dispatchLoading,
  });

  const [isSelectionMenuExpanded, setIsSelectionMenuExpanded] =
    useState<boolean>(false);
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('otg');
  const [isGuideVisible, setIsGuideVisible] = useState<boolean>(false);
  const [isSessionSwitcherVisible, setIsSessionSwitcherVisible] =
    useState<boolean>(false);
  const [isJoinModalVisible, setIsJoinModalVisible] = useState<boolean>(false);
  const [isScheduleModalVisible, setIsScheduleModalVisible] =
    useState<boolean>(false);
  const [isBrandingModalVisible, setIsBrandingModalVisible] =
    useState<boolean>(false);

  const requireAuth = useCallback(
    (
      message = 'Vui lòng đăng nhập tài khoản để thực hiện chức năng này.'
    ): boolean => {
      if (authUser) return true;
      showToast('info', message, 1500);
      navigateToSettings('auth');
      return false;
    },
    [authUser, navigateToSettings, showToast]
  );

  // USB Camera Hook (active only when logged in)
  const {
    usbCameraStatus,
    setUsbCameraStatus,
    isOtgLiveEnabled,
    setIsOtgLiveEnabled,
    otgDirectoryUri,
    handleConnectUsbOtgCamera,
    handleSelectOtgFolder,
  } = useUsbCamera({
    enabled: Boolean(authUser),
    onStatusMessage: (msg) => showToast('info', msg),
  });

  const isOtgConnected = usbCameraStatus.connected || Boolean(otgDirectoryUri);
  const hasUsbHardwareActivity =
    usbCameraStatus.connected ||
    Boolean(usbCameraStatus.usbAttached) ||
    Boolean(otgDirectoryUri) ||
    (usbCameraStatus.status !== 'NO_USB_DEVICE' &&
      usbCameraStatus.status !== 'UNSUPPORTED_PLATFORM');
  const prevUsbActivityRef = useRef<boolean>(false);

  // Auto-focus USB OTG mode whenever a physical USB OTG device is newly plugged in
  useEffect(() => {
    if (hasUsbHardwareActivity && !prevUsbActivityRef.current) {
      setConnectionMode('otg');
    }
    prevUsbActivityRef.current = hasUsbHardwareActivity;
  }, [hasUsbHardwareActivity]);

  // Photo Synchronization Hook forward declarations
  const clearSessionPhotosRef = useRef<() => void>(() => {});
  const clearWifiInboxRef = useRef<() => void>(() => {});
  const restoreSessionPhotosRef = useRef<
    (session: NonNullable<typeof activeSession>) => Promise<void>
  >(async () => {});

  // Active Session Hook
  const {
    sessions,
    activeSession,
    activeSessionRef,
    endingSession,
    joiningSession,
    leavingSession,
    teamMemberCount,
    webOrigin,
    webOriginRef,
    ensureActiveSession,
    switchSession,
    createNewSession,
    joinSessionByCode,
    leaveTeamSession,
    updateSessionAutoEnd,
    updateSessionBranding,
    updateSessionPhase3,
    handleEndSession,
    endSessionById,
    clearLocalSessions,
  } = useActiveSession({
    ownerId: authUser?.id ?? null,
    entitlements,
    onShowToast: showToast,
    onSessionEnded: () => {
      clearSessionPhotosRef.current();
      clearWifiInboxRef.current();
    },
    onSessionRestored: (restoredSession) => {
      void restoreSessionPhotosRef.current(restoredSession);
    },
    dispatchLoading,
  });
  clearLocalSessionsRef.current = clearLocalSessions;

  useEffect(() => {
    setAnalyticsUser(authUser?.id ?? null, entitlements.plan);
  }, [authUser?.id, entitlements.plan]);

  // Photo Sync Hook
  const {
    recentPhotos,
    selectedPhotoIds,
    uploadedPhotoIds,
    longPressedPhotoId,
    setLongPressedPhotoId,
    uploading,
    isDeletingPhotos,
    deletingCount,
    failedWifiCount,
    offlineQueueCount,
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
    handleSyncCameraPhotos,
    syncCameraUnsyncedBatch,
    handleImportSelectedCameraHandles,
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
  } = usePhotoSync({
    activeSessionId: activeSession?.id ?? null,
    activeSessionRef,
    webOriginRef,
    ensureActiveSession,
    onShowToast: showToast,
    isOtgLiveEnabled: isOtgLiveEnabled && Boolean(authUser),
    otgDirectoryUri,
    usbCameraConnected: usbCameraStatus.connected && Boolean(authUser),
    setUsbCameraStatus,
    maxPhotosPerSession: entitlements.maxPhotosPerSession,
    onOpenProUpgrade: () => navigateToSettings('pro_upgrade'),
    dispatchLoading,
  });

  // Built-in Canon Wi-Fi FTP Receiver Hook
  const {
    wifiFtpStatus,
    isWifiFtpEnabled,
    isNativeWifiFtpAvailable,
    toggleWifiFtpEnabled,
    refreshWifiFtpStatus,
    clearWifiFtpReceiverInbox,
  } = useWifiFtp({
    onPhotoReceived: (incoming) => {
      if (!authUser) return;
      handleIncomingWifiFtpPhotos(incoming);
    },
    onStatusMessage: (msg) => showToast('info', msg),
  });

  // Live Status Menu (iOS Live Activity / Android Ongoing Notification) + Home Screen Widget Sync
  const {
    prefs: statusWidgetPrefs,
    capabilities: statusWidgetCaps,
    payload: liveWidgetPayload,
    syncing: syncingWidget,
    setStatusMenuEnabled,
    setWidgetEnabled,
    syncNow: syncWidgetNow,
    requestNotificationAccess,
    pinHomeWidget,
  } = useStatusWidgetSettings({
    activeSession,
    currentUserId: authUser?.id ?? null,
    webOrigin,
    photoCount: Math.max(sessionPhotosCount, uploadedPhotoIds.length),
    teamMemberCount,
    onShowToast: showToast,
  });

  useEffect(() => {
    clearSessionPhotosRef.current = clearSessionPhotos;
  }, [clearSessionPhotos]);

  useEffect(() => {
    clearWifiInboxRef.current = clearWifiFtpReceiverInbox;
  }, [clearWifiFtpReceiverInbox]);

  useEffect(() => {
    restoreSessionPhotosRef.current = restoreSessionPhotos;
  }, [restoreSessionPhotos]);

  useEffect(() => {
    if (selectedPhotoIds.length === 0) {
      setIsSelectionMenuExpanded(false);
    }
  }, [selectedPhotoIds.length]);

  const selectedPhotoIdSet = useMemo(
    () => new Set(selectedPhotoIds),
    [selectedPhotoIds]
  );

  const longPressedPhotoIdRef = useRef(longPressedPhotoId);
  longPressedPhotoIdRef.current = longPressedPhotoId;

  const handlePressPhotoTile = useCallback(
    (id: string) => {
      if (!requireAuth('Vui lòng đăng nhập để chọn và quản lý ảnh.')) return;
      if (longPressedPhotoIdRef.current === id) {
        setLongPressedPhotoId(null);
        return;
      }
      toggleSelectPhoto(id);
    },
    [requireAuth, setLongPressedPhotoId, toggleSelectPhoto]
  );

  const handleCloseTileOverlay = useCallback(() => {
    setLongPressedPhotoId(null);
  }, [setLongPressedPhotoId]);

  const handleDeleteSinglePhoto = useCallback(
    (id: string) => {
      if (!requireAuth('Vui lòng đăng nhập để xoá ảnh.')) return;
      void executeDeletePhotos([id]);
    },
    [executeDeletePhotos, requireAuth]
  );

  const isProAccount = Boolean(authUser) && entitlements.plan === 'pro';

  const handleUploadSelected = useCallback(
    async (forceNewSession = false) => {
      if (!requireAuth('Vui lòng đăng nhập để tải ảnh lên phiên chụp.')) return;
      if (forceNewSession && !isProAccount) {
        showToast(
          'info',
          'Tính năng tách & tính nhiều phiên QR song song chỉ dành cho gói Pro.',
          2400
        );
        navigateToSettings('pro_upgrade');
        return;
      }
      const selectedItems = recentPhotos.filter((a) =>
        selectedPhotoIdSet.has(a.id)
      );
      if (selectedItems.length === 0) {
        handlePickUploadPhotos();
        return;
      }
      setIsSelectionMenuExpanded(false);
      await uploadPhotosBatch(selectedItems, { forceNewSession });
    },
    [
      handlePickUploadPhotos,
      isProAccount,
      navigateToSettings,
      recentPhotos,
      requireAuth,
      selectedPhotoIdSet,
      showToast,
      uploadPhotosBatch,
    ]
  );

  const handleDeleteSelected = useCallback(() => {
    if (!requireAuth('Vui lòng đăng nhập để xoá ảnh.')) return;
    if (selectedPhotoIds.length === 0) return;
    setIsSelectionMenuExpanded(false);
    void executeDeletePhotos(selectedPhotoIds);
  }, [executeDeletePhotos, requireAuth, selectedPhotoIds]);

  const handleOpenSessionSchedule = useCallback(() => {
    if (!requireAuth('Vui lòng đăng nhập để cài đặt lịch kết thúc phiên.'))
      return;
    if (!activeSession) return;
    if (!isProAccount) {
      showToast(
        'info',
        'Tính năng hẹn giờ tự kết thúc phiên chỉ dành cho gói Pro.',
        2200
      );
      navigateToSettings('pro_upgrade');
      return;
    }
    setIsScheduleModalVisible(true);
  }, [activeSession, isProAccount, navigateToSettings, requireAuth, showToast]);

  const handleOpenJoinTeamModal = useCallback(() => {
    if (
      !requireAuth(
        'Vui lòng đăng nhập tài khoản để tham gia chụp chung cùng Team.'
      )
    ) {
      return;
    }
    setIsJoinModalVisible(true);
  }, [requireAuth]);

  const isActionBusy =
    uploading ||
    isDeletingPhotos ||
    isSyncingCamera ||
    endingSession ||
    leavingSession ||
    joiningSession ||
    signingOut;

  const hasSelectedPhotos = selectedPhotoIds.length > 0;
  hasLivePulseRef.current =
    Boolean(activeSession) ||
    isOtgConnected ||
    (isWifiFtpEnabled && wifiFtpStatus.running);

  const {
    isTabletWide,
    photoTileWidth,
    androidBottomInset,
    topSafeInset,
    bottomBarInset,
    floatingBarTotalClearance,
    listContentContainerStyle,
    bottomBarItems,
    barColors,
  } = useAppLayoutMetrics({
    themeVersion,
    hasSelectedPhotos,
    activeSession,
    sessionPhotosCount,
    uploadedCount: uploadedPhotoIds.length,
    isOtgConnected,
    isWifiFtpRunning: isWifiFtpEnabled && wifiFtpStatus.running,
    isOtaUpdateReady,
    storeUpdateStatus,
  });

  const isBackgroundSyncNeeded =
    Platform.OS === 'android' &&
    Boolean(authUser) &&
    (isOtgConnected ||
      (isWifiFtpEnabled && wifiFtpStatus.running) ||
      offlineQueueCount > 0);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    if (isBackgroundSyncNeeded) {
      const modeLabel = isOtgConnected
        ? 'USB OTG'
        : isWifiFtpEnabled && wifiFtpStatus.running
          ? 'Wi-Fi FTP'
          : 'Hàng đợi ảnh';
      const title = activeSession
        ? `ShotDropVN • Đang đồng bộ #${activeSession.qr_code_hash}`
        : `ShotDropVN • Đang kết nối ${modeLabel}`;
      const subtitle =
        offlineQueueCount > 0
          ? `Còn ${offlineQueueCount} ảnh chờ mạng — tự đẩy bù khi có sóng`
          : `Giữ ${modeLabel} ổn định khi khóa màn hình`;
      void startBackgroundSyncService(title, subtitle);
    } else {
      void stopBackgroundSyncService();
    }
  }, [
    activeSession,
    isBackgroundSyncNeeded,
    isOtgConnected,
    isWifiFtpEnabled,
    offlineQueueCount,
    wifiFtpStatus.running,
  ]);

  const renderPhotoTile = useCallback(
    ({ item }: { item: LocalPhotoItem }) => (
      <PhotoTile
        item={item}
        tileWidth={photoTileWidth}
        themeVersion={themeVersion}
        isSelected={selectedPhotoIdSet.has(item.id)}
        isUploaded={isPhotoUploaded(item)}
        isLongPressed={longPressedPhotoId === item.id}
        uploading={uploading}
        isDeletingPhotos={isDeletingPhotos}
        busy={isActionBusy}
        onPress={handlePressPhotoTile}
        onLongPress={handleLongPressPhoto}
        onCloseOverlay={handleCloseTileOverlay}
        onDeleteSingle={handleDeleteSinglePhoto}
      />
    ),
    [
      handleCloseTileOverlay,
      handleDeleteSinglePhoto,
      handleLongPressPhoto,
      handlePressPhotoTile,
      isActionBusy,
      isDeletingPhotos,
      isPhotoUploaded,
      longPressedPhotoId,
      photoTileWidth,
      selectedPhotoIdSet,
      themeVersion,
      uploading,
    ]
  );

  return (
    <View
      style={[
        styles.safeArea,
        { paddingTop: topSafeInset },
        isTabletWide && { flexDirection: 'row-reverse' },
      ]}
    >
      <ExpoStatusBar style={isDarkTheme ? 'light' : 'dark'} />

      <View style={{ flex: 1 }}>
        {/* Single Unified Context-Aware Studio Header */}
        <AppHeader
          activeTab={activeTab}
          subHeader={activeTab === 'settings' ? settingsSubHeader : null}
          appVersion={APP_VERSION}
          activeSession={activeSession}
          usbCameraStatus={usbCameraStatus}
          wifiFtpRunning={isWifiFtpEnabled && wifiFtpStatus.running}
          connectionMode={connectionMode}
          hasOtaUpdateReady={isOtaUpdateReady}
          authUser={authUser}
          plan={entitlements.plan}
          busy={isActionBusy}
          onOpenSettingsTab={() => navigateToSettings('menu')}
        />

        {/* TAB 1: PHIÊN QR & LƯỚI ẢNH */}
        {activeTab === 'session' && (
          <FlatList
            ref={sessionListRef}
            data={recentPhotos}
            keyExtractor={photoKeyExtractor}
            numColumns={3}
            columnWrapperStyle={styles.gridRow}
            contentContainerStyle={listContentContainerStyle}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              <View style={styles.headerStack}>
                <QrStudioDeck
                  activeSession={activeSession}
                  currentUserId={authUser?.id ?? null}
                  teamMemberCount={teamMemberCount}
                  sessionsCount={sessions.length}
                  maxActiveSessions={entitlements.maxActiveSessions}
                  isAuthenticated={Boolean(authUser)}
                  isPro={isProAccount}
                  webOrigin={webOrigin}
                  pulseAnim={pulseAnim}
                  uploading={uploading}
                  endingSession={endingSession}
                  leavingSession={leavingSession}
                  busy={isActionBusy}
                  isOtgConnected={isOtgConnected}
                  statusMessage={statusMessage}
                  onPickPhotos={() => {
                    if (
                      !requireAuth(
                        'Vui lòng đăng nhập tài khoản để chọn ảnh và tạo mã QR.'
                      )
                    ) {
                      return;
                    }
                    handlePickUploadPhotos();
                  }}
                  onOpenJoinModal={handleOpenJoinTeamModal}
                  onOpenSessionSwitcher={() => {
                    if (
                      !requireAuth(
                        'Vui lòng đăng nhập để quản lý các phiên chụp.'
                      )
                    ) {
                      return;
                    }
                    if (!isProAccount) {
                      showToast(
                        'info',
                        'Tính năng quản lý & tính phiên chỉ có trên gói Pro.',
                        2200
                      );
                      navigateToSettings('pro_upgrade');
                      return;
                    }
                    setIsSessionSwitcherVisible(true);
                  }}
                  onOpenSchedule={handleOpenSessionSchedule}
                  onOpenBranding={() => {
                    if (
                      !requireAuth(
                        'Vui lòng đăng nhập để cài đặt thương hiệu & mã PIN.'
                      )
                    ) {
                      return;
                    }
                    if (!activeSession) return;
                    setIsBrandingModalVisible(true);
                  }}
                  onEndSession={() => {
                    if (
                      !requireAuth('Vui lòng đăng nhập để kết thúc phiên chụp.')
                    ) {
                      return;
                    }
                    void handleEndSession();
                  }}
                  onLeaveTeamSession={() => {
                    if (!requireAuth('Vui lòng đăng nhập tài khoản.')) {
                      return;
                    }
                    void leaveTeamSession();
                  }}
                  onCopySuccess={(msg) => showToast('success', msg, 1800)}
                />

                {offlineQueueCount > 0 && (
                  <Pressable
                    onPress={() => void handleRetryOfflineQueue()}
                    disabled={isActionBusy}
                    accessibilityRole="button"
                    accessibilityLabel={`Đẩy bù ${offlineQueueCount} ảnh đang chờ mạng`}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      paddingHorizontal: 14,
                      paddingVertical: 11,
                      borderRadius: 14,
                      backgroundColor: colors.warningSoft,
                      borderWidth: 1,
                      borderColor: colors.warningBorder,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: '700',
                          color: colors.warningDark,
                        }}
                        numberOfLines={1}
                      >
                        {`Chờ mạng • ${offlineQueueCount} ảnh chưa lên QR`}
                      </Text>
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '500',
                          color: colors.textSecondary,
                          marginTop: 2,
                        }}
                        numberOfLines={1}
                      >
                        Tự động đẩy bù khi có sóng hoặc chạm để thử ngay
                      </Text>
                    </View>
                    <View
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 999,
                        backgroundColor: colors.warningDark,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          color: '#FFFFFF',
                        }}
                      >
                        Đẩy lại
                      </Text>
                    </View>
                  </Pressable>
                )}

                <PhotoGridHeader
                  totalCount={recentPhotos.length}
                  uploadedCount={uploadedPhotoIds.length}
                  selectedCount={selectedPhotoIds.length}
                  maxPhotosPerSession={entitlements.maxPhotosPerSession}
                  uploading={uploading}
                  statusMessage={statusMessage}
                  disabled={isActionBusy}
                  onSelectAllUploaded={handleSelectAllUploaded}
                  onSelectAll={handleSelectAll}
                  onClearSelection={clearSelection}
                />
              </View>
            }
            renderItem={renderPhotoTile}
            ListEmptyComponent={
              <EmptyPhotoView
                connectionMode={connectionMode}
                isOtgConnected={isOtgConnected}
                isWifiReady={
                  isWifiFtpEnabled &&
                  wifiFtpStatus.running &&
                  Boolean(wifiFtpStatus.primaryIp)
                }
              />
            }
          />
        )}

        {/* TAB 2: KẾT NỐI MÁY ẢNH (USB OTG & WI-FI FTP) */}
        {activeTab === 'connect' && (
          <ConnectCameraScreen
            connectionMode={connectionMode}
            onChangeConnectionMode={setConnectionMode}
            activeSession={activeSession}
            usbCameraStatus={usbCameraStatus}
            isOtgLiveEnabled={isOtgLiveEnabled && Boolean(authUser)}
            otgDirectoryUri={otgDirectoryUri}
            wifiFtpStatus={wifiFtpStatus}
            isWifiFtpEnabled={isWifiFtpEnabled && Boolean(authUser)}
            isNativeWifiFtpAvailable={isNativeWifiFtpAvailable}
            failedWifiCount={failedWifiCount}
            uploading={uploading}
            statusMessage={statusMessage}
            isSyncingCamera={isSyncingCamera}
            busy={isActionBusy}
            bottomPadding={floatingBarTotalClearance}
            themeVersion={themeVersion}
            onToggleOtgLive={() => {
              if (
                !requireAuth(
                  'Vui lòng đăng nhập tài khoản để bật tự động đẩy ảnh USB OTG.'
                )
              ) {
                return;
              }
              setIsOtgLiveEnabled((prev) => !prev);
            }}
            onConnectOtg={async () => {
              if (
                !requireAuth(
                  'Vui lòng đăng nhập tài khoản để kết nối máy ảnh USB OTG.'
                )
              ) {
                return;
              }
              await handleConnectUsbOtgCamera();
            }}
            onSelectOtgFolder={async () => {
              if (
                !requireAuth(
                  'Vui lòng đăng nhập tài khoản để chọn thư mục USB OTG.'
                )
              ) {
                return;
              }
              await handleSelectOtgFolder();
            }}
            onSyncCameraPhotos={() => {
              if (
                !requireAuth(
                  'Vui lòng đăng nhập tài khoản để đồng bộ ảnh từ máy ảnh.'
                )
              ) {
                return;
              }
              void handleSyncCameraPhotos();
            }}
            onToggleWifiFtp={() => {
              if (
                !requireAuth(
                  'Vui lòng đăng nhập tài khoản để bật máy chủ Wi-Fi FTP.'
                )
              ) {
                return;
              }
              toggleWifiFtpEnabled();
            }}
            onRefreshWifiStatus={() => {
              if (
                !requireAuth(
                  'Vui lòng đăng nhập tài khoản để kiểm tra kết nối Wi-Fi FTP.'
                )
              ) {
                return;
              }
              void refreshWifiFtpStatus();
            }}
            onRetryFailedWifi={() => {
              if (
                !requireAuth(
                  'Vui lòng đăng nhập tài khoản để đẩy lại ảnh Wi-Fi FTP.'
                )
              ) {
                return;
              }
              void handleRetryFailedWifiPhotos();
            }}
            onOpenGuide={() => setIsGuideVisible(true)}
            onJumpToSessionTab={() => setActiveTab('session')}
          />
        )}

        {/* TAB 3: CÀI ĐẶT CHUYÊN BIỆT */}
        {activeTab === 'settings' && (
          <SettingsTabScreen
            visible={activeTab === 'settings'}
            initialScreen={settingsInitialScreen}
            initialScreenNonce={settingsScreenNonce}
            user={authUser}
            entitlements={entitlements}
            sessionsCount={sessions.length}
            authLoading={authLoading}
            signingOut={signingOut}
            authFeedback={authFeedback}
            appVersion={APP_VERSION}
            appBuild={APP_BUILD}
            runtimeVersion={otaRuntimeVersion}
            otaUpdateId={otaUpdateId}
            isEmbeddedLaunch={isEmbeddedLaunch}
            isCheckingOta={isCheckingOta}
            isDownloadingOta={isDownloadingOta}
            isOtaUpdateReady={isOtaUpdateReady}
            storeUpdateStatus={storeUpdateStatus}
            storeProgress={storeProgress}
            storeAvailableVersion={storeUpdateInfo?.availableVersion ?? null}
            bottomPadding={floatingBarTotalClearance}
            themePref={themePref}
            themeVersion={themeVersion}
            webOrigin={webOrigin}
            statusWidgetPrefs={statusWidgetPrefs}
            statusWidgetCaps={statusWidgetCaps}
            liveWidgetPayload={liveWidgetPayload}
            syncingWidget={syncingWidget}
            onToggleStatusMenu={setStatusMenuEnabled}
            onToggleWidgetSync={setWidgetEnabled}
            onSyncWidgetNow={syncWidgetNow}
            onRequestNotificationAccess={requestNotificationAccess}
            onPinHomeWidget={pinHomeWidget}
            onSelectThemeMode={setThemeMode}
            onSelectThemeAccent={setThemeAccent}
            onResetTheme={resetTheme}
            onClearFeedback={clearAuthFeedback}
            onSignInIdentifier={signInWithIdentifier}
            onSignUpAccount={signUpAccount}
            onSendPhoneOtp={sendPhoneOtp}
            onVerifyPhoneOtp={verifyPhoneOtp}
            onSendEmailOtp={sendEmailOtp}
            onVerifyEmailOtp={verifyEmailOtp}
            onResetPassword={sendPasswordReset}
            onSignInOAuth={signInWithOAuth}
            onUpdateProfile={updateProfile}
            onRefreshEntitlements={refreshEntitlements}
            onSignOut={signOut}
            onOpenSessions={() => setIsSessionSwitcherVisible(true)}
            onCheckOtaUpdate={() => void checkForOtaUpdate(true)}
            onApplyOtaUpdate={() => void applyOtaUpdate()}
            onCheckStoreUpdate={() => void checkStoreUpdate()}
            onCompleteStoreUpdate={() => void completeStoreUpdate()}
            onSubHeaderChange={setSettingsSubHeader}
            onDispatchLoading={dispatchLoading}
            onExitSettingsTab={() => setActiveTab('session')}
          />
        )}

        {/* Floating Selection Toast Bar lifted cleanly above Floating SmartBottomBar */}
        <SelectionFloatingBar
          visible={
            activeTab === 'session' &&
            selectedPhotoIds.length > 0 &&
            !isSelectionMenuExpanded
          }
          selectedCount={selectedPhotoIds.length}
          totalCount={recentPhotos.length}
          disabled={isActionBusy}
          bottomOffset={isTabletWide ? 24 : bottomBarInset + 76}
          onSelectAll={handleSelectAll}
          onClearSelection={clearSelection}
          onExpand={() => setIsSelectionMenuExpanded(true)}
        />
      </View>

      {/* Smart Bottom Bar — iOS floating capsule standard across iOS & Android */}
      <SmartBottomBar
        variant="floating"
        placement={isTabletWide ? 'docked' : 'overlay'}
        breakpoint={768}
        sidebarWidth={84}
        items={bottomBarItems}
        activeKey={activeTab}
        onChange={(key) => {
          const next = key as AppTabRoute;
          if (next === 'settings' && activeTab === 'settings') {
            navigateToSettings('menu');
            return;
          }
          if (next !== 'settings') {
            setSettingsSubHeader(null);
          }
          setActiveTab(next);
        }}
        onScrollToTop={(key) => {
          if (key === 'session') {
            sessionListRef.current?.scrollToOffset({
              offset: 0,
              animated: true,
            });
          } else if (key === 'settings') {
            navigateToSettings('menu');
          }
        }}
        colorScheme={isDarkTheme ? 'dark' : 'light'}
        colors={barColors}
        iconSize={20}
        height={56}
        floatingMargin={10}
        insets={{
          top: 0,
          right: 0,
          bottom: bottomBarInset,
          left: 0,
        }}
        keyboardBehavior="hide"
        style={{
          container: {
            zIndex: 120,
            elevation: 14,
          },
          bar: {
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 28,
            elevation: 10,
          },
          label: {
            fontSize: 10.5,
            fontWeight: '600',
            letterSpacing: 0.1,
          },
          activeLabel: {
            fontWeight: '700',
          },
        }}
      />

      <AppModalsHost
        isProAccount={isProAccount}
        isActionBusy={isActionBusy}
        themeVersion={themeVersion}
        androidBottomInset={androidBottomInset}
        authUser={authUser}
        entitlements={entitlements}
        sessions={sessions}
        activeSession={activeSession}
        recentPhotos={recentPhotos}
        selectedPhotoIds={selectedPhotoIds}
        uploadedPhotoIds={uploadedPhotoIds}
        isSelectionMenuExpanded={isSelectionMenuExpanded}
        setIsSelectionMenuExpanded={setIsSelectionMenuExpanded}
        uploading={uploading}
        isDeletingPhotos={isDeletingPhotos}
        deletingCount={deletingCount}
        toggleSelectPhoto={toggleSelectPhoto}
        handleSelectAll={handleSelectAll}
        handleSelectAllUploaded={handleSelectAllUploaded}
        clearSelection={clearSelection}
        handleUploadSelected={handleUploadSelected}
        handleDeleteSelected={handleDeleteSelected}
        isCameraPickerVisible={isCameraPickerVisible}
        setIsCameraPickerVisible={setIsCameraPickerVisible}
        cameraName={usbCameraStatus.deviceName}
        cameraCardPhotos={cameraCardPhotos}
        cameraCardTotalCount={cameraCardTotalCount}
        cameraCardUnsyncedCount={cameraCardUnsyncedCount}
        isLoadingCameraPhotos={isLoadingCameraPhotos}
        isSyncingCamera={isSyncingCamera}
        onUploadHandles={(handles) =>
          void handleImportSelectedCameraHandles(handles)
        }
        onSyncUnsynced={(limit) => void syncCameraUnsyncedBatch(limit)}
        onSwitchToPhoneGallery={() => void handlePickFromPhoneGallery()}
        isGuideVisible={isGuideVisible}
        setIsGuideVisible={setIsGuideVisible}
        connectionMode={connectionMode}
        setConnectionMode={setConnectionMode}
        wifiFtpStatus={wifiFtpStatus}
        isJoinModalVisible={isJoinModalVisible}
        setIsJoinModalVisible={setIsJoinModalVisible}
        joiningSession={joiningSession}
        onJoinCode={async (code) => {
          await joinSessionByCode(code);
        }}
        isSessionSwitcherVisible={isSessionSwitcherVisible}
        setIsSessionSwitcherVisible={setIsSessionSwitcherVisible}
        onSelectSession={(id) => void switchSession(id)}
        onCreateSession={async (name) => {
          await createNewSession(name);
        }}
        onOpenJoinModal={handleOpenJoinTeamModal}
        onEndSession={async (id) => {
          await endSessionById(id);
        }}
        isScheduleModalVisible={isScheduleModalVisible}
        setIsScheduleModalVisible={setIsScheduleModalVisible}
        onSaveSchedule={updateSessionAutoEnd}
        isBrandingModalVisible={isBrandingModalVisible}
        setIsBrandingModalVisible={setIsBrandingModalVisible}
        onSaveBranding={updateSessionBranding}
        onSavePhase3={updateSessionPhase3}
        showToast={showToast}
        loadingState={loadingState}
        toast={toast}
      />
    </View>
  );
}
