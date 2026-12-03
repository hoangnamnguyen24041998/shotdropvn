import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Platform } from 'react-native';
import type { UpdateStatus } from '@nameisjayant/react-native-in-app-update';
import type {
  ProfileUpdatePayload,
  SignUpAccountPayload,
} from './useAuthAndPlan';
import type {
  AuthUserSummary,
  OAuthProviderId,
  UserEntitlements,
} from '../types';
import type { DispatchLoadingAction } from './useLoadingOverlay';
import {
  getMenuScreenTitle,
  pickCroppedAvatarUri,
  resolveInitialMenuScreen,
  useUserMenuAuthForms,
  type AuthView,
  type SheetScreen,
  type SignInMethod,
} from './auth/authFormHelpers';

export type { AuthView, SheetScreen, SignInMethod };

export interface UseUserMenuControllerParams {
  visible: boolean;
  embedded?: boolean;
  initialScreen?: SheetScreen;
  initialScreenNonce?: number;
  user: AuthUserSummary | null;
  entitlements: UserEntitlements;
  isCheckingOta: boolean;
  isDownloadingOta: boolean;
  isOtaUpdateReady: boolean;
  storeUpdateStatus: UpdateStatus;
  onClearFeedback: () => void;
  onSignInIdentifier: (identifier: string, password: string) => Promise<boolean>;
  onSignUpAccount: (payload: SignUpAccountPayload) => Promise<boolean>;
  onSendPhoneOtp: (
    phone: string
  ) => Promise<{ ok: boolean; normalized: string }>;
  onVerifyPhoneOtp: (phone: string, otp: string) => Promise<boolean>;
  onSendEmailOtp: (email: string) => Promise<boolean>;
  onVerifyEmailOtp: (email: string, otp: string) => Promise<boolean>;
  onResetPassword: (identifier: string) => Promise<boolean>;
  onSignInOAuth: (provider: OAuthProviderId) => Promise<boolean>;
  onUpdateProfile: (payload: ProfileUpdatePayload) => Promise<boolean>;
  onRefreshEntitlements?: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenSessions: () => void;
  onCheckOtaUpdate: () => void;
  onApplyOtaUpdate: () => void;
  onCheckStoreUpdate?: () => void;
  onCompleteStoreUpdate?: () => void;
  onDispatchLoading?: DispatchLoadingAction;
  onClose: () => void;
}

/**
 * Encapsulates state, navigation, auth forms, profile editor, subscription
 * upgrade actions, and update triggers for the Account screen.
 */
