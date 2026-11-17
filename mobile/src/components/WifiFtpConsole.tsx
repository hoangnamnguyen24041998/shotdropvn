import React, { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { DownloadTrayIcon, WifiSignalIcon } from './Icons';
import { styles } from '../styles/appStyles';
import { colors } from '../theme/tokens';
import type { WifiFtpStatus } from '../types';

interface WifiFtpConsoleProps {
  wifiFtpStatus: WifiFtpStatus;
  isWifiFtpEnabled: boolean;
  isAvailable: boolean;
  uploading: boolean;
  failedWifiCount: number;
  onToggleWifiFtp: () => void;
  onRefreshStatus: () => void;
  onRetryFailed: () => void;
}

export const WifiFtpConsole: React.FC<WifiFtpConsoleProps> = ({
  wifiFtpStatus,
  isWifiFtpEnabled,
  isAvailable,
  uploading,
  failedWifiCount,
  onToggleWifiFtp,
  onRefreshStatus,
  onRetryFailed,
}) => {
  const [showGuide, setShowGuide] = useState<boolean>(false);

  if (Platform.OS !== 'android' || !isAvailable) {
    return null;
  }

  const isRunning = isWifiFtpEnabled && wifiFtpStatus.running;
  const hasIp = Boolean(wifiFtpStatus.primaryIp);

  // Compact single-row collapsed state when user explicitly turns Wi-Fi FTP OFF
  if (!isWifiFtpEnabled) {
    return (
      <View style={[styles.tetherConsole, styles.wifiConsoleCompact]}>
        <View style={styles.otgHeaderRow}>
          <View style={styles.otgTitleCol}>
            <View style={styles.otgStatusHeadlineRow}>
              <View style={[styles.statusDot, styles.dotStandby]} />
              <Text style={styles.otgHeadline} numberOfLines={1}>
                Wi-Fi Canon (FTP) • Đang tắt
              </Text>
            </View>
            <Text style={styles.otgSubtext} numberOfLines={1}>
              Bật để nhận ảnh tự động từ Canon FTP Transfer → QR
            </Text>
          </View>

          <Pressable
            onPress={onToggleWifiFtp}
            hitSlop={8}
            accessibilityRole="switch"
            accessibilityState={{ checked: false }}
            style={[styles.otgToggleBtn, styles.otgToggleBtnOff]}
          >
            <WifiSignalIcon size={13} color={colors.textSecondary} />
            <Text style={styles.otgToggleBtnText}>BẬT FTP</Text>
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
      : hasIp
        ? 'Wi-Fi Canon FTP'
        : 'Wi-Fi FTP • Chờ mạng';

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

          <Text style={styles.otgSubtext} numberOfLines={2}>
            {wifiFtpStatus.error
              ? wifiFtpStatus.error
              : wifiFtpStatus.lastFilename
                ? `Mới nhận: ${wifiFtpStatus.lastFilename} → tự đẩy lên QR.`
                : hasIp
                  ? 'Sẵn sàng — bật FTP Transfer trên Canon & chụp để tự động đẩy lên QR.'
                  : 'Bật Điểm phát sóng (Hotspot) để giữ 4G/5G up server, hoặc nối chung Wi-Fi với máy ảnh.'}
          </Text>
        </View>

        <Pressable
          onPress={onToggleWifiFtp}
          hitSlop={8}
          accessibilityRole="switch"
          accessibilityState={{ checked: true }}
          accessibilityLabel="Bật hoặc tắt nhận ảnh Canon Wi-Fi FTP"
          style={[styles.otgToggleBtn, styles.otgToggleBtnOn]}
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
            {`IP khác trên máy: ${wifiFtpStatus.allIps.slice(1).join(', ')}`}
          </Text>
        )}
      </View>

      <View style={styles.otgActionButtonsRow}>
        <Pressable
          onPress={onRefreshStatus}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.otgSecondaryBtn,
            pressed && styles.subtlePressed,
          ]}
        >
          <WifiSignalIcon size={15} color={colors.textPrimary} />
          <Text style={styles.otgSecondaryBtnText}>Làm mới IP</Text>
        </Pressable>

        <Pressable
          onPress={() => setShowGuide((prev) => !prev)}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.otgSecondaryBtn,
            pressed && styles.subtlePressed,
          ]}
        >
          <Text style={styles.otgSecondaryBtnText}>
            {showGuide ? 'Ẩn hướng dẫn' : 'Cài đặt trên Canon'}
          </Text>
        </Pressable>
      </View>

      {failedWifiCount > 0 && (
        <Pressable
          onPress={onRetryFailed}
          disabled={uploading}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.otgPrimaryBtn,
            uploading && styles.otgBtnDisabled,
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

      {showGuide && (
        <View style={styles.wifiGuideBox}>
          <Text style={styles.wifiGuideStep}>
            1. Bật <Text style={styles.wifiGuideBold}>Điểm phát sóng (Hotspot)</Text> trên điện thoại để máy giữ 4G/5G up server, rồi cho Canon nối vào Wi-Fi Hotspot này (hoặc nối cả 2 vào cùng 1 router Wi-Fi).
          </Text>
          <Text style={styles.wifiGuideStep}>
            2. Trên Canon: vào{' '}
            <Text style={styles.wifiGuideBold}>
              Wi-Fi / Communication → FTP transfer
            </Text>{' '}
            → chọn <Text style={styles.wifiGuideBold}>FTP</Text>, nhập Address{' '}
            <Text style={styles.wifiGuideBold}>
              {wifiFtpStatus.primaryIp ?? '192.168.x.x'}
            </Text>
            , Port <Text style={styles.wifiGuideBold}>{wifiFtpStatus.port}</Text>,
            Passive Mode <Text style={styles.wifiGuideBold}>Enable</Text>.
          </Text>
          <Text style={styles.wifiGuideStep}>
            3. Login: nhập User{' '}
            <Text style={styles.wifiGuideBold}>{wifiFtpStatus.username}</Text>,
            Pass{' '}
            <Text style={styles.wifiGuideBold}>{wifiFtpStatus.password}</Text>{' '}
            (hoặc Anonymous).
          </Text>
          <Text style={styles.wifiGuideStep}>
            4. Bật <Text style={styles.wifiGuideBold}>Automatic transfer</Text>{' '}
            trên Canon → mỗi lần bấm chụp, ảnh JPEG tự gửi qua Wi-Fi vào app và lên mã QR ngay.
          </Text>
        </View>
      )}
    </View>
  );
};
