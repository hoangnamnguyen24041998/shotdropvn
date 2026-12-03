import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';
import { decode } from 'base64-arraybuffer';
import * as FileSystem from 'expo-file-system/legacy';
import { requireOptionalNativeModule } from 'expo';
import type * as WebBrowserTypes from 'expo-web-browser';
import type { Session, User } from '@supabase/supabase-js';
import {
  isLikelyPhoneInput,
  isOAuthProviderEnabled,
  mapAuthErrorMessage,
  normalizePhoneVN,
  parseOAuthCallbackUrl,
  sanitizeUsername,
} from '../lib/authHelpers';
import { getBackendConfig } from '../config/backendConfig';
import { getSupabaseClient, isSupabaseReady } from '../lib/supabase';
import type { DispatchLoadingAction } from './useLoadingOverlay';
import type {
  AuthFeedback,
  AuthUserSummary,
  OAuthProviderId,
  UserEntitlements,
} from '../types';

const AUTH_SESSION_FILE = 'shotdrop_auth_session.json';
const MOBILE_OAUTH_REDIRECT_URI = 'vn.shotdrop.mobile://auth-callback';

/**
 * Lazily load expo-web-browser only when the native ExpoWebBrowser module exists
 * in the installed binary. Prevents white-screen boot crashes when an older
 * v1.2.30 APK receives an OTA update before native rebuild.
 */
