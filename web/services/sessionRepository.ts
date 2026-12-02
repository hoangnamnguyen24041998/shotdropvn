import { webBackendConfig } from '@/config/backendConfig';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { WatermarkPosition } from '@/lib/watermarkRenderer';
import type { EventFramePreset } from '@/lib/eventFrameRenderer';

export interface SessionRecord {
  id: string;
  event_name: string;
  qr_code_hash: string;
  created_at: string;
  is_active?: boolean;
  ended_at?: string;
  auto_end_at?: string | null;
  owner_id?: string | null;
  pairing_code?: string | null;
  pin_required?: boolean;
  brand_name?: string | null;
  brand_contact?: string | null;
  watermark_enabled?: boolean;
  watermark_text?: string | null;
  watermark_position?: WatermarkPosition;
  view_count?: number;
  download_count?: number;
  event_frame_enabled?: boolean;
  event_frame_preset?: EventFramePreset;
  event_frame_url?: string | null;
  live_wall_enabled?: boolean;
  live_wall_show_wishes?: boolean;
  live_wall_show_qr?: boolean;
}

export interface SessionTopPhotoMetric {
  id: string;
  image_url: string;
  thumb_url?: string | null;
  download_count: number;
  created_at: string;
}

export interface SessionAnalyticsData {
  session_id: string;
  view_count: number;
  download_count: number;
  photo_count: number;
  pin_required: boolean;
  watermark_enabled: boolean;
  top_photos: SessionTopPhotoMetric[];
}

export interface UpdateSessionSettingsInput {
  sessionId: string;
  brandName?: string;
  brandContact?: string;
  watermarkEnabled?: boolean;
  watermarkText?: string;
  watermarkPosition?: WatermarkPosition;
  newPin?: string;
  clearPin?: boolean;
}

const SESSION_PUBLIC_SELECT =
  'id, event_name, qr_code_hash, created_at, is_active, ended_at, auto_end_at, pin_required, brand_name, brand_contact, watermark_enabled, watermark_text, watermark_position, view_count, download_count, event_frame_enabled, event_frame_preset, event_frame_url, live_wall_enabled, live_wall_show_wishes, live_wall_show_qr';

const PHOTO_PUBLIC_SELECT =
  'id, session_id, image_url, thumb_url, created_at, download_count, heart_count, retouch_requested, retouch_status';

export function isSessionExpired(
  session: Pick<SessionRecord, 'is_active' | 'ended_at' | 'auto_end_at'> | null | undefined
): boolean {
  if (!session) return true;
  if (session.is_active === false || Boolean(session.ended_at)) return true;
  if (session.auto_end_at) {
    const endMs = new Date(session.auto_end_at).getTime();
    if (Number.isFinite(endMs) && Date.now() >= endMs) {
      return true;
    }
  }
  return false;
}

export interface PhotoRecord {
  id: string;
  session_id: string;
  image_url: string;
  thumb_url?: string | null;
  created_at: string;
  download_count?: number;
  heart_count?: number;
  retouch_requested?: boolean;
  retouch_status?: 'none' | 'requested' | 'retouched';
}

export interface PhotoWishRecord {
  id: string;
  session_id: string;
  photo_id?: string | null;
  guest_name: string;
  message: string;
  status: 'approved' | 'hidden';
  created_at: string;
}

export interface UpdateSessionPhase3Input {
  sessionId: string;
  eventFrameEnabled?: boolean;
  eventFramePreset?: EventFramePreset;
  eventFrameUrl?: string | null;
  liveWallEnabled?: boolean;
  liveWallShowWishes?: boolean;
  liveWallShowQr?: boolean;
}

export interface SessionSnapshot {
  session: SessionRecord | null;
  photos: PhotoRecord[];
  isLive: boolean;
}

function buildCustomSyncUrl(hash?: string): string {
  const { baseUrl, endpoints } = webBackendConfig.customRest;
  const endpoint = endpoints.sync.startsWith('/')
    ? endpoints.sync
    : `/${endpoints.sync}`;
  const query = hash ? `?hash=${encodeURIComponent(hash)}` : '';
  return `${baseUrl}${endpoint}${query}`;
}

