import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, Platform } from 'react-native';
import { pickMedia } from 'react-native-media-picker-kit';
import type { UpdateStatus } from '@nameisjayant/react-native-in-app-update';
import { normalizePhoneVN } from '../lib/authHelpers';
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

export type SheetScreen =
  | 'menu'
  | 'auth'
  | 'profile_edit'
  | 'pro_upgrade'
  | 'theme_settings'
  | 'status_widget';
export type AuthView = 'signin' | 'signup' | 'email_otp' | 'reset';
export type SignInMethod = 'account' | 'phone';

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

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [signUpName, setSignUpName] = useState('');
  const [signUpUsername, setSignUpUsername] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');

  const [phoneInput, setPhoneInput] = useState('');
  const [phoneOtpSentTo, setPhoneOtpSentTo] = useState<string | null>(null);
  const [phoneOtpCode, setPhoneOtpCode] = useState('');
  const [phoneCooldown, setPhoneCooldown] = useState(0);

  const [otpEmailInput, setOtpEmailInput] = useState('');
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpCode, setEmailOtpCode] = useState('');

  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editStudio, setEditStudio] = useState('');
  const [editPhoneOrZalo, setEditPhoneOrZalo] = useState('');
  const [editAvatarUri, setEditAvatarUri] = useState<string | null>(null);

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
    if (initialScreen === 'auth' && !user) {
      setScreen('auth');
      setAuthView('signin');
    } else if (initialScreen === 'pro_upgrade') {
      setScreen('pro_upgrade');
    } else if (initialScreen === 'theme_settings') {
      setScreen('theme_settings');
    } else if (initialScreen === 'status_widget') {
      setScreen('status_widget');
    } else if (initialScreen === 'profile_edit' && user) {
      setScreen('profile_edit');
    } else if (initialScreenNonce > 0) {
      setScreen('menu');
    }
  }, [embedded, initialScreen, initialScreenNonce, onClearFeedback, user, visible]);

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
  }, [user]);

  useEffect(() => {
    if (phoneCooldown <= 0) return;
    const timer = setTimeout(
      () => setPhoneCooldown((c) => Math.max(0, c - 1)),
      1000
    );
    return () => clearTimeout(timer);
  }, [phoneCooldown]);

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
  const normalizedPhone = useMemo(
    () => normalizePhoneVN(phoneInput),
    [phoneInput]
  );

  const screenTitle = useMemo(() => {
    if (screen === 'profile_edit') return 'Sửa hồ sơ';
    if (screen === 'pro_upgrade') return 'Gói ShotDropVN Pro';
    if (screen === 'theme_settings') return 'Giao diện & Chủ đề';
    if (screen === 'status_widget') return 'Status Menu & Widget';
    if (screen === 'auth') {
      if (authView === 'signup') return 'Đăng ký tài khoản';
      if (authView === 'email_otp') return 'OTP qua Email';
      if (authView === 'reset') return 'Khôi phục mật khẩu';
      return 'Đăng nhập';
    }
    return 'Cài đặt';
  }, [authView, screen]);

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
  }, [onClearFeedback, user]);

  const handlePickAvatar = useCallback(() => {
    void (async () => {
      try {
        const result = await pickMedia({
          mediaType: 'photo',
          selectionLimit: 1,
          cropping: true,
          cropWidth: 512,
          cropHeight: 512,
          freeStyleCropEnabled: false,
          cropperCircleOverlay: true,
          cropperToolbarTitle: 'Chọn ảnh đại diện',
          cropperChooseText: 'Chọn',
          cropperCancelText: 'Huỷ',
          quality: 0.85,
          forceJpg: true,
        });
        if (result.errorMessage) {
          Alert.alert('Lỗi chọn ảnh đại diện', result.errorMessage);
          return;
        }
        const picked = result.assets[0];
        if (!result.didCancel && picked?.uri) {
          onDispatchLoading?.({
            type: 'SHOW',
            title: 'Đang cập nhật ảnh đại diện...',
            subtitle: 'Đang chuẩn bị ảnh mới cho hồ sơ',
          });
          await new Promise<void>((resolve) => setTimeout(resolve, 180));
          setEditAvatarUri(picked.uri);
        }
      } finally {
        onDispatchLoading?.({ type: 'HIDE' });
      }
    })();
  }, [onDispatchLoading]);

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

  const handleSignInSubmit = useCallback(() => {
    void onSignInIdentifier(identifier, password).then((ok) => {
      if (ok) {
        setPassword('');
        setScreen('menu');
      }
    });
  }, [identifier, onSignInIdentifier, password]);

  const handleSignUpSubmit = useCallback(() => {
    void onSignUpAccount({
      email: signUpEmail,
      password: signUpPassword,
      displayName: signUpName,
      username: signUpUsername,
    }).then((ok) => {
      if (ok) {
        setSignUpPassword('');
        if (signUpEmail.trim()) {
          setIdentifier(signUpEmail.trim().toLowerCase());
        }
        setAuthView('signin');
      }
    });
  }, [onSignUpAccount, signUpEmail, signUpName, signUpPassword, signUpUsername]);

  const handleSendPhoneOtp = useCallback(() => {
    void onSendPhoneOtp(phoneInput).then((res) => {
      if (res.ok) {
        setPhoneOtpSentTo(res.normalized);
        setPhoneCooldown(60);
      }
    });
  }, [onSendPhoneOtp, phoneInput]);

  const handleVerifyPhoneOtp = useCallback(() => {
    void onVerifyPhoneOtp(phoneOtpSentTo || phoneInput, phoneOtpCode).then(
      (ok) => {
        if (ok) {
          setPhoneOtpCode('');
          setPhoneOtpSentTo(null);
        }
      }
    );
  }, [onVerifyPhoneOtp, phoneInput, phoneOtpCode, phoneOtpSentTo]);

  const handleSendEmailOtp = useCallback(() => {
    void onSendEmailOtp(otpEmailInput).then((ok) => {
      if (ok) setEmailOtpSent(true);
    });
  }, [onSendEmailOtp, otpEmailInput]);

  const handleVerifyEmailOtp = useCallback(() => {
    void onVerifyEmailOtp(otpEmailInput, emailOtpCode).then((ok) => {
      if (ok) {
        setEmailOtpCode('');
        setEmailOtpSent(false);
      }
    });
  }, [emailOtpCode, onVerifyEmailOtp, otpEmailInput]);

  const handleResetPasswordSubmit = useCallback(() => {
    void onResetPassword(identifier).then((ok) => {
      if (ok) setAuthView('signin');
    });
  }, [identifier, onResetPassword]);

  const handleSaveProfile = useCallback(() => {
    void onUpdateProfile({
      displayName: editName,
      username: editUsername,
      studioName: editStudio,
      phoneOrZalo: editPhoneOrZalo,
      avatarLocalUri: editAvatarUri,
    }).then((ok) => {
      if (ok) {
        setEditAvatarUri(null);
        setScreen('menu');
      }
    });
  }, [
    editAvatarUri,
    editName,
    editPhoneOrZalo,
    editStudio,
    editUsername,
    onUpdateProfile,
  ]);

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
    normalizedPhone,
    screenTitle,
    identifier,
    setIdentifier,
    password,
    setPassword,
    signUpName,
    setSignUpName,
    signUpUsername,
    setSignUpUsername,
    signUpEmail,
    setSignUpEmail,
    signUpPassword,
    setSignUpPassword,
    phoneInput,
    setPhoneInput,
    phoneOtpSentTo,
    phoneOtpCode,
    setPhoneOtpCode,
    phoneCooldown,
    otpEmailInput,
    setOtpEmailInput,
    emailOtpSent,
    emailOtpCode,
    setEmailOtpCode,
    editName,
    setEditName,
    editUsername,
    setEditUsername,
    editStudio,
    setEditStudio,
    editPhoneOrZalo,
    setEditPhoneOrZalo,
    editAvatarUri,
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
    handleSignInSubmit,
    handleSignUpSubmit,
    handleSendPhoneOtp,
    handleVerifyPhoneOtp,
    handleSendEmailOtp,
    handleVerifyEmailOtp,
    handleResetPasswordSubmit,
    handleSaveProfile,
    handleRefreshPlan,
    handleOtaActionPress,
    handleStoreUpdateActionPress,
  };
}
