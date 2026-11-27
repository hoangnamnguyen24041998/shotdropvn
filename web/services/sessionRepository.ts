import { webBackendConfig } from '@/config/backendConfig';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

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
}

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
    return {
      session: isActive ? data.session : null,
      photos: isActive && Array.isArray(data.photos) ? data.photos : [],
      isLive: isActive,
    };
  } catch {
    return { session: null, photos: [], isLive: false };
  }
}

function shouldUseSupabase(): boolean {
  return webBackendConfig.provider === 'supabase' && isSupabaseConfigured;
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
    .select(
      'id, event_name, qr_code_hash, created_at, is_active, ended_at, auto_end_at'
    );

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

  const { data: photosData } = await supabase
    .from(photosTable)
    .select('id, session_id, image_url, thumb_url, created_at')
    .eq('session_id', sessionData.id)
    .order('created_at', { ascending: false });

  return {
    session: sessionData,
    photos: (photosData as PhotoRecord[] | null) ?? [],
    isLive: true,
  };
}

export async function pollActiveSessionState(
  currentSessionId?: string,
  hash?: string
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
      photos: snap.photos,
    };
  }

  const { sessionsTable, photosTable } = webBackendConfig.supabase;
  if (currentSessionId) {
    const [sessionRes, photosRes] = await Promise.all([
      supabase
        .from(sessionsTable)
        .select(
          'id, event_name, qr_code_hash, created_at, is_active, ended_at, auto_end_at'
        )
        .eq('id', currentSessionId)
        .maybeSingle(),
      supabase
        .from(photosTable)
        .select('id, session_id, image_url, thumb_url, created_at')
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
      .select(
        'id, event_name, qr_code_hash, created_at, is_active, ended_at, auto_end_at'
      )
      .eq('is_active', true)
      .is('ended_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!activeData || isSessionExpired(activeData as SessionRecord)) return null;

    const { data: freshPhotos } = await supabase
      .from(photosTable)
      .select('id, session_id, image_url, thumb_url, created_at')
      .eq('session_id', activeData.id)
      .order('created_at', { ascending: false });

    return {
      sessionEnded: false,
      session: activeData as SessionRecord,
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
  }
): () => void {
  if (!shouldUseSupabase()) {
    return () => {};
  }

  let disposed = false;
  const { photosTable, sessionsTable } = webBackendConfig.supabase;

  const channel = supabase
    .channel(`realtime:session-channel:${session.id}`)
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
    )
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
