import { useCallback, useEffect, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import { open as openShell } from '@tauri-apps/plugin-shell';
import { SidebarRail } from './components/SidebarRail';
import { SyncWorkspace } from './components/SyncWorkspace';
import { AccountModal } from './components/AccountModal';
import {
  clearPhotoObjectUrlCache,
  revokePhotoObjectUrl,
} from './lib/mediaDecoder';
import {
  STORAGE_BUCKET,
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
  getOrCreateDesktopDeviceId,
  supabase,
} from './lib/supabase';
import {
  encodeSdxNative,
  getFtpStatus,
  getRustEngineInfo,
  getSyncFolders,
  isTauriRuntime,
  markUploadDone,
  parseJoinCodeNative,
  prepareUploadFile,
  revealInFolder,
  saveInboundPhoto,
  scanOutboxNow,
  setFtpAutoPush,
  setSyncRootFolder,
  startFtpServer,
  startOutboxWatcher,
  stopFtpServer,
  stopOutboxWatcher,
} from './lib/tauriBridge';
import {
  isLikelyPhoneInput,
  isOAuthProviderEnabled,
  mapAuthErrorMessage,
  normalizePhoneVN,
  parseOAuthCallbackUrl,
  sanitizeUsername,
} from './lib/authHelpers';
import {
  isDesktopCollaboratorSession,
  parseDesktopJoinCode,
} from './lib/studioCore';
import type { User } from '@supabase/supabase-js';
import type {
  AuthUserProfile,
  FtpStatus,
  OAuthProviderId,
  PhotoRecord,
  SessionRecord,
  SyncActivityItem,
  SyncFoldersStatus,
  UserEntitlements,
} from './types/shotdrop';

const DESKTOP_OAUTH_REDIRECT_URI = 'vn.shotdrop.desktop://auth-callback';
const THEME_STORAGE_KEY = 'shotdrop_desktop_theme';

function readInitialTheme(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage lookup errors
  }
  return 'light';
}

function buildFallbackProfile(u: User): AuthUserProfile {
  const meta = (u.user_metadata || {}) as Record<string, unknown>;
  const appMeta = (u.app_metadata || {}) as Record<string, unknown>;
  const email = u.email ?? '';
  const phone = u.phone ?? (meta.phone as string | undefined) ?? null;
  const username = (meta.username as string | undefined) ?? null;
  const displayName =
    (meta.full_name as string | undefined) ||
    (meta.name as string | undefined) ||
    username ||
    email.split('@')[0] ||
    phone ||
    'Nhiếp ảnh gia';
  return {
    id: u.id,
    email,
    displayName,
    username,
    phone,
    studioName: (meta.studio_name as string | undefined) ?? null,
    phoneOrZalo: (meta.phone_or_zalo as string | undefined) ?? phone,
    avatarUrl:
      (meta.avatar_url as string | undefined) ||
      (meta.picture as string | undefined) ||
      null,
    authMethod: (appMeta.provider as string | undefined) ?? 'email',
  };
}

const FREE_DEFAULTS: UserEntitlements = {
  plan: 'free',
  status: 'active',
  maxActiveSessions: 1,
  maxPhotosPerSession: 80,
  allowDesktopSync: false,
  allowWatermarkOff: false,
  expiresAt: null,
};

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

const DESKTOP_DEVICE_ID = getOrCreateDesktopDeviceId();

