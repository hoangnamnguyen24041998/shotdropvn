import { useCallback, useEffect, useState } from 'react';
import { Linking } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import type { Session, User } from '@supabase/supabase-js';
import {
  isLikelyPhoneInput,
  mapAuthErrorMessage,
  normalizePhoneVN,
  parseOAuthCallbackUrl,
  sanitizeUsername,
} from '../lib/authHelpers';
import { getSupabaseClient, isSupabaseReady } from '../lib/supabase';
import type {
  AuthUserSummary,
  OAuthProviderId,
  UserEntitlements,
} from '../types';

const AUTH_SESSION_FILE = 'shotdrop_auth_session.json';
const MOBILE_OAUTH_REDIRECT_URI = 'vn.shotdrop.mobile://auth-callback';

export const DEFAULT_FREE_ENTITLEMENTS: UserEntitlements = {
  plan: 'free',
  status: 'active',
  maxActiveSessions: 1,
  maxPhotosPerSession: 80,
  allowDesktopSync: false,
  allowWatermarkOff: false,
  expiresAt: null,
};

interface PersistedAuthTokens {
  access_token: string;
  refresh_token: string;
}

export interface SignUpAccountPayload {
  email: string;
  password: string;
  displayName?: string;
  username?: string;
  studioName?: string;
  phone?: string;
}

export interface ProfileUpdatePayload {
  displayName?: string;
  username?: string;
  studioName?: string;
  phoneOrZalo?: string;
}

function buildFallbackSummary(authUser: User): AuthUserSummary {
  const meta = (authUser.user_metadata || {}) as Record<string, unknown>;
  const appMeta = (authUser.app_metadata || {}) as Record<string, unknown>;
  const email = authUser.email ?? '';
  const phone = authUser.phone ?? (meta.phone as string | undefined) ?? null;
  const username = (meta.username as string | undefined) ?? null;
  const fullName =
    (meta.full_name as string | undefined) ||
    (meta.name as string | undefined) ||
    username ||
    email.split('@')[0] ||
    phone ||
    'Nhiếp ảnh gia';

  return {
    id: authUser.id,
    email,
    displayName: fullName,
    username,
    phone,
    studioName: (meta.studio_name as string | undefined) ?? null,
    phoneOrZalo: (meta.phone_or_zalo as string | undefined) ?? phone,
    avatarUrl:
      (meta.avatar_url as string | undefined) ||
      (meta.picture as string | undefined) ||
      null,
    authMethod: (appMeta.provider as string | undefined) ?? (phone && !email ? 'phone' : 'email'),
  };
}

