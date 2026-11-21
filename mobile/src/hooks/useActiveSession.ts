import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import type { ActiveSession, UserEntitlements } from '../types';
import {
  GUEST_WEB_ORIGIN,
  getRuntimeSupabaseAnonKey,
  isSupabaseReady,
  isUsablePublicWebOrigin,
  isValidAnonKey,
  setRuntimeSupabaseAnonKey,
} from '../lib/supabase';
import { updateBackendConfig } from '../config/backendConfig';
import {
  SupabaseNotConfiguredError,
  getStorageAdapter,
} from '../services/storageRepository';
import { formatAutoEndDateTime } from '../lib/sessionSchedule';

const SUPABASE_KEY_FILE = 'shotdrop_supabase_anon_key.txt';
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
  onShowToast?: (type: 'success' | 'error' | 'info', message: string) => void;
  onSessionEnded?: () => void;
  onSessionRestored?: (session: ActiveSession) => void;
}) {
  const onShowToastRef = useRef(options?.onShowToast);
  const onSessionEndedRef = useRef(options?.onSessionEnded);
  const onSessionRestoredRef = useRef(options?.onSessionRestored);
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

  // Web Origin Configuration
  const [webOrigin, setWebOrigin] = useState<string>(GUEST_WEB_ORIGIN);
  const [isUrlModalVisible, setIsUrlModalVisible] = useState<boolean>(false);
  const [draftWebOrigin, setDraftWebOrigin] = useState<string>(GUEST_WEB_ORIGIN);
  const webOriginRef = useRef<string>(GUEST_WEB_ORIGIN);

  // Supabase Anon Key
  const [supabaseReady, setSupabaseReady] = useState<boolean>(() =>
    isSupabaseReady()
  );
  const [draftAnonKey, setDraftAnonKey] = useState<string>(() =>
    getRuntimeSupabaseAnonKey()
  );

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

  // Load saved anon key and restore any un-ended active sessions verified against Supabase when authenticated
  useEffect(() => {
    async function initKeyAndRestoreSession() {
      try {
        const keyPath = `${FileSystem.documentDirectory ?? ''}${SUPABASE_KEY_FILE}`;
        const info = await FileSystem.getInfoAsync(keyPath);
        if (info.exists) {
          const saved = (await FileSystem.readAsStringAsync(keyPath)).trim();
          if (isValidAnonKey(saved)) {
            setRuntimeSupabaseAnonKey(saved);
            setDraftAnonKey(saved);
            setSupabaseReady(isSupabaseReady());
          }
        }
      } catch {
        // Ignore read error
      }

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
          sessionsRef.current = [restored];
          setSessions([restored]);
          activeSessionRef.current = restored;
          setActiveSession(restored);
          await persistSessionsState([restored], restored.id);
          onSessionRestoredRef.current?.(restored);
        } else {
          await FileSystem.deleteAsync(sessionPath, { idempotent: true });
        }
      } catch {
        // Keep clean standby state if restore check fails
      }
    }
    void initKeyAndRestoreSession();
  }, [options?.ownerId, persistSessionsState]);

  // Load saved web origin (discarding legacy trycloudflare/localhost/dead render URLs)
  useEffect(() => {
    async function loadSavedWebOrigin() {
      try {
        const configPath = `${FileSystem.documentDirectory ?? ''}shotdrop_web_origin.txt`;
        const info = await FileSystem.getInfoAsync(configPath);
        if (info.exists) {
          const saved = (await FileSystem.readAsStringAsync(configPath))
            .trim()
            .replace(/\/$/, '');
          if (isUsablePublicWebOrigin(saved)) {
            setWebOrigin(saved);
            setDraftWebOrigin(saved);
            webOriginRef.current = saved;
            return;
          }
          await FileSystem.deleteAsync(configPath, { idempotent: true });
        }
      } catch {
        // Ignore read/delete error and keep production default
      }

      setWebOrigin(GUEST_WEB_ORIGIN);
      setDraftWebOrigin(GUEST_WEB_ORIGIN);
      webOriginRef.current = GUEST_WEB_ORIGIN;
    }
    void loadSavedWebOrigin();
  }, []);

  const handleSaveWebOrigin = async () => {
    const cleaned = draftWebOrigin.trim().replace(/\/$/, '');
    if (!cleaned.startsWith('http://') && !cleaned.startsWith('https://')) {
      Alert.alert(
        'URL không hợp lệ',
        'Vui lòng nhập URL bắt đầu bằng https:// (ví dụ: https://your-web-domain.vercel.app)'
      );
      return;
    }

    const cleanedKey = draftAnonKey.trim();
    if (cleanedKey && !isValidAnonKey(cleanedKey)) {
      Alert.alert(
        'Anon Key không hợp lệ',
        'Vui lòng dán đúng khoá "anon public" (bắt đầu bằng eyJ...) hoặc "Publishable key" (sb_publishable_...) từ Supabase Dashboard.'
      );
      return;
    }

    if (cleanedKey) {
      setRuntimeSupabaseAnonKey(cleanedKey);
      setSupabaseReady(isSupabaseReady());
      try {
        const keyPath = `${FileSystem.documentDirectory ?? ''}${SUPABASE_KEY_FILE}`;
        await FileSystem.writeAsStringAsync(keyPath, cleanedKey);
      } catch {
        // Ignore write error
      }
    }

    setWebOrigin(cleaned);
    setDraftWebOrigin(cleaned);
    webOriginRef.current = cleaned;
    setIsUrlModalVisible(false);

    try {
      const configPath = `${FileSystem.documentDirectory ?? ''}shotdrop_web_origin.txt`;
      await FileSystem.writeAsStringAsync(configPath, cleaned);
    } catch {
      // Ignore write error
    }

    options?.onShowToast?.('success', `Đã cập nhật URL Web: ${cleaned}`);
  };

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

  const endTargetSession = useCallback(
    async (
      sessionToEnd: ActiveSession | null,
      opts?: { autoTriggered?: boolean }
    ) => {
      if (endingSessionRef.current) return;

      endingSessionRef.current = true;
      setEndingSession(true);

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
    webOrigin,
    webOriginRef,
    isUrlModalVisible,
    setIsUrlModalVisible,
    draftWebOrigin,
    setDraftWebOrigin,
    supabaseReady,
    draftAnonKey,
    setDraftAnonKey,
    handleSaveWebOrigin,
    ensureActiveSession,
    switchSession,
    createNewSession,
    updateSessionAutoEnd,
    handleEndSession,
    endSessionById,
    clearLocalSessions,
  };
}
