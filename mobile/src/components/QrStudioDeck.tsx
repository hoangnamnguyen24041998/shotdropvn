import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import {
  BarChartIcon,
  CameraApertureIcon,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  ExitDoorIcon,
  KeyCodeIcon,
  LockClosedIcon,
  PaletteIcon,
  QrViewfinderIcon,
  ShareArrowIcon,
  SparklesIcon,
  TeamUsersIcon,
  UploadArrowIcon,
} from './Icons';
import { styles } from '../styles/appStyles';
import { colors, radii, spacing } from '../theme/tokens';
import { buildGuestUrl } from '../lib/supabase';
import { copyTextToClipboard } from '../lib/clipboard';
import { isTeamCollaboratorSession } from '../lib/teamCodeHelpers';
import {
  formatAutoEndDateTime,
  formatAutoEndRemaining,
} from '../lib/sessionSchedule';
import type { ActiveSession } from '../types';

interface QrStudioDeckProps {
  activeSession: ActiveSession | null;
  currentUserId?: string | null;
  teamMemberCount?: number;
  sessionsCount?: number;
  maxActiveSessions?: number;
  isAuthenticated?: boolean;
  isPro?: boolean;
  sessionPhotosCount?: number;
  webOrigin: string;
  pulseAnim: Animated.Value;
  uploading: boolean;
  endingSession?: boolean;
  leavingSession?: boolean;
  busy?: boolean;
  isOtgConnected: boolean;
  statusMessage: string;
  onPickPhotos: () => void;
  onOpenJoinModal?: () => void;
  onOpenSessionSwitcher?: () => void;
  onOpenSchedule?: () => void;
  onOpenBranding?: () => void;
  onEndSession: () => void;
  onLeaveTeamSession?: () => void;
  onCopySuccess?: (message: string) => void;
}

