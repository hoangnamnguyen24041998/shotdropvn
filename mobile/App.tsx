import './src/lib/suppressWarnings';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { SmartBottomBar } from 'react-native-smart-bottom-bars';

// Modular Custom Hooks
import { useThemeSettings } from './src/hooks/useThemeSettings';
import { useToast } from './src/hooks/useToast';
import { useLoadingOverlay } from './src/hooks/useLoadingOverlay';
import { useAppNavigationAndPulse } from './src/hooks/useAppNavigationAndPulse';
import { useAppLayoutMetrics } from './src/hooks/useAppLayoutMetrics';
import { useOtaUpdates } from './src/hooks/useOtaUpdates';
import { useAuthAndPlan } from './src/hooks/useAuthAndPlan';
import { useActiveSession } from './src/hooks/useActiveSession';
import { useUsbCamera } from './src/hooks/useUsbCamera';
import { usePhotoSync } from './src/hooks/usePhotoSync';
import { useWifiFtp } from './src/hooks/useWifiFtp';
import { useStatusWidgetSettings } from './src/hooks/useStatusWidgetSettings';
import { useAppRootHandlers } from './src/hooks/useAppRootHandlers';
import {
  logAnalyticsEvent,
  logAnalyticsScreenView,
  setAnalyticsUser,
} from './src/lib/analytics';

// Modular UI Components
import { AppErrorBoundary } from './src/components/AppErrorBoundary';
import { AppHeader } from './src/components/AppHeader';
import { QrStudioDeck } from './src/components/QrStudioDeck';
import { ConnectCameraScreen } from './src/components/ConnectCameraScreen';
import { SettingsTabScreen } from './src/components/SettingsTabScreen';
import type { ConnectionMode } from './src/components/ConnectionGuideModal';
import { PhotoGridHeader } from './src/components/PhotoGridHeader';
import { EmptyPhotoView } from './src/components/EmptyPhotoView';
import { SelectionFloatingBar } from './src/components/SelectionFloatingBar';
import { AppModalsHost } from './src/components/AppModalsHost';

// Styles & Types
import { styles } from './src/styles/appStyles';
import type { LocalPhotoItem } from './src/types';

export const APP_VERSION = '1.6.2';
export const APP_BUILD = 40;

const photoKeyExtractor = (item: LocalPhotoItem) => item.id;

const localStyles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  offlineBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

export default function App() {
  return (
    <AppErrorBoundary>
      <AppRoot />
    </AppErrorBoundary>
  );
}