function getOptionalWebBrowser(): typeof WebBrowserTypes | null {
  try {
    if (!requireOptionalNativeModule('ExpoWebBrowser')) {
      return null;
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-web-browser') as typeof WebBrowserTypes;
  } catch {
    return null;
  }
}

try {
  getOptionalWebBrowser()?.maybeCompleteAuthSession?.();
} catch {
  // Ignore when native ExpoWebBrowser is unavailable
}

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
  avatarLocalUri?: string | null;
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
  onShowToast?: (type: 'success' | 'error' | 'info', message: string, durationMs?: number) => void;
  onSignedOut?: () => void;
  dispatchLoading?: DispatchLoadingAction;
}) {
  const onShowToastRef = useRef(options?.onShowToast);
  onShowToastRef.current = options?.onShowToast;
  const onSignedOutRef = useRef(options?.onSignedOut);
  onSignedOutRef.current = options?.onSignedOut;
  const dispatchLoadingRef = useRef(options?.dispatchLoading);
  dispatchLoadingRef.current = options?.dispatchLoading;
  const signingOutRef = useRef(false);
  const lastOAuthUrlRef = useRef<string | null>(null);
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [entitlements, setEntitlements] = useState<UserEntitlements>(
    DEFAULT_FREE_ENTITLEMENTS
  );
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [oauthLoading, setOauthLoading] = useState<boolean>(false);
  const [signingOut, setSigningOut] = useState<boolean>(false);
  const [authFeedback, setAuthFeedback] = useState<AuthFeedback | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearAuthFeedback = useCallback(() => {
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    setAuthFeedback(null);
  }, []);

  const notifyAuth = useCallback(
    (type: 'success' | 'error' | 'info', message: string) => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
      setAuthFeedback({ type, message });
      const durationMs = type === 'error' ? 2200 : 1400;
      feedbackTimerRef.current = setTimeout(() => {
        feedbackTimerRef.current = null;
        setAuthFeedback((current) =>
          current?.message === message && current?.type === type ? null : current
        );
      }, durationMs);
      onShowToastRef.current?.(type, message, 1500);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
    };
  }, []);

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
      const { data: sessData } = await client.auth.getSession();
      if (!sessData.session?.user) {
        setEntitlements(DEFAULT_FREE_ENTITLEMENTS);
        return;
      }
      const { data, error } = await client.rpc('get_my_entitlements');
      if (error || !data) {
        setEntitlements(DEFAULT_FREE_ENTITLEMENTS);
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
        setEntitlements(DEFAULT_FREE_ENTITLEMENTS);
      }
    } catch {
      setEntitlements(DEFAULT_FREE_ENTITLEMENTS);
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
      await Promise.all([
        persistTokens({
          access_token: session.access_token,
          refresh_token: session.refresh_token,
        }),
        hydrateUserProfile(authUser),
        refreshEntitlements(),
      ]);
      if (toastLabel) {
        notifyAuth('success', toastLabel);
      }
      return true;
    },
    [hydrateUserProfile, notifyAuth, persistTokens, refreshEntitlements]
  );

  const applyAuthenticatedSessionRef = useRef(applyAuthenticatedSession);
  applyAuthenticatedSessionRef.current = applyAuthenticatedSession;
  const persistTokensRef = useRef(persistTokens);
  persistTokensRef.current = persistTokens;

  // Restore saved tokens once on startup
  useEffect(() => {
    let active = true;
    async function restoreAuth() {
      if (!authFilePath || !isSupabaseReady() || signingOutRef.current) return;
      try {
        const info = await FileSystem.getInfoAsync(authFilePath);
        if (!info.exists || !active || signingOutRef.current) return;
        const raw = await FileSystem.readAsStringAsync(authFilePath);
        const tokens = JSON.parse(raw) as Partial<PersistedAuthTokens>;
        if (!tokens.access_token || !tokens.refresh_token || signingOutRef.current) {
          return;
        }

        const client = getSupabaseClient();
        const { data, error } = await client.auth.setSession({
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token,
        });
        if (!active || signingOutRef.current || error || !data.user || !data.session) {
          return;
        }
        await applyAuthenticatedSessionRef.current(data.session, data.user);
      } catch {
        // Keep guest mode cleanly
      }
    }
    void restoreAuth();
    if (!isSupabaseReady()) {
      return () => {
        active = false;
      };
    }
    const client = getSupabaseClient();
    const { data: authSub } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT' || !session?.user) {
        if (signingOutRef.current) {
          return;
        }
        setUser(null);
        setEntitlements(DEFAULT_FREE_ENTITLEMENTS);
        onSignedOutRef.current?.();
        void persistTokensRef.current(null);
      } else if (event === 'TOKEN_REFRESHED' && !signingOutRef.current) {
        void persistTokensRef.current({
          access_token: session.access_token,
          refresh_token: session.refresh_token,
        });
      }
    });
    return () => {
      active = false;
      authSub.subscription.unsubscribe();
    };
  }, [authFilePath]);

  // Realtime subscription listener: instantly reflect Pro upgrade when SePay webhook runs
  useEffect(() => {
    if (!user?.id || !isSupabaseReady()) return;
    const client = getSupabaseClient();
    const channel = client
      .channel(`mobile_sub_${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'subscriptions',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          void refreshEntitlements();
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [refreshEntitlements, user?.id]);

  // Listen for OAuth deep-link redirects (vn.shotdrop.mobile://auth-callback)
  const handleOAuthDeepLink = useCallback(
    async (rawUrl: string | null) => {
      if (!rawUrl || !rawUrl.startsWith('vn.shotdrop.mobile://')) return;
      if (!isSupabaseReady()) return;
      if (lastOAuthUrlRef.current === rawUrl) return;
      lastOAuthUrlRef.current = rawUrl;

      const parsed = parseOAuthCallbackUrl(rawUrl);
      if (parsed.errorDescription) {
        notifyAuth(
          'error',
          mapAuthErrorMessage(parsed.errorDescription)
        );
        return;
      }

      setOauthLoading(true);
      dispatchLoadingRef.current?.({
        type: 'SHOW',
        title: 'Đang đăng nhập Google...',
        subtitle: 'Vui lòng hoàn tất xác thực trên trình duyệt',
        icon: 'google',
      });
      try {
        const client = getSupabaseClient();
        if (parsed.code) {
          const { data, error } = await client.auth.exchangeCodeForSession(
            parsed.code
          );
          if (error) {
            notifyAuth('error', mapAuthErrorMessage(error));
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
            notifyAuth('error', mapAuthErrorMessage(error));
            return;
          }
          await applyAuthenticatedSession(
            data.session,
            data.user,
            `Đã đăng nhập: ${data.user?.email || 'Tài khoản OAuth'}`
          );
        }
      } catch (err) {
        notifyAuth('error', mapAuthErrorMessage(err));
      } finally {
        setOauthLoading(false);
        dispatchLoadingRef.current?.({ type: 'HIDE' });
      }
    },
    [applyAuthenticatedSession, notifyAuth]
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
        notifyAuth('error', 'Chưa cấu hình Supabase.');
        return false;
      }
      const cleaned = identifier.trim();
      if (!cleaned || password.length < 6) {
        notifyAuth(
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
          notifyAuth(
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
          notifyAuth('error', mapAuthErrorMessage(res.error));
          return false;
        }

        return await applyAuthenticatedSession(
          res.data.session,
          res.data.user,
          `Chào mừng trở lại, ${res.data.user?.email || targetPhone || cleaned}!`
        );
      } catch (err) {
        notifyAuth('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [applyAuthenticatedSession, notifyAuth]
  );

  // Sign up new studio account with Email, Password, Username & Studio metadata
  const signUpAccount = useCallback(
    async (payload: SignUpAccountPayload): Promise<boolean> => {
      if (!isSupabaseReady()) {
        notifyAuth('error', 'Chưa cấu hình Supabase.');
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
        notifyAuth(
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
          notifyAuth('error', mapAuthErrorMessage(res.error));
          return false;
        }

        if (!res.data.session || !res.data.user) {
          notifyAuth(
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
        notifyAuth('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [applyAuthenticatedSession, notifyAuth]
  );

  // Send Phone OTP (SMS)
  const sendPhoneOtp = useCallback(
    async (rawPhone: string): Promise<{ ok: boolean; normalized: string }> => {
      const normalized = normalizePhoneVN(rawPhone);
      if (!isSupabaseReady()) {
        notifyAuth('error', 'Chưa cấu hình Supabase.');
        return { ok: false, normalized };
      }
      if (!normalized || normalized.length < 10) {
        notifyAuth(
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
          notifyAuth('error', mapAuthErrorMessage(error));
          return { ok: false, normalized };
        }
        notifyAuth('info', `Đã gửi mã OTP tới ${normalized}`);
        return { ok: true, normalized };
      } catch (err) {
        notifyAuth('error', mapAuthErrorMessage(err));
        return { ok: false, normalized };
      } finally {
        setAuthLoading(false);
      }
    },
    [notifyAuth]
  );

  // Verify Phone OTP (SMS)
  const verifyPhoneOtp = useCallback(
    async (rawPhone: string, token: string): Promise<boolean> => {
      const normalized = normalizePhoneVN(rawPhone);
      const otp = token.trim();
      if (!normalized || otp.length < 6) {
        notifyAuth('error', 'Vui lòng nhập đủ 6 chữ số OTP.');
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
          notifyAuth('error', mapAuthErrorMessage(error));
          return false;
        }
        return await applyAuthenticatedSession(
          data.session,
          data.user,
          `Đã xác thực SĐT ${normalized}!`
        );
      } catch (err) {
        notifyAuth('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [applyAuthenticatedSession, notifyAuth]
  );

  // Send Email OTP (passwordless login)
  const sendEmailOtp = useCallback(
    async (rawEmail: string): Promise<boolean> => {
      const email = rawEmail.trim().toLowerCase();
      if (!isSupabaseReady()) {
        notifyAuth('error', 'Chưa cấu hình Supabase.');
        return false;
      }
      if (!email || !email.includes('@')) {
        notifyAuth('error', 'Vui lòng nhập địa chỉ email hợp lệ.');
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
          notifyAuth('error', mapAuthErrorMessage(error));
          return false;
        }
        notifyAuth('info', `Đã gửi mã OTP / link đăng nhập tới ${email}`);
        return true;
      } catch (err) {
        notifyAuth('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [notifyAuth]
  );

  // Verify Email OTP
  const verifyEmailOtp = useCallback(
    async (rawEmail: string, token: string): Promise<boolean> => {
      const email = rawEmail.trim().toLowerCase();
      const otp = token.trim();
      if (!email || otp.length < 6) {
        notifyAuth('error', 'Vui lòng nhập đủ mã OTP trong email.');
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
          notifyAuth('error', mapAuthErrorMessage(error));
          return false;
        }
        return await applyAuthenticatedSession(
          data.session,
          data.user,
          `Đã đăng nhập: ${email}`
        );
      } catch (err) {
        notifyAuth('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [applyAuthenticatedSession, notifyAuth]
  );

  // Password Reset via email / username
  const sendPasswordReset = useCallback(
    async (identifier: string): Promise<boolean> => {
      if (!isSupabaseReady()) return false;
      let targetEmail = identifier.trim().toLowerCase();
      if (!targetEmail) {
        notifyAuth('error', 'Nhập email hoặc @tài khoản để đặt lại mật khẩu.');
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
          notifyAuth(
            'error',
            'Không tìm thấy email liên kết với tài khoản này.'
          );
          return false;
        }
        const { error } = await client.auth.resetPasswordForEmail(targetEmail, {
          redirectTo: MOBILE_OAUTH_REDIRECT_URI,
        });
        if (error) {
          notifyAuth('error', mapAuthErrorMessage(error));
          return false;
        }
        notifyAuth(
          'success',
          `Đã gửi email đặt lại mật khẩu tới ${targetEmail}`
        );
        return true;
      } catch (err) {
        notifyAuth('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [notifyAuth]
  );

  // OAuth Login: Google
  const signInWithOAuth = useCallback(
    async (provider: OAuthProviderId): Promise<boolean> => {
      if (!isSupabaseReady()) {
        notifyAuth('error', 'Chưa cấu hình Supabase.');
        return false;
      }
      setOauthLoading(true);
      setAuthFeedback(null);
      dispatchLoadingRef.current?.({
        type: 'SHOW',
        title: 'Đang đăng nhập Google...',
        subtitle: 'Vui lòng hoàn tất xác thực trên trình duyệt',
        icon: 'google',
      });
      try {
        const cfg = getBackendConfig();
        const check = await isOAuthProviderEnabled(
          cfg.supabase.url,
          cfg.supabase.anonKey,
          provider
        );
        if (check.checked && !check.enabled) {
          notifyAuth(
            'error',
            'Google chưa được bật trên Supabase Project (Auth > Providers > Google). Hãy bật Google Client ID & Secret hoặc dùng Email / @username bên dưới.'
          );
          return false;
        }

        const { data, error } = await getSupabaseClient().auth.signInWithOAuth({
          provider,
          options: {
            redirectTo: MOBILE_OAUTH_REDIRECT_URI,
            skipBrowserRedirect: true,
          },
        });
        if (error || !data?.url) {
          notifyAuth(
            'error',
            mapAuthErrorMessage(error || 'Không mở được trang đăng nhập Google.')
          );
          return false;
        }

        lastOAuthUrlRef.current = null;
        const webBrowser = getOptionalWebBrowser();
        if (webBrowser?.openAuthSessionAsync) {
          // Use in-app ASWebAuthenticationSession (iOS) / same-task Custom Tab (Android)
          // so the auth browser dismisses automatically on vn.shotdrop.mobile://auth-callback
          const result = await webBrowser.openAuthSessionAsync(
            data.url,
            MOBILE_OAUTH_REDIRECT_URI,
            {
              createTask: false,
              showInRecents: false,
              preferEphemeralSession: false,
            }
          );
          if (result.type === 'success' && result.url) {
            await handleOAuthDeepLink(result.url);
            return true;
          }
          return false;
        }

        // Fallback for older v1.2.30 binaries without native ExpoWebBrowser
        await Linking.openURL(data.url);
        notifyAuth('info', 'Đang mở trình duyệt để xác thực Google...');
        return true;
      } catch (err) {
        notifyAuth('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setOauthLoading(false);
        dispatchLoadingRef.current?.({ type: 'HIDE' });
      }
    },
    [handleOAuthDeepLink, notifyAuth]
  );

  const updateProfile = useCallback(
    async (payload: ProfileUpdatePayload): Promise<boolean> => {
      if (!user || !isSupabaseReady()) return false;
      setAuthLoading(true);
      dispatchLoadingRef.current?.({
        type: 'SHOW',
        title: 'Đang lưu hồ sơ...',
        subtitle: 'Đang cập nhật thông tin tài khoản',
      });
      try {
        const client = getSupabaseClient();

        const uploadAvatarTask = async (): Promise<string | null> => {
          if (!payload.avatarLocalUri) return null;
          const base64 = await FileSystem.readAsStringAsync(
            payload.avatarLocalUri,
            { encoding: FileSystem.EncodingType.Base64 }
          );
          const avatarPath = `avatars/${user.id}/avatar_${Date.now()}.jpg`;
          const { error: uploadError } = await client.storage
            .from('shotdrop_photos')
            .upload(avatarPath, decode(base64), {
              contentType: 'image/jpeg',
              upsert: true,
            });
          if (uploadError) {
            throw new Error(`Không tải được ảnh đại diện: ${uploadError.message}`);
          }
          const { data: pubData } = client.storage
            .from('shotdrop_photos')
            .getPublicUrl(avatarPath);
          return pubData.publicUrl;
        };

        const rpcProfileTask = client.rpc('update_my_profile', {
          p_display_name: payload.displayName?.trim() || null,
          p_username: payload.username
            ? sanitizeUsername(payload.username)
            : null,
          p_studio_name: payload.studioName?.trim() ?? null,
          p_phone_or_zalo: payload.phoneOrZalo?.trim() ?? null,
        });

        const [uploadedAvatarUrl, profileRes] = await Promise.all([
          uploadAvatarTask(),
          rpcProfileTask,
        ]);

        const { data, error } = profileRes;
        if (error) {
          notifyAuth('error', mapAuthErrorMessage(error));
          return false;
        }

        if (uploadedAvatarUrl) {
          const { error: avatarRowErr } = await client
            .from('profiles')
            .update({ avatar_url: uploadedAvatarUrl })
            .eq('id', user.id);
          if (avatarRowErr) {
            notifyAuth('error', mapAuthErrorMessage(avatarRowErr));
            return false;
          }
          void client.auth
            .updateUser({ data: { avatar_url: uploadedAvatarUrl } })
            .catch(() => undefined);
        }

        const row = (Array.isArray(data) ? data[0] : data) as Record<
          string,
          unknown
        > | null;
        if (row || uploadedAvatarUrl) {
          setUser((prev) =>
            prev
              ? {
                  ...prev,
                  displayName: row
                    ? String(row.display_name || prev.displayName)
                    : prev.displayName,
                  username: row
                    ? (row.username as string | null) ?? prev.username
                    : prev.username,
                  studioName: row
                    ? (row.studio_name as string | null) ?? prev.studioName
                    : prev.studioName,
                  phoneOrZalo: row
                    ? (row.phone_or_zalo as string | null) ?? prev.phoneOrZalo
                    : prev.phoneOrZalo,
                  phone: row
                    ? (row.phone as string | null) ?? prev.phone
                    : prev.phone,
                  avatarUrl:
                    uploadedAvatarUrl ??
                    ((row?.avatar_url as string | null) ?? prev.avatarUrl),
                }
              : prev
          );
        }
        notifyAuth('success', 'Đã lưu hồ sơ Studio!');
        return true;
      } catch (err) {
        notifyAuth('error', mapAuthErrorMessage(err));
        return false;
      } finally {
        setAuthLoading(false);
        dispatchLoadingRef.current?.({ type: 'HIDE' });
      }
    },
    [notifyAuth, user]
  );

  const signOut = useCallback(async () => {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    setSigningOut(true);
    dispatchLoadingRef.current?.({
      type: 'SHOW',
      title: 'Đang đăng xuất...',
      subtitle: 'Đang cập nhật lại tài khoản',
    });
    try {
      const withTimeout = (p: Promise<unknown>, ms: number) =>
        Promise.race([
          p.catch(() => undefined),
          new Promise<void>((resolve) => setTimeout(resolve, ms)),
        ]);

      await Promise.all([
        withTimeout(persistTokensRef.current(null), 800),
        isSupabaseReady()
          ? withTimeout(getSupabaseClient().auth.signOut({ scope: 'local' }), 1000)
          : Promise.resolve(),
      ]);

      clearAuthFeedback();
      setUser(null);
      setEntitlements(DEFAULT_FREE_ENTITLEMENTS);
      onSignedOutRef.current?.();
      onShowToastRef.current?.('info', 'Đã đăng xuất tài khoản.', 1500);
    } finally {
      setSigningOut(false);
      signingOutRef.current = false;
      dispatchLoadingRef.current?.({ type: 'HIDE' });
    }
  }, [clearAuthFeedback]);

  return {
    user,
    entitlements,
    authLoading,
    oauthLoading,
    signingOut,
    authFeedback,
    clearAuthFeedback,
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
