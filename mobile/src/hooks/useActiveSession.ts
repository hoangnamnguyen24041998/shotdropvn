import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import type {
  ActiveSession,
  UpdateSessionBrandingInput,
  UpdateSessionPhase3Input,
  UserEntitlements,
} from '../types';
import { GUEST_WEB_ORIGIN } from '../lib/supabase';
import { updateBackendConfig } from '../config/backendConfig';
import {
  SupabaseNotConfiguredError,
  getStorageAdapter,
} from '../services/storageRepository';
import { formatAutoEndDateTime } from '../lib/sessionSchedule';
import { logAnalyticsEvent } from '../lib/analytics';
import type { DispatchLoadingAction } from './useLoadingOverlay';
import {
  generatePairingCode,
  generateQrHash,
  persistSessionsStateToDisk,
  restoreSessionsFromDisk,
  type ShowToastFn,
} from './session/sessionHelpers';
import { useTeamSessionActions } from './session/teamSessionActions';

export { SupabaseNotConfiguredError };

export function useActiveSession(options?: {
  ownerId?: string | null;
  entitlements?: UserEntitlements;
  onShowToast?: ShowToastFn;
  onSessionEnded?: () => void;
  onSessionRestored?: (session: ActiveSession) => void;
  dispatchLoading?: DispatchLoadingAction;
}) {
  const onShowToastRef = useRef(options?.onShowToast);
  const onSessionEndedRef = useRef(options?.onSessionEnded);
  const onSessionRestoredRef = useRef(options?.onSessionRestored);
  const dispatchLoadingRef = useRef(options?.dispatchLoading);
  dispatchLoadingRef.current = options?.dispatchLoading;
  const ownerIdRef = useRef(options?.ownerId ?? null);
  const planRef = useRef<'free' | 'pro'>(options?.entitlements?.plan ?? 'free');
  const maxSessionsRef = useRef(options?.entitlements?.maxActiveSessions ?? 1);
  onShowToastRef.current = options?.onShowToast;
  onSessionEndedRef.current = options?.onSessionEnded;
  onSessionRestoredRef.current = options?.onSessionRestored;
  ownerIdRef.current = options?.ownerId ?? null;
  planRef.current = options?.entitlements?.plan ?? 'free';
  maxSessionsRef.current = options?.entitlements?.maxActiveSessions ?? 1;

  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const sessionsRef = useRef<ActiveSession[]>([]);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const activeSessionRef = useRef<ActiveSession | null>(activeSession);
  const creatingSessionPromiseRef = useRef<Promise<ActiveSession> | null>(null);
  const prevOwnerIdRef = useRef<string | null>(options?.ownerId ?? null);
  const [endingSession, setEndingSession] = useState<boolean>(false);
  const endingSessionRef = useRef<boolean>(false);
  const [joiningSession, setJoiningSession] = useState<boolean>(false);
  const [leavingSession, setLeavingSession] = useState<boolean>(false);
  const [teamMemberCount, setTeamMemberCount] = useState<number>(1);

  // Fixed build-time Guest Web Origin (never user-editable in app UI)
  const webOrigin = GUEST_WEB_ORIGIN;
  const webOriginRef = useRef<string>(GUEST_WEB_ORIGIN);

  useEffect(() => { activeSessionRef.current = activeSession; }, [activeSession]);
  useEffect(() => { sessionsRef.current = sessions; }, [sessions]);
  useEffect(() => {
    webOriginRef.current = webOrigin;
    updateBackendConfig({ webOrigin });
  }, [webOrigin]);

  const persistSessionsState = useCallback(
    async (nextSessions: ActiveSession[], selectedId: string | null) => {
      await persistSessionsStateToDisk(nextSessions, selectedId);
    },
    []
  );

  const clearLocalSessions = useCallback(() => {
    if (sessionsRef.current.length === 0 && !activeSessionRef.current) {
      return;
    }
    sessionsRef.current = [];
    setSessions([]);
    activeSessionRef.current = null;
    setActiveSession(null);
    void persistSessionsState([], null);
    onSessionEndedRef.current?.();
  }, [persistSessionsState]);

  useEffect(() => {
    const nextOwnerId = options?.ownerId ?? null;
    const prevOwnerId = prevOwnerIdRef.current;
    prevOwnerIdRef.current = nextOwnerId;
    if (prevOwnerId !== null && nextOwnerId === null) {
      clearLocalSessions();
    }
  }, [clearLocalSessions, options?.ownerId]);

  // Restore any un-ended active sessions verified against Supabase when authenticated
  useEffect(() => {
    async function restoreSessions() {
      if (!options?.ownerId) return;
      const restored = await restoreSessionsFromDisk(options.ownerId);
      if (!restored) return;
      sessionsRef.current = restored.sessions;
      setSessions(restored.sessions);
      activeSessionRef.current = restored.chosen;
      setActiveSession(restored.chosen);
      await persistSessionsState(restored.sessions, restored.chosen.id);
      onSessionRestoredRef.current?.(restored.chosen);
    }
    void restoreSessions();
  }, [options?.ownerId, persistSessionsState]);

  const ensureActiveSession = useCallback(
    async (forceNew = false, customTitle?: string): Promise<ActiveSession> => {
      if (!forceNew && activeSessionRef.current) {
        return activeSessionRef.current;
      }

      if (!forceNew && creatingSessionPromiseRef.current) {
        return creatingSessionPromiseRef.current;
      }

      const task = (async (): Promise<ActiveSession> => {
        const newQrHash = generateQrHash();
        const eventTitle = customTitle?.trim() || `Phiên chụp #${newQrHash}`;
        const pairingCode = generatePairingCode();
        const createdSession = await getStorageAdapter().createSession(
          eventTitle,
          newQrHash,
          {
            ownerId: ownerIdRef.current,
            pairingCode,
          }
        );

        const nextList = [
          createdSession,
          ...sessionsRef.current.filter((s) => s.id !== createdSession.id),
        ];
        sessionsRef.current = nextList;
        setSessions(nextList);
        activeSessionRef.current = createdSession;
        setActiveSession(createdSession);
        await persistSessionsState(nextList, createdSession.id);
        logAnalyticsEvent('session_created', {
          qr_hash: createdSession.qr_code_hash,
        });
        return createdSession;
      })();

      if (!forceNew) {
        creatingSessionPromiseRef.current = task;
      }
      try {
        return await task;
      } finally {
        if (creatingSessionPromiseRef.current === task) {
          creatingSessionPromiseRef.current = null;
        }
      }
    },
    [persistSessionsState]
  );

  const switchSession = useCallback(
    async (sessionId: string) => {
      const target = sessionsRef.current.find((s) => s.id === sessionId);
      if (!target) return;
      activeSessionRef.current = target;
      setActiveSession(target);
      await persistSessionsState(sessionsRef.current, target.id);
      onSessionRestoredRef.current?.(target);
      onShowToastRef.current?.(
        'info',
        `Đang chuyển sang ${target.event_name} (#${target.qr_code_hash})`
      );
    },
    [persistSessionsState]
  );

  const createNewSession = useCallback(
    async (customTitle?: string): Promise<ActiveSession | null> => {
      if (!ownerIdRef.current) {
        onShowToastRef.current?.(
          'info',
          'Vui lòng đăng nhập tài khoản để tạo phiên chụp.'
        );
        return null;
      }
      if (planRef.current === 'pro') {
        const limit = maxSessionsRef.current;
        if (sessionsRef.current.length >= limit) {
          Alert.alert(
            `Đã đạt giới hạn (${limit} phiên)`,
            `Gói Pro hỗ trợ tối đa ${limit} phiên QR mở song song. Hãy kết thúc bớt một phiên cũ trước khi tạo thêm.`
          );
          return null;
        }
      }
      const created = await ensureActiveSession(true, customTitle);
      onSessionRestoredRef.current?.(created);
      onShowToastRef.current?.(
        'success',
        `Đã tạo phiên mới #${created.qr_code_hash}`
      );
      return created;
    },
    [ensureActiveSession]
  );

  const applySessionPatch = useCallback(
    async (sessionId: string, patch: Partial<ActiveSession>) => {
      const nextList = sessionsRef.current.map((s) =>
        s.id === sessionId ? { ...s, ...patch } : s
      );
      sessionsRef.current = nextList;
      setSessions(nextList);

      if (activeSessionRef.current?.id === sessionId) {
        const nextActive =
          nextList.find((s) => s.id === sessionId) ?? {
            ...activeSessionRef.current,
            ...patch,
          };
        activeSessionRef.current = nextActive;
        setActiveSession(nextActive);
      }

      await persistSessionsState(
        nextList,
        activeSessionRef.current?.id ?? null
      );
    },
    [persistSessionsState]
  );

  const updateSessionAutoEnd = useCallback(
    async (sessionId: string, autoEndAt: string | null): Promise<boolean> => {
      try {
        const updated = await getStorageAdapter().updateSessionAutoEnd(
          sessionId,
          autoEndAt
        );
        await applySessionPatch(sessionId, {
          ...(updated ?? {}),
          auto_end_at: autoEndAt,
        });
        onShowToastRef.current?.(
          'success',
          autoEndAt
            ? `Đã hẹn tự kết thúc lúc ${formatAutoEndDateTime(autoEndAt)}`
            : 'Đã tắt hẹn giờ — chuyển về kết thúc thủ công.'
        );
        return true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Không lưu được lịch kết thúc phiên.';
        onShowToastRef.current?.('error', msg);
        return false;
      }
    },
    [applySessionPatch]
  );

  const updateSessionBranding = useCallback(
    async (input: UpdateSessionBrandingInput): Promise<boolean> => {
      try {
        const updated =
          await getStorageAdapter().updateSessionBrandingAndPin(input);
        if (!updated) return false;
        await applySessionPatch(input.sessionId, updated);
        return true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Không lưu được cài đặt thương hiệu & mã PIN.';
        onShowToastRef.current?.('error', msg);
        return false;
      }
    },
    [applySessionPatch]
  );

  const updateSessionPhase3 = useCallback(
    async (input: UpdateSessionPhase3Input): Promise<boolean> => {
      try {
        const updated =
          await getStorageAdapter().updateSessionPhase3Settings(input);
        if (!updated) return false;
        await applySessionPatch(input.sessionId, updated);
        return true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Không lưu được cài đặt Khung sự kiện & LED.';
        onShowToastRef.current?.('error', msg);
        return false;
      }
    },
    [applySessionPatch]
  );

  const hasScheduledSession = sessions.some((s) => Boolean(s.auto_end_at));

  const { leaveTeamSession, joinSessionByCode, endTargetSession } =
    useTeamSessionActions(
      {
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
      },
      activeSession?.id,
      hasScheduledSession
    );

  const handleEndSession = useCallback(async () => {
    const sessionToEnd = activeSessionRef.current;
    await endTargetSession(sessionToEnd);
  }, [endTargetSession]);

  const endSessionById = useCallback(
    async (sessionId: string) => {
      const target =
        sessionsRef.current.find((s) => s.id === sessionId) ?? null;
      await endTargetSession(target);
    },
    [endTargetSession]
  );

  return {
    sessions,
    activeSession,
    activeSessionRef,
    endingSession,
    joiningSession,
    leavingSession,
    teamMemberCount,
    webOrigin,
    webOriginRef,
    ensureActiveSession,
    switchSession,
    createNewSession,
    joinSessionByCode,
    leaveTeamSession,
    updateSessionAutoEnd,
    updateSessionBranding,
    updateSessionPhase3,
    handleEndSession,
    endSessionById,
    clearLocalSessions,
  };
}
