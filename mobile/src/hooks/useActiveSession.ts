import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import type {
  ActiveSession,
  UpdateSessionBrandingInput,
  UpdateSessionPhase3Input,
  UserEntitlements,
} from '../types';
import {
  GUEST_WEB_ORIGIN,
  getSupabaseClient,
  isSupabaseReady,
} from '../lib/supabase';
import { getBackendConfig, updateBackendConfig } from '../config/backendConfig';
import {
  SupabaseNotConfiguredError,
  getStorageAdapter,
} from '../services/storageRepository';
import { formatAutoEndDateTime } from '../lib/sessionSchedule';
import { isTeamCollaboratorSession } from '../lib/teamCodeHelpers';
import { logAnalyticsEvent } from '../lib/analytics';
import type { DispatchLoadingAction } from './useLoadingOverlay';

const ACTIVE_SESSION_FILE = 'shotdrop_active_session.json';
const SESSIONS_V2_FILE = 'shotdrop_sessions_v2.json';

function generateQrHash(): string {
  return Math.random().toString(36).substring(2, 8).toLowerCase();
}

function generatePairingCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

export { SupabaseNotConfiguredError };

export function useActiveSession(options?: {
  ownerId?: string | null;
  entitlements?: UserEntitlements;
  onShowToast?: (type: 'success' | 'error' | 'info', message: string, durationMs?: number) => void;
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
  const planRef = useRef(options?.entitlements?.plan ?? 'free');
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

  useEffect(() => {
    activeSessionRef.current = activeSession;
  }, [activeSession]);

  useEffect(() => {
    sessionsRef.current = sessions;
  }, [sessions]);

  useEffect(() => {
    webOriginRef.current = webOrigin;
    updateBackendConfig({ webOrigin });
  }, [webOrigin]);

  const persistSessionsState = useCallback(
    async (nextSessions: ActiveSession[], selectedId: string | null) => {
      const v2Path = `${FileSystem.documentDirectory ?? ''}${SESSIONS_V2_FILE}`;
      const legacyPath = `${FileSystem.documentDirectory ?? ''}${ACTIVE_SESSION_FILE}`;
      const selected =
        nextSessions.find((s) => s.id === selectedId) ?? nextSessions[0] ?? null;

      try {
        const ops: Promise<unknown>[] = [];
        if (v2Path) {
          ops.push(
            nextSessions.length === 0
              ? FileSystem.deleteAsync(v2Path, { idempotent: true })
              : FileSystem.writeAsStringAsync(
                  v2Path,
                  JSON.stringify({
                    selectedSessionId: selected?.id ?? null,
                    sessions: nextSessions,
                  })
                )
          );
        }
        if (legacyPath) {
          ops.push(
            !selected
              ? FileSystem.deleteAsync(legacyPath, { idempotent: true })
              : FileSystem.writeAsStringAsync(
                  legacyPath,
                  JSON.stringify(selected)
                )
          );
        }
        await Promise.all(ops);
      } catch {
        // Ignore persistence error
      }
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
      if (!options?.ownerId) {
        return;
      }

      try {
        const v2Path = `${FileSystem.documentDirectory ?? ''}${SESSIONS_V2_FILE}`;
        const v2Info = await FileSystem.getInfoAsync(v2Path);
        if (v2Info.exists) {
          const raw = await FileSystem.readAsStringAsync(v2Path);
          const parsed = JSON.parse(raw) as {
            selectedSessionId?: string | null;
            sessions?: ActiveSession[];
          };
          const candidateList = Array.isArray(parsed.sessions)
            ? parsed.sessions.filter(
                (item): item is ActiveSession =>
                  Boolean(item?.id && item?.qr_code_hash)
              )
            : [];
          const adapter = getStorageAdapter();
          const verifiedResults = await Promise.all(
            candidateList.map(async (item): Promise<ActiveSession | null> => {
              const live = await adapter
                .getSessionById(item.id)
                .catch(() => null);
              if (!live) return null;
              return {
                ...live,
                pairing_code: live.pairing_code ?? item.pairing_code ?? null,
                joined_via_code: Boolean(
                  item.joined_via_code ||
                    (live.owner_id &&
                      options?.ownerId &&
                      live.owner_id !== options.ownerId)
                ),
              };
            })
          );
          const verified = verifiedResults.filter(
            (item): item is ActiveSession => item !== null
          );
          if (verified.length > 0) {
            const chosen =
              verified.find((s) => s.id === parsed.selectedSessionId) ??
              verified[0];
            sessionsRef.current = verified;
            setSessions(verified);
            activeSessionRef.current = chosen;
            setActiveSession(chosen);
            await persistSessionsState(verified, chosen.id);
            onSessionRestoredRef.current?.(chosen);
            return;
          }
          await FileSystem.deleteAsync(v2Path, { idempotent: true });
        }
      } catch {
        // Fallback to legacy restore below
      }

      const sessionPath = `${FileSystem.documentDirectory ?? ''}${ACTIVE_SESSION_FILE}`;
      try {
        const info = await FileSystem.getInfoAsync(sessionPath);
        if (!info.exists) return;

        const raw = await FileSystem.readAsStringAsync(sessionPath);
        const parsed = JSON.parse(raw) as Partial<ActiveSession> | null;
        if (!parsed?.id || !parsed?.qr_code_hash) {
          await FileSystem.deleteAsync(sessionPath, { idempotent: true });
          return;
        }

        const restored = await getStorageAdapter().getSessionById(parsed.id);
        if (restored) {
          const hydrated: ActiveSession = {
            ...restored,
            pairing_code: restored.pairing_code ?? parsed.pairing_code ?? null,
            joined_via_code: Boolean(
              parsed.joined_via_code ||
                (restored.owner_id &&
                  options?.ownerId &&
                  restored.owner_id !== options.ownerId)
            ),
          };
          sessionsRef.current = [hydrated];
          setSessions([hydrated]);
          activeSessionRef.current = hydrated;
          setActiveSession(hydrated);
          await persistSessionsState([hydrated], hydrated.id);
          onSessionRestoredRef.current?.(hydrated);
        } else {
          await FileSystem.deleteAsync(sessionPath, { idempotent: true });
        }
      } catch {
        // Keep clean standby state if restore check fails
      }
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
    [persistSessionsState]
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
    [persistSessionsState]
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
    [persistSessionsState]
  );

  const updateSessionAutoEnd = useCallback(
    async (sessionId: string, autoEndAt: string | null): Promise<boolean> => {
      try {
        const updated = await getStorageAdapter().updateSessionAutoEnd(
          sessionId,
          autoEndAt
        );
        const nextList = sessionsRef.current.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                ...(updated ?? {}),
                auto_end_at: autoEndAt,
              }
            : s
        );
        sessionsRef.current = nextList;
        setSessions(nextList);

        if (activeSessionRef.current?.id === sessionId) {
          const nextActive =
            nextList.find((s) => s.id === sessionId) ??
            activeSessionRef.current;
          activeSessionRef.current = nextActive;
          setActiveSession(nextActive);
        }
        await persistSessionsState(
          nextList,
          activeSessionRef.current?.id ?? null
        );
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
    [persistSessionsState]
  );

  const updateSessionBranding = useCallback(
    async (input: UpdateSessionBrandingInput): Promise<boolean> => {
      try {
        const updated =
          await getStorageAdapter().updateSessionBrandingAndPin(input);
        if (!updated) return false;

        const nextList = sessionsRef.current.map((s) =>
          s.id === input.sessionId ? { ...s, ...updated } : s
        );
        sessionsRef.current = nextList;
        setSessions(nextList);

        if (activeSessionRef.current?.id === input.sessionId) {
          const nextActive =
            nextList.find((s) => s.id === input.sessionId) ?? {
              ...activeSessionRef.current,
              ...updated,
            };
          activeSessionRef.current = nextActive;
          setActiveSession(nextActive);
        }

        await persistSessionsState(
          nextList,
          activeSessionRef.current?.id ?? null
        );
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
    [persistSessionsState]
  );

  const updateSessionPhase3 = useCallback(
    async (input: UpdateSessionPhase3Input): Promise<boolean> => {
      try {
        const updated =
          await getStorageAdapter().updateSessionPhase3Settings(input);
        if (!updated) return false;

        const nextList = sessionsRef.current.map((s) =>
          s.id === input.sessionId ? { ...s, ...updated } : s
        );
        sessionsRef.current = nextList;
        setSessions(nextList);

        if (activeSessionRef.current?.id === input.sessionId) {
          const nextActive =
            nextList.find((s) => s.id === input.sessionId) ?? {
              ...activeSessionRef.current,
              ...updated,
            };
          activeSessionRef.current = nextActive;
          setActiveSession(nextActive);
        }

        await persistSessionsState(
          nextList,
          activeSessionRef.current?.id ?? null
        );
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
    [persistSessionsState]
  );

  const hasScheduledSession = sessions.some((s) => Boolean(s.auto_end_at));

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
  }, [endTargetSession, hasScheduledSession]);

  // Realtime team sync: watch active session member count & remote session termination/updates
  useEffect(() => {
    const activeId = activeSession?.id;
    if (!activeId || !isSupabaseReady()) {
      setTeamMemberCount(1);
      return;
    }

    let cancelled = false;
    const refreshCount = async () => {
      const cnt = await getStorageAdapter().getSessionTeamCount(activeId);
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
      .channel(`mobile_team_session_${activeId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'session_members',
          filter: `session_id=eq.${activeId}`,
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
          filter: `id=eq.${activeId}`,
        },
        (payload) => {
          if (cancelled || endingSessionRef.current) return;
          const isDeleted = payload.eventType === 'DELETE';
          const updatedRow = (payload.new ?? null) as
            | (Partial<ActiveSession> & {
                is_active?: boolean;
                ended_at?: string | null;
              })
            | null;
          const isEnded =
            isDeleted ||
            updatedRow?.is_active === false ||
            updatedRow?.ended_at != null;

          if (isEnded) {
            const endedHash =
              activeSessionRef.current?.qr_code_hash || '';
            const remaining = sessionsRef.current.filter(
              (s) => s.id !== activeId
            );
            const nextActive = remaining[0] ?? null;
            sessionsRef.current = remaining;
            setSessions(remaining);
            activeSessionRef.current = nextActive;
            setActiveSession(nextActive);
            void persistSessionsState(remaining, nextActive?.id ?? null);
            if (!nextActive) {
              setTeamMemberCount(1);
              onSessionEndedRef.current?.();
            } else {
              onSessionRestoredRef.current?.(nextActive);
            }
            onShowToastRef.current?.(
              'info',
              `Phiên QR #${endedHash} đã được chủ phòng kết thúc.`
            );
            return;
          }

          if (updatedRow && payload.eventType === 'UPDATE') {
            const nextList = sessionsRef.current.map((s) =>
              s.id === activeId
                ? {
                    ...s,
                    event_name: updatedRow.event_name ?? s.event_name,
                    auto_end_at:
                      updatedRow.auto_end_at !== undefined
                        ? updatedRow.auto_end_at
                        : s.auto_end_at,
                    pairing_code: updatedRow.pairing_code ?? s.pairing_code,
                    pin_required:
                      updatedRow.pin_required !== undefined
                        ? updatedRow.pin_required
                        : s.pin_required,
                    brand_name:
                      updatedRow.brand_name !== undefined
                        ? updatedRow.brand_name
                        : s.brand_name,
                    brand_contact:
                      updatedRow.brand_contact !== undefined
                        ? updatedRow.brand_contact
                        : s.brand_contact,
                    watermark_enabled:
                      updatedRow.watermark_enabled !== undefined
                        ? updatedRow.watermark_enabled
                        : s.watermark_enabled,
                    watermark_text:
                      updatedRow.watermark_text !== undefined
                        ? updatedRow.watermark_text
                        : s.watermark_text,
                    watermark_position:
                      updatedRow.watermark_position !== undefined
                        ? updatedRow.watermark_position
                        : s.watermark_position,
                    view_count:
                      updatedRow.view_count !== undefined
                        ? updatedRow.view_count
                        : s.view_count,
                    download_count:
                      updatedRow.download_count !== undefined
                        ? updatedRow.download_count
                        : s.download_count,
                  }
                : s
            );
            sessionsRef.current = nextList;
            setSessions(nextList);
            if (activeSessionRef.current?.id === activeId) {
              const merged =
                nextList.find((s) => s.id === activeId) ??
                activeSessionRef.current;
              activeSessionRef.current = merged;
              setActiveSession(merged);
            }
          }
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      void client.removeChannel(channel);
    };
  }, [activeSession?.id, persistSessionsState]);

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
