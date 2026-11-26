import './src/lib/suppressWarnings';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  FlatList,
  Modal,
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
import { JoinSessionModal } from './src/components/JoinSessionModal';
import { SessionSwitcherModal } from './src/components/SessionSwitcherModal';
import { SessionScheduleModal } from './src/components/SessionScheduleModal';
import { UserMenuModal } from './src/components/UserMenuModal';
import { ToastBanner } from './src/components/ToastBanner';

// Styles & Tokens
import { styles } from './src/styles/appStyles';
import { colors, spacing } from './src/theme/tokens';
import type { LocalPhotoItem } from './src/types';

export const APP_VERSION = '1.2.30';
export const APP_BUILD = 33;

const photoKeyExtractor = (item: LocalPhotoItem) => item.id;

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
  const [userMenuInitialScreen, setUserMenuInitialScreen] = useState<
    "menu" | "auth" | "profile_edit" | "pro_upgrade" | "theme_settings"
  >("menu");
  isUserMenuVisibleRef.current = isUserMenuVisible;
  const [isSessionSwitcherVisible, setIsSessionSwitcherVisible] =
    useState<boolean>(false);
  const [isJoinModalVisible, setIsJoinModalVisible] = useState<boolean>(false);
  const [isScheduleModalVisible, setIsScheduleModalVisible] =
    useState<boolean>(false);
  const [androidBottomInset, setAndroidBottomInset] = useState<number>(
    Platform.OS === "android" ? 48 : 0,
  );

  const requireAuth = useCallback(
    (message = "Vui lòng đăng nhập tài khoản để thực hiện chức năng này."): boolean => {
      if (authUser) return true;
      showToast("info", message, 2400);
      setUserMenuInitialScreen("auth");
      setIsUserMenuVisible(true);
      return false;
    },
    [authUser, showToast],
  );

  useEffect(() => {
    if (Platform.OS !== "android") return;
    void getAndroidSystemBottomInset().then(setAndroidBottomInset);
  }, []);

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
    joiningSession,
    leavingSession,
    teamMemberCount,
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
    joinSessionByCode,
    leaveTeamSession,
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

  const handleRequestConfigureSupabase = useCallback(() => {
    setDraftWebOrigin(webOriginRef.current);
    setIsUrlModalVisible(true);
  }, [setDraftWebOrigin, setIsUrlModalVisible, webOriginRef]);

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
    activeSessionId: activeSession?.id ?? null,
    activeSessionRef,
    webOriginRef,
    ensureActiveSession,
    onShowToast: showToast,
    onRequestConfigureSupabase: handleRequestConfigureSupabase,
    isOtgLiveEnabled: isOtgLiveEnabled && Boolean(authUser),
    otgDirectoryUri,
    usbCameraConnected: usbCameraStatus.connected && Boolean(authUser),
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
    onPhotoReceived: (incoming) => {
      if (!authUser) return;
      handleIncomingWifiFtpPhotos(incoming);
    },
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
      if (!requireAuth("Vui lòng đăng nhập để chọn và quản lý ảnh.")) return;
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
      if (!requireAuth("Vui lòng đăng nhập để xoá ảnh.")) return;
      void executeDeletePhotos([id]);
    },
    [executeDeletePhotos, requireAuth]
  );

  const isProAccount = Boolean(authUser) && entitlements.plan === "pro";

  const handleUploadSelected = useCallback(
    async (forceNewSession = false) => {
      if (!requireAuth("Vui lòng đăng nhập để tải ảnh lên phiên chụp.")) return;
      if (forceNewSession && !isProAccount) {
        showToast(
          "info",
          "Tính năng tách & tính nhiều phiên QR song song chỉ dành cho gói Pro.",
          2400
        );
        setUserMenuInitialScreen("pro_upgrade");
        setIsUserMenuVisible(true);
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
      recentPhotos,
      requireAuth,
      selectedPhotoIdSet,
      showToast,
      uploadPhotosBatch,
    ]
  );

  const handleDeleteSelected = useCallback(() => {
    if (!requireAuth("Vui lòng đăng nhập để xoá ảnh.")) return;
    if (selectedPhotoIds.length === 0) return;
    setIsSelectionMenuExpanded(false);
    void executeDeletePhotos(selectedPhotoIds);
  }, [executeDeletePhotos, requireAuth, selectedPhotoIds]);

  const handleOpenSessionSchedule = useCallback(() => {
    if (!requireAuth("Vui lòng đăng nhập để cài đặt lịch kết thúc phiên.")) return;
    if (!activeSession) return;
    if (!isProAccount) {
      showToast(
        "info",
        "Tính năng hẹn giờ tự kết thúc phiên chỉ dành cho gói Pro.",
        2200,
      );
      setUserMenuInitialScreen("pro_upgrade");
      setIsUserMenuVisible(true);
      return;
    }
    setIsScheduleModalVisible(true);
  }, [activeSession, isProAccount, requireAuth, showToast]);

  const handleOpenJoinTeamModal = useCallback(() => {
    if (
      !requireAuth(
        "Vui lòng đăng nhập tài khoản để tham gia chụp chung cùng Team.",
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
  const listContentContainerStyle = useMemo(
    () => [
      styles.listContent,
      Platform.OS === "android"
        ? { paddingBottom: Math.max(56, androidBottomInset + 24) }
        : undefined,
      hasSelectedPhotos ? styles.listContentWithBottomBar : undefined,
    ],
    [androidBottomInset, hasSelectedPhotos, themeVersion]
  );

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
        onOpenUserMenu={() => {
          setUserMenuInitialScreen("menu");
          setIsUserMenuVisible(true);
        }}
      />

      <FlatList
        data={recentPhotos}
        keyExtractor={photoKeyExtractor}
        numColumns={3}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={listContentContainerStyle}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.headerStack}>
            {/* 1. Live QR Studio Deck */}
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
                    "Vui lòng đăng nhập tài khoản để chọn ảnh và tạo mã QR.",
                  )
                ) {
                  return;
                }
                handlePickUploadPhotos();
              }}
              onOpenJoinModal={handleOpenJoinTeamModal}
              onOpenSessionSwitcher={() => {
                if (
                  !requireAuth("Vui lòng đăng nhập để quản lý các phiên chụp.")
                ) {
                  return;
                }
                if (!isProAccount) {
                  showToast(
                    "info",
                    "Tính năng quản lý & tính phiên chỉ có trên gói Pro.",
                    2200,
                  );
                  setUserMenuInitialScreen("pro_upgrade");
                  setIsUserMenuVisible(true);
                  return;
                }
                setIsSessionSwitcherVisible(true);
              }}
              onOpenSchedule={handleOpenSessionSchedule}
              onEndSession={() => {
                if (
                  !requireAuth("Vui lòng đăng nhập để kết thúc phiên chụp.")
                ) {
                  return;
                }
                void handleEndSession();
              }}
              onLeaveTeamSession={() => {
                if (!requireAuth("Vui lòng đăng nhập tài khoản.")) {
                  return;
                }
                void leaveTeamSession();
              }}
              onCopySuccess={(msg) => showToast("success", msg, 1800)}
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
              isOtgLiveEnabled={isOtgLiveEnabled && Boolean(authUser)}
              otgDirectoryUri={otgDirectoryUri}
              uploading={uploading}
              statusMessage={statusMessage}
              isSyncingCamera={isSyncingCamera}
              busy={isActionBusy}
              onToggleOtgLive={() => {
                if (
                  !requireAuth(
                    "Vui lòng đăng nhập tài khoản để bật tự động đẩy ảnh USB OTG.",
                  )
                ) {
                  return;
                }
                setIsOtgLiveEnabled((prev) => !prev);
              }}
              onConnectOtg={async () => {
                if (
                  !requireAuth(
                    "Vui lòng đăng nhập tài khoản để kết nối máy ảnh USB OTG.",
                  )
                ) {
                  return;
                }
                await handleConnectUsbOtgCamera();
              }}
              onSelectOtgFolder={async () => {
                if (
                  !requireAuth(
                    "Vui lòng đăng nhập tài khoản để chọn thư mục USB OTG.",
                  )
                ) {
                  return;
                }
                await handleSelectOtgFolder();
              }}
              onSyncCameraPhotos={() => {
                if (
                  !requireAuth(
                    "Vui lòng đăng nhập tài khoản để đồng bộ ảnh từ máy ảnh.",
                  )
                ) {
                  return;
                }
                void handleSyncCameraPhotos();
              }}
              onOpenGuide={() => setIsGuideVisible(true)}
            />

            <WifiFtpConsole
              visible={connectionMode === "wifi"}
              wifiFtpStatus={wifiFtpStatus}
              isWifiFtpEnabled={isWifiFtpEnabled && Boolean(authUser)}
              isAvailable={isNativeWifiFtpAvailable}
              uploading={uploading}
              busy={isActionBusy}
              failedWifiCount={failedWifiCount}
              onToggleWifiFtp={() => {
                if (
                  !requireAuth(
                    "Vui lòng đăng nhập tài khoản để bật máy chủ Wi-Fi FTP.",
                  )
                ) {
                  return;
                }
                toggleWifiFtpEnabled();
              }}
              onRefreshStatus={() => {
                if (
                  !requireAuth(
                    "Vui lòng đăng nhập tài khoản để kiểm tra kết nối Wi-Fi FTP.",
                  )
                ) {
                  return;
                }
                void refreshWifiFtpStatus();
              }}
              onRetryFailed={() => {
                if (
                  !requireAuth(
                    "Vui lòng đăng nhập tài khoản để đẩy lại ảnh Wi-Fi FTP.",
                  )
                ) {
                  return;
                }
                void handleRetryFailedWifiPhotos();
              }}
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
        onExpand={() => setIsSelectionMenuExpanded(true)}
      />

      {/* Centered Selection Menu Modal */}
      <SelectionMenuModal
        visible={selectedPhotoIds.length > 0 && isSelectionMenuExpanded}
        isPro={isProAccount}
        selectedPhotoIds={selectedPhotoIds}
        uploadedPhotoIds={uploadedPhotoIds}
        recentPhotos={recentPhotos}
        activeSession={activeSession}
        uploading={uploading}
        busy={isActionBusy}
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
        themeVersion={themeVersion}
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
        themeVersion={themeVersion}
        onSwitchConnectionMode={(mode) => setConnectionMode(mode)}
        onClose={() => setIsGuideVisible(false)}
      />

      {/* Join Shared Team QR Session Modal */}
      <JoinSessionModal
        visible={isJoinModalVisible}
        joining={joiningSession}
        currentSession={activeSession}
        androidBottomInset={androidBottomInset}
        themeVersion={themeVersion}
        onJoinCode={async (code) => {
          await joinSessionByCode(code);
        }}
        onClose={() => setIsJoinModalVisible(false)}
      />

      {/* Multi-Session Switcher Modal */}
      <SessionSwitcherModal
        visible={isSessionSwitcherVisible}
        sessions={sessions}
        activeSessionId={activeSession?.id ?? null}
        currentUserId={authUser?.id ?? null}
        entitlements={entitlements}
        isAuthenticated={Boolean(authUser)}
        busy={isActionBusy}
        androidBottomInset={androidBottomInset}
        themeVersion={themeVersion}
        onSelectSession={(id) => void switchSession(id)}
        onCreateSession={async (name) => {
          await createNewSession(name);
        }}
        onOpenJoinModal={handleOpenJoinTeamModal}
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
        initialScreen={userMenuInitialScreen}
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