export function useAuthAndPlan(options?: {
  onShowToast?: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [entitlements, setEntitlements] = useState<UserEntitlements>(
    DEFAULT_FREE_ENTITLEMENTS
  );
  const [authLoading, setAuthLoading] = useState<boolean>(false);

  const authFilePath = FileSystem.documentDirectory
    ? `${FileSystem.documentDirectory}${AUTH_SESSION_FILE}`
    : '';

  const persistTokens = useCallback(
    async (tokens: PersistedAuthTokens | null) => {
      if (!authFilePath) return;
      try {
        if (!tokens) {
          await FileSystem.deleteAsync(authFilePath, { idempotent: true });
        } else {
          await FileSystem.writeAsStringAsync(
            authFilePath,
            JSON.stringify(tokens)
          );
        }
      } catch {
        // Ignore persistence errors
      }
    },
    [authFilePath]
  );

  const refreshEntitlements = useCallback(async () => {
    if (!isSupabaseReady()) {
      setEntitlements(DEFAULT_FREE_ENTITLEMENTS);
      return;
    }
    try {
      const client = getSupabaseClient();
      const { data, error } = await client.rpc('get_my_entitlements');
      if (error || !data) {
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
      }
    } catch {
      // Keep cached entitlements if migration not applied yet
    }
  }, []);

  const hydrateUserProfile = useCallback(async (authUser: User) => {
    const fallback = buildFallbackSummary(authUser);
    setUser(fallback);
    if (!isSupabaseReady()) return;

    try {
      const client = getSupabaseClient();
      const { data, error } = await client.rpc('get_my_profile');
      if (error || !data) return;
      const row = (Array.isArray(data) ? data[0] : data) as Record<
        string,
        unknown
      > | null;
      if (!row) return;
      setUser({
        id: authUser.id,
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
      // Migration 20261118133000 not yet applied; fallback summary already set
    }
  }, []);

  const applyAuthenticatedSession = useCallback(
    async (session: Session | null, authUser: User | null, toastLabel?: string) => {
      if (!session || !authUser) return false;
      await persistTokens({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      });
      await hydrateUserProfile(authUser);
      await refreshEntitlements();
      if (toastLabel) {
        options?.onShowToast?.('success', toastLabel);
      }
      return true;
    },
    [hydrateUserProfile, options, persistTokens, refreshEntitlements]
  );

  // Restore saved tokens on startup
  useEffect(() => {
    let active = true;
    async function restoreAuth() {
      if (!authFilePath || !isSupabaseReady()) return;
      try {
        const info = await FileSystem.getInfoAsync(authFilePath);
        if (!info.exists) return;
        const raw = await FileSystem.readAsStringAsync(authFilePath);
        const tokens = JSON.parse(raw) as Partial<PersistedAuthTokens>;
        if (!tokens.access_token || !tokens.refresh_token) return;

        const client = getSupabaseClient();
        const { data, error } = await client.auth.setSession({
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token,
        });
        if (!active || error || !data.user || !data.session) return;
        await applyAuthenticatedSession(data.session, data.user);
      } catch {
        // Keep guest mode cleanly
      }
    }
    void restoreAuth();
    return () => {
      active = false;
    };
  }, [applyAuthenticatedSession, authFilePath]);

  // Listen for OAuth deep-link redirects (vn.shotdrop.mobile://auth-callback)
  const handleOAuthDeepLink = useCallback(
    async (rawUrl: string | null) => {
      if (!rawUrl || !rawUrl.startsWith('vn.shotdrop.mobile://')) return;
      if (!isSupabaseReady()) return;

      const parsed = parseOAuthCallbackUrl(rawUrl);
      if (parsed.errorDescription) {
        options?.onShowToast?.(
          'error',
          mapAuthErrorMessage(parsed.errorDescription)
        );
        return;
      }

      setAuthLoading(true);
      try {
        const client = getSupabaseClient();
        if (parsed.code) {
          const { data, error } = await client.auth.exchangeCodeForSession(
            parsed.code
          );
          if (error) {
            options?.onShowToast?.('error', mapAuthErrorMessage(error));
            return;
          }
          await applyAuthenticatedSession(
            data.session,
            data.user,
            `Đã đăng nhập: ${data.user?.email || 'Tài khoản OAuth'}`
          );
          return;
        }

        if (parsed.accessToken && parsed.refreshToken) {
          const { data, error } = await client.auth.setSession({
            access_token: parsed.accessToken,
            refresh_token: parsed.refreshToken,
          });
          if (error) {
            options?.onShowToast?.('error', mapAuthErrorMessage(error));
            return;
          }
          await applyAuthenticatedSession(
            data.session,
            data.user,
            `Đã đăng nhập: ${data.user?.email || 'Tài khoản OAuth'}`
          );
        }
      } catch (err) {
        options?.onShowToast?.('error', mapAuthErrorMessage(err));
      } finally {
        setAuthLoading(false);
      }
    },
    [applyAuthenticatedSession, options]
  );

  useEffect(() => {
    void Linking.getInitialURL().then((url) => {
      if (url) void handleOAuthDeepLink(url);
    });
    const sub = Linking.addEventListener('url', ({ url }) => {
      void handleOAuthDeepLink(url);
    });
    return () => {
      sub.remove();
    };
  }, [handleOAuthDeepLink]);

  // Sign in using Email, @username (account), or Phone + Password
  const signInWithIdentifier = useCallback(
    async (identifier: string, password: string): Promise<boolean> => {
      if (!isSupabaseReady()) {
        options?.onShowToast?.('error', 'Chưa cấu hình Supabase.');
        return false;
      }
      const cleaned = identifier.trim();
      if (!cleaned || password.length < 6) {
        options?.onShowToast?.(
          'error',
          'Nhập Email / @tài khoản / SĐT và mật khẩu tối thiểu 6 ký tự.'
        );
        return false;
      }

      setAuthLoading(true);
      try {
        const client = getSupabaseClient();
        let targetEmail: string | null = cleaned.includes('@') && !cleaned.startsWith('@')
          ? cleaned.toLowerCase()
          : null;
        let targetPhone: string | null = isLikelyPhoneInput(cleaned)
          ? normalizePhoneVN(cleaned)
          : null;

        if (!targetEmail) {
          try {
            const { data } = await client.rpc('resolve_login_identifier', {
              p_identifier: cleaned,
            });
            const row = (Array.isArray(data) ? data[0] : data) as {
              resolved_email?: string | null;
              resolved_phone?: string | null;
            } | null;
            if (row?.resolved_email) targetEmail = row.resolved_email;
            if (!targetPhone && row?.resolved_phone) targetPhone = row.resolved_phone;
          } catch {
            // RPC unavailable if migration hasn't been pushed yet
          }
        }

        if (!targetEmail && !targetPhone) {
          options?.onShowToast?.(
            'error',
            'Không tìm thấy tài khoản khớp với tên tài khoản này.'
          );
          return false;
        }

        const res = targetEmail
          ? await client.auth.signInWithPassword({
              email: targetEmail,
              password,
            })
          : await client.auth.signInWithPassword({
              phone: targetPhone!,
              password,
            });

        if (res.error) {
          options?.onShowToast?.('error', mapAuthErrorMessage(res.error));
          return false;
        }

        return await applyAuthenticatedSession(
          res.data.session,
          res.data.user,
          `Chào mừng trở lại, ${res.data.user?.email || targetPhone || cleaned}!`
        );
      } catch (err) {
        options?.onShowToast?.('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [applyAuthenticatedSession, options]
  );

  // Sign up new studio account with Email, Password, Username & Studio metadata
  const signUpAccount = useCallback(
    async (payload: SignUpAccountPayload): Promise<boolean> => {
      if (!isSupabaseReady()) {
        options?.onShowToast?.('error', 'Chưa cấu hình Supabase.');
        return false;
      }
      const trimmedEmail = payload.email.trim().toLowerCase();
      const cleanedUsername = payload.username
        ? sanitizeUsername(payload.username)
        : '';
      const cleanedPhone = payload.phone
        ? normalizePhoneVN(payload.phone)
        : '';

      if (!trimmedEmail || !trimmedEmail.includes('@') || payload.password.length < 6) {
        options?.onShowToast?.(
          'error',
          'Vui lòng nhập email hợp lệ và mật khẩu tối thiểu 6 ký tự.'
        );
        return false;
      }

      setAuthLoading(true);
      try {
        const client = getSupabaseClient();
        const res = await client.auth.signUp({
          email: trimmedEmail,
          password: payload.password,
          options: {
            emailRedirectTo: MOBILE_OAUTH_REDIRECT_URI,
            data: {
              full_name: payload.displayName?.trim() || cleanedUsername || trimmedEmail.split('@')[0],
              username: cleanedUsername || undefined,
              studio_name: payload.studioName?.trim() || undefined,
              phone: cleanedPhone || undefined,
            },
          },
        });

        if (res.error) {
          options?.onShowToast?.('error', mapAuthErrorMessage(res.error));
          return false;
        }

        if (!res.data.session || !res.data.user) {
          options?.onShowToast?.(
            'info',
            'Đã tạo tài khoản! Kiểm tra hộp thư hoặc dùng mã OTP Email để kích hoạt.'
          );
          return true;
        }

        return await applyAuthenticatedSession(
          res.data.session,
          res.data.user,
          `Đã tạo tài khoản @${cleanedUsername || trimmedEmail.split('@')[0]}!`
        );
      } catch (err) {
        options?.onShowToast?.('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [applyAuthenticatedSession, options]
  );

  // Send Phone OTP (SMS)
  const sendPhoneOtp = useCallback(
    async (rawPhone: string): Promise<{ ok: boolean; normalized: string }> => {
      const normalized = normalizePhoneVN(rawPhone);
      if (!isSupabaseReady()) {
        options?.onShowToast?.('error', 'Chưa cấu hình Supabase.');
        return { ok: false, normalized };
      }
      if (!normalized || normalized.length < 10) {
        options?.onShowToast?.(
          'error',
          'Số điện thoại không hợp lệ (ví dụ: 0912345678).'
        );
        return { ok: false, normalized };
      }

      setAuthLoading(true);
      try {
        const { error } = await getSupabaseClient().auth.signInWithOtp({
          phone: normalized,
        });
        if (error) {
          options?.onShowToast?.('error', mapAuthErrorMessage(error));
          return { ok: false, normalized };
        }
        options?.onShowToast?.('info', `Đã gửi mã OTP tới ${normalized}`);
        return { ok: true, normalized };
      } catch (err) {
        options?.onShowToast?.('error', mapAuthErrorMessage(err));
        return { ok: false, normalized };
      } finally {
        setAuthLoading(false);
      }
    },
    [options]
  );

  // Verify Phone OTP (SMS)
  const verifyPhoneOtp = useCallback(
    async (rawPhone: string, token: string): Promise<boolean> => {
      const normalized = normalizePhoneVN(rawPhone);
      const otp = token.trim();
      if (!normalized || otp.length < 6) {
        options?.onShowToast?.('error', 'Vui lòng nhập đủ 6 chữ số OTP.');
        return false;
      }

      setAuthLoading(true);
      try {
        const { data, error } = await getSupabaseClient().auth.verifyOtp({
          phone: normalized,
          token: otp,
          type: 'sms',
        });
        if (error) {
          options?.onShowToast?.('error', mapAuthErrorMessage(error));
          return false;
        }
        return await applyAuthenticatedSession(
          data.session,
          data.user,
          `Đã xác thực SĐT ${normalized}!`
        );
      } catch (err) {
        options?.onShowToast?.('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [applyAuthenticatedSession, options]
  );

  // Send Email OTP (passwordless login)
  const sendEmailOtp = useCallback(
    async (rawEmail: string): Promise<boolean> => {
      const email = rawEmail.trim().toLowerCase();
      if (!isSupabaseReady()) {
        options?.onShowToast?.('error', 'Chưa cấu hình Supabase.');
        return false;
      }
      if (!email || !email.includes('@')) {
        options?.onShowToast?.('error', 'Vui lòng nhập địa chỉ email hợp lệ.');
        return false;
      }

      setAuthLoading(true);
      try {
        const { error } = await getSupabaseClient().auth.signInWithOtp({
          email,
          options: {
            emailRedirectTo: MOBILE_OAUTH_REDIRECT_URI,
          },
        });
        if (error) {
          options?.onShowToast?.('error', mapAuthErrorMessage(error));
          return false;
        }
        options?.onShowToast?.('info', `Đã gửi mã OTP / link đăng nhập tới ${email}`);
        return true;
      } catch (err) {
        options?.onShowToast?.('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [options]
  );

  // Verify Email OTP
  const verifyEmailOtp = useCallback(
    async (rawEmail: string, token: string): Promise<boolean> => {
      const email = rawEmail.trim().toLowerCase();
      const otp = token.trim();
      if (!email || otp.length < 6) {
        options?.onShowToast?.('error', 'Vui lòng nhập đủ mã OTP trong email.');
        return false;
      }

      setAuthLoading(true);
      try {
        const { data, error } = await getSupabaseClient().auth.verifyOtp({
          email,
          token: otp,
          type: 'email',
        });
        if (error) {
          options?.onShowToast?.('error', mapAuthErrorMessage(error));
          return false;
        }
        return await applyAuthenticatedSession(
          data.session,
          data.user,
          `Đã đăng nhập: ${email}`
        );
      } catch (err) {
        options?.onShowToast?.('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [applyAuthenticatedSession, options]
  );

  // Password Reset via email / username
  const sendPasswordReset = useCallback(
    async (identifier: string): Promise<boolean> => {
      if (!isSupabaseReady()) return false;
      let targetEmail = identifier.trim().toLowerCase();
      if (!targetEmail) {
        options?.onShowToast?.('error', 'Nhập email hoặc @tài khoản để đặt lại mật khẩu.');
        return false;
      }

      setAuthLoading(true);
      try {
        const client = getSupabaseClient();
        if (!targetEmail.includes('@') || targetEmail.startsWith('@')) {
          try {
            const { data } = await client.rpc('resolve_login_identifier', {
              p_identifier: targetEmail,
            });
            const row = (Array.isArray(data) ? data[0] : data) as {
              resolved_email?: string | null;
            } | null;
            if (row?.resolved_email) {
              targetEmail = row.resolved_email;
            }
          } catch {
            // Ignore lookup failure
          }
        }
        if (!targetEmail.includes('@')) {
          options?.onShowToast?.(
            'error',
            'Không tìm thấy email liên kết với tài khoản này.'
          );
          return false;
        }
        const { error } = await client.auth.resetPasswordForEmail(targetEmail, {
          redirectTo: MOBILE_OAUTH_REDIRECT_URI,
        });
        if (error) {
          options?.onShowToast?.('error', mapAuthErrorMessage(error));
          return false;
        }
        options?.onShowToast?.(
          'success',
          `Đã gửi email đặt lại mật khẩu tới ${targetEmail}`
        );
        return true;
      } catch (err) {
        options?.onShowToast?.('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [options]
  );

  // OAuth Login: Google, Apple, Facebook, GitHub
  const signInWithOAuth = useCallback(
    async (provider: OAuthProviderId): Promise<boolean> => {
      if (!isSupabaseReady()) {
        options?.onShowToast?.('error', 'Chưa cấu hình Supabase.');
        return false;
      }
      setAuthLoading(true);
      try {
        const { data, error } = await getSupabaseClient().auth.signInWithOAuth({
          provider,
          options: {
            redirectTo: MOBILE_OAUTH_REDIRECT_URI,
            skipBrowserRedirect: true,
          },
        });
        if (error || !data?.url) {
          options?.onShowToast?.(
            'error',
            mapAuthErrorMessage(error || 'Không mở được trang đăng nhập OAuth.')
          );
          return false;
        }
        await Linking.openURL(data.url);
        return true;
      } catch (err) {
        options?.onShowToast?.('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [options]
  );

  const updateProfile = useCallback(
    async (payload: ProfileUpdatePayload): Promise<boolean> => {
      if (!user || !isSupabaseReady()) return false;
      setAuthLoading(true);
      try {
        const client = getSupabaseClient();
        const { data, error } = await client.rpc('update_my_profile', {
          p_display_name: payload.displayName?.trim() || null,
          p_username: payload.username
            ? sanitizeUsername(payload.username)
            : null,
          p_studio_name: payload.studioName?.trim() ?? null,
          p_phone_or_zalo: payload.phoneOrZalo?.trim() ?? null,
        });
        if (error) {
          options?.onShowToast?.('error', mapAuthErrorMessage(error));
          return false;
        }
        const row = (Array.isArray(data) ? data[0] : data) as Record<
          string,
          unknown
        > | null;
        if (row) {
          setUser((prev) =>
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
        options?.onShowToast?.('success', 'Đã lưu hồ sơ Studio!');
        return true;
      } catch (err) {
        options?.onShowToast?.('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [options, user]
  );

  const signOut = useCallback(async () => {
    setAuthLoading(true);
    try {
      if (isSupabaseReady()) {
        await getSupabaseClient().auth.signOut().catch(() => undefined);
      }
      await persistTokens(null);
      setUser(null);
      setEntitlements(DEFAULT_FREE_ENTITLEMENTS);
      options?.onShowToast?.('info', 'Đã đăng xuất tài khoản.');
    } finally {
      setAuthLoading(false);
    }
  }, [options, persistTokens]);

  return {
    user,
    entitlements,
    authLoading,
    refreshEntitlements,
    signInWithIdentifier,
    signUpAccount,
    sendPhoneOtp,
    verifyPhoneOtp,
    sendEmailOtp,
    verifyEmailOtp,
    sendPasswordReset,
    signInWithOAuth,
    updateProfile,
    signOut,
  };
}
