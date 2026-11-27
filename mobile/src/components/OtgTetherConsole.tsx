import React from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import {
  BoltIcon,
  DownloadTrayIcon,
  RefreshIcon,
  UsbCableIcon,
} from './Icons';
import { ConnectionEmptyCard } from './ConnectionEmptyCard';
import { styles } from '../styles/appStyles';
import { colors } from '../theme/tokens';
import type { UsbCameraStatus } from '../types';

interface OtgTetherConsoleProps {
  visible: boolean;
  usbCameraStatus: UsbCameraStatus;
  isOtgLiveEnabled: boolean;
  otgDirectoryUri: string | null;
  uploading: boolean;
  statusMessage: string;
  isSyncingCamera: boolean;
  busy?: boolean;
  onToggleOtgLive: () => void;
  onConnectOtg: () => void;
  onSelectOtgFolder: () => void;
  onSyncCameraPhotos: () => void;
  onOpenGuide: () => void;
}

export const OtgTetherConsole: React.FC<OtgTetherConsoleProps> = ({
  visible,
  usbCameraStatus,
  isOtgLiveEnabled,
  otgDirectoryUri,
  uploading,
  statusMessage,
  isSyncingCamera,
  busy = false,
  onToggleOtgLive,
  onConnectOtg,
  onSelectOtgFolder,
  onSyncCameraPhotos,
  onOpenGuide,
}) => {
  if (!visible) {
    return null;
  }

  const locked = Boolean(busy || uploading || isSyncingCamera);

  const hasUsbActivity =
    usbCameraStatus.connected ||
    Boolean(usbCameraStatus.usbAttached) ||
    Boolean(otgDirectoryUri) ||
    (usbCameraStatus.status !== 'NO_USB_DEVICE' &&
      usbCameraStatus.status !== 'UNSUPPORTED_PLATFORM');

  // Clean Empty / Unconnected State when no USB OTG cable or Hub is plugged in yet
  if (!hasUsbActivity) {
    return (
      <ConnectionEmptyCard
        icon={<UsbCableIcon size={22} color={colors.textPrimary} />}
        title="Chưa kết nối máy ảnh OTG"
        subtitle="Cắm cáp USB hoặc đầu đọc thẻ vào điện thoại."
        primaryLabel="Quét kết nối OTG"
        primaryA11yLabel="Quét kết nối USB OTG"
        primaryIcon={<RefreshIcon size={16} color={colors.textInverse} />}
        primaryDisabled={locked}
        guideDisabled={locked}
        onPrimaryPress={onConnectOtg}
        onOpenGuide={onOpenGuide}
        guideA11yLabel="Xem hướng dẫn cắm USB OTG"
      />
    );
  }

  // Pending / Hub-only / Mass-storage / Error state while physical USB OTG hardware is plugged in
  if (!usbCameraStatus.connected) {
    let headline = `USB OTG • ${usbCameraStatus.deviceName ?? 'Thiết bị'}`;
    let subtext =
      usbCameraStatus.error || 'Bấm Kết nối để cấp quyền USB.';

    if (
      usbCameraStatus.status === 'REQUESTING_PERMISSION' ||
      usbCameraStatus.status === 'PERMISSION_DENIED'
    ) {
      headline = `Chờ cấp quyền USB`;
      subtext = 'Bấm Cho phép trên thông báo hệ thống rồi thử lại.';
    } else if (usbCameraStatus.status === 'HUB_ONLY') {
      headline = 'Đã nhận Hub • Chưa thấy máy ảnh';
      subtext = 'Bật máy ảnh, tắt Wi-Fi trong máy & kiểm tra cáp data.';
    } else if (usbCameraStatus.status === 'MASS_STORAGE' || otgDirectoryUri) {
      headline = otgDirectoryUri
        ? 'Đang theo dõi thư mục OTG'
        : `Thẻ nhớ USB • ${usbCameraStatus.deviceName ?? 'OTG'}`;
      subtext = otgDirectoryUri
        ? 'Ảnh mới trong thư mục sẽ tự động lên QR.'
        : Platform.OS === 'ios'
          ? usbCameraStatus.error ||
            'Chọn thư mục DCIM trên đầu đọc thẻ để tự đồng bộ.'
          : 'Chọn thư mục DCIM trên thẻ nhớ để tự đồng bộ.';
    }

    return (
      <View style={[styles.tetherConsole, styles.tetherConsoleWarning]}>
        <View style={styles.otgHeaderRow}>
          <View style={styles.otgTitleCol}>
            <View style={styles.otgStatusHeadlineRow}>
              <View style={[styles.statusDot, styles.dotWarning]} />
              <Text style={styles.otgHeadline} numberOfLines={1}>
                {headline}
              </Text>
            </View>
            <Text style={styles.otgSubtext}>{subtext}</Text>
            {Boolean(usbCameraStatus.diagnosticInfo) && (
              <Text style={styles.otgDiagnosticText} numberOfLines={2}>
                {`USB: ${usbCameraStatus.diagnosticInfo}`}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.otgActionButtonsRow}>
          <Pressable
            onPress={onConnectOtg}
            disabled={locked}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.otgPrimaryBtn,
              { backgroundColor: colors.accent },
              locked && styles.otgBtnDisabled,
              pressed && styles.primaryPressed,
            ]}
          >
            <UsbCableIcon size={16} color={colors.textInverse} />
            <Text style={styles.otgPrimaryBtnText}>
              {usbCameraStatus.status === 'REQUESTING_PERMISSION' ||
              usbCameraStatus.status === 'PERMISSION_DENIED'
                ? 'Cấp quyền & Kết nối OTG'
                : 'Quét lại OTG'}
            </Text>
          </Pressable>

          <Pressable
            onPress={otgDirectoryUri ? onSyncCameraPhotos : onSelectOtgFolder}
            disabled={locked}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.otgSecondaryBtn,
              locked && styles.otgBtnDisabled,
              pressed && styles.subtlePressed,
            ]}
          >
            <DownloadTrayIcon size={16} color={colors.textPrimary} />
            <Text style={styles.otgSecondaryBtnText}>
              {otgDirectoryUri ? 'Sync ảnh thẻ OTG' : 'Chọn thư mục OTG'}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.tetherConsole, styles.tetherConsoleConnected]}>
      <View style={styles.otgHeaderRow}>
        <View style={styles.otgTitleCol}>
          <View style={styles.otgStatusHeadlineRow}>
            <View style={[styles.statusDot, styles.dotLive]} />
            <Text style={styles.otgHeadline} numberOfLines={1}>
              {`OTG • ${usbCameraStatus.deviceName ?? 'Máy ảnh'}`}
            </Text>
          </View>

          <Text style={styles.otgSubtext} numberOfLines={1}>
            {usbCameraStatus.noMemoryCard
              ? 'Không thẻ nhớ • Tự đồng bộ từ RAM máy ảnh'
              : `Thẻ nhớ: ${usbCameraStatus.totalPhotosOnCard} ảnh • Tự đồng bộ khi chụp`}
          </Text>
        </View>

        <Pressable
          onPress={onToggleOtgLive}
          disabled={locked}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="switch"
          accessibilityState={{ checked: isOtgLiveEnabled }}
          accessibilityLabel="Tự động đồng bộ ảnh qua cáp OTG"
          style={[
            styles.otgToggleBtn,
            isOtgLiveEnabled
              ? styles.otgToggleBtnOn
              : styles.otgToggleBtnOff,
            locked && styles.otgBtnDisabled,
          ]}
        >
          <BoltIcon
            size={13}
            color={
              isOtgLiveEnabled ? colors.textInverse : colors.textSecondary
            }
          />
          <Text
            style={[
              styles.otgToggleBtnText,
              isOtgLiveEnabled && styles.otgToggleBtnTextOn,
            ]}
          >
            {isOtgLiveEnabled ? 'AUTO ON' : 'TẮT'}
          </Text>
        </Pressable>
      </View>

      {/* Single primary Sync button: compares card photos vs uploaded session photos and uploads missing ones */}
      <View style={styles.otgActionButtonsRow}>
        <Pressable
          onPress={onSyncCameraPhotos}
          disabled={locked}
          accessibilityRole="button"
          accessibilityLabel="Sync ảnh mới nhất từ máy ảnh"
          style={({ pressed }) => [
            styles.otgPrimaryBtn,
            pressed && styles.primaryPressed,
            locked && styles.otgBtnDisabled,
          ]}
        >
          <DownloadTrayIcon size={16} color={colors.textInverse} />
          <Text style={styles.otgPrimaryBtnText}>
            {isSyncingCamera ? 'Đang đồng bộ...' : 'Sync ảnh mới'}
          </Text>
        </Pressable>
      </View>

      {/* Fixed-height single-line Status Footer to avoid layout jump during shooting */}
      <View style={styles.consoleStatusFooter}>
        <Text style={styles.statusLineText} numberOfLines={1}>
          {statusMessage}
        </Text>
      </View>
    </View>
  );
};