async function fetchCustomRestSnapshot(hash?: string): Promise<SessionSnapshot> {
  try {
    const res = await fetch(buildCustomSyncUrl(hash), { cache: 'no-store' });
    if (!res.ok) {
      return { session: null, photos: [], isLive: false };
    }
    const data = (await res.json()) as {
      session: SessionRecord | null;
      photos: PhotoRecord[];
    };
    if (!data?.session) {
      return { session: null, photos: [], isLive: false };
    }
    const isActive = !isSessionExpired(data.session);
    const hidePhotos = Boolean(data.session.pin_required);
    return {
      session: isActive ? data.session : null,
      photos:
        isActive && !hidePhotos && Array.isArray(data.photos)
          ? data.photos
          : [],
      isLive: isActive,
    };
  } catch {
    return { session: null, photos: [], isLive: false };
  }
}

function shouldUseSupabase(): boolean {
  return webBackendConfig.provider === 'supabase' && isSupabaseConfigured;
}

export async function loadSessionPhotosById(
  sessionId: string
): Promise<PhotoRecord[]> {
  if (!shouldUseSupabase() || !sessionId) return [];
  const { photosTable } = webBackendConfig.supabase;
  const { data } = await supabase
    .from(photosTable)
    .select(PHOTO_PUBLIC_SELECT)
    .eq('session_id', sessionId)
    .order('created_at', { ascending: false });
  return (data as PhotoRecord[] | null) ?? [];
}