export default function App() {
  const deviceIdRef = useRef<string>(DESKTOP_DEVICE_ID);
  const hydratedUserIdRef = useRef<string | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(readInitialTheme);
  const [rustNativeActive, setRustNativeActive] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage persistence failure
    }
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const [userId, setUserId] = useState<string | null>(null);
  const userIdRef = useRef<string | null>(null);
  userIdRef.current = userId;
  const [userProfile, setUserProfile] = useState<AuthUserProfile | null>(null);
  const [entitlements, setEntitlements] =
    useState<UserEntitlements>(FREE_DEFAULTS);
  const [authLoading, setAuthLoading] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<string | null>(null);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const signingOutRef = useRef(false);

  const requireDesktopAuth = useCallback(
    (
      message = 'Vui lòng đăng nhập tài khoản để thực hiện chức năng này.'
    ): boolean => {
      if (userIdRef.current) return true;
      setAuthError(message);
      setIsAccountOpen(true);
      return false;
    },
    []
  );

  useEffect(() => {
    if (!authStatus) return;
    const t = window.setTimeout(() => setAuthStatus(null), 2200);
    return () => window.clearTimeout(t);
  }, [authStatus]);

  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [activeSession, setActiveSession] = useState<SessionRecord | null>(
    null
  );
  const activeSessionRef = useRef<SessionRecord | null>(null);
  activeSessionRef.current = activeSession;
  const [teamMemberCount, setTeamMemberCount] = useState<number>(1);

  const [creatingSession, setCreatingSession] = useState(false);
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  const [folders, setFolders] = useState<SyncFoldersStatus>({
    rootDir: null,
    inboxDir: null,
    outboxDir: null,
    watching: false,
  });
  const [ftpStatus, setFtpStatus] = useState<FtpStatus>({
    running: false,
    port: 2121,
    username: 'shotdrop',
    password: '1234',
    primaryIp: null,
    allIps: [],
    receivedCount: 0,
    autoPushToQr: true,
    error: null,
  });
  const [autoSaveInbox, setAutoSaveInbox] = useState(true);
  const autoSaveInboxRef = useRef(true);
  autoSaveInboxRef.current = autoSaveInbox;

  const [resizeOnUpload, setResizeOnUpload] = useState(true);
  const resizeOnUploadRef = useRef(true);
  resizeOnUploadRef.current = resizeOnUpload;

  const [activities, setActivities] = useState<SyncActivityItem[]>([]);

  const pushActivity = useCallback(
    (item: Omit<SyncActivityItem, 'id' | 'timestamp'>) => {
      setActivities((prev) => [
        {
          ...item,
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          timestamp: Date.now(),
        },
        ...prev.slice(0, 59),
      ]);
    },
    []
  );

  const refreshEntitlements = useCallback(async (knownUserId?: string) => {
    try {
      if (!knownUserId) {
        const { data: sessData } = await supabase.auth.getSession();
        if (!sessData.session?.user) {
          setEntitlements(FREE_DEFAULTS);
          return;
        }
      }
      const { data, error } = await supabase.rpc('get_my_entitlements');
      if (error || !data) {
        setEntitlements(FREE_DEFAULTS);
        return;
      }
      const row = Array.isArray(data) ? data[0] : data;
      if (row && (row.plan === 'free' || row.plan === 'pro')) {
        setEntitlements({
          plan: row.plan,
          status: row.status === 'expired' ? 'expired' : 'active',
          maxActiveSessions: Number(row.max_active_sessions) || 1,
          maxPhotosPerSession:
            row.max_photos_per_session == null
              ? null
              : Number(row.max_photos_per_session),
          allowDesktopSync: Boolean(row.allow_desktop_sync),
          allowWatermarkOff: Boolean(row.allow_watermark_off),
          expiresAt: (row.expires_at as string | null) ?? null,
        });
      } else {
        setEntitlements(FREE_DEFAULTS);
      }
    } catch {
      setEntitlements(FREE_DEFAULTS);
    }
  }, []);

  const refreshTeamCount = useCallback(async (sessionId: string) => {
    try {
      const { data } = await supabase.rpc('get_session_team_count', {
        p_session_id: sessionId,
      });
      setTeamMemberCount(Math.max(1, Number(data) || 1));
    } catch {
      setTeamMemberCount(1);
    }
  }, []);

  const loadOwnedSessions = useCallback(async (uid: string) => {
    try {
      const [ownedRes, memberRes] = await Promise.all([
        supabase
          .from('sessions')
          .select('*')
          .eq('owner_id', uid)
          .eq('is_active', true)
          .is('ended_at', null)
          .order('created_at', { ascending: false })
          .limit(20),
        supabase
          .from('session_members')
          .select('session_id')
          .eq('user_id', uid)
          .limit(20)
          .then((r) => r, () => ({ data: null })),
      ]);

      const ownedList = ((ownedRes.data ?? []) as SessionRecord[]).map((s) => ({
        ...s,
        joined_via_code: false,
      }));
      const ownedIds = new Set(ownedList.map((s) => s.id));
      const extraIds = ((memberRes.data ?? []) as Array<{ session_id?: string }>)
        .map((m) => m.session_id || '')
        .filter((sid) => Boolean(sid) && !ownedIds.has(sid));

      let joinedList: SessionRecord[] = [];
      if (extraIds.length > 0) {
        const { data: extraData } = await supabase
          .from('sessions')
          .select('*')
          .in('id', extraIds)
          .eq('is_active', true)
          .is('ended_at', null)
          .order('created_at', { ascending: false });
        joinedList = ((extraData ?? []) as SessionRecord[]).map((s) => ({
          ...s,
          joined_via_code: s.owner_id !== uid,
        }));
      }

      const merged = [...ownedList, ...joinedList];
      if (merged.length > 0) {
        setSessions(merged);
        setActiveSession((prev) => prev ?? merged[0]);
      }
    } catch {
      // Ignore query fallback
    }
  }, []);

  const hydrateUserProfile = useCallback(async (u: User) => {
    const fallback = buildFallbackProfile(u);
    setUserProfile(fallback);
    try {
      const { data, error } = await supabase.rpc('get_my_profile');
      if (error || !data) return;
      const row = (Array.isArray(data) ? data[0] : data) as Record<
        string,
        unknown
      > | null;
      if (!row) return;
      setUserProfile({
        id: u.id,
        email: String(row.email || fallback.email || ''),
        displayName: String(row.display_name || fallback.displayName),
        username: (row.username as string | null) ?? fallback.username ?? null,
        phone: (row.phone as string | null) ?? fallback.phone ?? null,
        studioName:
          (row.studio_name as string | null) ?? fallback.studioName ?? null,
        phoneOrZalo:
          (row.phone_or_zalo as string | null) ?? fallback.phoneOrZalo ?? null,
        avatarUrl:
          (row.avatar_url as string | null) ?? fallback.avatarUrl ?? null,
        authMethod:
          (row.auth_method as string | null) ?? fallback.authMethod ?? null,
      });
    } catch {
      // Migration 20261118133000 not yet applied
    }
  }, []);

  // Init auth + Tauri folder/FTP/Rust-engine status + OAuth deep-link callback listener
  useEffect(() => {
    let disposed = false;

    const { data: sub } = supabase.auth.onAuthStateChange((_evt, sess) => {
      if (disposed || signingOutRef.current) return;
      const u = sess?.user ?? null;
      setUserId(u?.id ?? null);
      if (u) {
        if (hydratedUserIdRef.current !== u.id) {
          hydratedUserIdRef.current = u.id;
          void Promise.all([
            hydrateUserProfile(u),
            refreshEntitlements(u.id),
            loadOwnedSessions(u.id),
          ]);
        }
      } else {
        hydratedUserIdRef.current = null;
        setUserProfile(null);
        setEntitlements(FREE_DEFAULTS);
      }
    });

    if (isTauriRuntime()) {
      void Promise.all([getSyncFolders(), getFtpStatus(), getRustEngineInfo()])
        .then(([f, ftp, engineInfo]) => {
          if (disposed) return;
          setFolders(f);
          setFtpStatus(ftp);
          setRustNativeActive(Boolean(engineInfo?.nativeActive));
        })
        .catch(() => undefined);
    }

    let unlistenOAuth: (() => void) | null = null;
    if (isTauriRuntime()) {
      void listen<string>('oauth-callback', (evt) => {
        void (async () => {
          const urlStr = evt.payload;
          try {
            const parsed = parseOAuthCallbackUrl(urlStr);
            if (parsed.errorDescription) {
              setAuthError(mapAuthErrorMessage(parsed.errorDescription));
              return;
            }
            setAuthLoading(true);
            if (parsed.code) {
              const { error } = await supabase.auth.exchangeCodeForSession(parsed.code);
              if (error) setAuthError(mapAuthErrorMessage(error));
              else {
                setAuthError(null);
                setAuthStatus('Đăng nhập Google thành công!');
              }
            } else if (parsed.accessToken && parsed.refreshToken) {
              const { error } = await supabase.auth.setSession({
                access_token: parsed.accessToken,
                refresh_token: parsed.refreshToken,
              });
              if (error) setAuthError(mapAuthErrorMessage(error));
              else {
                setAuthError(null);
                setAuthStatus('Đăng nhập Google thành công!');
              }
            }
          } catch (err) {
            setAuthError(mapAuthErrorMessage(err));
          } finally {
            setAuthLoading(false);
          }
        })();
      }).then((fn) => {
        if (disposed) {
          fn();
        } else {
          unlistenOAuth = fn;
        }
      });
    }

    return () => {
      disposed = true;
      sub.subscription.unsubscribe();
      if (unlistenOAuth) unlistenOAuth();
    };
  }, [hydrateUserProfile, loadOwnedSessions, refreshEntitlements]);

  // Realtime listener: immediately reflect Pro activation when SePay webhook completes
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`desktop_sub_${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'subscriptions',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void refreshEntitlements();
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [refreshEntitlements, userId]);

  // Download photo to Inbox/ if it didn't originate from this desktop device
  const handleInboundSave = useCallback(
    async (photo: PhotoRecord) => {
      if (!userIdRef.current || !isTauriRuntime() || !autoSaveInboxRef.current) return;
      if (photo.device_id && photo.device_id === deviceIdRef.current) return;

      const label = photo.client_photo_id || `SHOT_${photo.id.slice(0, 8)}`;
      try {
        const saved = await saveInboundPhoto({
          sessionId: photo.session_id,
          photoId: photo.id,
          imageUrl: photo.image_url,
          filenameHint: label,
        });
        if (saved) {
          pushActivity({
            direction: 'inbound',
            filename: saved.filename,
            status: 'done',
            detail: saved.wasDecodedSdx
              ? 'Đã tải & giải mã vào Inbox/'
              : 'Đã lưu vào Inbox/',
          });
        }
      } catch (err) {
        pushActivity({
          direction: 'inbound',
          filename: label,
          status: 'error',
          detail: err instanceof Error ? err.message : 'Lỗi tải vào Inbox',
        });
      }
    },
    [pushActivity]
  );

  const activeSessionId = activeSession?.id ?? null;

  // Load & subscribe Realtime photos + Team membership + remote Host session lifecycle
  useEffect(() => {
    if (!activeSessionId) {
      setPhotos([]);
      setTeamMemberCount(1);
      return;
    }
    const sessId = activeSessionId;
    let alive = true;

    void refreshTeamCount(sessId);

    void supabase
      .from('photos')
      .select('*')
      .eq('session_id', sessId)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (!alive || !data) return;
        const rows = data as PhotoRecord[];
        setPhotos(rows);
        for (const r of rows.slice(0, 20)) {
          void handleInboundSave(r);
        }
      });

    const channel = supabase
      .channel(`desktop_photos_${sessId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'photos',
          filter: `session_id=eq.${sessId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const row = payload.new as PhotoRecord;
            setPhotos((prev) =>
              prev.some((p) => p.id === row.id) ? prev : [row, ...prev]
            );
            void handleInboundSave(row);
          } else if (payload.eventType === 'UPDATE') {
            const row = payload.new as PhotoRecord;
            setPhotos((prev) => prev.map((p) => (p.id === row.id ? row : p)));
          } else if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { id?: string };
            if (oldRow?.id) {
              setPhotos((prev) => prev.filter((p) => p.id !== oldRow.id));
            }
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'session_members',
          filter: `session_id=eq.${sessId}`,
        },
        () => {
          if (alive) void refreshTeamCount(sessId);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'sessions',
          filter: `id=eq.${sessId}`,
        },
        (payload) => {
          if (!alive) return;
          const nextRow = payload.new as Partial<SessionRecord> | undefined;
          const endedRemotely =
            payload.eventType === 'DELETE' ||
            (payload.eventType === 'UPDATE' &&
              (nextRow?.is_active === false || Boolean(nextRow?.ended_at)));
          if (endedRemotely) {
            setSessions((prev) => {
              const remaining = prev.filter((s) => s.id !== sessId);
              if (activeSessionRef.current?.id === sessId) {
                clearPhotoObjectUrlCache();
                setActiveSession(remaining[0] ?? null);
              }
              return remaining;
            });
            pushActivity({
              direction: 'inbound',
              filename: activeSessionRef.current?.event_name || 'Phiên chụp',
              status: 'done',
              detail: 'Phiên chụp đã được kết thúc từ thiết bị Host.',
            });
          } else if (payload.eventType === 'UPDATE' && nextRow) {
            setSessions((prev) =>
              prev.map((s) => (s.id === sessId ? { ...s, ...nextRow } : s))
            );
            setActiveSession((prev) =>
              prev && prev.id === sessId ? { ...prev, ...nextRow } : prev
            );
          }
        }
      )
      .subscribe();

    return () => {
      alive = false;
      void supabase.removeChannel(channel);
    };
  }, [activeSessionId, handleInboundSave, pushActivity, refreshTeamCount]);

  const failedOutboxPathsRef = useRef<Set<string>>(new Set());

  // Upload a single file path from Tauri Outbox/ (with Dual-Stream Thumbnail + Offline Retry tracking)
  const uploadLocalPathToActiveSession = useCallback(
    async (filePath: string) => {
      const sess = activeSessionRef.current;
      if (!userIdRef.current || !sess || !isTauriRuntime()) return;

      try {
        const candidate = await prepareUploadFile({
          sessionId: sess.id,
          filePath,
          maxEdgePx: resizeOnUploadRef.current ? 2560 : null,
          encodeSdx: true,
          skipIfProcessed: true,
        });
        if (!candidate) {
          failedOutboxPathsRef.current.delete(filePath);
          return;
        }

        const ts = Date.now();
        const cleanName = candidate.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
        const baseName = cleanName.replace(/\.[^.]+$/, '') || 'photo';
        const storagePath = `${sess.id}/${ts}_${cleanName}`;
        const rawBin = Uint8Array.from(
          atob(candidate.encodedBase64),
          (c) => c.charCodeAt(0)
        );

        let thumbStoragePath: string | null = null;
        let thumbUrl: string | null = null;

        const uploadTasks: Array<Promise<void>> = [
          (async () => {
            const { error: upErr } = await supabase.storage
              .from(STORAGE_BUCKET)
              .upload(storagePath, rawBin, {
                contentType: candidate.contentType,
                upsert: false,
              });
            if (upErr) throw upErr;
          })(),
        ];

        if (candidate.thumbBase64) {
          const candidateThumbPath = `${sess.id}/thumbs/${ts}_${baseName}_thumb.jpg`;
          const thumbBin = Uint8Array.from(
            atob(candidate.thumbBase64),
            (c) => c.charCodeAt(0)
          );
          uploadTasks.push(
            (async () => {
              const { error: thumbErr } = await supabase.storage
                .from(STORAGE_BUCKET)
                .upload(candidateThumbPath, thumbBin, {
                  contentType: 'image/jpeg',
                  upsert: false,
                });
              if (!thumbErr) {
                thumbStoragePath = candidateThumbPath;
                const { data: thumbPub } = supabase.storage
                  .from(STORAGE_BUCKET)
                  .getPublicUrl(candidateThumbPath);
                thumbUrl = thumbPub.publicUrl;
              }
            })()
          );
        }

        await Promise.all(uploadTasks);

        const { data: pubData } = supabase.storage
          .from(STORAGE_BUCKET)
          .getPublicUrl(storagePath);

        const clientPhotoId = `desk_${candidate.sha256.slice(0, 12)}`;
        const insertPayload: Record<string, unknown> = {
          session_id: sess.id,
          image_url: pubData.publicUrl,
          client_photo_id: clientPhotoId,
          storage_path: storagePath,
          source: 'desktop',
          device_id: deviceIdRef.current,
          uploaded_by: userIdRef.current,
          status: 'approved',
        };
        if (thumbUrl) {
          insertPayload.thumb_url = thumbUrl;
        }
        if (thumbStoragePath) {
          insertPayload.thumb_storage_path = thumbStoragePath;
        }

        let { error: dbErr } = await supabase
          .from('photos')
          .insert(insertPayload);
        if (
          dbErr &&
          (dbErr.code === '42703' ||
            dbErr.code === 'PGRST204' ||
            /column/i.test(dbErr.message))
        ) {
          const retry = await supabase.from('photos').insert({
            session_id: sess.id,
            image_url: pubData.publicUrl,
            client_photo_id: clientPhotoId,
            storage_path: storagePath,
          });
          dbErr = retry.error;
        }
        if (dbErr) throw dbErr;

        failedOutboxPathsRef.current.delete(filePath);

        await markUploadDone({
          sessionId: sess.id,
          sha256: candidate.sha256,
          filename: candidate.filename,
          filePath: candidate.path,
        });

        pushActivity({
          direction: 'outbound',
          filename: candidate.filename,
          status: 'done',
          detail: candidate.wasResized
            ? 'Đã nén 2560px + thumbnail & đẩy lên QR'
            : 'Đã đẩy từ Outbox + thumbnail lên QR',
        });
      } catch (err) {
        failedOutboxPathsRef.current.add(filePath);
        pushActivity({
          direction: 'outbound',
          filename: filePath.split(/[/\\]/).pop() || filePath,
          status: 'error',
          detail: `${err instanceof Error ? err.message : 'Lỗi upload Outbox'} (tự đẩy lại khi có mạng)`,
        });
      }
    },
    [pushActivity]
  );

  // Auto-retry any failed Outbox uploads when network reconnects or every 20s
  useEffect(() => {
    if (!isTauriRuntime()) return;
    const flushFailedOutbox = () => {
      if (!activeSessionRef.current || failedOutboxPathsRef.current.size === 0) return;
      const pending = Array.from(failedOutboxPathsRef.current);
      void (async () => {
        for (const p of pending) {
          await uploadLocalPathToActiveSession(p);
        }
      })();
    };
    window.addEventListener('online', flushFailedOutbox);
    const timer = window.setInterval(flushFailedOutbox, 20000);
    return () => {
      window.removeEventListener('online', flushFailedOutbox);
      window.clearInterval(timer);
    };
  }, [uploadLocalPathToActiveSession]);

  // Listen to Tauri file watcher & built-in FTP events
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    const unsubs: Array<() => void> = [];

    void listen<string>('shotdrop-outbox-file', (evt) => {
      if (evt.payload) {
        void uploadLocalPathToActiveSession(evt.payload);
      }
    }).then((u) => {
      if (disposed) u();
      else unsubs.push(u);
    });

    void listen<{
      filename: string;
      autoPushed: boolean;
    }>('shotdrop-ftp-photo', (evt) => {
      setFtpStatus((prev) => ({
        ...prev,
        receivedCount: prev.receivedCount + 1,
      }));
      pushActivity({
        direction: 'ftp',
        filename: evt.payload.filename,
        status: 'done',
        detail: evt.payload.autoPushed
          ? 'Đã nhận qua Wi-Fi FTP & chuyển sang Outbox'
          : 'Đã lưu ảnh từ máy ảnh vào Inbox/',
      });
    }).then((u) => {
      if (disposed) u();
      else unsubs.push(u);
    });

    return () => {
      disposed = true;
      unsubs.forEach((u) => u());
    };
  }, [pushActivity, uploadLocalPathToActiveSession]);

  const handleCreateSession = async (title?: string) => {
    if (
      !requireDesktopAuth(
        'Vui lòng đăng nhập tài khoản để tạo phiên chụp mới.'
      )
    ) {
      return;
    }
    const ownedCount = sessions.filter(
      (s) =>
        !isDesktopCollaboratorSession(
          s.owner_id || '',
          userId || '',
          Boolean(s.joined_via_code)
        )
    ).length;
    if (
      entitlements.plan === 'pro' &&
      ownedCount >= entitlements.maxActiveSessions
    ) {
      setAuthError(
        `Gói PRO hỗ trợ tối đa ${entitlements.maxActiveSessions} phiên hoạt động cùng lúc.`
      );
      setIsAccountOpen(true);
      return;
    }
    setCreatingSession(true);
    try {
      const hash = generateQrHash();
      const eventName = title || `Phiên Desktop #${hash}`;
      const pairingCode = generatePairingCode();
      const payload: Record<string, unknown> = {
        event_name: eventName,
        qr_code_hash: hash,
      };
      if (userId) payload.owner_id = userId;
      payload.pairing_code = pairingCode;

      let { data, error } = await supabase
        .from('sessions')
        .insert(payload)
        .select('*')
        .single();

      if (
        error &&
        (error.code === '42703' ||
          error.code === 'PGRST204' ||
          /column/i.test(error.message))
      ) {
        const retry = await supabase
          .from('sessions')
          .insert({ event_name: eventName, qr_code_hash: hash })
          .select('*')
          .single();
        data = retry.data;
        error = retry.error;
      }
      if (error || !data) throw error || new Error('Không tạo được phiên');
      const rec: SessionRecord = {
        ...(data as SessionRecord),
        joined_via_code: false,
      };
      setSessions((prev) => [rec, ...prev]);
      setActiveSession(rec);
    } catch (err) {
      pushActivity({
        direction: 'outbound',
        filename: 'Tạo phiên',
        status: 'error',
        detail: err instanceof Error ? err.message : 'Lỗi tạo phiên mới',
      });
    } finally {
      setCreatingSession(false);
    }
  };

  const handlePairByCode = async (rawCode: string) => {
    if (
      !requireDesktopAuth(
        'Vui lòng đăng nhập tài khoản để ghép hoặc vào phiên Team.'
      )
    ) {
      return;
    }
    if (!rawCode.trim()) return;
    try {
      const parsed = isTauriRuntime()
        ? await parseJoinCodeNative(rawCode)
        : parseDesktopJoinCode(rawCode);
      const candidate = parsed.candidate;
      if (!candidate) return;

      let matched: SessionRecord | null = null;

      // 1. Primary path: join_session_by_code (supports Team code, #hash, /s/... without stealing owner_id)
      const { data: teamRpcData } = await supabase.rpc('join_session_by_code', {
        p_code: rawCode,
      });
      if (Array.isArray(teamRpcData) && teamRpcData[0]) {
        matched = teamRpcData[0] as SessionRecord;
      } else {
        // 2. Fallback: claim_pairing_session or direct qr_code_hash lookup
        const { data: rpcData } = await supabase.rpc('claim_pairing_session', {
          p_pairing_code: candidate,
        });
        if (Array.isArray(rpcData) && rpcData[0]) {
          matched = rpcData[0] as SessionRecord;
        } else {
          const { data: hashMatch } = await supabase
            .from('sessions')
            .select('*')
            .eq('qr_code_hash', candidate.toLowerCase())
            .eq('is_active', true)
            .is('ended_at', null)
            .maybeSingle();
          if (hashMatch) matched = hashMatch as SessionRecord;
        }
      }

      if (!matched) {
        pushActivity({
          direction: 'inbound',
          filename: parsed.displayLabel || rawCode,
          status: 'error',
          detail: 'Không tìm thấy phiên đang mở với mã Team hoặc QR hash này.',
        });
        return;
      }

      const isCollab = Boolean(
        matched.owner_id && userIdRef.current && matched.owner_id !== userIdRef.current
      );
      const enriched: SessionRecord = {
        ...matched,
        joined_via_code: isCollab,
      };

      setSessions((prev) => {
        const idx = prev.findIndex((s) => s.id === enriched.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], ...enriched };
          return copy;
        }
        return [enriched, ...prev];
      });
      setActiveSession(enriched);
      void refreshTeamCount(enriched.id);
      pushActivity({
        direction: 'inbound',
        filename: enriched.event_name,
        status: 'done',
        detail: isCollab
          ? `Đã vào phiên Team #${enriched.qr_code_hash} — tải ảnh chung với Host`
          : `Đã ghép với phiên #${enriched.qr_code_hash}`,
      });
    } catch (err) {
      pushActivity({
        direction: 'inbound',
        filename: rawCode,
        status: 'error',
        detail: err instanceof Error ? err.message : 'Lỗi ghép phiên Team',
      });
    }
  };

  const sessionsListRef = useRef<SessionRecord[]>([]);
  sessionsListRef.current = sessions;

  const handleLeaveSession = useCallback(
    async (sess: SessionRecord) => {
      if (
        !requireDesktopAuth(
          'Vui lòng đăng nhập tài khoản để rời phiên Team.'
        )
      ) {
        return;
      }
      try {
        await supabase
          .rpc('leave_joined_session', { p_session_id: sess.id })
          .then(
            () => undefined,
            () => undefined
          );
        const remaining = sessionsListRef.current.filter((s) => s.id !== sess.id);
        setSessions(remaining);
        if (activeSessionRef.current?.id === sess.id) {
          clearPhotoObjectUrlCache();
          setActiveSession(remaining[0] ?? null);
        }
        pushActivity({
          direction: 'outbound',
          filename: sess.event_name,
          status: 'done',
          detail: `Đã rời phiên Team #${sess.qr_code_hash} (giữ nguyên ảnh trên QR)`,
        });
      } catch (err) {
        pushActivity({
          direction: 'outbound',
          filename: sess.event_name,
          status: 'error',
          detail: err instanceof Error ? err.message : 'Không rời được phiên Team',
        });
      }
    },
    [pushActivity, requireDesktopAuth]
  );

  const handleEndSession = useCallback(
    async (sess: SessionRecord) => {
      if (
        !requireDesktopAuth(
          'Vui lòng đăng nhập tài khoản để kết thúc phiên chụp.'
        )
      ) {
        return;
      }
      if (
        isDesktopCollaboratorSession(
          sess.owner_id || '',
          userIdRef.current || '',
          Boolean(sess.joined_via_code)
        )
      ) {
        await handleLeaveSession(sess);
        return;
      }
      try {
        const [{ data: files }, { data: thumbFiles }] = await Promise.all([
          supabase.storage.from(STORAGE_BUCKET).list(sess.id, { limit: 1000 }),
          supabase.storage
            .from(STORAGE_BUCKET)
            .list(`${sess.id}/thumbs`, { limit: 1000 }),
        ]);
        const paths = [
          ...(files ?? [])
            .filter((f) => Boolean(f.name) && Boolean(f.id))
            .map((f) => `${sess.id}/${f.name}`),
          ...(thumbFiles ?? [])
            .filter((f) => Boolean(f.name) && Boolean(f.id))
            .map((f) => `${sess.id}/thumbs/${f.name}`),
        ];

        await Promise.all([
          paths.length > 0
            ? supabase.storage.from(STORAGE_BUCKET).remove(paths)
            : Promise.resolve(),
          supabase.from('photos').delete().eq('session_id', sess.id),
        ]);
        const { error: sessErr } = await supabase
          .from('sessions')
          .delete()
          .eq('id', sess.id);
        if (sessErr) throw sessErr;

        const remaining = sessionsListRef.current.filter((s) => s.id !== sess.id);
        setSessions(remaining);
        if (activeSessionRef.current?.id === sess.id) {
          clearPhotoObjectUrlCache();
          setActiveSession(remaining[0] ?? null);
        }
      } catch (err) {
        pushActivity({
          direction: 'outbound',
          filename: sess.event_name,
          status: 'error',
          detail: err instanceof Error ? err.message : 'Không kết thúc được phiên',
        });
      }
    },
    [handleLeaveSession, pushActivity, requireDesktopAuth]
  );

  const handleUpdateSessionAutoEnd = async (
    sessionId: string,
    autoEndAt: string | null
  ): Promise<boolean> => {
    if (
      !requireDesktopAuth(
        'Vui lòng đăng nhập tài khoản để hẹn giờ kết thúc phiên.'
      )
    ) {
      return false;
    }
    try {
      const { error } = await supabase
        .from('sessions')
        .update({ auto_end_at: autoEndAt })
        .eq('id', sessionId);
      if (error) throw error;

      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId ? { ...s, auto_end_at: autoEndAt } : s
        )
      );
      setActiveSession((prev) =>
        prev && prev.id === sessionId
          ? { ...prev, auto_end_at: autoEndAt }
          : prev
      );
      pushActivity({
        direction: 'outbound',
        filename: 'Hẹn giờ phiên',
        status: 'done',
        detail: autoEndAt
          ? `Tự kết thúc lúc ${new Date(autoEndAt).toLocaleString('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
              day: '2-digit',
              month: '2-digit',
            })}`
          : 'Đã tắt hẹn giờ — kết thúc thủ công',
      });
      return true;
    } catch (err) {
      pushActivity({
        direction: 'outbound',
        filename: 'Hẹn giờ phiên',
        status: 'error',
        detail:
          err instanceof Error ? err.message : 'Không lưu được lịch kết thúc',
      });
      return false;
    }
  };

  // Auto-end any owned desktop session whose Pro custom auto_end_at time has arrived
  const autoEndingIdsRef = useRef<Set<string>>(new Set());
  const hasScheduledAutoEnd = sessions.some((s) => Boolean(s.auto_end_at));

  useEffect(() => {
    if (!hasScheduledAutoEnd) return;
    const checkExpired = () => {
      const nowMs = Date.now();
      for (const s of sessionsListRef.current) {
        if (!s.auto_end_at || autoEndingIdsRef.current.has(s.id)) continue;
        if (
          isDesktopCollaboratorSession(
            s.owner_id || '',
            userIdRef.current || '',
            Boolean(s.joined_via_code)
          )
        ) {
          continue;
        }
        const endMs = new Date(s.auto_end_at).getTime();
        if (Number.isFinite(endMs) && nowMs >= endMs) {
          autoEndingIdsRef.current.add(s.id);
          void handleEndSession(s).finally(() => {
            autoEndingIdsRef.current.delete(s.id);
          });
          break;
        }
      }
    };
    checkExpired();
    const timer = window.setInterval(checkExpired, 15000);
    return () => window.clearInterval(timer);
  }, [handleEndSession, hasScheduledAutoEnd]);

  const handleUploadBrowserFiles = async (files: FileList | File[]) => {
    if (
      !requireDesktopAuth(
        'Vui lòng đăng nhập tài khoản để chọn và tải ảnh lên phiên chụp.'
      )
    ) {
      return;
    }
    const sess = activeSessionRef.current;
    if (!sess) return;
    const arr = Array.from(files);
    if (arr.length === 0) return;
    setIsUploading(true);
    try {
      const concurrency = Math.min(3, arr.length);
      let cursor = 0;

      const worker = async () => {
        while (cursor < arr.length) {
          const idx = cursor++;
          const file = arr[idx];
          try {
            const raw = new Uint8Array(await file.arrayBuffer());
            const encoded = await encodeSdxNative(
              raw,
              file.type || 'image/jpeg'
            );
            const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
            const storagePath = `${sess.id}/${Date.now()}_${idx}_${cleanName}`;
            const { error: upErr } = await supabase.storage
              .from(STORAGE_BUCKET)
              .upload(storagePath, encoded, {
                contentType: 'image/jpeg',
                upsert: false,
              });
            if (upErr) throw upErr;

            const { data: pubData } = supabase.storage
              .from(STORAGE_BUCKET)
              .getPublicUrl(storagePath);

            const clientPhotoId = `desk_drop_${Date.now()}_${Math.random()
              .toString(36)
              .slice(2, 6)}`;
            const { error: dbErr } = await supabase.from('photos').insert({
              session_id: sess.id,
              image_url: pubData.publicUrl,
              client_photo_id: clientPhotoId,
              storage_path: storagePath,
              source: 'desktop',
              device_id: deviceIdRef.current,
              uploaded_by: userIdRef.current,
              status: 'approved',
            });
            if (dbErr) {
              const retry = await supabase.from('photos').insert({
                session_id: sess.id,
                image_url: pubData.publicUrl,
                client_photo_id: clientPhotoId,
                storage_path: storagePath,
              });
              if (retry.error) throw retry.error;
            }
            pushActivity({
              direction: 'outbound',
              filename: file.name,
              status: 'done',
              detail: rustNativeActive
                ? 'Đã mã hoá SDX (Rust Core) & đẩy lên QR'
                : 'Đã đẩy trực tiếp lên QR',
            });
          } catch (err) {
            pushActivity({
              direction: 'outbound',
              filename: file.name,
              status: 'error',
              detail: err instanceof Error ? err.message : 'Lỗi đẩy ảnh',
            });
          }
        }
      };

      await Promise.all(Array.from({ length: concurrency }, () => worker()));
    } finally {
      setIsUploading(false);
    }
  };

  const handleSignInIdentifier = async (
    identifier: string,
    password: string
  ): Promise<boolean> => {
    const cleaned = identifier.trim();
    if (!cleaned || password.length < 6) {
      setAuthError('Vui lòng nhập Email / @username / SĐT và mật khẩu >= 6 ký tự.');
      return false;
    }
    setAuthLoading(true);
    setAuthError(null);
    setAuthStatus(null);
    try {
      let targetEmail: string | null =
        cleaned.includes('@') && !cleaned.startsWith('@')
          ? cleaned.toLowerCase()
          : null;
      let targetPhone: string | null = isLikelyPhoneInput(cleaned)
        ? normalizePhoneVN(cleaned)
        : null;

      if (!targetEmail) {
        try {
          const { data } = await supabase.rpc('resolve_login_identifier', {
            p_identifier: cleaned,
          });
          const row = (Array.isArray(data) ? data[0] : data) as {
            resolved_email?: string | null;
            resolved_phone?: string | null;
          } | null;
          if (row?.resolved_email) targetEmail = row.resolved_email;
          if (!targetPhone && row?.resolved_phone) targetPhone = row.resolved_phone;
        } catch {
          // Ignore if RPC not yet deployed
        }
      }

      if (!targetEmail && !targetPhone) {
        setAuthError('Không tìm thấy tài khoản khớp với tên tài khoản này.');
        return false;
      }

      const res = targetEmail
        ? await supabase.auth.signInWithPassword({ email: targetEmail, password })
        : await supabase.auth.signInWithPassword({ phone: targetPhone!, password });

      if (res.error) {
        setAuthError(mapAuthErrorMessage(res.error));
        return false;
      }
      setAuthStatus('Đăng nhập thành công!');
      return true;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignUpAccount = async (payload: {
    email: string;
    password: string;
    displayName?: string;
    username?: string;
    studioName?: string;
  }): Promise<boolean> => {
    const cleanedEmail = payload.email.trim().toLowerCase();
    const cleanedUsername = payload.username
      ? sanitizeUsername(payload.username)
      : '';
    if (!cleanedEmail.includes('@') || payload.password.length < 6) {
      setAuthError('Vui lòng nhập email hợp lệ và mật khẩu >= 6 ký tự.');
      return false;
    }
    setAuthLoading(true);
    setAuthError(null);
    setAuthStatus(null);
    try {
      const res = await supabase.auth.signUp({
        email: cleanedEmail,
        password: payload.password,
        options: {
          data: {
            full_name:
              payload.displayName?.trim() ||
              cleanedUsername ||
              cleanedEmail.split('@')[0],
            username: cleanedUsername || undefined,
            studio_name: payload.studioName?.trim() || undefined,
          },
        },
      });
      if (res.error) {
        setAuthError(mapAuthErrorMessage(res.error));
        return false;
      }
      setAuthStatus(
        res.data.session
          ? 'Đã tạo tài khoản thành công!'
          : 'Đã tạo tài khoản! Kiểm tra email để xác nhận hoặc dùng OTP Email.'
      );
      return true;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendPhoneOtp = async (
    rawPhone: string
  ): Promise<{ ok: boolean; normalized: string }> => {
    const normalized = normalizePhoneVN(rawPhone);
    if (!normalized || normalized.length < 10) {
      setAuthError('Số điện thoại không hợp lệ (vd: 0912345678).');
      return { ok: false, normalized };
    }
    setAuthLoading(true);
    setAuthError(null);
    setAuthStatus(null);
    try {
      const { error } = await supabase.auth.signInWithOtp({ phone: normalized });
      if (error) {
        setAuthError(mapAuthErrorMessage(error));
        return { ok: false, normalized };
      }
      setAuthStatus(`Đã gửi mã OTP SMS tới ${normalized}`);
      return { ok: true, normalized };
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyPhoneOtp = async (
    rawPhone: string,
    token: string
  ): Promise<boolean> => {
    const normalized = normalizePhoneVN(rawPhone);
    if (!normalized || token.trim().length < 6) {
      setAuthError('Nhập đủ 6 chữ số OTP.');
      return false;
    }
    setAuthLoading(true);
    setAuthError(null);
    try {
      const { error } = await supabase.auth.verifyOtp({
        phone: normalized,
        token: token.trim(),
        type: 'sms',
      });
      if (error) {
        setAuthError(mapAuthErrorMessage(error));
        return false;
      }
      setAuthStatus(`Đã xác thực SĐT ${normalized}!`);
      return true;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendEmailOtp = async (rawEmail: string): Promise<boolean> => {
    const email = rawEmail.trim().toLowerCase();
    if (!email.includes('@')) {
      setAuthError('Nhập địa chỉ email hợp lệ.');
      return false;
    }
    setAuthLoading(true);
    setAuthError(null);
    setAuthStatus(null);
    try {
      const { error } = await supabase.auth.signInWithOtp({ email });
      if (error) {
        setAuthError(mapAuthErrorMessage(error));
        return false;
      }
      setAuthStatus(`Đã gửi mã OTP tới ${email}`);
      return true;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyEmailOtp = async (
    rawEmail: string,
    token: string
  ): Promise<boolean> => {
    const email = rawEmail.trim().toLowerCase();
    if (!email.includes('@') || token.trim().length < 6) {
      setAuthError('Nhập đủ 6 chữ số OTP từ hộp thư.');
      return false;
    }
    setAuthLoading(true);
    setAuthError(null);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email,
        token: token.trim(),
        type: 'email',
      });
      if (error) {
        setAuthError(mapAuthErrorMessage(error));
        return false;
      }
      setAuthStatus(`Đã đăng nhập: ${email}`);
      return true;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResetPassword = async (identifier: string): Promise<boolean> => {
    let targetEmail = identifier.trim().toLowerCase();
    if (!targetEmail) {
      setAuthError('Nhập email hoặc @username cần khôi phục.');
      return false;
    }
    setAuthLoading(true);
    setAuthError(null);
    setAuthStatus(null);
    try {
      if (!targetEmail.includes('@') || targetEmail.startsWith('@')) {
        try {
          const { data } = await supabase.rpc('resolve_login_identifier', {
            p_identifier: targetEmail,
          });
          const row = (Array.isArray(data) ? data[0] : data) as {
            resolved_email?: string | null;
          } | null;
          if (row?.resolved_email) targetEmail = row.resolved_email;
        } catch {
          // Ignore lookup error
        }
      }
      if (!targetEmail.includes('@')) {
        setAuthError('Không tìm thấy email liên kết với tài khoản này.');
        return false;
      }
      const { error } = await supabase.auth.resetPasswordForEmail(targetEmail);
      if (error) {
        setAuthError(mapAuthErrorMessage(error));
        return false;
      }
      setAuthStatus(`Đã gửi link đặt lại mật khẩu tới ${targetEmail}`);
      return true;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignInOAuth = async (
    provider: OAuthProviderId
  ): Promise<boolean> => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthStatus(null);
    try {
      const check = await isOAuthProviderEnabled(
        SUPABASE_URL,
        SUPABASE_ANON_KEY,
        provider
      );
      if (check.checked && !check.enabled) {
        setAuthError(
          'Google chưa được bật trên Supabase Project (Auth > Providers > Google). Hãy bật Google Client ID & Secret hoặc dùng Email / @username bên dưới.'
        );
        return false;
      }

      const redirectTo = isTauriRuntime()
        ? DESKTOP_OAUTH_REDIRECT_URI
        : `${window.location.origin}/auth/callback`;

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo,
          skipBrowserRedirect: isTauriRuntime(),
        },
      });
      if (error || !data?.url) {
        setAuthError(
          mapAuthErrorMessage(error || 'Không mở được trang đăng nhập Google.')
        );
        return false;
      }
      if (isTauriRuntime()) {
        await openShell(data.url);
        setAuthStatus('Đang mở trình duyệt để xác thực Google...');
      }
      return true;
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err));
      return false;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleUpdateProfile = async (payload: {
    displayName?: string;
    username?: string;
    studioName?: string;
    phoneOrZalo?: string;
  }): Promise<boolean> => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthStatus(null);
    try {
      const { data, error } = await supabase.rpc('update_my_profile', {
        p_display_name: payload.displayName?.trim() || null,
        p_username: payload.username ? sanitizeUsername(payload.username) : null,
        p_studio_name: payload.studioName?.trim() ?? null,
        p_phone_or_zalo: payload.phoneOrZalo?.trim() ?? null,
      });
      if (error) {
        setAuthError(mapAuthErrorMessage(error));
        return false;
      }
      const row = (Array.isArray(data) ? data[0] : data) as Record<
        string,
        unknown
      > | null;
      if (row) {
        setUserProfile((prev) =>
          prev
            ? {
                ...prev,
                displayName: String(row.display_name || prev.displayName),
                username: (row.username as string | null) ?? prev.username,
                studioName:
                  (row.studio_name as string | null) ?? prev.studioName,
                phoneOrZalo:
                  (row.phone_or_zalo as string | null) ?? prev.phoneOrZalo,
                phone: (row.phone as string | null) ?? prev.phone,
              }
            : prev
        );
      }
      setAuthStatus('Đã lưu hồ sơ Studio!');
      return true;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    setSigningOut(true);
    try {
      const minDelay = new Promise<void>((resolve) =>
        window.setTimeout(resolve, 260)
      );
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
      await minDelay;

      hydratedUserIdRef.current = null;
      clearPhotoObjectUrlCache();
      setUserId(null);
      setUserProfile(null);
      setEntitlements(FREE_DEFAULTS);
      setSessions([]);
      setActiveSession(null);
      setTeamMemberCount(1);
      setAuthError(null);
      setAuthStatus(null);

      await new Promise<void>((resolve) =>
        window.requestAnimationFrame(() => resolve())
      );
    } finally {
      setSigningOut(false);
      signingOutRef.current = false;
    }
  };

  const activeIsCollaborator = activeSession
    ? isDesktopCollaboratorSession(
        activeSession.owner_id || '',
        userId || '',
        Boolean(activeSession.joined_via_code)
      )
    : false;

  return (
    <div className="w-screen h-screen flex overflow-hidden bg-[var(--canvas)] text-[var(--ink)]">
      <SidebarRail
        currentUserId={userId}
        userDisplayName={
          userProfile
            ? userProfile.username
              ? `@${userProfile.username}`
              : userProfile.displayName
            : null
        }
        userAvatarUrl={userProfile?.avatarUrl ?? null}
        entitlements={entitlements}
        sessions={sessions}
        activeSession={activeSession}
        teamMemberCount={teamMemberCount}
        creatingSession={creatingSession}
        isAccountOpen={isAccountOpen}
        isDarkTheme={theme === 'dark'}
        onToggleTheme={handleToggleTheme}
        onSelectSession={(s) => {
          setIsAccountOpen(false);
          setActiveSession(s);
        }}
        onCreateSession={handleCreateSession}
        onPairByCode={handlePairByCode}
        onEndSession={handleEndSession}
        onLeaveSession={handleLeaveSession}
        onOpenAccount={() => setIsAccountOpen((prev) => !prev)}
        onOpenUrl={(url) => {
          if (isTauriRuntime()) {
            void openShell(url);
          } else {
            window.open(url, '_blank', 'noopener,noreferrer');
          }
        }}
      />

      {isAccountOpen ? (
        <AccountModal
          visible={isAccountOpen}
          profile={userProfile}
          entitlements={entitlements}
          loading={authLoading}
          signingOut={signingOut}
          errorMsg={authError}
          statusMsg={authStatus}
          onClearMessages={() => {
            setAuthError(null);
            setAuthStatus(null);
          }}
          onSignInIdentifier={handleSignInIdentifier}
          onSignUpAccount={handleSignUpAccount}
          onSendPhoneOtp={handleSendPhoneOtp}
          onVerifyPhoneOtp={handleVerifyPhoneOtp}
          onSendEmailOtp={handleSendEmailOtp}
          onVerifyEmailOtp={handleVerifyEmailOtp}
          onResetPassword={handleResetPassword}
          onSignInOAuth={handleSignInOAuth}
          onUpdateProfile={handleUpdateProfile}
          onRefreshEntitlements={refreshEntitlements}
          onSignOut={handleSignOut}
          onClose={() => setIsAccountOpen(false)}
        />
      ) : (
        <SyncWorkspace
          activeSession={activeSession}
          teamMemberCount={teamMemberCount}
          isCollaborator={activeIsCollaborator}
          rustNativeActive={rustNativeActive}
          isPro={Boolean(userProfile) && entitlements.plan === 'pro'}
          photos={photos}
          folders={folders}
          ftpStatus={ftpStatus}
          autoSaveInbox={autoSaveInbox}
          resizeOnUpload={resizeOnUpload}
          activities={activities}
          isUploading={isUploading}
          creatingSession={creatingSession}
          onCreateQuickSession={() => handleCreateSession()}
          onClearActivities={() => setActivities([])}
          onUpdateAutoEnd={handleUpdateSessionAutoEnd}
          onOpenUpgrade={() => setIsAccountOpen(true)}
          onPickRootFolder={async () => {
            if (
              !requireDesktopAuth(
                'Vui lòng đăng nhập tài khoản để chọn thư mục đồng bộ Inbox / Outbox.'
              )
            ) {
              return;
            }
            if (!isTauriRuntime()) return;
            try {
              const selected = await openDialog({
                directory: true,
                multiple: false,
                title: 'Chọn thư mục gốc chứa Inbox/ và Outbox/',
              });
              if (typeof selected === 'string') {
                const st = await setSyncRootFolder(selected);
                setFolders(st);
              }
            } catch (err) {
              pushActivity({
                direction: 'outbound',
                filename: 'Thư mục Sync',
                status: 'error',
                detail: err instanceof Error ? err.message : 'Không chọn được thư mục',
              });
            }
          }}
          onToggleWatcher={async () => {
            if (
              !requireDesktopAuth(
                'Vui lòng đăng nhập tài khoản để bật tự động theo dõi thư mục Outbox.'
              )
            ) {
              return;
            }
            if (!isTauriRuntime()) return;
            try {
              if (folders.watching) {
                setFolders(await stopOutboxWatcher());
              } else {
                const st = await startOutboxWatcher();
                setFolders(st);
                const existing = await scanOutboxNow();
                const pool = Math.min(3, existing.length);
                let i = 0;
                await Promise.all(
                  Array.from({ length: pool }, async () => {
                    while (i < existing.length) {
                      const p = existing[i++];
                      await uploadLocalPathToActiveSession(p);
                    }
                  })
                );
              }
            } catch (err) {
              pushActivity({
                direction: 'outbound',
                filename: 'Outbox Watcher',
                status: 'error',
                detail: err instanceof Error ? err.message : 'Lỗi bật/tắt theo dõi Outbox',
              });
            }
          }}
          onScanOutboxNow={async () => {
            if (
              !requireDesktopAuth(
                'Vui lòng đăng nhập tài khoản để quét và đồng bộ thư mục Outbox.'
              )
            ) {
              return;
            }
            if (!isTauriRuntime()) return;
            try {
              const list = await scanOutboxNow();
              const pool = Math.min(3, list.length);
              let i = 0;
              await Promise.all(
                Array.from({ length: pool }, async () => {
                  while (i < list.length) {
                    const p = list[i++];
                    await uploadLocalPathToActiveSession(p);
                  }
                })
              );
            } catch (err) {
              pushActivity({
                direction: 'outbound',
                filename: 'Quét Outbox',
                status: 'error',
                detail: err instanceof Error ? err.message : 'Lỗi quét thư mục Outbox',
              });
            }
          }}
          onOpenFolder={(p) => {
            if (
              !requireDesktopAuth(
                'Vui lòng đăng nhập tài khoản để mở thư mục đồng bộ.'
              )
            ) {
              return;
            }
            if (isTauriRuntime()) void revealInFolder(p);
          }}
          onToggleFtp={async () => {
            if (
              !requireDesktopAuth(
                'Vui lòng đăng nhập tài khoản để bật máy chủ Wi-Fi Camera FTP.'
              )
            ) {
              return;
            }
            if (!isTauriRuntime()) return;
            try {
              setFtpStatus(
                ftpStatus.running ? await stopFtpServer() : await startFtpServer()
              );
            } catch (err) {
              pushActivity({
                direction: 'ftp',
                filename: 'Wi-Fi Camera FTP',
                status: 'error',
                detail: err instanceof Error ? err.message : 'Không bật/tắt được FTP Server',
              });
            }
          }}
          onToggleFtpAutoPush={async () => {
            if (
              !requireDesktopAuth(
                'Vui lòng đăng nhập tài khoản để cấu hình Wi-Fi Camera FTP.'
              )
            ) {
              return;
            }
            if (!isTauriRuntime()) return;
            try {
              setFtpStatus(await setFtpAutoPush(!ftpStatus.autoPushToQr));
            } catch (err) {
              pushActivity({
                direction: 'ftp',
                filename: 'Wi-Fi Camera FTP',
                status: 'error',
                detail: err instanceof Error ? err.message : 'Lỗi đổi chế độ FTP',
              });
            }
          }}
          onToggleAutoSaveInbox={() => {
            if (
              !requireDesktopAuth(
                'Vui lòng đăng nhập tài khoản để đổi cấu hình tự lưu Inbox.'
              )
            ) {
              return;
            }
            setAutoSaveInbox((prev) => !prev);
          }}
          onToggleResize={() => {
            if (
              !requireDesktopAuth(
                'Vui lòng đăng nhập tài khoản để đổi cấu hình nén ảnh.'
              )
            ) {
              return;
            }
            setResizeOnUpload((prev) => !prev);
          }}
          onUploadFiles={handleUploadBrowserFiles}
          onDeletePhoto={async (photo) => {
            if (
              !requireDesktopAuth(
                'Vui lòng đăng nhập tài khoản để xoá ảnh khỏi phiên chụp.'
              )
            ) {
              return;
            }
            try {
              const [storageRes, dbRes] = await Promise.all([
                photo.storage_path
                  ? supabase.storage
                      .from(STORAGE_BUCKET)
                      .remove([photo.storage_path])
                  : Promise.resolve({ error: null }),
                supabase.from('photos').delete().eq('id', photo.id),
              ]);
              if (storageRes.error) throw storageRes.error;
              if (dbRes.error) throw dbRes.error;
              revokePhotoObjectUrl(photo.image_url);
              setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
            } catch (err) {
              pushActivity({
                direction: 'outbound',
                filename: photo.client_photo_id || photo.id.slice(0, 8),
                status: 'error',
                detail: err instanceof Error ? err.message : 'Không xoá được ảnh',
              });
            }
          }}
          onApprovePhoto={async (photo) => {
            if (
              !requireDesktopAuth(
                'Vui lòng đăng nhập tài khoản để duyệt ảnh trong phiên.'
              )
            ) {
              return;
            }
            try {
              const { error } = await supabase
                .from('photos')
                .update({ status: 'approved' })
                .eq('id', photo.id);
              if (error) throw error;
              setPhotos((prev) =>
                prev.map((p) =>
                  p.id === photo.id ? { ...p, status: 'approved' } : p
                )
              );
            } catch (err) {
              pushActivity({
                direction: 'outbound',
                filename: photo.client_photo_id || photo.id.slice(0, 8),
                status: 'error',
                detail: err instanceof Error ? err.message : 'Không duyệt được ảnh',
              });
            }
          }}
        />
      )}

      {signingOut && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 bg-[var(--scrim)] backdrop-blur-[2px] flex items-center justify-center p-6"
        >
          <div className="studio-popover rounded-2xl px-8 py-6 flex flex-col items-center gap-2.5 min-w-[220px]">
            <div className="w-8 h-8 rounded-full border-3 border-[var(--border)] border-t-[var(--ink)] animate-spin" />
            <div className="text-[15px] font-bold text-[var(--ink)]">
              Đang đăng xuất...
            </div>
            <div className="text-[12px] text-[var(--ink-muted)]">
              Đang cập nhật lại tài khoản
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
