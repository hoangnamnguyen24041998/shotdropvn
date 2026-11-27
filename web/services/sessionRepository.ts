import { webBackendConfig } from '@/config/backendConfig';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { WatermarkPosition } from '@/lib/watermarkRenderer';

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
  'id, event_name, qr_code_hash, created_at, is_active, ended_at, auto_end_at, pin_required, brand_name, brand_contact, watermark_enabled, watermark_text, watermark_position, view_count, download_count';

const PHOTO_PUBLIC_SELECT =
  'id, session_id, image_url, thumb_url, created_at, download_count';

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