export async function loadInitialSessionSnapshot(
  hash?: string
): Promise<SessionSnapshot> {
  if (!shouldUseSupabase()) {
    return fetchCustomRestSnapshot(hash);
  }

  const { sessionsTable, photosTable } = webBackendConfig.supabase;
  const sessionQuery = supabase
    .from(sessionsTable)
    .select(SESSION_PUBLIC_SELECT);

  let sessionData: SessionRecord | null = null;
  if (hash) {
    const { data } = await sessionQuery.eq('qr_code_hash', hash).maybeSingle();
    sessionData = (data as SessionRecord | null) ?? null;
  } else {
    const { data } = await sessionQuery
      .eq('is_active', true)
      .is('ended_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    sessionData = (data as SessionRecord | null) ?? null;
  }

  const isActive = Boolean(sessionData) && !isSessionExpired(sessionData);

  if (!sessionData || !isActive) {
    return { session: null, photos: [], isLive: false };
  }

  // Withhold photo URLs on initial SSR / unverified load when album is PIN-protected
  if (sessionData.pin_required) {
    return {
      session: sessionData,
      photos: [],
      isLive: true,
    };
  }

  const { data: photosData } = await supabase
    .from(photosTable)
    .select(PHOTO_PUBLIC_SELECT)
    .eq('session_id', sessionData.id)
    .order('created_at', { ascending: false });

  return {
    session: sessionData,
    photos: (photosData as PhotoRecord[] | null) ?? [],
    isLive: true,
  };
}

export async function verifySessionPin(
  sessionId: string,
  pin: string
): Promise<boolean> {
  if (!shouldUseSupabase() || !sessionId) return false;
  const { data, error } = await supabase.rpc('verify_session_pin', {
    p_session_id: sessionId,
    p_pin: pin.trim(),
  });
  if (error) return false;
  return Boolean(data);
}

export async function updateSessionBrandingAndPin(
  input: UpdateSessionSettingsInput
): Promise<SessionRecord> {
  if (!shouldUseSupabase()) {
    throw new Error('Máy chủ chưa sẵn sàng để cập nhật cài đặt phiên.');
  }
  const { data, error } = await supabase.rpc('update_session_branding_and_pin', {
    p_session_id: input.sessionId,
    p_brand_name: input.brandName !== undefined ? input.brandName : null,
    p_brand_contact:
      input.brandContact !== undefined ? input.brandContact : null,
    p_watermark_enabled:
      input.watermarkEnabled !== undefined ? input.watermarkEnabled : null,
    p_watermark_text:
      input.watermarkText !== undefined ? input.watermarkText : null,
    p_watermark_position:
      input.watermarkPosition !== undefined ? input.watermarkPosition : null,
    p_new_pin: input.newPin !== undefined ? input.newPin : null,
    p_clear_pin: Boolean(input.clearPin),
  });

  if (error) {
    throw new Error(
      error.message.replace(/^ERROR:\s*/i, '').trim() ||
        'Không lưu được cài đặt phiên.'
    );
  }
  const row = (Array.isArray(data) ? data[0] : data) as SessionRecord | null;
  if (!row) {
    throw new Error('Không nhận được phản hồi cập nhật phiên.');
  }
  return row;
}

export async function trackSessionView(sessionId: string): Promise<void> {
  if (!shouldUseSupabase() || !sessionId) return;
  try {
    await supabase.rpc('track_session_view', { p_session_id: sessionId });
  } catch {
    // Non-critical analytics
  }
}

export async function trackPhotoDownload(
  sessionId: string,
  photoId?: string | null
): Promise<void> {
  if (!shouldUseSupabase() || !sessionId) return;
  try {
    await supabase.rpc('track_photo_download', {
      p_session_id: sessionId,
      p_photo_id: photoId ?? null,
    });
  } catch {
    // Non-critical analytics
  }
}

export async function getSessionAnalytics(
  sessionId: string
): Promise<SessionAnalyticsData | null> {
  if (!shouldUseSupabase() || !sessionId) return null;
  const { data, error } = await supabase.rpc('get_session_analytics', {
    p_session_id: sessionId,
  });
  if (error || !data) return null;
  const raw = data as Partial<SessionAnalyticsData>;
  return {
    session_id: String(raw.session_id || sessionId),
    view_count: Number(raw.view_count) || 0,
    download_count: Number(raw.download_count) || 0,
    photo_count: Number(raw.photo_count) || 0,
    pin_required: Boolean(raw.pin_required),
    watermark_enabled: Boolean(raw.watermark_enabled),
    top_photos: Array.isArray(raw.top_photos) ? raw.top_photos : [],
  };
}

export async function reactToPhoto(
  sessionId: string,
  photoId: string,
  requestRetouch = false
): Promise<{
  id: string;
  heart_count: number;
  retouch_requested: boolean;
  retouch_status: 'none' | 'requested' | 'retouched';
} | null> {
  if (!shouldUseSupabase() || !sessionId || !photoId) return null;
  const { data, error } = await supabase.rpc('react_to_photo', {
    p_session_id: sessionId,
    p_photo_id: photoId,
    p_request_retouch: requestRetouch,
  });
  if (error || !data) return null;
  return data as {
    id: string;
    heart_count: number;
    retouch_requested: boolean;
    retouch_status: 'none' | 'requested' | 'retouched';
  };
}

export async function loadSessionWishes(
  sessionId: string,
  limit = 40
): Promise<PhotoWishRecord[]> {
  if (!shouldUseSupabase() || !sessionId) return [];
  const { data, error } = await supabase
    .from('photo_wishes')
    .select('id, session_id, photo_id, guest_name, message, status, created_at')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error || !data) return [];
  return data as PhotoWishRecord[];
}

export async function submitGuestWish(
  sessionId: string,
  guestName: string,
  message: string,
  photoId?: string | null
): Promise<PhotoWishRecord> {
  if (!shouldUseSupabase()) {
    throw new Error('Máy chủ chưa sẵn sàng để gửi lời chúc.');
  }
  const { data, error } = await supabase.rpc('submit_guest_wish', {
    p_session_id: sessionId,
    p_guest_name: guestName.trim(),
    p_message: message.trim(),
    p_photo_id: photoId ?? null,
  });
  if (error || !data) {
    throw new Error(
      error?.message.replace(/^ERROR:\s*/i, '').trim() ||
        'Không gửi được lời chúc.'
    );
  }
  return data as PhotoWishRecord;
}

export async function moderateGuestWish(
  wishId: string,
  status: 'approved' | 'hidden'
): Promise<void> {
  if (!shouldUseSupabase()) return;
  const { error } = await supabase.rpc('moderate_guest_wish', {
    p_wish_id: wishId,
    p_status: status,
  });
  if (error) {
    throw new Error(
      error.message.replace(/^ERROR:\s*/i, '').trim() ||
        'Không cập nhật được trạng thái lời chúc.'
    );
  }
}

