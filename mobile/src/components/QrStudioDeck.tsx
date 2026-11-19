import React from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  Share,
  Text,
  View,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import {
  CameraApertureIcon,
  CloseIcon,
  QrViewfinderIcon,
  ShareArrowIcon,
  UploadArrowIcon,
} from './Icons';
import { styles } from '../styles/appStyles';
import { colors } from '../theme/tokens';
import { buildGuestUrl } from '../lib/supabase';
import type { ActiveSession } from '../types';

interface QrStudioDeckProps {
  activeSession: ActiveSession | null;
  sessionsCount?: number;
  maxActiveSessions?: number;
  isAuthenticated?: boolean;
  sessionPhotosCount?: number;
  webOrigin: string;
  pulseAnim: Animated.Value;
  uploading: boolean;
  endingSession?: boolean;
  busy?: boolean;
  isOtgConnected: boolean;
  statusMessage: string;
  onPickPhotos: () => void;
  onOpenSessionSwitcher?: () => void;
  onEndSession: () => void;
}

export const QrStudioDeck: React.FC<QrStudioDeckProps> = ({
  activeSession,
  sessionsCount = 1,
  maxActiveSessions = 1,
  isAuthenticated = false,
  webOrigin,
  pulseAnim,
  uploading,
  endingSession = false,
  busy = false,
  isOtgConnected,
  statusMessage,
  onPickPhotos,
  onOpenSessionSwitcher,
  onEndSession,
}) => {
  const locked = Boolean(busy || uploading || endingSession);
  const guestUrl = activeSession
    ? buildGuestUrl(activeSession.qr_code_hash, webOrigin)
    : '';

  const handleShareQrLink = async () => {
    if (!activeSession) return;
    try {
      await Share.share({
        title: activeSession.event_name,
        message: `Nhận ảnh sự kiện tại: ${guestUrl}`,
        url: guestUrl,
      });
    } catch {
      // Ignore share cancel
    }
  };

  return (
    <View style={styles.sessionCard}>
      {activeSession ? (
        <View style={styles.activeSessionBox}>
          <View style={styles.sessionTopRow}>
            <View style={styles.sessionIdentityCol}>
              <Text style={styles.sessionHashText}>
                #{activeSession.qr_code_hash}
              </Text>
              <Text style={styles.sessionEventName} numberOfLines={1}>
                {activeSession.event_name}
              </Text>
            </View>
            {isAuthenticated && onOpenSessionSwitcher && (
              <Pressable
                onPress={onOpenSessionSwitcher}
                disabled={locked}
                accessibilityRole="button"
                accessibilityLabel="Chuyển hoặc tạo thêm phiên chụp"
                style={({ pressed }) => [
                  styles.sessionSwitchPill,
                  locked && styles.btnDisabled,
                  pressed && styles.subtlePressed,
                ]}
              >
                <Text style={styles.sessionSwitchPillText}>
                  Phiên ({sessionsCount}/{maxActiveSessions})
                </Text>
              </Pressable>
            )}
          </View>

          {Boolean(activeSession.pairing_code) && (
            <Pressable
              onPress={() =>
                void Share.share({
                  message: `Mã ghép ShotDrop Desktop: ${activeSession.pairing_code} (Phiên #${activeSession.qr_code_hash})`,
                }).catch(() => undefined)
              }
              disabled={locked}
              accessibilityRole="button"
              accessibilityLabel="Chia sẻ mã ghép Desktop"
              style={({ pressed }) => [
                styles.pairingChip,
                locked && styles.btnDisabled,
                pressed && styles.subtlePressed,
              ]}
            >
              <Text style={styles.pairingChipText}>
                Desktop: {activeSession.pairing_code}
              </Text>
            </Pressable>
          )}

          {/* Precision QR Viewfinder Frame */}
          <View style={styles.qrOuterStage}>
            <View style={[styles.qrCorner, styles.qrCornerTL]} />
            <View style={[styles.qrCorner, styles.qrCornerTR]} />
            <View style={[styles.qrCorner, styles.qrCornerBL]} />
            <View style={[styles.qrCorner, styles.qrCornerBR]} />

            <View style={styles.qrFrame}>
              <QRCode
                value={guestUrl}
                size={190}
                color={colors.textPrimary}
                backgroundColor={colors.surface}
              />
            </View>
          </View>

          {/* Pulsing Live Sync Banner */}
          <Animated.View
            style={[styles.pulsingBanner, { opacity: pulseAnim }]}
          >
            <View style={styles.dotLive} />
            <Text style={styles.pulsingBannerText}>
              Phiên đang mở • Sẵn sàng nhận ảnh
            </Text>
          </Animated.View>

          <Pressable
            onPress={onPickPhotos}
            disabled={locked}
            accessibilityRole="button"
            accessibilityLabel="Upload thêm ảnh vào phiên QR hiện tại"
            style={({ pressed }) => [
              styles.canonConnectHeroBtn,
              { width: '100%', marginBottom: 10 },
              locked && styles.btnDisabled,
              pressed && styles.primaryPressed,
            ]}
          >
            {uploading ? (
              <View style={styles.uploadingRow}>
                <ActivityIndicator size="small" color={colors.textInverse} />
                <Text
                  style={styles.canonConnectHeroBtnText}
                  numberOfLines={1}
                >
                  {statusMessage}
                </Text>
              </View>
            ) : (
              <View style={styles.canonBtnInner}>
                <View style={styles.canonBtnTitleRow}>
                  <UploadArrowIcon size={18} color={colors.textInverse} />
                  <Text style={styles.canonConnectHeroBtnText}>
                    Upload thêm ảnh
                  </Text>
                </View>
              </View>
            )}
          </Pressable>

          <View style={styles.sessionActionRow}>
            <Pressable
              onPress={handleShareQrLink}
              disabled={locked}
              accessibilityRole="button"
              accessibilityLabel="Chia sẻ đường dẫn nhận ảnh"
              style={({ pressed }) => [
                styles.shareLinkBtn,
                locked && styles.btnDisabled,
                pressed && styles.subtlePressed,
              ]}
            >
              <ShareArrowIcon size={17} color={colors.textPrimary} />
              <Text style={styles.shareLinkBtnText}>Chia sẻ Link</Text>
            </Pressable>

            <Pressable
              onPress={onEndSession}
              disabled={locked}
              accessibilityRole="button"
              accessibilityLabel="Kết thúc phiên chụp hiện tại"
              style={({ pressed }) => [
                styles.endSessionBtn,
                locked && styles.btnDisabled,
                pressed && styles.primaryPressed,
              ]}
            >
              {endingSession ? (
                <ActivityIndicator size="small" color={colors.textInverse} />
              ) : (
                <CloseIcon size={15} color={colors.textInverse} />
              )}
              <Text style={styles.endSessionBtnText}>
                {endingSession ? 'Đang xoá...' : 'Kết thúc phiên'}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.standbyBox}>
          <View style={styles.standbyIconBadge}>
            <QrViewfinderIcon size={26} color={colors.textPrimary} />
          </View>
          <Text style={styles.standbyHeadline}>
            Tạo mã QR nhận ảnh
          </Text>
          <Text style={styles.standbySub}>
            Chọn ảnh hoặc chụp từ máy ảnh để khách quét tải ảnh gốc.
          </Text>

          {/* Direct Pick Button so user can immediately launch session without OTG */}
          <Pressable
            onPress={onPickPhotos}
            disabled={locked}
            style={({ pressed }) => [
              styles.canonConnectHeroBtn,
              { width: '100%', marginTop: 12 },
              locked && styles.btnDisabled,
              pressed && styles.primaryPressed,
            ]}
          >
            {uploading ? (
              <View style={styles.uploadingRow}>
                <ActivityIndicator size="small" color={colors.textInverse} />
                <Text
                  style={styles.canonConnectHeroBtnText}
                  numberOfLines={1}
                >
                  {statusMessage}
                </Text>
              </View>
            ) : (
              <View style={styles.canonBtnInner}>
                <View style={styles.canonBtnTitleRow}>
                  <CameraApertureIcon size={19} color={colors.textInverse} />
                  <Text style={styles.canonConnectHeroBtnText}>
                    {isOtgConnected
                      ? 'Chọn ảnh từ máy ảnh / thư viện'
                      : 'Chọn ảnh từ thư viện điện thoại'}
                  </Text>
                </View>
                <Text style={styles.canonConnectHeroBtnSub} numberOfLines={1}>
                  {isOtgConnected
                    ? 'Mặc định máy ảnh OTG • Có thể lấy từ điện thoại → Tạo QR'
                    : 'Chọn ảnh trên điện thoại → Tạo ngay mã QR Live'}
                </Text>
              </View>
            )}
          </Pressable>
        </View>
      )}
    </View>
  );
};
