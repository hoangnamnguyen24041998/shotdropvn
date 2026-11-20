import './src/lib/suppressWarnings';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  FlatList,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';

// Modular Custom Hooks
import { useThemeSettings } from './src/hooks/useThemeSettings';
import { useToast } from './src/hooks/useToast';
import { useOtaUpdates } from './src/hooks/useOtaUpdates';
import { useAuthAndPlan } from './src/hooks/useAuthAndPlan';
import { useActiveSession } from './src/hooks/useActiveSession';
import { useUsbCamera } from './src/hooks/useUsbCamera';
import { usePhotoSync } from './src/hooks/usePhotoSync';
import { useWifiFtp } from './src/hooks/useWifiFtp';
import { getAndroidSystemBottomInset } from './src/lib/usbOtg';

// Modular UI Components
import { AppHeader } from './src/components/AppHeader';
import { QrStudioDeck } from './src/components/QrStudioDeck';
import { OtgTetherConsole } from './src/components/OtgTetherConsole';
import { WifiFtpConsole } from './src/components/WifiFtpConsole';
import {
  ConnectionGuideModal,
  type ConnectionMode,
} from './src/components/ConnectionGuideModal';
import {
  BookGuideIcon,
  UsbCableIcon,
  WifiSignalIcon,
} from './src/components/Icons';
import { PhotoGridHeader } from './src/components/PhotoGridHeader';
import { PhotoTile } from './src/components/PhotoTile';
import { EmptyPhotoView } from './src/components/EmptyPhotoView';
import { SelectionFloatingBar } from './src/components/SelectionFloatingBar';
import { SelectionMenuModal } from './src/components/SelectionMenuModal';
import { CameraOtgPickerModal } from './src/components/CameraOtgPickerModal';
import { DeletingSpinnerModal } from './src/components/DeletingSpinnerModal';
import { SessionSwitcherModal } from './src/components/SessionSwitcherModal';
import { SessionScheduleModal } from './src/components/SessionScheduleModal';
import { UserMenuModal } from './src/components/UserMenuModal';
import { ToastBanner } from './src/components/ToastBanner';

// Styles & Tokens
import { styles } from './src/styles/appStyles';
import { colors, spacing } from './src/theme/tokens';

export const APP_VERSION = '1.2.30';
export const APP_BUILD = 33;