export async function updateSessionPhase3Settings(
  input: UpdateSessionPhase3Input
): Promise<SessionRecord> {
  if (!shouldUseSupabase()) {
    throw new Error('Máy chủ chưa sẵn sàng.');
  }
  const { data, error } = await supabase.rpc('update_session_phase3_settings', {
    p_session_id: input.sessionId,
    p_event_frame_enabled:
      input.eventFrameEnabled !== undefined ? input.eventFrameEnabled : null,
    p_event_frame_preset:
      input.eventFramePreset !== undefined ? input.eventFramePreset : null,
    p_event_frame_url:
      input.eventFrameUrl !== undefined ? input.eventFrameUrl : null,
    p_live_wall_enabled:
      input.liveWallEnabled !== undefined ? input.liveWallEnabled : null,
    p_live_wall_show_wishes:
      input.liveWallShowWishes !== undefined ? input.liveWallShowWishes : null,
    p_live_wall_show_qr:
      input.liveWallShowQr !== undefined ? input.liveWallShowQr : null,
  });
  if (error) {
    throw new Error(
      error.message.replace(/^ERROR:\s*/i, '').trim() ||
        'Không lưu được cài đặt khung & màn hình LED.'
    );
  }
  const row = (Array.isArray(data) ? data[0] : data) as SessionRecord | null;
  if (!row) {
    throw new Error('Không nhận được phản hồi cập nhật phiên.');
  }
  return row;
}

export async function uploadSessionFramePng(
  sessionId: string,
  file: File
): Promise<string> {
  if (!shouldUseSupabase()) {
    throw new Error('Máy chủ lưu trữ chưa sẵn sàng.');
  }
  const { storageBucket } = webBackendConfig.supabase;
  const path = `${sessionId}/frames/event_frame_${Date.now()}.png`;
  const { error } = await supabase.storage
    .from(storageBucket)
    .upload(path, file, {
      contentType: file.type || 'image/png',
      upsert: true,
    });
  if (error) {
    throw new Error(`Không tải lên được khung PNG: ${error.message}`);
  }
  const { data } = supabase.storage.from(storageBucket).getPublicUrl(path);
  return data.publicUrl;
}

