import { useCallback, useEffect, useRef } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { Linking } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import type * as WebBrowserTypes from 'expo-web-browser';
import type { Session, User } from '@supabase/supabase-js';
import {
  isOAuthProviderEnabled,
  mapAuthErrorMessage,
  parseOAuthCallbackUrl,
} from '../../lib/authHelpers';
import { getBackendConfig } from '../../config/backendConfig';
import { getSupabaseClient, isSupabaseReady } from '../../lib/supabase';
import type { DispatchLoadingAction } from '../useLoadingOverlay';
import type { AuthFeedback, OAuthProviderId } from '../../types';
import {
  MOBILE_OAUTH_REDIRECT_URI,
  type NotifyAuthFn,
} from './authTypes';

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

interface UseAuthOAuthParams {
  notifyAuth: NotifyAuthFn;
  applyAuthenticatedSession: (
    session: Session | null,
    authUser: User | null,
    toastLabel?: string
  ) => Promise<boolean>;
  setOauthLoading: Dispatch<SetStateAction<boolean>>;
  setAuthFeedback: Dispatch<SetStateAction<AuthFeedback | null>>;
  dispatchLoadingRef: MutableRefObject<DispatchLoadingAction | undefined>;
}

export function useAuthOAuth({
  notifyAuth,
  applyAuthenticatedSession,
  setOauthLoading,
  setAuthFeedback,
  dispatchLoadingRef,
}: UseAuthOAuthParams) {
  const lastOAuthUrlRef = useRef<string | null>(null);

  const handleOAuthDeepLink = useCallback(
    async (rawUrl: string | null) => {
      if (!rawUrl || !rawUrl.startsWith('vn.shotdrop.mobile://')) return;
      if (!isSupabaseReady()) return;
      if (lastOAuthUrlRef.current === rawUrl) return;
      lastOAuthUrlRef.current = rawUrl;

      const parsed = parseOAuthCallbackUrl(rawUrl);
      if (parsed.errorDescription) {
        notifyAuth('error', mapAuthErrorMessage(parsed.errorDescription));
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
    [applyAuthenticatedSession, dispatchLoadingRef, notifyAuth, setOauthLoading]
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
    [
      dispatchLoadingRef,
      handleOAuthDeepLink,
      notifyAuth,
      setAuthFeedback,
      setOauthLoading,
    ]
  );

  return { signInWithOAuth };
}
