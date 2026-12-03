import React, { useCallback, useMemo } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { OtgTetherConsole } from './OtgTetherConsole';
import { WifiFtpConsole } from './WifiFtpConsole';
import {
  BookGuideIcon,
  ChevronRightIcon,
  QrViewfinderIcon,
  UsbCableIcon,
  WifiSignalIcon,
} from './Icons';
import type { ConnectionMode } from './ConnectionGuideModal';
import { styles as appStyles } from '../styles/appStyles';
import { colors, radii, spacing } from '../theme/tokens';
import type {
  ActiveSession,
  UsbCameraStatus,
  WifiFtpStatus,
} from '../types';

interface ConnectCameraScreenProps {
  connectionMode: ConnectionMode;
  onChangeConnectionMode: (mode: ConnectionMode) => void;
  activeSession: ActiveSession | null;
  usbCameraStatus: UsbCameraStatus;
  isOtgLiveEnabled: boolean;
  otgDirectoryUri: string | null;
  wifiFtpStatus: WifiFtpStatus;
  isWifiFtpEnabled: boolean;
  isNativeWifiFtpAvailable: boolean;
  failedWifiCount: number;
  uploading: boolean;
  statusMessage: string | null;
  isSyncingCamera: boolean;
  busy: boolean;
  bottomPadding: number;
  themeVersion: number;
  onToggleOtgLive: () => void;
  onConnectOtg: () => Promise<void>;
  onSelectOtgFolder: () => Promise<void>;
  onSyncCameraPhotos: () => void;
  onToggleWifiFtp: () => void;
  onRefreshWifiStatus: () => void;
  onRetryFailedWifi: () => void;
  onOpenGuide: () => void;
  onJumpToSessionTab: () => void;
}

export const ConnectCameraScreen: React.FC<ConnectCameraScreenProps> = ({
  connectionMode,
  onChangeConnectionMode,
  activeSession,
  usbCameraStatus,
  isOtgLiveEnabled,
  otgDirectoryUri,
  wifiFtpStatus,
  isWifiFtpEnabled,
  isNativeWifiFtpAvailable,
  failedWifiCount,
  uploading,
  statusMessage,
  isSyncingCamera,
  busy,
  bottomPadding,
  themeVersion,
  onToggleOtgLive,
  onConnectOtg,
  onSelectOtgFolder,
  onSyncCameraPhotos,
  onToggleWifiFtp,
  onRefreshWifiStatus,
  onRetryFailedWifi,
  onOpenGuide,
  onJumpToSessionTab,
}) => {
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
