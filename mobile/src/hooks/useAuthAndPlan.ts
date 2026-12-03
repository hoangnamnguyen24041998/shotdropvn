import { useCallback, useEffect, useRef, useState } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseReady } from '../lib/supabase';
import type { DispatchLoadingAction } from './useLoadingOverlay';
import type {
  AuthFeedback,
  AuthUserSummary,
  UserEntitlements,
} from '../types';
import {
  AUTH_SESSION_FILE,
  DEFAULT_FREE_ENTITLEMENTS,
  buildFallbackSummary,
  fetchHydratedProfile,
  fetchUserEntitlements,
  persistAuthTokens,
  type PersistedAuthTokens,
  type ProfileUpdatePayload,
  type SignUpAccountPayload,
} from './auth/authTypes';
import { useAuthOAuth } from './auth/authOAuth';
import { useAuthOtp } from './auth/authOtp';
import { useAuthProfile } from './auth/authProfile';

export {
  DEFAULT_FREE_ENTITLEMENTS,
  type ProfileUpdatePayload,
  type SignUpAccountPayload,
};

export function useAuthAndPlan(options?: {
  onShowToast?: (
    type: 'success' | 'error' | 'info',
    message: string,
    durationMs?: number
  ) => void;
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
      await persistAuthTokens(authFilePath, tokens);
    },
    [authFilePath]
  );

  const refreshEntitlements = useCallback(async () => {
    const next = await fetchUserEntitlements();
    setEntitlements(next);
  }, []);

  const hydrateUserProfile = useCallback(async (authUser: User) => {
    const fallback = buildFallbackSummary(authUser);
    setUser(fallback);
    const hydrated = await fetchHydratedProfile(authUser, fallback);
    if (hydrated) {
      setUser(hydrated);
    }
  }, []);

  const applyAuthenticatedSession = useCallback(
    async (
      session: Session | null,
      authUser: User | null,
      toastLabel?: string
    ) => {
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
        if (
          !tokens.access_token ||
          !tokens.refresh_token ||
          signingOutRef.current
        ) {
          return;
        }

        const client = getSupabaseClient();
        const { data, error } = await client.auth.setSession({
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token,
        });
        if (
          !active ||
          signingOutRef.current ||
          error ||
          !data.user ||
          !data.session
        ) {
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

  const { signInWithOAuth } = useAuthOAuth({
    notifyAuth,
    applyAuthenticatedSession,
    setOauthLoading,
    setAuthFeedback,
    dispatchLoadingRef,
  });

  const {
    sendPhoneOtp,
    verifyPhoneOtp,
    sendEmailOtp,
    verifyEmailOtp,
    sendPasswordReset,
  } = useAuthOtp({
    notifyAuth,
    applyAuthenticatedSession,
    setAuthLoading,
  });

  const { signInWithIdentifier, signUpAccount, updateProfile } = useAuthProfile({
    user,
    setUser,
    notifyAuth,
    applyAuthenticatedSession,
    setAuthLoading,
    dispatchLoadingRef,
  });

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
          ? withTimeout(
              getSupabaseClient().auth.signOut({ scope: 'local' }),
              1000
            )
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
