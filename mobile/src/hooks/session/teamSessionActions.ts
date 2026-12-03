import { useCallback, useEffect } from 'react';
import type { ActiveSession } from '../../types';
import { getSupabaseClient, isSupabaseReady } from '../../lib/supabase';
import { getBackendConfig } from '../../config/backendConfig';
import { getStorageAdapter } from '../../services/storageRepository';
import { isTeamCollaboratorSession } from '../../lib/teamCodeHelpers';
import { logAnalyticsEvent } from '../../lib/analytics';
import {
  processRemoteSessionPayload,
  type SessionActionRefs,
} from './sessionHelpers';

export function useTeamSessionActions(
  refs: SessionActionRefs,
  activeSessionId: string | undefined,
  hasScheduledSession: boolean
) {
  const {
    ownerIdRef,
    planRef,
    sessionsRef,
    activeSessionRef,
    endingSessionRef,
    onShowToastRef,
    onSessionEndedRef,
    onSessionRestoredRef,
    dispatchLoadingRef,
    setSessions,
    setActiveSession,
    setEndingSession,
    setJoiningSession,
    setLeavingSession,
    setTeamMemberCount,
    persistSessionsState,
  } = refs;

  const leaveTeamSession = useCallback(
    async (targetSessionId?: string) => {
      const target = targetSessionId
        ? sessionsRef.current.find((s) => s.id === targetSessionId) ?? null
        : activeSessionRef.current;
      if (!target || endingSessionRef.current) return;

      endingSessionRef.current = true;
      setLeavingSession(true);
      try {
        await getStorageAdapter().leaveJoinedSession(target.id);

        const remaining = sessionsRef.current.filter((s) => s.id !== target.id);
        const currentActive = activeSessionRef.current;
        const leftWasActive = currentActive?.id === target.id;
        const nextActive = leftWasActive ? remaining[0] ?? null : currentActive;

        sessionsRef.current = remaining;
        setSessions(remaining);
        activeSessionRef.current = nextActive;
        setActiveSession(nextActive);
        await persistSessionsState(remaining, nextActive?.id ?? null);

        if (!nextActive) {
          setTeamMemberCount(1);
          onSessionEndedRef.current?.();
        } else if (leftWasActive) {
          onSessionRestoredRef.current?.(nextActive);
        }

        onShowToastRef.current?.(
          'info',
          `Đã rời phiên chụp chung #${target.qr_code_hash} (QR của chủ phòng vẫn giữ nguyên).`
        );
      } finally {
        endingSessionRef.current = false;
        setLeavingSession(false);
      }
    },
    [
      activeSessionRef,
      endingSessionRef,
      onSessionEndedRef,
      onSessionRestoredRef,
      onShowToastRef,
      persistSessionsState,
      sessionsRef,
      setActiveSession,
      setLeavingSession,
      setSessions,
      setTeamMemberCount,
    ]
  );

  const joinSessionByCode = useCallback(
    async (rawCode: string): Promise<ActiveSession> => {
      if (!ownerIdRef.current) {
        throw new Error(
          'Vui lòng đăng nhập tài khoản để tham gia phiên chụp chung.'
        );
      }
      setJoiningSession(true);
      try {
        const matched = await getStorageAdapter().joinSessionByCode(rawCode);
        const existingLocal = sessionsRef.current.find(
          (s) => s.id === matched.id
        );
        const keepAsHost = Boolean(
          existingLocal &&
            !existingLocal.joined_via_code &&
            matched.owner_id &&
            matched.owner_id === ownerIdRef.current
        );

        const joinedSession: ActiveSession = {
          ...matched,
          joined_via_code: !keepAsHost,
        };

        const isPro = planRef.current === 'pro';
        const nextList = isPro
          ? [
              joinedSession,
              ...sessionsRef.current.filter((s) => s.id !== joinedSession.id),
            ]
          : [joinedSession];

        sessionsRef.current = nextList;
        setSessions(nextList);
        activeSessionRef.current = joinedSession;
        setActiveSession(joinedSession);
        await persistSessionsState(nextList, joinedSession.id);

        onSessionRestoredRef.current?.(joinedSession);
        const count = await getStorageAdapter().getSessionTeamCount(
          joinedSession.id
        );
        setTeamMemberCount(count);

        onShowToastRef.current?.(
          'success',
          keepAsHost
            ? `Đang ở phiên #${joinedSession.qr_code_hash}`
            : `Đã ghép vào QR #${joinedSession.qr_code_hash} — ảnh sẽ đẩy chung vào phiên này!`
        );
        logAnalyticsEvent('team_session_joined', {
          qr_hash: joinedSession.qr_code_hash,
          is_host: keepAsHost,
        });
        return joinedSession;
      } finally {
        setJoiningSession(false);
      }
    },
    [
      activeSessionRef,
      onSessionRestoredRef,
      onShowToastRef,
      ownerIdRef,
      persistSessionsState,
      planRef,
      sessionsRef,
      setActiveSession,
      setJoiningSession,
      setSessions,
      setTeamMemberCount,
    ]
  );

  const endTargetSession = useCallback(
    async (
      sessionToEnd: ActiveSession | null,
      opts?: { autoTriggered?: boolean }
    ) => {
      if (endingSessionRef.current) return;

      // Safety: if current device joined as a collaborator, detach cleanly without deleting host's QR
      if (
        sessionToEnd &&
        isTeamCollaboratorSession(sessionToEnd, ownerIdRef.current)
      ) {
        await leaveTeamSession(sessionToEnd.id);
        return;
      }

      endingSessionRef.current = true;
      setEndingSession(true);
      if (!opts?.autoTriggered) {
        dispatchLoadingRef.current?.({
          type: 'SHOW',
          title: 'Đang kết thúc phiên...',
          subtitle: 'Đang đóng phiên và dọn dữ liệu',
        });
      }

      try {
        if (sessionToEnd?.id) {
          await getStorageAdapter().endSession(
            sessionToEnd.id,
            sessionToEnd.qr_code_hash
          );
        } else {
          await getStorageAdapter().endAllSessions({
            id: null,
            qrCodeHash: null,
          });
        }

        const remaining = sessionToEnd?.id
          ? sessionsRef.current.filter((s) => s.id !== sessionToEnd.id)
          : [];
        const currentActive = activeSessionRef.current;
        const endedWasActive =
          !sessionToEnd?.id || currentActive?.id === sessionToEnd.id;
        const nextActive = endedWasActive
          ? remaining[0] ?? null
          : currentActive;

        sessionsRef.current = remaining;
        setSessions(remaining);
        setActiveSession(nextActive);
        activeSessionRef.current = nextActive;
        await persistSessionsState(remaining, nextActive?.id ?? null);

        if (!nextActive) {
          onSessionEndedRef.current?.();
        } else if (endedWasActive) {
          onSessionRestoredRef.current?.(nextActive);
        }

        onShowToastRef.current?.(
          'info',
          opts?.autoTriggered
            ? `Đã tự động kết thúc phiên #${sessionToEnd?.qr_code_hash || ''} theo lịch hẹn.`
            : remaining.length === 0
              ? 'Đã kết thúc phiên và xoá sạch dữ liệu.'
              : endedWasActive && nextActive
                ? `Đã kết thúc phiên cũ, chuyển về #${nextActive.qr_code_hash}.`
                : `Đã kết thúc phiên #${sessionToEnd?.qr_code_hash || ''}.`
        );
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Không thể xoá phiên trên máy chủ.';
        onShowToastRef.current?.(
          'error',
          `Chưa kết thúc được phiên: ${msg}`
        );
      } finally {
        endingSessionRef.current = false;
        setEndingSession(false);
        if (!opts?.autoTriggered) {
          dispatchLoadingRef.current?.({ type: 'HIDE' });
        }
      }
    },
    [
      activeSessionRef,
      dispatchLoadingRef,
      endingSessionRef,
      leaveTeamSession,
      onSessionEndedRef,
      onSessionRestoredRef,
      onShowToastRef,
      ownerIdRef,
      persistSessionsState,
      sessionsRef,
      setActiveSession,
      setEndingSession,
      setSessions,
    ]
  );

  // Auto-end any active session whose Pro custom auto_end_at time has arrived
  useEffect(() => {
    if (!hasScheduledSession) return;

    const checkExpiredSessions = () => {
      if (endingSessionRef.current) return;
      const nowMs = Date.now();
      const expired = sessionsRef.current.find((s) => {
        if (!s.auto_end_at) return false;
        const endMs = new Date(s.auto_end_at).getTime();
        return Number.isFinite(endMs) && nowMs >= endMs;
      });
      if (expired) {
        void endTargetSession(expired, { autoTriggered: true });
      }
    };

    checkExpiredSessions();
    const timer = setInterval(checkExpiredSessions, 15000);
    return () => clearInterval(timer);
  }, [endTargetSession, endingSessionRef, hasScheduledSession, sessionsRef]);

  // Realtime team sync: watch active session member count & remote session termination/updates
  useEffect(() => {
    if (!activeSessionId || !isSupabaseReady()) {
      setTeamMemberCount(1);
      return;
    }

    let cancelled = false;
    const refreshCount = async () => {
      const cnt = await getStorageAdapter().getSessionTeamCount(activeSessionId);
      if (!cancelled) {
        setTeamMemberCount(cnt);
      }
    };
    void refreshCount();

    if (getBackendConfig().provider !== 'supabase') {
      return () => {
        cancelled = true;
      };
    }

    const client = getSupabaseClient();
    const channel = client
      .channel(`mobile_team_session_${activeSessionId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'session_members',
          filter: `session_id=eq.${activeSessionId}`,
        },
        () => {
          void refreshCount();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'sessions',
          filter: `id=eq.${activeSessionId}`,
        },
        (payload) => {
          if (cancelled || endingSessionRef.current) return;
          processRemoteSessionPayload(activeSessionId, payload, {
            sessionsRef,
            activeSessionRef,
            setSessions,
            setActiveSession,
            setTeamMemberCount,
            persistSessionsState,
            onSessionEndedRef,
            onSessionRestoredRef,
            onShowToastRef,
          });
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      void client.removeChannel(channel);
    };
  }, [
    activeSessionId,
    activeSessionRef,
    endingSessionRef,
    onSessionEndedRef,
    onSessionRestoredRef,
    onShowToastRef,
    persistSessionsState,
    sessionsRef,
    setActiveSession,
    setSessions,
    setTeamMemberCount,
  ]);

  return {
    leaveTeamSession,
    joinSessionByCode,
    endTargetSession,
  };
}