export function useUserMenuController(params: UseUserMenuControllerParams) {
  const {
    visible,
    embedded = false,
    initialScreen = 'menu',
    initialScreenNonce = 0,
    user,
    entitlements,
    isCheckingOta,
    isDownloadingOta,
    isOtaUpdateReady,
    storeUpdateStatus,
    onClearFeedback,
    onSignInIdentifier,
    onSignUpAccount,
    onSendPhoneOtp,
    onVerifyPhoneOtp,
    onSendEmailOtp,
    onVerifyEmailOtp,
    onResetPassword,
    onSignInOAuth,
    onUpdateProfile,
    onRefreshEntitlements,
    onSignOut,
    onOpenSessions,
    onCheckOtaUpdate,
    onApplyOtaUpdate,
    onCheckStoreUpdate,
    onCompleteStoreUpdate,
    onDispatchLoading,
    onClose,
  } = params;

  const [screen, setScreen] = useState<SheetScreen>('menu');
  const [authView, setAuthView] = useState<AuthView>('signin');
  const [signInMethod, setSignInMethod] = useState<SignInMethod>('account');
  const [planRefreshing, setPlanRefreshing] = useState(false);

  const forms = useUserMenuAuthForms({
    setScreen,
    setAuthView,
    onSignInIdentifier,
    onSignUpAccount,
    onSendPhoneOtp,
    onVerifyPhoneOtp,
    onSendEmailOtp,
    onVerifyEmailOtp,
    onResetPassword,
    onUpdateProfile,
  });
  const {
    setEditName,
    setEditUsername,
    setEditStudio,
    setEditPhoneOrZalo,
    setEditAvatarUri,
  } = forms;

  const prevUserIdRef = useRef<string | null>(null);
  const screenRef = useRef<SheetScreen>(screen);
  screenRef.current = screen;

  useEffect(() => {
    if (!visible) {
      if (!embedded) {
        setScreen('menu');
        setAuthView('signin');
        setEditAvatarUri(null);
        onClearFeedback();
      }
      return;
    }
    const next = resolveInitialMenuScreen(
      initialScreen,
      initialScreenNonce,
      Boolean(user)
    );
    if (next === 'auth') {
      setScreen('auth');
      setAuthView('signin');
    } else if (next) {
      setScreen(next);
    }
  }, [
    embedded,
    initialScreen,
    initialScreenNonce,
    onClearFeedback,
    setEditAvatarUri,
    user,
    visible,
  ]);

  useEffect(() => {
    const nextId = user?.id ?? null;
    const prevId = prevUserIdRef.current;
    prevUserIdRef.current = nextId;

    if (!user && screenRef.current === 'pro_upgrade') {
      setScreen('menu');
    }
    if (user && prevId !== nextId && screenRef.current === 'auth') {
      setScreen('menu');
    }
    if (user && screenRef.current !== 'profile_edit') {
      setEditName(user.displayName || '');
      setEditUsername(user.username || '');
      setEditStudio(user.studioName || '');
      setEditPhoneOrZalo(user.phoneOrZalo || user.phone || '');
    }
  }, [setEditName, setEditPhoneOrZalo, setEditStudio, setEditUsername, user]);

  const handleBackPress = useCallback(() => {
    onClearFeedback();
    if (
      screen === 'profile_edit' ||
      screen === 'pro_upgrade' ||
      screen === 'theme_settings' ||
      screen === 'status_widget'
    ) {
      setScreen('menu');
      return;
    }
    if (screen === 'auth') {
      if (authView === 'email_otp' || authView === 'reset') {
        setAuthView('signin');
      } else {
        setScreen('menu');
      }
      return;
    }
    onClose();
  }, [authView, onClearFeedback, onClose, screen]);

  const handleBackPressRef = useRef(handleBackPress);
  handleBackPressRef.current = handleBackPress;

  useEffect(() => {
    if (!visible || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (embedded && screenRef.current === 'menu') {
        return false;
      }
      handleBackPressRef.current();
      return true;
    });
    return () => sub.remove();
  }, [embedded, visible]);

  const otaBusy = isCheckingOta || isDownloadingOta;
  const isPro = Boolean(user) && entitlements.plan === 'pro';
  const screenTitle = useMemo(
    () => getMenuScreenTitle(screen, authView),
    [authView, screen]
  );

  const openSignIn = useCallback(() => {
    onClearFeedback();
    setAuthView('signin');
    setScreen('auth');
  }, [onClearFeedback]);

  const openSignUp = useCallback(() => {
    onClearFeedback();
    setAuthView('signup');
    setScreen('auth');
  }, [onClearFeedback]);

  const openProfileEdit = useCallback(() => {
    if (!user) return;
    onClearFeedback();
    setEditName(user.displayName || '');
    setEditUsername(user.username || '');
    setEditStudio(user.studioName || '');
    setEditPhoneOrZalo(user.phoneOrZalo || user.phone || '');
    setEditAvatarUri(null);
    setScreen('profile_edit');
  }, [
    onClearFeedback,
    setEditAvatarUri,
    setEditName,
    setEditPhoneOrZalo,
    setEditStudio,
    setEditUsername,
    user,
  ]);

  const handlePickAvatar = useCallback(() => {
    void pickCroppedAvatarUri(onDispatchLoading).then((uri) => {
      if (uri) setEditAvatarUri(uri);
    });
  }, [onDispatchLoading, setEditAvatarUri]);

  const openProUpgrade = useCallback(() => {
    onClearFeedback();
    setScreen('pro_upgrade');
  }, [onClearFeedback]);

  const openThemeSettings = useCallback(() => {
    onClearFeedback();
    setScreen('theme_settings');
  }, [onClearFeedback]);

  const openStatusWidgetSettings = useCallback(() => {
    onClearFeedback();
    setScreen('status_widget');
  }, [onClearFeedback]);

  const openSessionsFromMenu = useCallback(() => {
    onClose();
    onOpenSessions();
  }, [onClose, onOpenSessions]);

  const selectSignInTab = useCallback(() => {
    onClearFeedback();
    setAuthView('signin');
  }, [onClearFeedback]);

  const selectSignUpTab = useCallback(() => {
    onClearFeedback();
    setAuthView('signup');
  }, [onClearFeedback]);

  const selectEmailOtpTab = useCallback(() => {
    onClearFeedback();
    setAuthView('email_otp');
  }, [onClearFeedback]);

  const selectResetTab = useCallback(() => {
    onClearFeedback();
    setAuthView('reset');
  }, [onClearFeedback]);

  const selectAccountMethod = useCallback(() => {
    onClearFeedback();
    setSignInMethod('account');
  }, [onClearFeedback]);

  const selectPhoneMethod = useCallback(() => {
    onClearFeedback();
    setSignInMethod('phone');
  }, [onClearFeedback]);

  const handleGoogleAuth = useCallback(() => {
    void onSignInOAuth('google');
  }, [onSignInOAuth]);

  const handleSignOutPress = useCallback(() => {
    void onSignOut();
  }, [onSignOut]);

  const handleRefreshPlan = useCallback(() => {
    if (!onRefreshEntitlements || planRefreshing) return;
    setPlanRefreshing(true);
    void onRefreshEntitlements().finally(() => {
      setPlanRefreshing(false);
    });
  }, [onRefreshEntitlements, planRefreshing]);

  const handleOtaActionPress = useCallback(() => {
    if (isOtaUpdateReady) {
      onApplyOtaUpdate();
    } else {
      onCheckOtaUpdate();
    }
  }, [isOtaUpdateReady, onApplyOtaUpdate, onCheckOtaUpdate]);

  const handleStoreUpdateActionPress = useCallback(() => {
    if (storeUpdateStatus === 'downloaded' && onCompleteStoreUpdate) {
      onCompleteStoreUpdate();
    } else {
      onCheckStoreUpdate?.();
    }
  }, [onCheckStoreUpdate, onCompleteStoreUpdate, storeUpdateStatus]);

  return {
    screen,
    authView,
    signInMethod,
    planRefreshing,
    otaBusy,
    isPro,
    screenTitle,
    ...forms,
    handlePickAvatar,
    handleBackPress,
    openSignIn,
    openSignUp,
    openProfileEdit,
    openProUpgrade,
    openThemeSettings,
    openStatusWidgetSettings,
    openSessionsFromMenu,
    selectSignInTab,
    selectSignUpTab,
    selectEmailOtpTab,
    selectResetTab,
    selectAccountMethod,
    selectPhoneMethod,
    handleGoogleAuth,
    handleSignOutPress,
    handleRefreshPlan,
    handleOtaActionPress,
    handleStoreUpdateActionPress,
  };
}
