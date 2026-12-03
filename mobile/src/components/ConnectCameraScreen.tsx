import React, { useCallback, useMemo } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  useAppAuthContext,
  useAppSessionSyncContext,
  useAppUiContext,
} from '../contexts/AppProvider';
import { OtgTetherConsole } from './OtgTetherConsole';
import { WifiFtpConsole } from './WifiFtpConsole';
import {
  BookGuideIcon,
  ChevronRightIcon,
  QrViewfinderIcon,
  UsbCableIcon,
  WifiSignalIcon,
} from './Icons';
import { styles as appStyles } from '../styles/appStyles';
import { colors, radii, spacing } from '../theme/tokens';

export const ConnectCameraScreen: React.FC = () => {
  const {
    floatingBarTotalClearance: bottomPadding,
    themeVersion,
    isActionBusy: busy,
    requireAuth,
    setIsGuideVisible,
    setActiveTab,
  } = useAppUiContext();

  const { user: authUser } = useAppAuthContext();

  const {
    connectionMode,
    setConnectionMode: onChangeConnectionMode,
    activeSession,
    usbCameraStatus,
    isOtgLiveEnabled: rawOtgLiveEnabled,
    setIsOtgLiveEnabled,
    otgDirectoryUri,
    handleConnectUsbOtgCamera,
    handleSelectOtgFolder,
    wifiFtpStatus,
    isWifiFtpEnabled: rawWifiFtpEnabled,
    isNativeWifiFtpAvailable,
    toggleWifiFtpEnabled,
    refreshWifiFtpStatus,
    failedWifiCount,
    uploading,
    statusMessage,
    isSyncingCamera,
    handleSyncCameraPhotos,
    handleRetryFailedWifiPhotos,
  } = useAppSessionSyncContext();

  const isOtgLiveEnabled = rawOtgLiveEnabled && Boolean(authUser);
  const isWifiFtpEnabled = rawWifiFtpEnabled && Boolean(authUser);

  const onToggleOtgLive = useCallback(() => {
    if (
      !requireAuth(
        'Vui lòng đăng nhập tài khoản để bật tự động đẩy ảnh USB OTG.'
      )
    ) {
      return;
    }
    setIsOtgLiveEnabled((prev) => !prev);
  }, [requireAuth, setIsOtgLiveEnabled]);

  const onConnectOtg = useCallback(async () => {
    if (
      !requireAuth(
        'Vui lòng đăng nhập tài khoản để kết nối máy ảnh USB OTG.'
      )
    ) {
      return;
    }
    await handleConnectUsbOtgCamera();
  }, [handleConnectUsbOtgCamera, requireAuth]);

  const onSelectOtgFolder = useCallback(async () => {
    if (
      !requireAuth('Vui lòng đăng nhập tài khoản để chọn thư mục USB OTG.')
    ) {
      return;
    }
    await handleSelectOtgFolder();
  }, [handleSelectOtgFolder, requireAuth]);

  const onSyncCameraPhotos = useCallback(() => {
    if (
      !requireAuth(
        'Vui lòng đăng nhập tài khoản để đồng bộ ảnh từ máy ảnh.'
      )
    ) {
      return;
    }
    void handleSyncCameraPhotos();
  }, [handleSyncCameraPhotos, requireAuth]);

  const onToggleWifiFtp = useCallback(() => {
    if (
      !requireAuth('Vui lòng đăng nhập tài khoản để bật máy chủ Wi-Fi FTP.')
    ) {
      return;
    }
    toggleWifiFtpEnabled();
  }, [requireAuth, toggleWifiFtpEnabled]);

  const onRefreshWifiStatus = useCallback(() => {
    if (
      !requireAuth(
        'Vui lòng đăng nhập tài khoản để kiểm tra kết nối Wi-Fi FTP.'
      )
    ) {
      return;
    }
    void refreshWifiFtpStatus();
  }, [refreshWifiFtpStatus, requireAuth]);

  const onRetryFailedWifi = useCallback(() => {
    if (
      !requireAuth('Vui lòng đăng nhập tài khoản để đẩy lại ảnh Wi-Fi FTP.')
    ) {
      return;
    }
    void handleRetryFailedWifiPhotos();
  }, [handleRetryFailedWifiPhotos, requireAuth]);

  const onOpenGuide = useCallback(
    () => setIsGuideVisible(true),
    [setIsGuideVisible]
  );
  const onJumpToSessionTab = useCallback(
    () => setActiveTab('session'),
    [setActiveTab]
  );

  const localStyles = useMemo(() => createLocalStyles(), [themeVersion]);
  const isOtgConnected = usbCameraStatus.connected || Boolean(otgDirectoryUri);
  const isWifiRunning = isWifiFtpEnabled && wifiFtpStatus.running;
  const handleSelectOtg = useCallback(
    () => onChangeConnectionMode('otg'),
    [onChangeConnectionMode]
  );
  const handleSelectWifi = useCallback(
    () => onChangeConnectionMode('wifi'),
    [onChangeConnectionMode]
  );

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        localStyles.scrollContent,
        { paddingBottom: bottomPadding },
      ]}
    >
      {/* Active Session Target Strip */}
      <Pressable
        onPress={onJumpToSessionTab}
        accessibilityRole="button"
        accessibilityLabel={
          activeSession
            ? `Đang đẩy ảnh vào phiên ${activeSession.event_name}`
            : 'Mở tab Phiên QR'
        }
        style={({ pressed }) => [
          localStyles.sessionTargetRow,
          pressed && localStyles.pressed,
        ]}
      >
        <View
          style={[
            localStyles.targetIconBox,
            activeSession && localStyles.targetIconBoxLive,
          ]}
        >
          <QrViewfinderIcon
            size={18}
            color={activeSession ? colors.liveDark : colors.textSecondary}
          />
        </View>
        <View style={localStyles.targetTextCol}>
          <Text style={localStyles.targetTitle} numberOfLines={1}>
            {activeSession
              ? `Đẩy ảnh vào: ${activeSession.event_name}`
              : 'Chưa có phiên QR đang mở'}
          </Text>
          <Text style={localStyles.targetSub} numberOfLines={1}>
            {activeSession
              ? `Mã ${(activeSession.pairing_code || activeSession.qr_code_hash).toUpperCase()} • Chạm để xem QR`
              : 'Ảnh đầu tiên chụp từ máy ảnh sẽ tự tạo mã QR mới'}
          </Text>
        </View>
        <ChevronRightIcon size={16} color={colors.textMuted} />
      </Pressable>

      {/* Connection Mode Switcher + Guide */}
      <View style={appStyles.modeToolbar}>
        <View style={appStyles.modeSegmentTrack} accessibilityRole="tablist">
          <Pressable
            onPress={handleSelectOtg}
            disabled={busy}
            accessibilityRole="tab"
            accessibilityState={{ selected: connectionMode === 'otg' }}
            accessibilityLabel="Chế độ cắm cáp USB OTG"
            style={[
              appStyles.modeSegmentBtn,
              connectionMode === 'otg' && appStyles.modeSegmentBtnActive,
              busy && appStyles.btnDisabled,
            ]}
          >
            <UsbCableIcon
              size={15}
              color={
                connectionMode === 'otg'
                  ? colors.textPrimary
                  : colors.textSecondary
              }
            />
            <Text
              style={[
                appStyles.modeSegmentText,
                connectionMode === 'otg' && appStyles.modeSegmentTextActive,
              ]}
            >
              USB OTG
            </Text>
            {isOtgConnected && <View style={appStyles.modeLiveDot} />}
          </Pressable>

          <Pressable
            onPress={handleSelectWifi}
            disabled={busy}
            accessibilityRole="tab"
            accessibilityState={{ selected: connectionMode === 'wifi' }}
            accessibilityLabel="Chế độ Wi-Fi Canon FTP"
            style={[
              appStyles.modeSegmentBtn,
              connectionMode === 'wifi' && appStyles.modeSegmentBtnActive,
              busy && appStyles.btnDisabled,
            ]}
          >
            <WifiSignalIcon
              size={15}
              color={
                connectionMode === 'wifi'
                  ? colors.textPrimary
                  : colors.textSecondary
              }
            />
            <Text
              style={[
                appStyles.modeSegmentText,
                connectionMode === 'wifi' && appStyles.modeSegmentTextActive,
              ]}
            >
              Wi-Fi FTP
            </Text>
            {isWifiRunning && <View style={appStyles.modeLiveDot} />}
          </Pressable>
        </View>

        <Pressable
          onPress={onOpenGuide}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Xem hướng dẫn kết nối máy ảnh"
          style={({ pressed }) => [
            appStyles.guidePillBtn,
            busy && appStyles.btnDisabled,
            pressed && appStyles.subtlePressed,
          ]}
        >
          <BookGuideIcon size={16} color={colors.textPrimary} />
          <Text style={appStyles.guidePillText}>Hướng dẫn</Text>
        </Pressable>
      </View>

      {/* Consoles */}
      <OtgTetherConsole
        visible={connectionMode === 'otg'}
        usbCameraStatus={usbCameraStatus}
        isOtgLiveEnabled={isOtgLiveEnabled}
        otgDirectoryUri={otgDirectoryUri}
        uploading={uploading}
        statusMessage={statusMessage ?? ''}
        isSyncingCamera={isSyncingCamera}
        busy={busy}
        onToggleOtgLive={onToggleOtgLive}
        onConnectOtg={onConnectOtg}
        onSelectOtgFolder={onSelectOtgFolder}
        onSyncCameraPhotos={onSyncCameraPhotos}
        onOpenGuide={onOpenGuide}
      />

      <WifiFtpConsole
        visible={connectionMode === 'wifi'}
        wifiFtpStatus={wifiFtpStatus}
        isWifiFtpEnabled={isWifiFtpEnabled}
        isAvailable={isNativeWifiFtpAvailable}
        uploading={uploading}
        busy={busy}
        failedWifiCount={failedWifiCount}
        onToggleWifiFtp={onToggleWifiFtp}
        onRefreshStatus={onRefreshWifiStatus}
        onRetryFailed={onRetryFailedWifi}
        onOpenGuide={onOpenGuide}
      />
    </ScrollView>
  );
};

function createLocalStyles() {
  return StyleSheet.create({
    scrollContent: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      gap: spacing.md,
    },
    sessionTargetRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.lg,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      minHeight: 60,
    },
    targetIconBox: {
      width: 38,
      height: 38,
      borderRadius: radii.md,
      backgroundColor: colors.subtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    targetIconBoxLive: {
      backgroundColor: colors.liveSoft,
      borderWidth: 1,
      borderColor: colors.liveBorder,
    },
    targetTextCol: {
      flex: 1,
      gap: 2,
    },
    targetTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    targetSub: {
      fontSize: 12.5,
      color: colors.textSecondary,
    },
    pressed: {
      opacity: 0.78,
    },
  });
}
