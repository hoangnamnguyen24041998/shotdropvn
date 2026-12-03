import { getBackendConfig } from '../../config/backendConfig';
import { getSupabaseClient, isSupabaseReady } from '../../lib/supabase';
import { parseJoinCodeInput } from '../../lib/teamCodeHelpers';
import type {
  ActiveSession,
  SessionAnalyticsSummary,
  UpdateSessionBrandingInput,
  UpdateSessionPhase3Input,
} from '../../types';
import { fetchWithTimeout } from './storageHelpers';
import {
  type CreateSessionOptions,
  type StorageBackendAdapter,
  SupabaseNotConfiguredError,
} from './storageTypes';

type SupabaseSessionMethods = Pick<
  StorageBackendAdapter,
  | 'createSession'
  | 'updateSessionAutoEnd'
  | 'updateSessionBrandingAndPin'
  | 'updateSessionPhase3Settings'
  | 'getSessionAnalytics'
  | 'getSessionById'
  | 'joinSessionByCode'
  | 'leaveJoinedSession'
  | 'getSessionTeamCount'
  | 'listOwnedSessions'
>;

export const supabaseSessionRepo: SupabaseSessionMethods = {
  async createSession(
    eventName: string,
    qrCodeHash: string,
    options?: CreateSessionOptions
  ): Promise<ActiveSession> {
    if (!isSupabaseReady()) {
      throw new SupabaseNotConfiguredError();
    }

    const { sessionsTable } = getBackendConfig().supabase;
    const extendedPayload: Record<string, unknown> = {
      event_name: eventName,
      qr_code_hash: qrCodeHash,
    };
    if (options?.ownerId) {
      extendedPayload.owner_id = options.ownerId;
    }
    if (options?.pairingCode) {
      extendedPayload.pairing_code = options.pairingCode;
    }
    if (options?.autoEndAt) {
      extendedPayload.auto_end_at = options.autoEndAt;
    }

    let { data, error } = await getSupabaseClient()
      .from(sessionsTable)
      .insert(extendedPayload)
      .select('*')
      .single();

    if (
      error &&
      (error.code === '42703' ||
        error.code === 'PGRST204' ||
        /column|pairing_code|owner_id/i.test(error.message))
    ) {
      const retry = await getSupabaseClient()
        .from(sessionsTable)
        .insert({
          event_name: eventName,
          qr_code_hash: qrCodeHash,
        })
        .select('*')
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      throw new Error(
        `Lỗi tạo Session Supabase (${error.code ?? 'unknown'}): ${error.message}`
      );
    }

    const createdSession: ActiveSession = data
      ? (data as ActiveSession)
      : {
          id: `sess-${Date.now()}-${qrCodeHash}`,
          event_name: eventName,
          qr_code_hash: qrCodeHash,
          created_at: new Date().toISOString(),
          pairing_code: options?.pairingCode ?? null,
        };

    if (!createdSession.pairing_code && options?.pairingCode) {
      createdSession.pairing_code = options.pairingCode;
    }

    // Best-effort sync notification for local Web relay mirror
    const cfg = getBackendConfig();
    void fetchWithTimeout(
      `${cfg.webOrigin}/api/sync`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_session',
          event_name: createdSession.event_name,
          qr_code_hash: createdSession.qr_code_hash,
        }),
      },
      4000
    ).catch(() => undefined);

    return createdSession;
  },

  async updateSessionAutoEnd(
    sessionId: string,
    autoEndAt: string | null
  ): Promise<ActiveSession | null> {
    if (!isSupabaseReady()) {
      throw new SupabaseNotConfiguredError();
    }
    const { sessionsTable } = getBackendConfig().supabase;
    const { data, error } = await getSupabaseClient()
      .from(sessionsTable)
      .update({ auto_end_at: autoEndAt })
      .eq('id', sessionId)
      .select('*')
      .maybeSingle();

    if (error) {
      throw new Error(`Không lưu được lịch kết thúc phiên: ${error.message}`);
    }
    return (data as ActiveSession | null) ?? null;
  },

  async updateSessionBrandingAndPin(
    input: UpdateSessionBrandingInput
  ): Promise<ActiveSession | null> {
    if (!isSupabaseReady()) {
      throw new SupabaseNotConfiguredError();
    }
    const { data, error } = await getSupabaseClient().rpc(
      'update_session_branding_and_pin',
      {
        p_session_id: input.sessionId,
        p_brand_name: input.brandName !== undefined ? input.brandName : null,
        p_brand_contact:
          input.brandContact !== undefined ? input.brandContact : null,
        p_watermark_enabled:
          input.watermarkEnabled !== undefined ? input.watermarkEnabled : null,
        p_watermark_text:
          input.watermarkText !== undefined ? input.watermarkText : null,
        p_watermark_position:
          input.watermarkPosition !== undefined
            ? input.watermarkPosition
            : null,
        p_new_pin: input.newPin !== undefined ? input.newPin : null,
        p_clear_pin: Boolean(input.clearPin),
      }
    );

    if (error) {
      const clean = error.message.replace(/^ERROR:\s*/i, '').trim();
      throw new Error(clean || 'Không lưu được cài đặt phiên.');
    }
    const row = (Array.isArray(data) ? data[0] : data) as ActiveSession | null;
    return row ?? null;
  },

  async updateSessionPhase3Settings(
    input: UpdateSessionPhase3Input
  ): Promise<ActiveSession | null> {
    if (!isSupabaseReady()) {
      throw new SupabaseNotConfiguredError();
    }
    const { data, error } = await getSupabaseClient().rpc(
      'update_session_phase3_settings',
      {
        p_session_id: input.sessionId,
        p_event_frame_enabled:
          input.eventFrameEnabled !== undefined
            ? input.eventFrameEnabled
            : null,
        p_event_frame_preset:
          input.eventFramePreset !== undefined ? input.eventFramePreset : null,
        p_event_frame_url: null,
        p_live_wall_enabled:
          input.liveWallEnabled !== undefined ? input.liveWallEnabled : null,
        p_live_wall_show_wishes:
          input.liveWallShowWishes !== undefined
            ? input.liveWallShowWishes
            : null,
        p_live_wall_show_qr:
          input.liveWallShowQr !== undefined ? input.liveWallShowQr : null,
      }
    );

    if (error) {
      const clean = error.message.replace(/^ERROR:\s*/i, '').trim();
      throw new Error(clean || 'Không lưu được cài đặt Khung & LED.');
    }
    const row = (Array.isArray(data) ? data[0] : data) as ActiveSession | null;
    return row ?? null;
  },

  async getSessionAnalytics(
    sessionId: string
  ): Promise<SessionAnalyticsSummary | null> {
    if (!isSupabaseReady() || !sessionId) return null;
    const { data, error } = await getSupabaseClient().rpc(
      'get_session_analytics',
      { p_session_id: sessionId }
    );
    if (error || !data) return null;
    const raw = data as Partial<SessionAnalyticsSummary>;
    return {
      session_id: String(raw.session_id || sessionId),
      view_count: Number(raw.view_count) || 0,
      download_count: Number(raw.download_count) || 0,
      photo_count: Number(raw.photo_count) || 0,
      pin_required: Boolean(raw.pin_required),
      watermark_enabled: Boolean(raw.watermark_enabled),
    };
  },

  async getSessionById(sessionId: string): Promise<ActiveSession | null> {
    if (!isSupabaseReady()) return null;
    const { sessionsTable } = getBackendConfig().supabase;
    const { data, error } = await getSupabaseClient()
      .from(sessionsTable)
      .select('*')
      .eq('id', sessionId)
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }
    if (!data || data.is_active === false || data.ended_at != null) {
      return null;
    }
    return data as ActiveSession;
  },

  async joinSessionByCode(rawCode: string): Promise<ActiveSession> {
    if (!isSupabaseReady()) {
      throw new SupabaseNotConfiguredError();
    }
    const parsed = parseJoinCodeInput(rawCode);
    if (!parsed.candidate) {
      throw new Error('Vui lòng nhập mã phòng Team hoặc dán link QR đang mở.');
    }

    const client = getSupabaseClient();
    const { data, error } = await client.rpc('join_session_by_code', {
      p_code: parsed.candidate,
    });

    if (error) {
      // Clean Postgres exception prefix if present
      const cleanMsg = error.message.replace(/^ERROR:\s*/i, '').trim();
      throw new Error(
        cleanMsg || 'Không tìm thấy phiên chụp đang mở với mã này.'
      );
    }

    const matched = (Array.isArray(data) ? data[0] : data) as
      | (ActiveSession & { is_active?: boolean; ended_at?: string | null })
      | null;

    if (!matched || !matched.id || matched.is_active === false || matched.ended_at != null) {
      throw new Error(
        `Không tìm thấy phiên QR đang mở với mã "${parsed.displayLabel || parsed.candidate}".`
      );
    }

    return matched;
  },

  async leaveJoinedSession(sessionId: string): Promise<void> {
    if (!isSupabaseReady() || !sessionId) return;
    try {
      await getSupabaseClient().rpc('leave_joined_session', {
        p_session_id: sessionId,
      });
    } catch {
      // Best-effort server detach; local state still detaches cleanly
    }
  },

  async getSessionTeamCount(sessionId: string): Promise<number> {
    if (!isSupabaseReady() || !sessionId) return 1;
    try {
      const { data, error } = await getSupabaseClient().rpc(
        'get_session_team_count',
        { p_session_id: sessionId }
      );
      if (error) return 1;
      const num = Number(data);
      return Number.isFinite(num) && num >= 1 ? num : 1;
    } catch {
      return 1;
    }
  },

  async listOwnedSessions(ownerId: string): Promise<ActiveSession[]> {
    if (!isSupabaseReady() || !ownerId) return [];
    const { sessionsTable } = getBackendConfig().supabase;
    try {
      const { data, error } = await getSupabaseClient()
        .from(sessionsTable)
        .select('*')
        .eq('owner_id', ownerId)
        .eq('is_active', true)
        .is('ended_at', null)
        .order('created_at', { ascending: false })
        .limit(20);
      if (error || !data) return [];
      return data as ActiveSession[];
    } catch {
      return [];
    }
  },
};