function AppRoot() {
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

  const isProAccount = Boolean(authUser) && entitlements.plan === 'pro';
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

  const {
    renderPhotoTile,
    rootContainerStyle,
    offlineBannerStyle,
    offlineTitleStyle,
    offlineSubtitleStyle,
    offlineBadgeStyle,
    bottomBarInsets,
    bottomBarStyle,
    handleUploadSelected,
    handleDeleteSelected,
    handleOpenSessionSchedule,
    handleOpenJoinTeamModal,
    handleOpenSettingsMenu,
    handlePickPhotosFromDeck,
    handleOpenSessionSwitcher,
    handleOpenBranding,
    handleEndActiveSession,
    handleLeaveTeamSessionPress,
    handleCopyQrSuccess,
    handleRetryOfflineQueuePress,
    handleToggleOtgLivePress,
    handleConnectOtgPress,
    handleSelectOtgFolderPress,
    handleSyncCameraPhotosPress,
    handleToggleWifiFtpPress,
    handleRefreshWifiStatusPress,
    handleRetryFailedWifiPress,
    handleOpenGuideModal,
    handleJumpToSessionTab,
    handleOpenSessionsModal,
    handleCheckOtaUpdatePress,
    handleApplyOtaUpdatePress,
    handleCheckStoreUpdatePress,
    handleCompleteStoreUpdatePress,
    handleExpandSelectionMenu,
    handleBottomBarChange,
    handleBottomBarScrollToTop,
    handleUploadHandles,
    handleSyncUnsynced,
    handleSwitchToPhoneGallery,
    handleJoinCode,
    handleSelectSession,
    handleCreateSession,
    handleEndSessionModal,
  } = useAppRootHandlers({
    authUser,
    isProAccount,
    activeTab,
    setActiveTab,
    setSettingsSubHeader,
    navigateToSettings,
    sessionListRef,
    showToast,
    activeSession,
    recentPhotos,
    selectedPhotoIds,
    longPressedPhotoId,
    setLongPressedPhotoId,
    uploading,
    isDeletingPhotos,
    isActionBusy,
    isOtgConnected,
    isWifiFtpEnabled,
    wifiFtpRunning: wifiFtpStatus.running,
    offlineQueueCount,
    photoTileWidth,
    themeVersion,
    topSafeInset,
    isTabletWide,
    bottomBarInset,
    isPhotoUploaded,
    toggleSelectPhoto,
    handleLongPressPhoto,
    executeDeletePhotos,
    uploadPhotosBatch,
    handlePickUploadPhotos,
    handlePickFromPhoneGallery,
    handleSyncCameraPhotos,
    syncCameraUnsyncedBatch,
    handleImportSelectedCameraHandles,
    handleRetryFailedWifiPhotos,
    handleRetryOfflineQueue,
    setIsOtgLiveEnabled,
    handleConnectUsbOtgCamera,
    handleSelectOtgFolder,
    toggleWifiFtpEnabled,
    refreshWifiFtpStatus,
    handleEndSession,
    leaveTeamSession,
    joinSessionByCode,
    switchSession,
    createNewSession,
    endSessionById,
    checkForOtaUpdate,
    applyOtaUpdate,
    checkStoreUpdate,
    completeStoreUpdate,
    setIsSelectionMenuExpanded,
    setIsGuideVisible,
    setIsSessionSwitcherVisible,
    setIsJoinModalVisible,
    setIsScheduleModalVisible,
    setIsBrandingModalVisible,
  });

  return (
    <View style={rootContainerStyle}>
      <ExpoStatusBar style={isDarkTheme ? 'light' : 'dark'} />

      <View style={localStyles.flex1}>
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
          onOpenSettingsTab={handleOpenSettingsMenu}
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
                  onPickPhotos={handlePickPhotosFromDeck}
                  onOpenJoinModal={handleOpenJoinTeamModal}
                  onOpenSessionSwitcher={handleOpenSessionSwitcher}
                  onOpenSchedule={handleOpenSessionSchedule}
                  onOpenBranding={handleOpenBranding}
                  onEndSession={handleEndActiveSession}
                  onLeaveTeamSession={handleLeaveTeamSessionPress}
                  onCopySuccess={handleCopyQrSuccess}
                />

                {offlineQueueCount > 0 && (
                  <Pressable
                    onPress={handleRetryOfflineQueuePress}
                    disabled={isActionBusy}
                    accessibilityRole="button"
                    accessibilityLabel={`Đẩy bù ${offlineQueueCount} ảnh đang chờ mạng`}
                    style={offlineBannerStyle}
                  >
                    <View style={localStyles.flex1}>
                      <Text style={offlineTitleStyle} numberOfLines={1}>
                        {`Chờ mạng • ${offlineQueueCount} ảnh chưa lên QR`}
                      </Text>
                      <Text style={offlineSubtitleStyle} numberOfLines={1}>
                        Tự động đẩy bù khi có sóng hoặc chạm để thử ngay
                      </Text>
                    </View>
                    <View style={offlineBadgeStyle}>
                      <Text style={localStyles.offlineBadgeText}>Đẩy lại</Text>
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
            onToggleOtgLive={handleToggleOtgLivePress}
            onConnectOtg={handleConnectOtgPress}
            onSelectOtgFolder={handleSelectOtgFolderPress}
            onSyncCameraPhotos={handleSyncCameraPhotosPress}
            onToggleWifiFtp={handleToggleWifiFtpPress}
            onRefreshWifiStatus={handleRefreshWifiStatusPress}
            onRetryFailedWifi={handleRetryFailedWifiPress}
            onOpenGuide={handleOpenGuideModal}
            onJumpToSessionTab={handleJumpToSessionTab}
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
            onOpenSessions={handleOpenSessionsModal}
            onCheckOtaUpdate={handleCheckOtaUpdatePress}
            onApplyOtaUpdate={handleApplyOtaUpdatePress}
            onCheckStoreUpdate={handleCheckStoreUpdatePress}
            onCompleteStoreUpdate={handleCompleteStoreUpdatePress}
            onSubHeaderChange={setSettingsSubHeader}
            onDispatchLoading={dispatchLoading}
            onExitSettingsTab={handleJumpToSessionTab}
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
          onExpand={handleExpandSelectionMenu}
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
        onChange={handleBottomBarChange}
        onScrollToTop={handleBottomBarScrollToTop}
        colorScheme={isDarkTheme ? 'dark' : 'light'}
        colors={barColors}
        iconSize={20}
        height={56}
        floatingMargin={10}
        insets={bottomBarInsets}
        keyboardBehavior="hide"
        style={bottomBarStyle}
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
        onUploadHandles={handleUploadHandles}
        onSyncUnsynced={handleSyncUnsynced}
        onSwitchToPhoneGallery={handleSwitchToPhoneGallery}
        isGuideVisible={isGuideVisible}
        setIsGuideVisible={setIsGuideVisible}
        connectionMode={connectionMode}
        setConnectionMode={setConnectionMode}
        wifiFtpStatus={wifiFtpStatus}
        isJoinModalVisible={isJoinModalVisible}
        setIsJoinModalVisible={setIsJoinModalVisible}
        joiningSession={joiningSession}
        onJoinCode={handleJoinCode}
        isSessionSwitcherVisible={isSessionSwitcherVisible}
        setIsSessionSwitcherVisible={setIsSessionSwitcherVisible}
        onSelectSession={handleSelectSession}
        onCreateSession={handleCreateSession}
        onOpenJoinModal={handleOpenJoinTeamModal}
        onEndSession={handleEndSessionModal}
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