export default function App() {
  const {
    themePref,
    themeVersion,
    isDarkTheme,
    setThemeMode,
    setThemeAccent,
    resetTheme,
  } = useThemeSettings();
  const { width: windowWidth } = useWindowDimensions();
  const photoTileWidth = Math.max(
    84,
    Math.floor((windowWidth - spacing.lg * 2 - spacing.sm * 2) / 3)
  );
  const { toast, showToast } = useToast();
  const isUserMenuVisibleRef = useRef<boolean>(false);
  const showAuthToastIfClosed = useCallback(
    (type: 'success' | 'error' | 'info', message: string) => {
      if (isUserMenuVisibleRef.current) return;
      showToast(type, message);
    },
    [showToast]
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

  const {
    user: authUser,
    entitlements,
    authLoading,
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
    onShowToast: showAuthToastIfClosed,
    onSignedOut: () => clearLocalSessionsRef.current(),
  });

  const [isSelectionMenuExpanded, setIsSelectionMenuExpanded] =
    useState<boolean>(false);
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>("otg");
  const [isGuideVisible, setIsGuideVisible] = useState<boolean>(false);
  const [isUserMenuVisible, setIsUserMenuVisible] = useState<boolean>(false);
  isUserMenuVisibleRef.current = isUserMenuVisible;
  const [isSessionSwitcherVisible, setIsSessionSwitcherVisible] =
    useState<boolean>(false);
  const [isScheduleModalVisible, setIsScheduleModalVisible] =
    useState<boolean>(false);
  const [androidBottomInset, setAndroidBottomInset] = useState<number>(
    Platform.OS === "android" ? 48 : 0,
  );

  useEffect(() => {
    if (Platform.OS !== "android") return;
    void getAndroidSystemBottomInset().then(setAndroidBottomInset);
  }, []);

  // USB Camera Hook
  const {
    usbCameraStatus,
    setUsbCameraStatus,
    isOtgLiveEnabled,
    setIsOtgLiveEnabled,
    otgDirectoryUri,
    handleConnectUsbOtgCamera,
    handleSelectOtgFolder,
  } = useUsbCamera({
    onStatusMessage: (msg) => showToast("info", msg),
  });

  const isOtgConnected = usbCameraStatus.connected || Boolean(otgDirectoryUri);
  const hasUsbHardwareActivity =
    usbCameraStatus.connected ||
    Boolean(usbCameraStatus.usbAttached) ||
    Boolean(otgDirectoryUri) ||
    (usbCameraStatus.status !== "NO_USB_DEVICE" &&
      usbCameraStatus.status !== "UNSUPPORTED_PLATFORM");
  const prevUsbActivityRef = useRef<boolean>(false);

  // Auto-focus USB OTG tab whenever a physical USB OTG device is newly plugged in
  useEffect(() => {
    if (hasUsbHardwareActivity && !prevUsbActivityRef.current) {
      setConnectionMode("otg");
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
    webOrigin,
    webOriginRef,
    isUrlModalVisible,
    setIsUrlModalVisible,
    draftWebOrigin,
    setDraftWebOrigin,
    supabaseReady,
    draftAnonKey,
    setDraftAnonKey,
    handleSaveWebOrigin,
    ensureActiveSession,
    switchSession,
    createNewSession,
    updateSessionAutoEnd,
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
  });
  clearLocalSessionsRef.current = clearLocalSessions;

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
    toggleSelectPhoto,
    handleLongPressPhoto,
    handleSelectAll,
    handleSelectAllUploaded,
    clearSelection,
    clearSessionPhotos,
    restoreSessionPhotos,
    isPhotoUploaded,
  } = usePhotoSync({
    activeSessionRef,
    webOriginRef,
    ensureActiveSession,
    onShowToast: showToast,
    onRequestConfigureSupabase: () => {
      setDraftWebOrigin(webOriginRef.current);
      setIsUrlModalVisible(true);
    },
    isOtgLiveEnabled,
    otgDirectoryUri,
    usbCameraConnected: usbCameraStatus.connected,
    setUsbCameraStatus,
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
    onPhotoReceived: handleIncomingWifiFtpPhotos,
    onStatusMessage: (msg) => showToast("info", msg),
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

  // Pulse animation for live sync indicator (respects system Reduce Motion)
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const [reduceMotionEnabled, setReduceMotionEnabled] =
    useState<boolean>(false);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotionEnabled)
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduceMotionEnabled,
    );
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!reduceMotionEnabled && (activeSession || usbCameraStatus.connected)) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 0.35,
            duration: 900,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 900,
            useNativeDriver: true,
          }),
        ]),
      );
      loop.start();
      return () => loop.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [
    activeSession,
    pulseAnim,
    reduceMotionEnabled,
    usbCameraStatus.connected,
  ]);

  // Floating Selection Popup / Modal animations
  const popupPan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const popupOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const popupScaleAnim = useRef(new Animated.Value(0.92)).current;
  const isExpandedRef = useRef<boolean>(isSelectionMenuExpanded);

  useEffect(() => {
    isExpandedRef.current = isSelectionMenuExpanded;
  }, [isSelectionMenuExpanded]);

  const snapPopupTo = useCallback(
    (toX: number, toY: number) => {
      popupOffsetRef.current = { x: toX, y: toY };
      Animated.spring(popupPan, {
        toValue: { x: toX, y: toY },
        useNativeDriver: true,
        damping: 20,
        stiffness: 220,
        mass: 0.8,
      }).start();
    },
    [popupPan],
  );

  useEffect(() => {
    if (selectedPhotoIds.length > 0) {
      Animated.spring(popupScaleAnim, {
        toValue: 1,
        useNativeDriver: true,
        damping: 18,
        stiffness: 240,
      }).start();
    } else {
      popupScaleAnim.setValue(0.92);
      popupOffsetRef.current = { x: 0, y: 0 };
      popupPan.setValue({ x: 0, y: 0 });
      setIsSelectionMenuExpanded(false);
    }
  }, [popupPan, popupScaleAnim, selectedPhotoIds.length]);

  const popupPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 5 || Math.abs(gesture.dy) > 5,
      onPanResponderMove: (_, gesture) => {
        const nextX = Math.max(
          -28,
          Math.min(28, popupOffsetRef.current.x + gesture.dx * 0.45),
        );
        const nextY = Math.max(
          -340,
          Math.min(70, popupOffsetRef.current.y + gesture.dy),
        );
        popupPan.setValue({ x: nextX, y: nextY });
      },
      onPanResponderRelease: (_, gesture) => {
        const totalY = popupOffsetRef.current.y + gesture.dy;
        if (gesture.dy < -36 && !isExpandedRef.current) {
          setIsSelectionMenuExpanded(true);
          snapPopupTo(0, -12);
          return;
        }
        if (gesture.dy > 38 && isExpandedRef.current) {
          setIsSelectionMenuExpanded(false);
          snapPopupTo(0, 0);
          return;
        }
        const clampedY = Math.max(-280, Math.min(12, totalY));
        snapPopupTo(0, clampedY);
      },
    }),
  ).current;

  const handleToggleSelectPhoto = (id: string) => {
    toggleSelectPhoto(id);
  };

  const handleUploadSelected = async (forceNewSession = false) => {
    const selectedItems = recentPhotos.filter((a) =>
      selectedPhotoIds.includes(a.id),
    );
    if (selectedItems.length === 0) {
      handlePickUploadPhotos();
      return;
    }
    setIsSelectionMenuExpanded(false);
    await uploadPhotosBatch(selectedItems, { forceNewSession });
  };

  const handleDeleteSelected = () => {
    if (selectedPhotoIds.length === 0) return;
    setIsSelectionMenuExpanded(false);
    void executeDeletePhotos(selectedPhotoIds);
  };

  const isProAccount = Boolean(authUser) && entitlements.plan === "pro";

  const handleOpenSessionSchedule = useCallback(() => {
    if (!activeSession) return;
    if (!isProAccount) {
      showToast(
        "info",
        "Tính năng hẹn giờ tự kết thúc phiên chỉ dành cho gói Pro.",
        2200,
      );
      setIsUserMenuVisible(true);
      return;
    }
    setIsScheduleModalVisible(true);
  }, [activeSession, isProAccount, showToast]);

  const isActionBusy =
    uploading || isDeletingPhotos || isSyncingCamera || endingSession || signingOut;

  return (
    <View style={styles.safeArea}>
      <ExpoStatusBar style={isDarkTheme ? "light" : "dark"} />

      {/* App Header */}
      <AppHeader
        appVersion={APP_VERSION}
        activeSession={activeSession}
        usbCameraStatus={usbCameraStatus}
        wifiFtpRunning={isWifiFtpEnabled && wifiFtpStatus.running}
        connectionMode={connectionMode}
        hasOtaUpdateReady={isOtaUpdateReady}
        authUser={authUser}
        plan={entitlements.plan}
        busy={isActionBusy}
        onOpenUserMenu={() => setIsUserMenuVisible(true)}
      />

      <FlatList
        data={recentPhotos}
        keyExtractor={(item) => item.id}
        numColumns={3}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={[
          styles.listContent,
          Platform.OS === "android" && {
            paddingBottom: Math.max(56, androidBottomInset + 24),
          },
          selectedPhotoIds.length > 0 && styles.listContentWithBottomBar,
        ]}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.headerStack}>
            {/* 1. Live QR Studio Deck */}
            <QrStudioDeck
              activeSession={activeSession}
              sessionsCount={sessions.length}
              maxActiveSessions={entitlements.maxActiveSessions}
              isAuthenticated={Boolean(authUser)}
              isPro={isProAccount}
              webOrigin={webOrigin}
              pulseAnim={pulseAnim}
              uploading={uploading}
              endingSession={endingSession}
              busy={isActionBusy}
              isOtgConnected={isOtgConnected}
              statusMessage={statusMessage}
              onPickPhotos={handlePickUploadPhotos}
              onOpenSessionSwitcher={() => setIsSessionSwitcherVisible(true)}
              onOpenSchedule={handleOpenSessionSchedule}
              onEndSession={handleEndSession}
            />

            {/* 2. Uploaded Photos Section Header (placed right under QR section) */}
            <PhotoGridHeader
              totalCount={recentPhotos.length}
              uploadedCount={uploadedPhotoIds.length}
              selectedCount={selectedPhotoIds.length}
              disabled={isActionBusy}
              onSelectAllUploaded={handleSelectAllUploaded}
              onSelectAll={handleSelectAll}
              onClearSelection={clearSelection}
            />
          </View>
        }
        renderItem={({ item }) => (
          <PhotoTile
            item={item}
            tileWidth={photoTileWidth}
            isSelected={selectedPhotoIds.includes(item.id)}
            isUploaded={isPhotoUploaded(item)}
            isLongPressed={longPressedPhotoId === item.id}
            uploading={uploading}
            isDeletingPhotos={isDeletingPhotos}
            busy={isActionBusy}
            onPress={() => {
              if (longPressedPhotoId === item.id) {
                setLongPressedPhotoId(null);
                return;
              }
              handleToggleSelectPhoto(item.id);
            }}
            onLongPress={() => handleLongPressPhoto(item.id)}
            onCloseOverlay={() => setLongPressedPhotoId(null)}
            onUploadSingle={(singleItem) => {
              void uploadPhotosBatch([singleItem]);
            }}
            onDeleteSingle={(id) => {
              void executeDeletePhotos([id]);
            }}
          />
        )}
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
        ListFooterComponent={
          <View style={styles.connectionFooterSection}>
            {/* 3. OTG / Wi-Fi Mode Switcher + Guide + Consoles (moved to bottom) */}
            <View style={styles.modeToolbar}>
              <View style={styles.modeSegmentTrack} accessibilityRole="tablist">
                <Pressable
                  onPress={() => setConnectionMode("otg")}
                  disabled={isActionBusy}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: connectionMode === "otg" }}
                  accessibilityLabel="Chế độ cắm cáp USB OTG"
                  style={[
                    styles.modeSegmentBtn,
                    connectionMode === "otg" && styles.modeSegmentBtnActive,
                    isActionBusy && styles.btnDisabled,
                  ]}
                >
                  <UsbCableIcon
                    size={15}
                    color={
                      connectionMode === "otg"
                        ? colors.textPrimary
                        : colors.textSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.modeSegmentText,
                      connectionMode === "otg" && styles.modeSegmentTextActive,
                    ]}
                  >
                    OTG
                  </Text>
                  {isOtgConnected && <View style={styles.modeLiveDot} />}
                </Pressable>

                <Pressable
                  onPress={() => setConnectionMode("wifi")}
                  disabled={isActionBusy}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: connectionMode === "wifi" }}
                  accessibilityLabel="Chế độ Wi-Fi Canon FTP"
                  style={[
                    styles.modeSegmentBtn,
                    connectionMode === "wifi" && styles.modeSegmentBtnActive,
                    isActionBusy && styles.btnDisabled,
                  ]}
                >
                  <WifiSignalIcon
                    size={15}
                    color={
                      connectionMode === "wifi"
                        ? colors.textPrimary
                        : colors.textSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.modeSegmentText,
                      connectionMode === "wifi" && styles.modeSegmentTextActive,
                    ]}
                  >
                    Wi-Fi
                  </Text>
                </Pressable>
              </View>

              <Pressable
                onPress={() => setIsGuideVisible(true)}
                disabled={isActionBusy}
                accessibilityRole="button"
                accessibilityLabel="Xem hướng dẫn kết nối"
                style={({ pressed }) => [
                  styles.guidePillBtn,
                  isActionBusy && styles.btnDisabled,
                  pressed && styles.subtlePressed,
                ]}
              >
                <BookGuideIcon size={16} color={colors.textPrimary} />
                <Text style={styles.guidePillText}>Hướng dẫn</Text>
              </Pressable>
            </View>

            <OtgTetherConsole
              visible={connectionMode === "otg"}
              usbCameraStatus={usbCameraStatus}
              isOtgLiveEnabled={isOtgLiveEnabled}
              otgDirectoryUri={otgDirectoryUri}
              uploading={uploading}
              statusMessage={statusMessage}
              isSyncingCamera={isSyncingCamera}
              busy={isActionBusy}
              onToggleOtgLive={() => setIsOtgLiveEnabled((prev) => !prev)}
              onConnectOtg={handleConnectUsbOtgCamera}
              onSelectOtgFolder={handleSelectOtgFolder}
              onSyncCameraPhotos={() => void handleSyncCameraPhotos()}
              onOpenGuide={() => setIsGuideVisible(true)}
            />

            <WifiFtpConsole
              visible={connectionMode === "wifi"}
              wifiFtpStatus={wifiFtpStatus}
              isWifiFtpEnabled={isWifiFtpEnabled}
              isAvailable={isNativeWifiFtpAvailable}
              uploading={uploading}
              busy={isActionBusy}
              failedWifiCount={failedWifiCount}
              onToggleWifiFtp={toggleWifiFtpEnabled}
              onRefreshStatus={() => void refreshWifiFtpStatus()}
              onRetryFailed={() => void handleRetryFailedWifiPhotos()}
              onOpenGuide={() => setIsGuideVisible(true)}
            />

            <View style={styles.versionFooterWrap}>
              <Text style={styles.versionFooterText}>
                ShotDropVN Studio • Version {APP_VERSION} (Build {APP_BUILD})
              </Text>
            </View>
          </View>
        }
      />

      {/* Floating Selection Toast Bar (hidden while modal is open) */}
      <SelectionFloatingBar
        visible={selectedPhotoIds.length > 0 && !isSelectionMenuExpanded}
        selectedCount={selectedPhotoIds.length}
        totalCount={recentPhotos.length}
        disabled={isActionBusy}
        onSelectAll={handleSelectAll}
        onClearSelection={clearSelection}
        onExpand={() => {
          snapPopupTo(0, 0);
          setIsSelectionMenuExpanded(true);
        }}
      />

      {/* Centered Selection Menu Modal */}
      <SelectionMenuModal
        visible={selectedPhotoIds.length > 0 && isSelectionMenuExpanded}
        selectedPhotoIds={selectedPhotoIds}
        uploadedPhotoIds={uploadedPhotoIds}
        recentPhotos={recentPhotos}
        activeSession={activeSession}
        uploading={uploading}
        busy={isActionBusy}
        popupPan={popupPan}
        popupScaleAnim={popupScaleAnim}
        panHandlers={popupPanResponder.panHandlers}
        onClose={() => setIsSelectionMenuExpanded(false)}
        onToggleSelectPhoto={toggleSelectPhoto}
        onSelectAll={handleSelectAll}
        onSelectAllUploaded={handleSelectAllUploaded}
        onClearSelection={clearSelection}
        onUploadSelected={handleUploadSelected}
        onDeleteSelected={handleDeleteSelected}
      />

      {/* Camera OTG Photo Picker & Sync Modal (only when OTG USB is attached) */}
      <CameraOtgPickerModal
        visible={isCameraPickerVisible}
        cameraName={usbCameraStatus.deviceName}
        activeSession={activeSession}
        photos={cameraCardPhotos}
        totalCount={cameraCardTotalCount}
        unsyncedCount={cameraCardUnsyncedCount}
        loading={isLoadingCameraPhotos}
        syncing={isSyncingCamera}
        onClose={() => setIsCameraPickerVisible(false)}
        onUploadHandles={(handles) =>
          void handleImportSelectedCameraHandles(handles)
        }
        onSyncUnsynced={(limit) => void syncCameraUnsyncedBatch(limit)}
        onSwitchToPhoneGallery={() => void handlePickFromPhoneGallery()}
      />

      {/* Connection Guide Modal (USB OTG & Wi-Fi Canon FTP) */}
      <ConnectionGuideModal
        visible={isGuideVisible}
        initialTab={connectionMode}
        wifiFtpStatus={wifiFtpStatus}
        onSwitchConnectionMode={(mode) => setConnectionMode(mode)}
        onClose={() => setIsGuideVisible(false)}
      />

      {/* Multi-Session Switcher Modal */}
      <SessionSwitcherModal
        visible={isSessionSwitcherVisible}
        sessions={sessions}
        activeSessionId={activeSession?.id ?? null}
        entitlements={entitlements}
        isAuthenticated={Boolean(authUser)}
        busy={isActionBusy}
        androidBottomInset={androidBottomInset}
        onSelectSession={(id) => void switchSession(id)}
        onCreateSession={async (name) => {
          await createNewSession(name);
        }}
        onEndSession={async (id) => {
          await endSessionById(id);
        }}
        onClose={() => setIsSessionSwitcherVisible(false)}
      />

      {/* Pro Custom Auto-End Session Schedule Modal */}
      <SessionScheduleModal
        visible={isScheduleModalVisible}
        session={activeSession}
        androidBottomInset={androidBottomInset}
        onSaveSchedule={updateSessionAutoEnd}
        onClose={() => setIsScheduleModalVisible(false)}
      />

      {/* Full-Screen Account, Auth & OTA View */}
      <UserMenuModal
        visible={isUserMenuVisible}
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
        androidBottomInset={androidBottomInset}
        themePref={themePref}
        themeVersion={themeVersion}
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
        onClose={() => setIsUserMenuVisible(false)}
      />

      {/* Deleting Spinner Modal */}
      <DeletingSpinnerModal visible={isDeletingPhotos} count={deletingCount} />

      {/* Centered Signing-Out Loading Overlay */}
      <Modal
        visible={signingOut}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.deletingModalOverlay}>
          <View style={styles.deletingModalCard}>
            <ActivityIndicator size="large" color={colors.live} />
            <Text style={styles.deletingModalTitle}>Đang đăng xuất...</Text>
            <Text style={styles.deletingModalSubtitle}>
              Đang cập nhật lại tài khoản
            </Text>
          </View>
        </View>
      </Modal>

      {/* Floating Toast Banner */}
      <ToastBanner toast={toast} />
    </View>
  );
}
