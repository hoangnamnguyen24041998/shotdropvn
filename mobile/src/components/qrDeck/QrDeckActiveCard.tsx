import React from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  Text,
  View,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import {
  BarChartIcon,
  CloseIcon,
  ExitDoorIcon,
  LockClosedIcon,
  PaletteIcon,
  ShareArrowIcon,
  SparklesIcon,
  TeamUsersIcon,
  UploadArrowIcon,
} from '../Icons';
import { styles } from '../../styles/appStyles';
import { colors } from '../../theme/tokens';
import { formatAutoEndDateTime } from '../../lib/sessionSchedule';
import type { ActiveSession } from '../../types';
import { QrDeckTeamCodeBar } from './QrDeckTeamCodeBar';
import type { QrStudioDeckStyles } from './qrStudioDeckStyles';

interface QrDeckActiveCardProps {
  activeSession: ActiveSession;
  deckLocalStyles: QrStudioDeckStyles;
  guestUrl: string;
  teamCode: string;
  teamMemberCount: number;
  sessionsCount: number;
  maxActiveSessions: number;
  isPro: boolean;
  isCollaborator: boolean;
  copiedCode: boolean;
  remainingLabel: string | null;
  locked: boolean;
  uploading: boolean;
  endingSession: boolean;
  leavingSession: boolean;
  statusMessage: string;
  pulsingBannerStyle: Array<object>;
  onCopyTeamCodePress: () => void;
  onInviteTeammatePress: () => void;
  onShareQrLinkPress: () => void;
  onPressEndOrLeave: () => void;
  onPickPhotos: () => void;
  onOpenJoinModal?: () => void;
  onOpenSessionSwitcher?: () => void;
  onOpenSchedule?: () => void;
  onOpenBranding?: () => void;
}

export const QrDeckActiveCard: React.FC<QrDeckActiveCardProps> = ({
  activeSession,
  deckLocalStyles,
  guestUrl,
  teamCode,
  teamMemberCount,
  sessionsCount,
  maxActiveSessions,
  isPro,
  isCollaborator,
  copiedCode,
  remainingLabel,
  locked,
  uploading,
  endingSession,
  leavingSession,
  statusMessage,
  pulsingBannerStyle,
  onCopyTeamCodePress,
  onInviteTeammatePress,
  onShareQrLinkPress,
  onPressEndOrLeave,
  onPickPhotos,
  onOpenJoinModal,
  onOpenSessionSwitcher,
  onOpenSchedule,
  onOpenBranding,
}) => (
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

    <QrDeckTeamCodeBar
      deckLocalStyles={deckLocalStyles}
      teamCode={teamCode}
      isCollaborator={isCollaborator}
      copiedCode={copiedCode}
      locked={locked}
      onCopyTeamCodePress={onCopyTeamCodePress}
      onInviteTeammatePress={onInviteTeammatePress}
      onOpenJoinModal={onOpenJoinModal}
    />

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

    {isPro && !isCollaborator && onOpenSchedule ? (
      <Pressable
        onPress={onOpenSchedule}
        disabled={locked}
        accessibilityRole="button"
        accessibilityLabel="Cài đặt giờ tự động kết thúc phiên chụp"
        style={({ pressed }) => [
          deckLocalStyles.scheduleRow,
          Boolean(activeSession.auto_end_at) && deckLocalStyles.scheduleRowActive,
          locked && styles.btnDisabled,
          pressed && styles.subtlePressed,
        ]}
      >
        <View style={deckLocalStyles.scheduleLeft}>
          <SparklesIcon
            size={14}
            color={
              activeSession.auto_end_at ? colors.liveDark : colors.textSecondary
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
            (activeSession.pin_required || activeSession.watermark_enabled) &&
              deckLocalStyles.scheduleActionPillActive,
          ]}
        >
          <Text
            style={[
              deckLocalStyles.scheduleActionText,
              (activeSession.pin_required || activeSession.watermark_enabled) &&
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
        deckLocalStyles.activeUploadHeroBtn,
        locked && styles.btnDisabled,
        pressed && styles.primaryPressed,
      ]}
    >
      {uploading ? (
        <View style={styles.uploadingRow}>
          <ActivityIndicator size="small" color={colors.textInverse} />
          <Text style={styles.canonConnectHeroBtnText} numberOfLines={1}>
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
        onPress={onPressEndOrLeave}
        disabled={locked}
        accessibilityRole="button"
        accessibilityLabel={
          isCollaborator
            ? 'Rời phiên chụp chung của Team'
            : 'Kết thúc phiên chụp hiện tại'
        }
        style={({ pressed }) => [
          isCollaborator ? deckLocalStyles.leaveTeamBtn : styles.endSessionBtn,
          locked && styles.btnDisabled,
          pressed &&
            (isCollaborator ? styles.subtlePressed : styles.primaryPressed),
        ]}
      >
        {endingSession || leavingSession ? (
          <ActivityIndicator
            size="small"
            color={isCollaborator ? colors.textPrimary : colors.textInverse}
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
);