export const QrStudioDeck: React.FC<QrStudioDeckProps> = ({
  activeSession,
  currentUserId = null,
  teamMemberCount = 1,
  sessionsCount = 1,
  maxActiveSessions = 1,
  isPro = false,
  webOrigin,
  pulseAnim,
  uploading,
  endingSession = false,
  leavingSession = false,
  busy = false,
  isOtgConnected,
  statusMessage,
  onPickPhotos,
  onOpenJoinModal,
  onOpenSessionSwitcher,
  onOpenSchedule,
  onOpenBranding,
  onEndSession,
  onLeaveTeamSession,
  onCopySuccess,
}) => {
  const locked = Boolean(busy || uploading || endingSession || leavingSession);
  const deckLocalStyles = useMemo(
    () => createDeckLocalStyles(),
    [colors.canvas, colors.accent, colors.live]
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedCode, setCopiedCode] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!activeSession?.auto_end_at) return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [activeSession?.auto_end_at]);

  const remainingLabel = formatAutoEndRemaining(activeSession?.auto_end_at, nowMs);
  const guestUrl = activeSession
    ? buildGuestUrl(activeSession.qr_code_hash, webOrigin)
    : '';
  const isCollaborator = isTeamCollaboratorSession(activeSession, currentUserId);
  const teamCode = activeSession
    ? (activeSession.pairing_code || activeSession.qr_code_hash).toUpperCase()
    : '';

  const handleShareQrLink = useCallback(async () => {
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
  }, [activeSession, guestUrl]);

  const handleCopyTeamCode = useCallback(async () => {
    if (!activeSession || !teamCode) return;
    const result = await copyTextToClipboard(
      teamCode,
      `Mã chụp chung ShotDropVN: ${teamCode} (Phiên #${activeSession.qr_code_hash})`
    );
    if (result === 'copied') {
      setCopiedCode(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedCode(false), 1800);
      onCopySuccess?.(`Đã sao chép mã Team: ${teamCode}`);
    }
  }, [activeSession, onCopySuccess, teamCode]);

  const handleInviteTeammate = useCallback(async () => {
    if (!activeSession || !teamCode) return;
    try {
      await Share.share({
        title: `Mời chụp chung ${activeSession.event_name}`,
        message:
          `Chụp chung sự kiện "${activeSession.event_name}" trên ShotDropVN:\n` +
          `• Mở app → bấm "Tham gia bằng mã Team" → nhập mã: ${teamCode}\n` +
          `• Link QR khách quét: ${guestUrl}`,
      });
    } catch {
      // Ignore share cancel
    }
  }, [activeSession, guestUrl, teamCode]);

  const onCopyTeamCodePress = useCallback(() => {
    void handleCopyTeamCode();
  }, [handleCopyTeamCode]);

  const onInviteTeammatePress = useCallback(() => {
    void handleInviteTeammate();
  }, [handleInviteTeammate]);

  const onShareQrLinkPress = useCallback(() => {
    void handleShareQrLink();
  }, [handleShareQrLink]);

  const pulsingBannerStyle = useMemo(
    () => [styles.pulsingBanner, { opacity: pulseAnim }],
    [pulseAnim]
  );

  const handlePressEndOrLeave = () => {
    if (!activeSession) return;
    if (isCollaborator) {
      if (onLeaveTeamSession) {
        onLeaveTeamSession();
      } else {
        onEndSession();
      }
      return;
    }

    if (teamMemberCount > 1) {
      Alert.alert(
        'Kết thúc phiên chụp Team?',
        `Hiện đang có ${teamMemberCount} máy cùng đẩy ảnh vào mã QR #${activeSession.qr_code_hash}. Kết thúc phiên sẽ đóng mã QR và xoá ảnh của cả nhóm.`,
        [
          { text: 'Giữ phiên mở', style: 'cancel' },
          {
            text: 'Kết thúc tất cả',
            style: 'destructive',
            onPress: onEndSession,
          },
        ]
      );
      return;
    }

    onEndSession();
  };

  return (
    <View style={styles.sessionCard}>
      {activeSession ? (
        <View style={styles.activeSessionBox}>
          <View style={styles.sessionTopRow}>
            <View style={styles.sessionIdentityCol}>
              <View style={deckLocalStyles.hashBadgeRow}>
                <Text style={styles.sessionHashText}>
                  #{activeSession.qr_code_hash}
                </Text>
                {isCollaborator ? (
                  <View style={deckLocalStyles.teamRoleBadge}>
                    <TeamUsersIcon size={12} color={colors.liveDark} />
                    <Text style={deckLocalStyles.teamRoleBadgeText}>
                      TEAM • ĐỒNG ĐỘI
                    </Text>
                  </View>
                ) : teamMemberCount > 1 ? (
                  <View style={deckLocalStyles.teamRoleBadge}>
                    <TeamUsersIcon size={12} color={colors.liveDark} />
                    <Text style={deckLocalStyles.teamRoleBadgeText}>
                      TEAM • {teamMemberCount} MÁY
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.sessionEventName} numberOfLines={1}>
                {activeSession.event_name}
              </Text>
            </View>
            {isPro && onOpenSessionSwitcher && (
              <Pressable
                onPress={onOpenSessionSwitcher}
                disabled={locked}
                hitSlop={6}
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

          {/* Team & Desktop Invite Code Bar */}
          <View
            style={[
              deckLocalStyles.teamCodeCard,
              isCollaborator && deckLocalStyles.teamCodeCardCollaborator,
            ]}
          >
            <Pressable
              onPress={onCopyTeamCodePress}
              disabled={locked}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={`Sao chép mã phòng Team ${teamCode}`}
              style={({ pressed }) => [
                deckLocalStyles.teamCodeInfoCol,
                pressed && styles.subtlePressed,
              ]}
            >
              <Text style={deckLocalStyles.teamCodeLabel} numberOfLines={1}>
                {isCollaborator
                  ? 'Mã phòng đang đẩy chung'
                  : 'Mã mời Team / Desktop'}
              </Text>
              <View style={deckLocalStyles.teamCodeValueRow}>
                <Text style={deckLocalStyles.teamCodeValue}>{teamCode}</Text>
                {copiedCode ? (
                  <View style={deckLocalStyles.copiedMiniPill}>
                    <CheckIcon size={10} color={colors.textInverse} />
                    <Text style={deckLocalStyles.copiedMiniText}>Đã chép</Text>
                  </View>
                ) : (
                  <CopyIcon size={13} color={colors.textSecondary} />
                )}
              </View>
            </Pressable>

            <View style={deckLocalStyles.teamCodeActionsRow}>
              <Pressable
                onPress={onInviteTeammatePress}
                disabled={locked}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Chia sẻ mã mời đồng đội chụp chung"
                style={({ pressed }) => [
                  deckLocalStyles.teamMiniBtn,
                  locked && styles.btnDisabled,
                  pressed && styles.subtlePressed,
                ]}
              >
                <ShareArrowIcon size={13} color={colors.textPrimary} />
                <Text style={deckLocalStyles.teamMiniBtnText}>Mời Team</Text>
              </Pressable>

              {onOpenJoinModal && (
                <Pressable
                  onPress={onOpenJoinModal}
                  disabled={locked}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Nhập mã tham gia phòng chụp khác"
                  style={({ pressed }) => [
                    deckLocalStyles.teamMiniBtn,
                    locked && styles.btnDisabled,
                    pressed && styles.subtlePressed,
                  ]}
                >
                  <KeyCodeIcon size={13} color={colors.textPrimary} />
                  <Text style={deckLocalStyles.teamMiniBtnText}>Nhập mã</Text>
                </Pressable>
              )}
            </View>
          </View>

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
          <Animated.View style={pulsingBannerStyle}>
            <View style={styles.dotLive} />
            <Text style={styles.pulsingBannerText}>
              {isCollaborator
                ? `Đang chụp chung Team • Đẩy thẳng vào QR #${activeSession.qr_code_hash}`
                : teamMemberCount > 1
                  ? `Team (${teamMemberCount} máy) đang mở • Sẵn sàng nhận ảnh`
                  : 'Phiên đang mở • Sẵn sàng nhận ảnh'}
            </Text>
          </Animated.View>

          {/* Pro Custom Auto-End Session Schedule Row (Host Pro can edit; Collaborator sees read-only if scheduled) */}
          {isPro && !isCollaborator && onOpenSchedule ? (
            <Pressable
              onPress={onOpenSchedule}
              disabled={locked}
              accessibilityRole="button"
              accessibilityLabel="Cài đặt giờ tự động kết thúc phiên chụp"
              style={({ pressed }) => [
                deckLocalStyles.scheduleRow,
                Boolean(activeSession.auto_end_at) &&
                  deckLocalStyles.scheduleRowActive,
                locked && styles.btnDisabled,
                pressed && styles.subtlePressed,
              ]}
            >
              <View style={deckLocalStyles.scheduleLeft}>
                <SparklesIcon
                  size={14}
                  color={
                    activeSession.auto_end_at
                      ? colors.liveDark
                      : colors.textSecondary
                  }
                />
                <Text
                  style={[
                    deckLocalStyles.scheduleText,
                    Boolean(activeSession.auto_end_at) &&
                      deckLocalStyles.scheduleTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {activeSession.auto_end_at
                    ? `Tự kết thúc: ${formatAutoEndDateTime(activeSession.auto_end_at)}${
                        remainingLabel ? ` (${remainingLabel})` : ''
                      }`
                    : 'Hẹn giờ tự kết thúc: Thủ công'}
                </Text>
              </View>
              <View
                style={[
                  deckLocalStyles.scheduleActionPill,
                  Boolean(activeSession.auto_end_at) &&
                    deckLocalStyles.scheduleActionPillActive,
                ]}
              >
                <Text
                  style={[
                    deckLocalStyles.scheduleActionText,
                    Boolean(activeSession.auto_end_at) &&
                      deckLocalStyles.scheduleActionTextActive,
                  ]}
                >
                  {activeSession.auto_end_at ? 'Đổi giờ' : 'Đặt giờ'}
                </Text>
              </View>
            </Pressable>
          ) : isCollaborator && activeSession.auto_end_at ? (
            <View
              style={[
                deckLocalStyles.scheduleRow,
                deckLocalStyles.scheduleRowActive,
              ]}
            >
              <View style={deckLocalStyles.scheduleLeft}>
                <SparklesIcon size={14} color={colors.liveDark} />
                <Text
                  style={[
                    deckLocalStyles.scheduleText,
                    deckLocalStyles.scheduleTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {`Chủ phòng hẹn kết thúc: ${formatAutoEndDateTime(activeSession.auto_end_at)}${
                    remainingLabel ? ` (${remainingLabel})` : ''
                  }`}
                </Text>
              </View>
            </View>
          ) : null}

          {/* Studio Branding, Watermark, Album PIN & Live Analytics Row (Host control) */}
          {!isCollaborator && onOpenBranding ? (
            <Pressable
              onPress={onOpenBranding}
              disabled={locked}
              accessibilityRole="button"
              accessibilityLabel="Cài đặt thương hiệu, watermark, mã PIN và thống kê phiên"
              style={({ pressed }) => [
                deckLocalStyles.scheduleRow,
                (activeSession.pin_required ||
                  activeSession.watermark_enabled ||
                  Boolean(activeSession.brand_name)) &&
                  deckLocalStyles.scheduleRowActive,
                locked && styles.btnDisabled,
                pressed && styles.subtlePressed,
              ]}
            >
              <View style={deckLocalStyles.scheduleLeft}>
                {activeSession.pin_required ? (
                  <LockClosedIcon size={14} color={colors.liveDark} />
                ) : activeSession.view_count || activeSession.download_count ? (
                  <BarChartIcon size={14} color={colors.liveDark} />
                ) : (
                  <PaletteIcon size={14} color={colors.textSecondary} />
                )}
                <Text
                  style={[
                    deckLocalStyles.scheduleText,
                    (activeSession.pin_required ||
                      activeSession.watermark_enabled ||
                      Boolean(activeSession.brand_name)) &&
                      deckLocalStyles.scheduleTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {[
                    activeSession.pin_required ? 'PIN bật' : null,
                    activeSession.watermark_enabled ? 'Watermark' : null,
                    activeSession.brand_name || null,
                    activeSession.view_count || activeSession.download_count
                      ? `${activeSession.view_count ?? 0} xem • ${activeSession.download_count ?? 0} tải`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' • ') || 'Thương hiệu • Mã PIN • Thống kê'}
                </Text>
              </View>
              <View
                style={[
                  deckLocalStyles.scheduleActionPill,
                  (activeSession.pin_required ||
                    activeSession.watermark_enabled) &&
                    deckLocalStyles.scheduleActionPillActive,
                ]}
              >
                <Text
                  style={[
                    deckLocalStyles.scheduleActionText,
                    (activeSession.pin_required ||
                      activeSession.watermark_enabled) &&
                      deckLocalStyles.scheduleActionTextActive,
                  ]}
                >
                  Cài đặt
                </Text>
              </View>
            </Pressable>
          ) : null}

          <Pressable
            onPress={onPickPhotos}
            disabled={locked}
            accessibilityRole="button"
            accessibilityLabel={
              isCollaborator
                ? 'Upload ảnh vào mã QR chung của Team'
                : 'Upload thêm ảnh vào phiên QR hiện tại'
            }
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
                    {isCollaborator
                      ? 'Upload ảnh vào QR chung'
                      : 'Upload thêm ảnh'}
                  </Text>
                </View>
              </View>
            )}
          </Pressable>

          <View style={styles.sessionActionRow}>
            <Pressable
              onPress={onShareQrLinkPress}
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
              onPress={handlePressEndOrLeave}
              disabled={locked}
              accessibilityRole="button"
              accessibilityLabel={
                isCollaborator
                  ? 'Rời phiên chụp chung của Team'
                  : 'Kết thúc phiên chụp hiện tại'
              }
              style={({ pressed }) => [
                isCollaborator
                  ? deckLocalStyles.leaveTeamBtn
                  : styles.endSessionBtn,
                locked && styles.btnDisabled,
                pressed &&
                  (isCollaborator
                    ? styles.subtlePressed
                    : styles.primaryPressed),
              ]}
            >
              {endingSession || leavingSession ? (
                <ActivityIndicator
                  size="small"
                  color={
                    isCollaborator ? colors.textPrimary : colors.textInverse
                  }
                />
              ) : isCollaborator ? (
                <ExitDoorIcon size={16} color={colors.textPrimary} />
              ) : (
                <CloseIcon size={15} color={colors.textInverse} />
              )}
              <Text
                style={
                  isCollaborator
                    ? deckLocalStyles.leaveTeamBtnText
                    : styles.endSessionBtnText
                }
              >
                {leavingSession
                  ? 'Đang rời...'
                  : endingSession
                    ? 'Đang xoá...'
                    : isCollaborator
                      ? 'Rời phiên Team'
                      : 'Kết thúc phiên'}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.standbyBox}>
          <View style={styles.standbyIconBadge}>
            <QrViewfinderIcon size={26} color={colors.textPrimary} />
          </View>
          <Text style={styles.standbyHeadline}>Tạo mã QR nhận ảnh</Text>
          <Text style={styles.standbySub}>
            Chọn ảnh hoặc chụp từ máy ảnh để khách quét tải ảnh gốc.
          </Text>

          {/* Direct Pick Button so Host A can immediately launch session */}
          <Pressable
            onPress={onPickPhotos}
            disabled={locked}
            accessibilityRole="button"
            accessibilityLabel="Chọn ảnh để tạo mã QR nhận ảnh mới"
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

          {/* Team Join Secondary CTA so Photographer B, C... can join Host A's live QR */}
          {onOpenJoinModal && (
            <Pressable
              onPress={onOpenJoinModal}
              disabled={locked}
              accessibilityRole="button"
              accessibilityLabel="Tham gia bằng mã Team để đẩy ảnh chung vào mã QR đang mở"
              style={({ pressed }) => [
                deckLocalStyles.standbyJoinTeamBtn,
                locked && styles.btnDisabled,
                pressed && styles.subtlePressed,
              ]}
            >
              <View style={deckLocalStyles.standbyJoinIconWrap}>
                <TeamUsersIcon size={18} color={colors.liveDark} />
              </View>
              <View style={deckLocalStyles.standbyJoinTextCol}>
                <Text style={deckLocalStyles.standbyJoinTitle}>
                  Tham gia bằng mã Team
                </Text>
                <Text
                  style={deckLocalStyles.standbyJoinSub}
                  numberOfLines={2}
                >
                  Nhập mã đồng đội để đẩy ảnh chung QR
                </Text>
              </View>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
};

function createDeckLocalStyles() {
  return StyleSheet.create({
    hashBadgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
    },
    teamRoleBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radii.pill,
      backgroundColor: colors.liveSoft,
      borderWidth: 1,
      borderColor: colors.liveBorder,
    },
    teamRoleBadgeText: {
      fontSize: 10.5,
      fontWeight: '800',
      color: colors.liveDark,
      letterSpacing: 0.3,
      fontVariant: ['tabular-nums'],
    },
    teamCodeCard: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: radii.md,
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      marginBottom: 12,
    },
    teamCodeCardCollaborator: {
      backgroundColor: colors.liveSoft,
      borderColor: colors.liveBorder,
    },
    teamCodeInfoCol: {
      flex: 1,
      minHeight: 38,
      justifyContent: 'center',
      gap: 2,
    },
    teamCodeLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    teamCodeValueRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    teamCodeValue: {
      fontSize: 15.5,
      fontWeight: '800',
      color: colors.textPrimary,
      letterSpacing: 1.1,
      fontVariant: ['tabular-nums'],
    },
    copiedMiniPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: radii.pill,
      backgroundColor: colors.live,
    },
    copiedMiniText: {
      fontSize: 10,
      fontWeight: '800',
      color: colors.textInverse,
    },
    teamCodeActionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    teamMiniBtn: {
      minHeight: 36,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: radii.md,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    teamMiniBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    standbyJoinTeamBtn: {
      width: '100%',
      minHeight: 54,
      marginTop: 10,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: radii.md,
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    standbyJoinIconWrap: {
      width: 36,
      height: 36,
      borderRadius: radii.sm,
      backgroundColor: colors.liveSoft,
      borderWidth: 1,
      borderColor: colors.liveBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    standbyJoinTextCol: {
      flex: 1,
      gap: 2,
    },
    standbyJoinTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    standbyJoinSub: {
      fontSize: 11.5,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    leaveTeamBtn: {
      flex: 1.2,
      minHeight: 48,
      flexDirection: 'row',
      gap: 7,
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.borderStrong,
      paddingVertical: 12,
      paddingHorizontal: spacing.md,
      borderRadius: radii.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    leaveTeamBtnText: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    scheduleRow: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: radii.md,
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      marginBottom: 10,
    },
    scheduleRowActive: {
      backgroundColor: colors.liveSoft,
      borderColor: colors.liveBorder,
    },
    scheduleLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    scheduleText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    scheduleTextActive: {
      color: colors.liveDark,
    },
    scheduleActionPill: {
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: radii.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    scheduleActionPillActive: {
      backgroundColor: colors.live,
      borderColor: colors.live,
    },
    scheduleActionText: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    scheduleActionTextActive: {
      color: colors.textInverse,
    },
  });
}
