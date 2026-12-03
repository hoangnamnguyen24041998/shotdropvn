import * as FileSystem from 'expo-file-system/legacy';
import { getBackendConfig } from '../config/backendConfig';
import { getSupabaseClient, isSupabaseReady } from '../lib/supabase';
import type { EncodedMediaPayload } from '../lib/mediaCodec';
import { parseJoinCodeInput } from '../lib/teamCodeHelpers';
import type {
  ActiveSession,
  SessionAnalyticsSummary,
  UpdateSessionBrandingInput,
  UpdateSessionPhase3Input,
} from '../types';

export interface RemotePhotoRow {
  id: string;
  clientPhotoId?: string | null;
  imageUrl: string;
  storagePath?: string | null;
  createdAt?: string | null;
}

export interface UploadPhotoInput {
  session: ActiveSession;
  clientPhotoId: string;
  cleanFilename: string;
  payload: EncodedMediaPayload;
  thumbBase64?: string | null;
}

export interface UploadPhotoOutput {
  imageUrl: string;
  storagePath: string;
  thumbUrl?: string | null;
  thumbStoragePath?: string | null;
}

export interface CreateSessionOptions {
  ownerId?: string | null;
  pairingCode?: string | null;
  autoEndAt?: string | null;
}

export interface StorageBackendAdapter {
  createSession(
    eventName: string,
    qrCodeHash: string,
    options?: CreateSessionOptions
  ): Promise<ActiveSession>;
  updateSessionAutoEnd(
    sessionId: string,
    autoEndAt: string | null
  ): Promise<ActiveSession | null>;
  updateSessionBrandingAndPin(
    input: UpdateSessionBrandingInput
  ): Promise<ActiveSession | null>;
  updateSessionPhase3Settings(
    input: UpdateSessionPhase3Input
  ): Promise<ActiveSession | null>;
  getSessionAnalytics(
    sessionId: string
  ): Promise<SessionAnalyticsSummary | null>;
  getSessionById(sessionId: string): Promise<ActiveSession | null>;
  joinSessionByCode(rawCode: string): Promise<ActiveSession>;
  leaveJoinedSession(sessionId: string): Promise<void>;
  getSessionTeamCount(sessionId: string): Promise<number>;
  listOwnedSessions(ownerId: string): Promise<ActiveSession[]>;
  listSessionPhotos(sessionId: string): Promise<RemotePhotoRow[]>;
  uploadPhoto(input: UploadPhotoInput): Promise<UploadPhotoOutput>;
  deletePhotos(
    clientPhotoIds: string[],
    knownStoragePaths?: string[]
  ): Promise<void>;
  endSession(sessionId: string, qrCodeHash?: string): Promise<void>;
  endAllSessions(sessionHint?: {
    id?: string | null;
    qrCodeHash?: string | null;
  }): Promise<void>;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 8000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function buildRestHeaders(): Record<string, string> {
  const { authToken } = getBackendConfig().customRest;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  return headers;
}

function customRestUrl(endpoint: string): string {
  const { baseUrl } = getBackendConfig().customRest;
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return `${baseUrl.replace(/\/$/, '')}${cleanEndpoint}`;
}

export class SupabaseNotConfiguredError extends Error {
  constructor() {
    super(
      'Chưa cấu hình Supabase Anon Key. Chạm vào nút Cài đặt trên thanh tiêu đề → dán Anon Key rồi bấm Lưu.'
    );
    this.name = 'SupabaseNotConfiguredError';
  }
}

let cachedAuthToken: { token: string; userId: string | null; expiresAt: number } | null = null;

async function resolveUploadAuthContext(anonKey: string): Promise<{
  bearerToken: string;
  uploaderUserId: string | null;
}> {
  const now = Date.now();
  if (cachedAuthToken && now < cachedAuthToken.expiresAt) {
    return {
      bearerToken: cachedAuthToken.token,
      uploaderUserId: cachedAuthToken.userId,
    };
  }
  const client = getSupabaseClient();
  const { data: authSessData } = await client.auth
    .getSession()
    .catch(() => ({ data: { session: null } }));
  const bearerToken = authSessData.session?.access_token || anonKey;
  const uploaderUserId = authSessData.session?.user?.id ?? null;
  cachedAuthToken = {
    token: bearerToken,
    userId: uploaderUserId,
    expiresAt: now + 15_000,
  };
  return { bearerToken, uploaderUserId };
}

const supabaseAdapter: StorageBackendAdapter = {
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

  async listSessionPhotos(sessionId: string): Promise<RemotePhotoRow[]> {
    const { photosTable } = getBackendConfig().supabase;
    const { data: rows, error } = await getSupabaseClient()
      .from(photosTable)
      .select('id, client_photo_id, image_url, storage_path, created_at')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    return (rows ?? []).map((row) => ({
      id: row.id as string,
      clientPhotoId: (row.client_photo_id as string | null) ?? null,
      imageUrl: row.image_url as string,
      storagePath: (row.storage_path as string | null) ?? null,
      createdAt: (row.created_at as string | null) ?? null,
    }));
  },

  async uploadPhoto({
    session,
    clientPhotoId,
    cleanFilename,
    payload,
    thumbBase64,
  }: UploadPhotoInput): Promise<UploadPhotoOutput> {
    const cfg = getBackendConfig();
    const { url: supabaseUrl, anonKey, storageBucket, photosTable } =
      cfg.supabase;
    const client = getSupabaseClient();
    const { bearerToken, uploaderUserId } =
      await resolveUploadAuthContext(anonKey);
    const ts = Date.now();
    const storagePath = `${session.id}/${ts}_${cleanFilename}`;
    const baseName = cleanFilename.replace(/\.[^.]+$/, '') || 'photo';

    const uploadBinaryViaFs = async (
      targetPath: string,
      base64Content: string,
      contentType: string
    ): Promise<void> => {
      const tempUploadPath = `${FileSystem.cacheDirectory}shotdrop_up_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 8)}.bin`;
      try {
        await FileSystem.writeAsStringAsync(tempUploadPath, base64Content, {
          encoding: FileSystem.EncodingType.Base64,
        });

        const encodedPath = targetPath
          .split('/')
          .map((seg) => encodeURIComponent(seg))
          .join('/');
        const uploadEndpoint = `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/${encodeURIComponent(storageBucket)}/${encodedPath}`;

        const uploadRes = await FileSystem.uploadAsync(
          uploadEndpoint,
          tempUploadPath,
          {
            httpMethod: 'POST',
            uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
            sessionType: FileSystem.FileSystemSessionType.FOREGROUND,
            headers: {
              apikey: anonKey,
              Authorization: `Bearer ${bearerToken}`,
              'Content-Type': contentType,
              'x-upsert': 'false',
            },
          }
        );

        if (uploadRes.status < 200 || uploadRes.status >= 300) {
          let detail = uploadRes.body || `HTTP ${uploadRes.status}`;
          try {
            const parsed = JSON.parse(uploadRes.body) as {
              message?: string;
              error?: string;
            };
            detail = parsed.message || parsed.error || detail;
          } catch {
            // Keep raw response text
          }
          throw new Error(
            `Lỗi Supabase Storage (${uploadRes.status}): ${detail}`
          );
        }
      } finally {
        await FileSystem.deleteAsync(tempUploadPath, { idempotent: true }).catch(
          () => undefined
        );
      }
    };

    let thumbUrl: string | null = null;
    let thumbStoragePath: string | null = null;

    const uploadTasks: Array<Promise<void>> = [];

    if (FileSystem.cacheDirectory) {
      uploadTasks.push(
        uploadBinaryViaFs(storagePath, payload.base64, payload.uploadContentType)
      );
      if (thumbBase64) {
        const candidateThumbPath = `${session.id}/thumbs/${ts}_${baseName}_thumb.jpg`;
        uploadTasks.push(
          uploadBinaryViaFs(candidateThumbPath, thumbBase64, 'image/jpeg')
            .then(() => {
              thumbStoragePath = candidateThumbPath;
              const { data: thumbPub } = client.storage
                .from(storageBucket)
                .getPublicUrl(candidateThumbPath);
              thumbUrl = thumbPub.publicUrl;
            })
            .catch(() => {
              // Thumbnail upload is best-effort; never fail the full-res photo upload
            })
        );
      }
      await Promise.all(uploadTasks);
    } else {
      const { error: storageErr } = await client.storage
        .from(storageBucket)
        .upload(storagePath, payload.arrayBuffer, {
          contentType: payload.uploadContentType,
          upsert: false,
        });

      if (storageErr) {
        const statusCode =
          (storageErr as { statusCode?: string | number }).statusCode ?? '';
        throw new Error(
          `Lỗi Supabase Storage${statusCode ? ` (${statusCode})` : ''}: ${storageErr.message}`
        );
      }
    }

    const { data: urlData } = client.storage
      .from(storageBucket)
      .getPublicUrl(storagePath);

    const insertRow: Record<string, unknown> = {
      session_id: session.id,
      image_url: urlData.publicUrl,
      client_photo_id: clientPhotoId,
      storage_path: storagePath,
    };
    if (uploaderUserId) {
      insertRow.uploaded_by = uploaderUserId;
    }
    if (thumbUrl) {
      insertRow.thumb_url = thumbUrl;
    }
    if (thumbStoragePath) {
      insertRow.thumb_storage_path = thumbStoragePath;
    }

    let { error: dbErr } = await client.from(photosTable).insert(insertRow);
    if (
      dbErr &&
      (dbErr.code === '42703' ||
        dbErr.code === 'PGRST204' ||
        /uploaded_by|thumb_url|thumb_storage_path|column/i.test(dbErr.message))
    ) {
      const fallbackInsert = await client.from(photosTable).insert({
        session_id: session.id,
        image_url: urlData.publicUrl,
        client_photo_id: clientPhotoId,
        storage_path: storagePath,
      });
      dbErr = fallbackInsert.error;
    }

    if (dbErr) {
      throw new Error(
        `Lỗi lưu bảng photos (${dbErr.code ?? 'unknown'}): ${dbErr.message}`
      );
    }

    void fetchWithTimeout(
      `${cfg.webOrigin}/api/sync`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upload_photo',
          session_id: session.id,
          qr_code_hash: session.qr_code_hash,
          client_photo_id: clientPhotoId,
          filename: cleanFilename,
          image_url: urlData.publicUrl,
          thumb_url: thumbUrl,
          codec_mode: payload.codecMode,
        }),
      },
      4000
    ).catch(() => undefined);

    return {
      imageUrl: urlData.publicUrl,
      storagePath,
      thumbUrl,
      thumbStoragePath,
    };
  },

  async deletePhotos(
    clientPhotoIds: string[],
    knownStoragePaths: string[] = []
  ): Promise<void> {
    if (clientPhotoIds.length === 0) return;

    const cfg = getBackendConfig();
    const { storageBucket, photosTable } = cfg.supabase;
    const client = getSupabaseClient();

    if (client) {
      try {
        const { data: dbRows } = await client
          .from(photosTable)
          .select('id, storage_path, thumb_storage_path, client_photo_id')
          .in('client_photo_id', clientPhotoIds);

        const storagePaths = new Set<string>(knownStoragePaths);
        for (const row of dbRows ?? []) {
          if (row.storage_path) {
            storagePaths.add(row.storage_path as string);
          }
          if (row.thumb_storage_path) {
            storagePaths.add(row.thumb_storage_path as string);
          }
        }

        const cleanupTasks: PromiseLike<unknown>[] = [
          client
            .from(photosTable)
            .delete()
            .in('client_photo_id', clientPhotoIds),
        ];
        if (storagePaths.size > 0) {
          cleanupTasks.push(
            client.storage
              .from(storageBucket)
              .remove(Array.from(storagePaths))
          );
        }
        await Promise.all(cleanupTasks);
      } catch (sbErr) {
        console.warn('[StorageAdapter] Lỗi xoá remote photo:', sbErr);
      }
    }

    await fetchWithTimeout(`${cfg.webOrigin}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'delete_photos',
        client_photo_ids: clientPhotoIds,
      }),
    }).catch(() => undefined);
  },

  async endSession(sessionId: string, qrCodeHash?: string): Promise<void> {
    const cfg = getBackendConfig();
    const { storageBucket, photosTable, sessionsTable } = cfg.supabase;

    if (isSupabaseReady()) {
      const client = getSupabaseClient();

      // Delete DB records first so Web/Mobile immediately reflect session termination
      const { error: photosDelErr } = await client
        .from(photosTable)
        .delete()
        .eq('session_id', sessionId);
      if (photosDelErr) {
        throw new Error(`Lỗi xoá ảnh phiên: ${photosDelErr.message}`);
      }

      const { error: sessDelErr } = await client
        .from(sessionsTable)
        .delete()
        .eq('id', sessionId);
      if (sessDelErr) {
        throw new Error(`Lỗi xoá phiên chụp: ${sessDelErr.message}`);
      }

      // Clean up Storage objects in parallel in the background without blocking UI
      void Promise.all([
        client.storage.from(storageBucket).list(sessionId, { limit: 1000 }),
        client.storage
          .from(storageBucket)
          .list(`${sessionId}/thumbs`, { limit: 1000 }),
      ])
        .then(async ([{ data: childFiles }, { data: thumbFiles }]) => {
          const paths = [
            ...(childFiles ?? [])
              .filter((c) => Boolean(c.name) && Boolean(c.id))
              .map((c) => `${sessionId}/${c.name}`),
            ...(thumbFiles ?? [])
              .filter((c) => Boolean(c.name) && Boolean(c.id))
              .map((c) => `${sessionId}/thumbs/${c.name}`),
          ];
          const chunks: Promise<unknown>[] = [];
          for (let i = 0; i < paths.length; i += 100) {
            chunks.push(
              client.storage.from(storageBucket).remove(paths.slice(i, i + 100))
            );
          }
          await Promise.all(chunks);
        })
        .catch(() => undefined);
    }

    void fetchWithTimeout(`${cfg.webOrigin}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'end_session',
        session_id: sessionId,
        qr_code_hash: qrCodeHash ?? null,
      }),
    }).catch(() => undefined);
  },

  async endAllSessions(sessionHint?: {
    id?: string | null;
    qrCodeHash?: string | null;
  }): Promise<void> {
    const cfg = getBackendConfig();
    const { storageBucket, photosTable, sessionsTable } = cfg.supabase;

    if (isSupabaseReady()) {
      const client = getSupabaseClient();

      const pathsToRemove = new Set<string>();
      const { data: rootEntries, error: rootListErr } = await client.storage
        .from(storageBucket)
        .list('', { limit: 1000 });
      if (rootListErr) {
        throw new Error(
          `Không đọc được kho ảnh để dọn dẹp: ${rootListErr.message}`
        );
      }

      const folderNames = new Set<string>();
      if (sessionHint?.id) {
        folderNames.add(sessionHint.id);
      }

      for (const entry of rootEntries ?? []) {
        if (!entry.name) continue;
        if (!entry.id) {
          folderNames.add(entry.name);
        } else {
          pathsToRemove.add(entry.name);
        }
      }

      const folderListings = await Promise.all(
        Array.from(folderNames).map(async (folder) => {
          const { data: childFiles } = await client.storage
            .from(storageBucket)
            .list(folder, { limit: 1000 });
          return { folder, childFiles: childFiles ?? [] };
        })
      );
      for (const { folder, childFiles } of folderListings) {
        for (const child of childFiles) {
          if (child.name) {
            pathsToRemove.add(`${folder}/${child.name}`);
          }
        }
      }

      const allPaths = Array.from(pathsToRemove);
      for (let i = 0; i < allPaths.length; i += 100) {
        const chunk = allPaths.slice(i, i + 100);
        const { error: rmErr } = await client.storage
          .from(storageBucket)
          .remove(chunk);
        if (rmErr) {
          throw new Error(`Lỗi xoá file ảnh trên Storage: ${rmErr.message}`);
        }
      }

      const { error: photosDelErr } = await client
        .from(photosTable)
        .delete()
        .not('id', 'is', null);
      if (photosDelErr) {
        throw new Error(`Lỗi xoá danh sách ảnh: ${photosDelErr.message}`);
      }

      const { error: sessionsDelErr } = await client
        .from(sessionsTable)
        .delete()
        .not('id', 'is', null);
      if (sessionsDelErr) {
        throw new Error(`Lỗi xoá phiên chụp: ${sessionsDelErr.message}`);
      }

      const { data: remainingSessions, error: verifyErr } = await client
        .from(sessionsTable)
        .select('id')
        .limit(1);
      if (verifyErr) {
        throw new Error(`Lỗi xác minh xoá phiên: ${verifyErr.message}`);
      }
      if (remainingSessions && remainingSessions.length > 0) {
        throw new Error('Vẫn còn phiên trên máy chủ chưa xoá được.');
      }
    }

    await fetchWithTimeout(`${cfg.webOrigin}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'end_all_sessions',
        session_id: sessionHint?.id ?? null,
        qr_code_hash: sessionHint?.qrCodeHash ?? null,
      }),
    }).catch(() => undefined);
  },
};

const customRestAdapter: StorageBackendAdapter = {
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

export function getStorageAdapter(): StorageBackendAdapter {
  return getBackendConfig().provider === 'custom-rest'
    ? customRestAdapter
    : supabaseAdapter;
}
