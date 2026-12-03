import { getBackendConfig } from '../../config/backendConfig';
import { parseJoinCodeInput } from '../../lib/teamCodeHelpers';
import type { ActiveSession, SessionAnalyticsSummary } from '../../types';
import {
  buildRestHeaders,
  customRestUrl,
  fetchWithTimeout,
} from './storageHelpers';
import type {
  RemotePhotoRow,
  StorageBackendAdapter,
  UploadPhotoInput,
  UploadPhotoOutput,
} from './storageTypes';

export const customRestAdapter: StorageBackendAdapter = {
  async createSession(
    eventName: string,
    qrCodeHash: string
  ): Promise<ActiveSession> {
    const { endpoints } = getBackendConfig().customRest;
    const res = await fetchWithTimeout(customRestUrl(endpoints.createSession), {
      method: 'POST',
      headers: buildRestHeaders(),
      body: JSON.stringify({
        action: 'create_session',
        event_name: eventName,
        qr_code_hash: qrCodeHash,
      }),
    });
    if (!res.ok) {
      throw new Error(`Lỗi tạo phiên server (${res.status})`);
    }
    const json = (await res.json()) as { session?: ActiveSession };
    if (!json.session) {
      throw new Error('Server không trả về thông tin phiên.');
    }
    return json.session;
  },

  async updateSessionAutoEnd(): Promise<ActiveSession | null> {
    return null;
  },

  async updateSessionBrandingAndPin(): Promise<ActiveSession | null> {
    return null;
  },

  async updateSessionPhase3Settings(): Promise<ActiveSession | null> {
    return null;
  },

  async getSessionAnalytics(): Promise<SessionAnalyticsSummary | null> {
    return null;
  },

  async getSessionById(sessionId: string): Promise<ActiveSession | null> {
    const { endpoints } = getBackendConfig().customRest;
    const res = await fetchWithTimeout(
      `${customRestUrl(endpoints.getSession)}?session_id=${encodeURIComponent(sessionId)}`,
      { method: 'GET', headers: buildRestHeaders() }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      session?: ActiveSession & { is_active?: boolean; ended_at?: string };
    };
    if (
      !json.session ||
      json.session.is_active === false ||
      json.session.ended_at != null
    ) {
      return null;
    }
    return json.session;
  },

  async joinSessionByCode(rawCode: string): Promise<ActiveSession> {
    const parsed = parseJoinCodeInput(rawCode);
    if (!parsed.candidate) {
      throw new Error('Vui lòng nhập mã phòng Team hoặc mã QR.');
    }
    const { endpoints } = getBackendConfig().customRest;
    const res = await fetchWithTimeout(
      `${customRestUrl(endpoints.getSession)}?code=${encodeURIComponent(parsed.candidate)}`,
      { method: 'GET', headers: buildRestHeaders() }
    );
    if (!res.ok) {
      throw new Error('Không tìm thấy phiên chụp đang mở với mã này.');
    }
    const json = (await res.json()) as {
      session?: ActiveSession & { is_active?: boolean; ended_at?: string };
    };
    if (
      !json.session ||
      json.session.is_active === false ||
      json.session.ended_at != null
    ) {
      throw new Error('Phiên chụp không tồn tại hoặc đã kết thúc.');
    }
    return json.session;
  },

  async leaveJoinedSession(): Promise<void> {
    // No-op on stateless custom REST adapter
  },

  async getSessionTeamCount(): Promise<number> {
    return 1;
  },

  async listOwnedSessions(): Promise<ActiveSession[]> {
    return [];
  },

  async listSessionPhotos(sessionId: string): Promise<RemotePhotoRow[]> {
    const { endpoints } = getBackendConfig().customRest;
    const res = await fetchWithTimeout(
      `${customRestUrl(endpoints.listPhotos)}?session_id=${encodeURIComponent(sessionId)}`,
      { method: 'GET', headers: buildRestHeaders() }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      photos?: Array<{
        id: string;
        client_photo_id?: string;
        image_url: string;
        storage_path?: string;
        created_at?: string;
      }>;
    };
    return (json.photos ?? []).map((p) => ({
      id: p.id,
      clientPhotoId: p.client_photo_id ?? null,
      imageUrl: p.image_url,
      storagePath: p.storage_path ?? null,
      createdAt: p.created_at ?? null,
    }));
  },

  async uploadPhoto({
    session,
    clientPhotoId,
    cleanFilename,
    payload,
  }: UploadPhotoInput): Promise<UploadPhotoOutput> {
    const { endpoints } = getBackendConfig().customRest;
    const res = await fetchWithTimeout(
      customRestUrl(endpoints.uploadPhoto),
      {
        method: 'POST',
        headers: buildRestHeaders(),
        body: JSON.stringify({
          action: 'upload_photo',
          session_id: session.id,
          qr_code_hash: session.qr_code_hash,
          client_photo_id: clientPhotoId,
          filename: cleanFilename,
          base64: payload.base64,
          codec_mode: payload.codecMode,
          content_type: payload.originalMimeType,
        }),
      },
      15000
    );
    if (!res.ok) {
      throw new Error(`Lỗi upload lên server (${res.status})`);
    }
    const json = (await res.json()) as {
      photo?: { image_url?: string; storage_path?: string };
    };
    const imageUrl = json.photo?.image_url ?? '';
    return {
      imageUrl,
      storagePath: json.photo?.storage_path ?? `${session.id}/${cleanFilename}`,
    };
  },

  async deletePhotos(clientPhotoIds: string[]): Promise<void> {
    if (clientPhotoIds.length === 0) return;
    const { endpoints } = getBackendConfig().customRest;
    await fetchWithTimeout(customRestUrl(endpoints.deletePhotos), {
      method: 'POST',
      headers: buildRestHeaders(),
      body: JSON.stringify({
        action: 'delete_photos',
        client_photo_ids: clientPhotoIds,
      }),
    });
  },

  async endSession(sessionId: string, qrCodeHash?: string): Promise<void> {
    await customRestAdapter.endAllSessions({
      id: sessionId,
      qrCodeHash: qrCodeHash ?? null,
    });
  },

  async endAllSessions(sessionHint?: {
    id?: string | null;
    qrCodeHash?: string | null;
  }): Promise<void> {
    const { endpoints } = getBackendConfig().customRest;
    const res = await fetchWithTimeout(customRestUrl(endpoints.endAllSessions), {
      method: 'POST',
      headers: buildRestHeaders(),
      body: JSON.stringify({
        action: 'end_all_sessions',
        session_id: sessionHint?.id ?? null,
        qr_code_hash: sessionHint?.qrCodeHash ?? null,
      }),
    });
    if (!res.ok) {
      throw new Error(`Không thể kết thúc phiên trên server (${res.status})`);
    }
  },
};
