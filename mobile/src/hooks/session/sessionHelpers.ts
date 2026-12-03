import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import type { ActiveSession } from '../../types';
import { getStorageAdapter } from '../../services/storageRepository';
import type { DispatchLoadingAction } from '../useLoadingOverlay';

export const ACTIVE_SESSION_FILE = 'shotdrop_active_session.json';
export const SESSIONS_V2_FILE = 'shotdrop_sessions_v2.json';

export type ShowToastFn = (
  type: 'success' | 'error' | 'info',
  message: string,
  durationMs?: number
) => void;

export interface SessionActionRefs {
  ownerIdRef: MutableRefObject<string | null>;
  planRef: MutableRefObject<'free' | 'pro'>;
  sessionsRef: MutableRefObject<ActiveSession[]>;
  activeSessionRef: MutableRefObject<ActiveSession | null>;
  endingSessionRef: MutableRefObject<boolean>;
  onShowToastRef: MutableRefObject<ShowToastFn | undefined>;
  onSessionEndedRef: MutableRefObject<(() => void) | undefined>;
  onSessionRestoredRef: MutableRefObject<
    ((session: ActiveSession) => void) | undefined
  >;
  dispatchLoadingRef: MutableRefObject<DispatchLoadingAction | undefined>;
  setSessions: Dispatch<SetStateAction<ActiveSession[]>>;
  setActiveSession: Dispatch<SetStateAction<ActiveSession | null>>;
  setEndingSession: Dispatch<SetStateAction<boolean>>;
  setJoiningSession: Dispatch<SetStateAction<boolean>>;
  setLeavingSession: Dispatch<SetStateAction<boolean>>;
  setTeamMemberCount: Dispatch<SetStateAction<number>>;
  persistSessionsState: (
    nextSessions: ActiveSession[],
    selectedId: string | null
  ) => Promise<void>;
}

export function generateQrHash(): string {
  return Math.random().toString(36).substring(2, 8).toLowerCase();
}

export function generatePairingCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

export async function persistSessionsStateToDisk(
  nextSessions: ActiveSession[],
  selectedId: string | null
): Promise<void> {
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
          : FileSystem.writeAsStringAsync(legacyPath, JSON.stringify(selected))
      );
    }
    await Promise.all(ops);
  } catch {
    // Ignore persistence error
  }
}

export async function restoreSessionsFromDisk(ownerId: string): Promise<{
  sessions: ActiveSession[];
  chosen: ActiveSession;
} | null> {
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
                (live.owner_id && live.owner_id !== ownerId)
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
        return { sessions: verified, chosen };
      }
      await FileSystem.deleteAsync(v2Path, { idempotent: true });
    }
  } catch {
    // Fallback to legacy restore below
  }

  const sessionPath = `${FileSystem.documentDirectory ?? ''}${ACTIVE_SESSION_FILE}`;
  try {
    const info = await FileSystem.getInfoAsync(sessionPath);
    if (!info.exists) return null;

    const raw = await FileSystem.readAsStringAsync(sessionPath);
    const parsed = JSON.parse(raw) as Partial<ActiveSession> | null;
    if (!parsed?.id || !parsed?.qr_code_hash) {
      await FileSystem.deleteAsync(sessionPath, { idempotent: true });
      return null;
    }

    const restored = await getStorageAdapter().getSessionById(parsed.id);
    if (restored) {
      const hydrated: ActiveSession = {
        ...restored,
        pairing_code: restored.pairing_code ?? parsed.pairing_code ?? null,
        joined_via_code: Boolean(
          parsed.joined_via_code ||
            (restored.owner_id && restored.owner_id !== ownerId)
        ),
      };
      return { sessions: [hydrated], chosen: hydrated };
    }
    await FileSystem.deleteAsync(sessionPath, { idempotent: true });
  } catch {
    // Keep clean standby state if restore check fails
  }
  return null;
}

export function applyRemoteSessionUpdateRow(
  session: ActiveSession,
  updatedRow: Partial<ActiveSession>
): ActiveSession {
  return {
    ...session,
    event_name: updatedRow.event_name ?? session.event_name,
    auto_end_at:
      updatedRow.auto_end_at !== undefined
        ? updatedRow.auto_end_at
        : session.auto_end_at,
    pairing_code: updatedRow.pairing_code ?? session.pairing_code,
    pin_required:
      updatedRow.pin_required !== undefined
        ? updatedRow.pin_required
        : session.pin_required,
    brand_name:
      updatedRow.brand_name !== undefined
        ? updatedRow.brand_name
        : session.brand_name,
    brand_contact:
      updatedRow.brand_contact !== undefined
        ? updatedRow.brand_contact
        : session.brand_contact,
    watermark_enabled:
      updatedRow.watermark_enabled !== undefined
        ? updatedRow.watermark_enabled
        : session.watermark_enabled,
    watermark_text:
      updatedRow.watermark_text !== undefined
        ? updatedRow.watermark_text
        : session.watermark_text,
    watermark_position:
      updatedRow.watermark_position !== undefined
        ? updatedRow.watermark_position
        : session.watermark_position,
    view_count:
      updatedRow.view_count !== undefined
        ? updatedRow.view_count
        : session.view_count,
    download_count:
      updatedRow.download_count !== undefined
        ? updatedRow.download_count
        : session.download_count,
  };
}

export interface RemoteSessionPayload {
  eventType: string;
  new?: Record<string, unknown> | null;
}

export function processRemoteSessionPayload(
  activeSessionId: string,
  payload: RemoteSessionPayload,
  refs: Pick<
    SessionActionRefs,
    | 'sessionsRef'
    | 'activeSessionRef'
    | 'setSessions'
    | 'setActiveSession'
    | 'setTeamMemberCount'
    | 'persistSessionsState'
    | 'onSessionEndedRef'
    | 'onSessionRestoredRef'
    | 'onShowToastRef'
  >
): void {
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
    const endedHash = refs.activeSessionRef.current?.qr_code_hash || '';
    const remaining = refs.sessionsRef.current.filter(
      (s) => s.id !== activeSessionId
    );
    const nextActive = remaining[0] ?? null;
    refs.sessionsRef.current = remaining;
    refs.setSessions(remaining);
    refs.activeSessionRef.current = nextActive;
    refs.setActiveSession(nextActive);
    void refs.persistSessionsState(remaining, nextActive?.id ?? null);
    if (!nextActive) {
      refs.setTeamMemberCount(1);
      refs.onSessionEndedRef.current?.();
    } else {
      refs.onSessionRestoredRef.current?.(nextActive);
    }
    refs.onShowToastRef.current?.(
      'info',
      `Phiên QR #${endedHash} đã được chủ phòng kết thúc.`
    );
    return;
  }

  if (updatedRow && payload.eventType === 'UPDATE') {
    const nextList = refs.sessionsRef.current.map((s) =>
      s.id === activeSessionId ? applyRemoteSessionUpdateRow(s, updatedRow) : s
    );
    refs.sessionsRef.current = nextList;
    refs.setSessions(nextList);
    if (refs.activeSessionRef.current?.id === activeSessionId) {
      const merged =
        nextList.find((s) => s.id === activeSessionId) ??
        refs.activeSessionRef.current;
      refs.activeSessionRef.current = merged;
      refs.setActiveSession(merged);
    }
  }
}