export function subscribeToSessionWishesRealtime(
  sessionId: string,
  handlers: {
    onWishInsert: (wish: PhotoWishRecord) => void;
    onWishUpdate: (wish: PhotoWishRecord) => void;
  }
): () => void {
  if (!shouldUseSupabase() || !sessionId) return () => {};
  const channel = supabase
    .channel(`realtime:wishes:${sessionId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'photo_wishes',
        filter: `session_id=eq.${sessionId}`,
      },
      (payload) => {
        const row = payload.new as PhotoWishRecord;
        if (row?.id && row.status === 'approved') {
          handlers.onWishInsert(row);
        }
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'photo_wishes',
        filter: `session_id=eq.${sessionId}`,
      },
      (payload) => {
        const row = payload.new as PhotoWishRecord;
        if (row?.id) handlers.onWishUpdate(row);
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export async function pollActiveSessionState(
  currentSessionId?: string,
  hash?: string,
  options?: { skipPhotos?: boolean }
): Promise<{
  sessionEnded: boolean;
  session?: SessionRecord;
  photos?: PhotoRecord[];
} | null> {
  if (!shouldUseSupabase()) {
    const snap = await fetchCustomRestSnapshot(hash);
    if (!snap.session) {
      return { sessionEnded: true };
    }
    return {
      sessionEnded: false,
      session: snap.session,
      photos: options?.skipPhotos ? undefined : snap.photos,
    };
  }

  const { sessionsTable, photosTable } = webBackendConfig.supabase;
  if (currentSessionId) {
    if (options?.skipPhotos) {
      const sessionRes = await supabase
        .from(sessionsTable)
        .select(SESSION_PUBLIC_SELECT)
        .eq('id', currentSessionId)
        .maybeSingle();

      if (sessionRes.error) return null;
      if (isSessionExpired(sessionRes.data as SessionRecord | null)) {
        return { sessionEnded: true };
      }
      return {
        sessionEnded: false,
        session: sessionRes.data as SessionRecord,
      };
    }

    const [sessionRes, photosRes] = await Promise.all([
      supabase
        .from(sessionsTable)
        .select(SESSION_PUBLIC_SELECT)
        .eq('id', currentSessionId)
        .maybeSingle(),
      supabase
        .from(photosTable)
        .select(PHOTO_PUBLIC_SELECT)
        .eq('session_id', currentSessionId)
        .order('created_at', { ascending: false }),
    ]);

    if (sessionRes.error) return null;

    if (isSessionExpired(sessionRes.data as SessionRecord | null)) {
      return { sessionEnded: true };
    }

    if (photosRes.error || !photosRes.data) return null;
    return {
      sessionEnded: false,
      session: sessionRes.data as SessionRecord,
      photos: photosRes.data as PhotoRecord[],
    };
  }

  if (!hash) {
    const { data: activeData } = await supabase
      .from(sessionsTable)
      .select(SESSION_PUBLIC_SELECT)
      .eq('is_active', true)
      .is('ended_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!activeData || isSessionExpired(activeData as SessionRecord)) return null;
    const activeSession = activeData as SessionRecord;

    if (activeSession.pin_required || options?.skipPhotos) {
      return {
        sessionEnded: false,
        session: activeSession,
      };
    }

    const { data: freshPhotos } = await supabase
      .from(photosTable)
      .select(PHOTO_PUBLIC_SELECT)
      .eq('session_id', activeSession.id)
      .order('created_at', { ascending: false });

    return {
      sessionEnded: false,
      session: activeSession,
      photos: (freshPhotos as PhotoRecord[] | null) ?? [],
    };
  }

  return null;
}

export function subscribeToSessionRealtime(
  session: Pick<SessionRecord, 'id' | 'is_active' | 'ended_at' | 'auto_end_at'>,
  handlers: {
    onPhotoInsert: (photo: PhotoRecord) => void;
    onPhotoDelete: (photoId: string) => void;
    onSessionEnded: () => void;
    onSessionUpdated: (session: SessionRecord) => void;
    onLiveStateChange: (isLive: boolean) => void;
  },
  options?: { subscribePhotos?: boolean }
): () => void {
  if (!shouldUseSupabase()) {
    return () => {};
  }

  let disposed = false;
  const { photosTable, sessionsTable } = webBackendConfig.supabase;
  const listenPhotos = options?.subscribePhotos !== false;

  let channel = supabase.channel(`realtime:session-channel:${session.id}`);

  if (listenPhotos) {
    channel = channel
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: photosTable,
          filter: `session_id=eq.${session.id}`,
        },
        (payload) => {
          const newPhoto = payload.new as PhotoRecord;
          if (newPhoto?.id) handlers.onPhotoInsert(newPhoto);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: photosTable,
          filter: `session_id=eq.${session.id}`,
        },
        (payload) => {
          const deleted = payload.old as { id?: string };
          if (deleted?.id) handlers.onPhotoDelete(deleted.id);
        }
      );
  }

  channel
    .on(
      'postgres_changes',
      {
        event: 'DELETE',
        schema: 'public',
        table: sessionsTable,
      },
      (payload) => {
        const deleted = payload.old as { id?: string };
        if (!deleted?.id || deleted.id === session.id) {
          handlers.onSessionEnded();
        }
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: sessionsTable,
        filter: `id=eq.${session.id}`,
      },
      (payload) => {
        const updated = payload.new as SessionRecord;
        if (!updated?.id) return;
        if (isSessionExpired(updated)) {
          handlers.onSessionEnded();
          return;
        }
        handlers.onSessionUpdated(updated);
      }
    )
    .subscribe((status) => {
      if (disposed) return;
      if (isSessionExpired(session)) {
        handlers.onLiveStateChange(false);
      } else if (status === 'SUBSCRIBED') {
        handlers.onLiveStateChange(true);
      }
    });

  return () => {
    disposed = true;
    void supabase.removeChannel(channel);
  };
}
