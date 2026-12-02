'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  isLikelyPhoneInput,
  isOAuthProviderEnabled,
  mapAuthErrorMessage,
  normalizePhoneVN,
  sanitizeUsername,
  type OAuthProviderId,
  type WebAuthProfile,
  type WebEntitlements,
} from '@/lib/authHelpers';
import {
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
  isSupabaseConfigured,
  supabase,
} from '@/lib/supabase';
import type { SessionRecord } from '@/services/sessionRepository';

const FREE_DEFAULTS: WebEntitlements = {
  plan: 'free',
  status: 'active',
  maxActiveSessions: 1,
  maxPhotosPerSession: 80,
  allowDesktopSync: false,
  allowWatermarkOff: false,
};

function buildFallbackProfile(u: User): WebAuthProfile {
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

export function useWebAuth() {
  const [profile, setProfile] = useState<WebAuthProfile | null>(null);
  const [entitlements, setEntitlements] =
    useState<WebEntitlements>(FREE_DEFAULTS);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const signingOutRef = useRef(false);
  const hydratedUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!statusMsg) return;
    const t = window.setTimeout(() => setStatusMsg(null), 2000);
    return () => window.clearTimeout(t);
  }, [statusMsg]);

  const refreshEntitlements = useCallback(async (knownUserId?: string) => {
    if (!isSupabaseConfigured) {
      setEntitlements(FREE_DEFAULTS);
      return;
    }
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
        });
      } else {
        setEntitlements(FREE_DEFAULTS);
      }
    } catch {
      setEntitlements(FREE_DEFAULTS);
    }
  }, []);

  const loadOwnedSessions = useCallback(async (uid: string) => {
    if (!isSupabaseConfigured) return;
    try {
      const { data } = await supabase
        .from('sessions')
        .select(
          'id, event_name, qr_code_hash, created_at, is_active, ended_at, auto_end_at, owner_id, pairing_code, pin_required, brand_name, brand_contact, watermark_enabled, watermark_text, watermark_position, view_count, download_count, event_frame_enabled, event_frame_preset, event_frame_url, live_wall_enabled, live_wall_show_wishes, live_wall_show_qr'
        )
        .eq('owner_id', uid)
        .eq('is_active', true)
        .is('ended_at', null)
        .order('created_at', { ascending: false })
        .limit(20);
      if (data) {
        setSessions(data as SessionRecord[]);
      }
    } catch {
      // Ignore fallback when column owner_id not migrated yet
    }
  }, []);

  const updateSessionInState = useCallback((updated: SessionRecord) => {
    setSessions((prev) =>
      prev.map((item) =>
        item.id === updated.id ? { ...item, ...updated } : item
      )
    );
  }, []);

  const hydrateUserProfile = useCallback(async (u: User) => {
    const fallback = buildFallbackProfile(u);
    setProfile(fallback);
    if (!isSupabaseConfigured) return;
    try {
      const { data, error } = await supabase.rpc('get_my_profile');
      if (error || !data) return;
      const row = (Array.isArray(data) ? data[0] : data) as Record<
        string,
        unknown
      > | null;
      if (!row) return;
      setProfile({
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
      // Migration 20261118133000 not applied yet
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthInitialized(true);
      return;
    }

    const { data: sub } = supabase.auth.onAuthStateChange((evt, sess) => {
      const u = sess?.user;
      if (u) {
        const isNewUser = hydratedUserIdRef.current !== u.id;
        hydratedUserIdRef.current = u.id;
        if (isNewUser || evt === 'USER_UPDATED') {
          void hydrateUserProfile(u);
          void refreshEntitlements(u.id);
          void loadOwnedSessions(u.id);
        }
      } else {
        hydratedUserIdRef.current = null;
        if (evt === 'SIGNED_OUT' && signingOutRef.current) {
          signingOutRef.current = false;
          setAuthInitialized(true);
          return;
        }
        setProfile(null);
        setEntitlements(FREE_DEFAULTS);
        setSessions([]);
      }
      setAuthInitialized(true);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [hydrateUserProfile, loadOwnedSessions, refreshEntitlements]);

  const signInWithIdentifier = useCallback(
    async (identifier: string, password: string): Promise<boolean> => {
      const cleaned = identifier.trim();
      if (!cleaned || password.length < 6) {
        setErrorMsg('Nhập Email / @username / SĐT và mật khẩu >= 6 ký tự.');
        return false;
      }
      setLoading(true);
      setErrorMsg(null);
      setStatusMsg(null);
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
            // Ignore lookup failure
          }
        }

        if (!targetEmail && !targetPhone) {
          setErrorMsg('Không tìm thấy tài khoản khớp với tên tài khoản này.');
          return false;
        }

        const res = targetEmail
          ? await supabase.auth.signInWithPassword({ email: targetEmail, password })
          : await supabase.auth.signInWithPassword({
              phone: targetPhone!,
              password,
            });

        if (res.error) {
          setErrorMsg(mapAuthErrorMessage(res.error));
          return false;
        }
        setStatusMsg('Đăng nhập thành công!');
        return true;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const signUpAccount = useCallback(
    async (payload: {
      email: string;
      password: string;
      displayName?: string;
      username?: string;
      studioName?: string;
    }): Promise<boolean> => {
      const email = payload.email.trim().toLowerCase();
      const username = payload.username ? sanitizeUsername(payload.username) : '';
      if (!email.includes('@') || payload.password.length < 6) {
        setErrorMsg('Vui lòng nhập email hợp lệ và mật khẩu >= 6 ký tự.');
        return false;
      }
      setLoading(true);
      setErrorMsg(null);
      setStatusMsg(null);
      try {
        const res = await supabase.auth.signUp({
          email,
          password: payload.password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: {
              full_name:
                payload.displayName?.trim() || username || email.split('@')[0],
              username: username || undefined,
              studio_name: payload.studioName?.trim() || undefined,
            },
          },
        });
        if (res.error) {
          setErrorMsg(mapAuthErrorMessage(res.error));
          return false;
        }
        setStatusMsg(
          res.data.session
            ? 'Đã tạo tài khoản thành công!'
            : 'Đã tạo tài khoản! Kiểm tra hộp thư hoặc dùng OTP Email để xác thực.'
        );
        return true;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const sendPhoneOtp = useCallback(
    async (rawPhone: string): Promise<{ ok: boolean; normalized: string }> => {
      const normalized = normalizePhoneVN(rawPhone);
      if (!normalized || normalized.length < 10) {
        setErrorMsg('Số điện thoại không hợp lệ (vd: 0912345678).');
        return { ok: false, normalized };
      }
      setLoading(true);
      setErrorMsg(null);
      setStatusMsg(null);
      try {
        const { error } = await supabase.auth.signInWithOtp({ phone: normalized });
        if (error) {
          setErrorMsg(mapAuthErrorMessage(error));
          return { ok: false, normalized };
        }
        setStatusMsg(`Đã gửi mã OTP SMS tới ${normalized}`);
        return { ok: true, normalized };
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const verifyPhoneOtp = useCallback(
    async (rawPhone: string, token: string): Promise<boolean> => {
      const normalized = normalizePhoneVN(rawPhone);
      if (!normalized || token.trim().length < 6) {
        setErrorMsg('Nhập đủ 6 chữ số OTP.');
        return false;
      }
      setLoading(true);
      setErrorMsg(null);
      try {
        const { error } = await supabase.auth.verifyOtp({
          phone: normalized,
          token: token.trim(),
          type: 'sms',
        });
        if (error) {
          setErrorMsg(mapAuthErrorMessage(error));
          return false;
        }
        setStatusMsg(`Đã xác thực SĐT ${normalized}!`);
        return true;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const sendEmailOtp = useCallback(async (rawEmail: string): Promise<boolean> => {
    const email = rawEmail.trim().toLowerCase();
    if (!email.includes('@')) {
      setErrorMsg('Vui lòng nhập email hợp lệ.');
      return false;
    }
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        setErrorMsg(mapAuthErrorMessage(error));
        return false;
      }
      setStatusMsg(`Đã gửi OTP / link đăng nhập tới ${email}`);
      return true;
    } finally {
      setLoading(false);
    }
  }, []);

  const verifyEmailOtp = useCallback(
    async (rawEmail: string, token: string): Promise<boolean> => {
      const email = rawEmail.trim().toLowerCase();
      if (!email.includes('@') || token.trim().length < 6) {
        setErrorMsg('Nhập đủ mã OTP từ email.');
        return false;
      }
      setLoading(true);
      setErrorMsg(null);
      try {
        const { error } = await supabase.auth.verifyOtp({
          email,
          token: token.trim(),
          type: 'email',
        });
        if (error) {
          setErrorMsg(mapAuthErrorMessage(error));
          return false;
        }
        setStatusMsg(`Đã đăng nhập: ${email}`);
        return true;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const resetPassword = useCallback(async (identifier: string): Promise<boolean> => {
    let targetEmail = identifier.trim().toLowerCase();
    if (!targetEmail) {
      setErrorMsg('Nhập email hoặc @username cần khôi phục.');
      return false;
    }
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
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
        setErrorMsg('Không tìm thấy email liên kết với tài khoản này.');
        return false;
      }
      const { error } = await supabase.auth.resetPasswordForEmail(targetEmail, {
        redirectTo: `${window.location.origin}/auth/callback`,
      });
      if (error) {
        setErrorMsg(mapAuthErrorMessage(error));
        return false;
      }
      setStatusMsg(`Đã gửi email đặt lại mật khẩu tới ${targetEmail}`);
      return true;
    } finally {
      setLoading(false);
    }
  }, []);

  const signInOAuth = useCallback(
    async (provider: OAuthProviderId): Promise<boolean> => {
      setLoading(true);
      setErrorMsg(null);
      setStatusMsg(null);
      try {
        const check = await isOAuthProviderEnabled(
          SUPABASE_URL,
          SUPABASE_ANON_KEY,
          provider
        );
        if (check.checked && !check.enabled) {
          setErrorMsg(
            'Google chưa được bật trên Supabase Project (Auth > Providers > Google). Hãy bật Google Client ID & Secret hoặc dùng Email / @username.'
          );
          return false;
        }

        const { error } = await supabase.auth.signInWithOAuth({
          provider,
          options: {
            redirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) {
          setErrorMsg(mapAuthErrorMessage(error));
          return false;
        }
        return true;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const profileId = profile?.id ?? null;

  const updateProfile = useCallback(
    async (payload: {
      displayName?: string;
      username?: string;
      studioName?: string;
      phoneOrZalo?: string;
    }): Promise<boolean> => {
      if (!profileId) return false;
      setLoading(true);
      setErrorMsg(null);
      setStatusMsg(null);
      try {
        const { data, error } = await supabase.rpc('update_my_profile', {
          p_display_name: payload.displayName?.trim() || null,
          p_username: payload.username
            ? sanitizeUsername(payload.username)
            : null,
          p_studio_name: payload.studioName?.trim() ?? null,
          p_phone_or_zalo: payload.phoneOrZalo?.trim() ?? null,
        });
        if (error) {
          setErrorMsg(mapAuthErrorMessage(error));
          return false;
        }
        const row = (Array.isArray(data) ? data[0] : data) as Record<
          string,
          unknown
        > | null;
        if (row) {
          setProfile((prev) =>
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
        setStatusMsg('Đã lưu hồ sơ Studio!');
        return true;
      } finally {
        setLoading(false);
      }
    },
    [profileId]
  );

  const createSession = useCallback(
    async (eventName?: string): Promise<SessionRecord | null> => {
      if (!profileId) {
        setErrorMsg('Hãy đăng nhập tài khoản để tạo phiên trực tiếp trên Web.');
        return null;
      }
      if (
        entitlements.plan === 'pro' &&
        sessions.length >= entitlements.maxActiveSessions
      ) {
        setErrorMsg(
          `Đã đạt giới hạn ${entitlements.maxActiveSessions} phiên đang mở.`
        );
        return null;
      }
      setLoading(true);
      setErrorMsg(null);
      try {
        const qrHash = generateQrHash();
        const pairingCode = generatePairingCode();
        const title = eventName?.trim() || `Phiên chụp ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
        let res = await supabase
          .from('sessions')
          .insert({
            event_name: title,
            qr_code_hash: qrHash,
            owner_id: profileId,
            pairing_code: pairingCode,
            is_active: true,
          })
          .select()
          .single();

        if (res.error) {
          res = await supabase
            .from('sessions')
            .insert({
              event_name: title,
              qr_code_hash: qrHash,
              is_active: true,
            })
            .select()
            .single();
        }
        if (res.error || !res.data) {
          setErrorMsg(res.error?.message || 'Không tạo được phiên chụp mới.');
          return null;
        }
        const created = res.data as SessionRecord;
        setSessions((prev) => [created, ...prev]);
        return created;
      } finally {
        setLoading(false);
      }
    },
    [entitlements.maxActiveSessions, entitlements.plan, profileId, sessions.length]
  );

  const endSession = useCallback(async (sessionId: string) => {
    setLoading(true);
    try {
      await supabase
        .from('sessions')
        .update({ is_active: false, ended_at: new Date().toISOString() })
        .eq('id', sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } finally {
      setLoading(false);
    }
  }, []);

  const clearMessages = useCallback(() => {
    setErrorMsg(null);
    setStatusMsg(null);
  }, []);

  const signOut = useCallback(async () => {
    signingOutRef.current = true;
    hydratedUserIdRef.current = null;
    setProfile(null);
    setEntitlements(FREE_DEFAULTS);
    setSessions([]);
    setErrorMsg(null);
    setStatusMsg(null);
    void supabase.auth
      .signOut({ scope: 'local' })
      .catch(() => undefined)
      .finally(() => {
        signingOutRef.current = false;
      });
  }, []);

  return {
    profile,
    entitlements,
    sessions,
    loading,
    authInitialized,
    errorMsg,
    statusMsg,
    clearMessages,
    signInWithIdentifier,
    signUpAccount,
    sendPhoneOtp,
    verifyPhoneOtp,
    sendEmailOtp,
    verifyEmailOtp,
    resetPassword,
    signInOAuth,
    updateProfile,
    refreshEntitlements,
    updateSessionInState,
    createSession,
    endSession,
    signOut,
  };
}
