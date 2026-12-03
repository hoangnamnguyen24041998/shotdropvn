import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Share, View } from 'react-native';
import { styles } from '../styles/appStyles';
import { colors } from '../theme/tokens';
import { buildGuestUrl } from '../lib/supabase';
import { copyTextToClipboard } from '../lib/clipboard';
import { isTeamCollaboratorSession } from '../lib/teamCodeHelpers';
import { formatAutoEndRemaining } from '../lib/sessionSchedule';
import type { ActiveSession } from '../types';
import { createQrStudioDeckStyles } from './qrDeck/qrStudioDeckStyles';
import { QrDeckActiveCard } from './qrDeck/QrDeckActiveCard';
import { QrDeckEmptyCard } from './qrDeck/QrDeckEmptyCard';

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
    () => createQrStudioDeckStyles(),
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

  const handlePressEndOrLeave = useCallback(() => {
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
  }, [
    activeSession,
    isCollaborator,
    onEndSession,
    onLeaveTeamSession,
    teamMemberCount,
  ]);

  return (
    <View style={styles.sessionCard}>
      {activeSession ? (
        <QrDeckActiveCard
          activeSession={activeSession}
          deckLocalStyles={deckLocalStyles}
          guestUrl={guestUrl}
          teamCode={teamCode}
          teamMemberCount={teamMemberCount}
          sessionsCount={sessionsCount}
          maxActiveSessions={maxActiveSessions}
          isPro={isPro}
          isCollaborator={isCollaborator}
          copiedCode={copiedCode}
          remainingLabel={remainingLabel}
          locked={locked}
          uploading={uploading}
          endingSession={endingSession}
          leavingSession={leavingSession}
          statusMessage={statusMessage}
          pulsingBannerStyle={pulsingBannerStyle}
          onCopyTeamCodePress={onCopyTeamCodePress}
          onInviteTeammatePress={onInviteTeammatePress}
          onShareQrLinkPress={onShareQrLinkPress}
          onPressEndOrLeave={handlePressEndOrLeave}
          onPickPhotos={onPickPhotos}
          onOpenJoinModal={onOpenJoinModal}
          onOpenSessionSwitcher={onOpenSessionSwitcher}
          onOpenSchedule={onOpenSchedule}
          onOpenBranding={onOpenBranding}
        />
      ) : (
        <QrDeckEmptyCard
          deckLocalStyles={deckLocalStyles}
          locked={locked}
          uploading={uploading}
          isOtgConnected={isOtgConnected}
          statusMessage={statusMessage}
          onPickPhotos={onPickPhotos}
          onOpenJoinModal={onOpenJoinModal}
        />
      )}
    </View>
  );
};
