import React from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  BookGuideIcon,
  DownloadTrayIcon,
  RefreshIcon,
  WifiSignalIcon,
} from './Icons';
import { ConnectionEmptyCard } from './ConnectionEmptyCard';
import { styles } from '../styles/appStyles';
import { colors } from '../theme/tokens';
import type { WifiFtpStatus } from '../types';

interface WifiFtpConsoleProps {
  visible: boolean;
  wifiFtpStatus: WifiFtpStatus;
  isWifiFtpEnabled: boolean;
  isAvailable: boolean;
  uploading: boolean;
  busy?: boolean;
  failedWifiCount: number;
  onToggleWifiFtp: () => void;
  onRefreshStatus: () => void;
  onRetryFailed: () => void;
  onOpenGuide: () => void;
}

export const WifiFtpConsole: React.FC<WifiFtpConsoleProps> = ({
  visible,
  wifiFtpStatus,
  isWifiFtpEnabled,
  isAvailable,
  uploading,
  busy = false,
  failedWifiCount,
  onToggleWifiFtp,
  onRefreshStatus,
  onRetryFailed,
  onOpenGuide,
}) => {
  if (!visible || !isAvailable) {
    return null;
  }

  const locked = Boolean(busy || uploading);
  const isRunning = isWifiFtpEnabled && wifiFtpStatus.running;
  const hasIp = Boolean(wifiFtpStatus.primaryIp);

  // Clean Empty / Unconnected UI when user hasn't enabled Wi-Fi FTP connect mode yet
  if (!isWifiFtpEnabled) {
    return (
      <ConnectionEmptyCard
        icon={<WifiSignalIcon size={22} color={colors.textPrimary} />}
        title="Wi-Fi Canon FTP"
        subtitle="Nhận ảnh không dây từ máy ảnh có FTP Transfer."
        primaryLabel="Bật Wi-Fi FTP"
        primaryA11yLabel="Bật kết nối Wi-Fi FTP"
        primaryIcon={<WifiSignalIcon size={16} color={colors.textInverse} />}
        primaryDisabled={locked}
        guideDisabled={locked}
        onPrimaryPress={onToggleWifiFtp}
        onOpenGuide={onOpenGuide}
        guideA11yLabel="Xem hướng dẫn kết nối Wi-Fi Canon"
      />
    );
  }

  // Enabled, but no Hotspot / Wi-Fi LAN IP detected yet -> clean waiting empty state
  if (isRunning && !hasIp && !wifiFtpStatus.error) {
    return (
      <View style={[styles.tetherConsole, styles.tetherConsoleWarning]}>
        <View style={styles.otgHeaderRow}>
          <View style={styles.otgTitleCol}>
            <View style={styles.otgStatusHeadlineRow}>
              <View style={[styles.statusDot, styles.dotWarning]} />
              <Text style={styles.otgHeadline} numberOfLines={1}>
                Wi-Fi FTP • Chưa có IP
              </Text>
            </View>
            <Text style={styles.otgSubtext}>
              Bật Điểm phát sóng hoặc kết nối chung Wi-Fi với máy ảnh.
            </Text>
          </View>

          <Pressable
            onPress={onToggleWifiFtp}
            disabled={locked}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="switch"
            accessibilityState={{ checked: true }}
            accessibilityLabel="Tắt chế độ nhận ảnh Wi-Fi FTP"
            style={[
              styles.otgToggleBtn,
              styles.otgToggleBtnOn,
              locked && styles.otgBtnDisabled,
            ]}
          >
            <WifiSignalIcon size={13} color={colors.textInverse} />
            <Text style={[styles.otgToggleBtnText, styles.otgToggleBtnTextOn]}>
              BẬT
            </Text>
          </Pressable>
        </View>

        <View style={styles.otgActionButtonsRow}>
          <Pressable
            onPress={onRefreshStatus}
            disabled={locked}
            accessibilityRole="button"
            accessibilityLabel="Làm mới địa chỉ IP Wi-Fi"
            style={({ pressed }) => [
              styles.otgPrimaryBtn,
              locked && styles.otgBtnDisabled,
              pressed && styles.primaryPressed,
            ]}
          >
            <RefreshIcon size={16} color={colors.textInverse} />
            <Text style={styles.otgPrimaryBtnText}>Làm mới IP</Text>
          </Pressable>

          <Pressable
            onPress={onOpenGuide}
            disabled={locked}
            accessibilityRole="button"
            accessibilityLabel="Xem hướng dẫn kết nối Wi-Fi Canon"
            style={({ pressed }) => [
              styles.otgSecondaryBtn,
              locked && styles.otgBtnDisabled,
              pressed && styles.subtlePressed,
            ]}
          >
            <BookGuideIcon size={16} color={colors.textPrimary} />
            <Text style={styles.otgSecondaryBtnText}>Hướng dẫn</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const cardVariant = wifiFtpStatus.error
    ? styles.tetherConsoleWarning
    : isRunning && hasIp
      ? styles.tetherConsoleConnected
      : styles.tetherConsoleWarning;

  const headline = wifiFtpStatus.error
    ? 'Lỗi Wi-Fi FTP'
    : wifiFtpStatus.receivedCount > 0
      ? `Wi-Fi FTP • Đã nhận ${wifiFtpStatus.receivedCount}`
      : 'Wi-Fi Canon FTP';

  return (
    <View style={[styles.tetherConsole, cardVariant]}>
      <View style={styles.otgHeaderRow}>
        <View style={styles.otgTitleCol}>
          <View style={styles.otgStatusHeadlineRow}>
            <View
              style={[
                styles.statusDot,
                isRunning && hasIp ? styles.dotLive : styles.dotWarning,
              ]}
            />
            <Text style={styles.otgHeadline} numberOfLines={1}>
              {headline}
            </Text>
          </View>

          <Text style={styles.otgSubtext} numberOfLines={1}>
            {wifiFtpStatus.error
              ? wifiFtpStatus.error
              : wifiFtpStatus.lastFilename
                ? `Mới nhận: ${wifiFtpStatus.lastFilename}`
                : 'Bật FTP Transfer trên máy ảnh để tự đẩy lên QR.'}
          </Text>
        </View>

        <Pressable
          onPress={onToggleWifiFtp}
          disabled={locked}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="switch"
          accessibilityState={{ checked: true }}
          accessibilityLabel="Bật hoặc tắt nhận ảnh Canon Wi-Fi FTP"
          style={[
            styles.otgToggleBtn,
            styles.otgToggleBtnOn,
            locked && styles.otgBtnDisabled,
          ]}
        >
          <WifiSignalIcon size={13} color={colors.textInverse} />
          <Text style={[styles.otgToggleBtnText, styles.otgToggleBtnTextOn]}>
            AUTO ON
          </Text>
        </Pressable>
      </View>

      {/* Connection Credentials Card for Canon Camera FTP Setup */}
      <View style={styles.wifiEndpointBox}>
        <View style={styles.wifiEndpointRow}>
          <View style={styles.wifiEndpointCol}>
            <Text style={styles.wifiFieldLabel}>
              {wifiFtpStatus.isHotspotLikely
                ? 'IP MÁY CHỦ (HOTSPOT)'
                : 'IP MÁY CHỦ (WI-FI)'}
            </Text>
            <Text style={styles.wifiFieldValue}>
              {wifiFtpStatus.primaryIp ?? 'Chưa có IP Wi-Fi'}
            </Text>
          </View>

          <View style={styles.wifiEndpointMiniGroup}>
            <View style={styles.wifiMiniBadge}>
              <Text style={styles.wifiFieldLabel}>PORT</Text>
              <Text style={styles.wifiMiniValue}>{wifiFtpStatus.port}</Text>
            </View>
            <View style={styles.wifiMiniBadge}>
              <Text style={styles.wifiFieldLabel}>USER / PASS</Text>
              <Text style={styles.wifiMiniValue}>
                {wifiFtpStatus.username} / {wifiFtpStatus.password}
              </Text>
            </View>
          </View>
        </View>

        {wifiFtpStatus.allIps.length > 1 && (
          <Text style={styles.otgDiagnosticText} numberOfLines={1}>
            {`IP khác: ${wifiFtpStatus.allIps.slice(1).join(', ')}`}
          </Text>
        )}
      </View>

      <View style={styles.otgActionButtonsRow}>
        <Pressable
          onPress={onRefreshStatus}
          disabled={locked}
          accessibilityRole="button"
          accessibilityLabel="Làm mới địa chỉ IP Wi-Fi"
          style={({ pressed }) => [
            styles.otgSecondaryBtn,
            locked && styles.otgBtnDisabled,
            pressed && styles.subtlePressed,
          ]}
        >
          <RefreshIcon size={15} color={colors.textPrimary} />
          <Text style={styles.otgSecondaryBtnText}>Làm mới IP</Text>
        </Pressable>

        <Pressable
          onPress={onOpenGuide}
          disabled={locked}
          accessibilityRole="button"
          accessibilityLabel="Xem hướng dẫn cài đặt Canon FTP"
          style={({ pressed }) => [
            styles.otgSecondaryBtn,
            locked && styles.otgBtnDisabled,
            pressed && styles.subtlePressed,
          ]}
        >
          <BookGuideIcon size={15} color={colors.textPrimary} />
          <Text style={styles.otgSecondaryBtnText}>Hướng dẫn</Text>
        </Pressable>
      </View>

      {failedWifiCount > 0 && (
        <Pressable
          onPress={onRetryFailed}
          disabled={locked}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.otgPrimaryBtn,
            locked && styles.otgBtnDisabled,
            pressed && styles.primaryPressed,
          ]}
        >
          <DownloadTrayIcon size={16} color={colors.textInverse} />
          <Text style={styles.otgPrimaryBtnText}>
            {uploading
              ? 'Đang đẩy lại ảnh...'
              : `Đẩy lại ${failedWifiCount} ảnh Wi-Fi bị lỗi`}
          </Text>
        </Pressable>
      )}
    </View>
  );
};
