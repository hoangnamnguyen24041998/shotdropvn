import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { pickMedia } from 'react-native-media-picker-kit';
import { normalizePhoneVN } from '../../lib/authHelpers';
import type {
  ProfileUpdatePayload,
  SignUpAccountPayload,
} from '../useAuthAndPlan';
import type { DispatchLoadingAction } from '../useLoadingOverlay';

export type SheetScreen =
  | 'menu'
  | 'auth'
  | 'profile_edit'
  | 'pro_upgrade'
  | 'theme_settings'
  | 'status_widget';
export type AuthView = 'signin' | 'signup' | 'email_otp' | 'reset';
export type SignInMethod = 'account' | 'phone';

export function getMenuScreenTitle(
  screen: SheetScreen,
  authView: AuthView
): string {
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
}

export function resolveInitialMenuScreen(
  initialScreen: SheetScreen,
  initialScreenNonce: number,
  hasUser: boolean
): SheetScreen | null {
  if (initialScreen === 'auth' && !hasUser) {
    return 'auth';
  }
  if (initialScreen === 'pro_upgrade') return 'pro_upgrade';
  if (initialScreen === 'theme_settings') return 'theme_settings';
  if (initialScreen === 'status_widget') return 'status_widget';
  if (initialScreen === 'profile_edit' && hasUser) {
    return 'profile_edit';
  }
  if (initialScreenNonce > 0) {
    return 'menu';
  }
  return null;
}

export async function pickCroppedAvatarUri(
  onDispatchLoading?: DispatchLoadingAction
): Promise<string | null> {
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
      return null;
    }
    const picked = result.assets[0];
    if (!result.didCancel && picked?.uri) {
      onDispatchLoading?.({
        type: 'SHOW',
        title: 'Đang cập nhật ảnh đại diện...',
        subtitle: 'Đang chuẩn bị ảnh mới cho hồ sơ',
      });
      await new Promise<void>((resolve) => setTimeout(resolve, 180));
      return picked.uri;
    }
    return null;
  } finally {
    onDispatchLoading?.({ type: 'HIDE' });
  }
}

interface UseAuthFormsParams {
  setScreen: (screen: SheetScreen) => void;
  setAuthView: (view: AuthView) => void;
  onSignInIdentifier: (identifier: string, password: string) => Promise<boolean>;
  onSignUpAccount: (payload: SignUpAccountPayload) => Promise<boolean>;
  onSendPhoneOtp: (
    phone: string
  ) => Promise<{ ok: boolean; normalized: string }>;
  onVerifyPhoneOtp: (phone: string, otp: string) => Promise<boolean>;
  onSendEmailOtp: (email: string) => Promise<boolean>;
  onVerifyEmailOtp: (email: string, otp: string) => Promise<boolean>;
  onResetPassword: (identifier: string) => Promise<boolean>;
  onUpdateProfile: (payload: ProfileUpdatePayload) => Promise<boolean>;
}

export function useUserMenuAuthForms({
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
}: UseAuthFormsParams) {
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

  useEffect(() => {
    if (phoneCooldown <= 0) return;
    const timer = setTimeout(
      () => setPhoneCooldown((c) => Math.max(0, c - 1)),
      1000
    );
    return () => clearTimeout(timer);
  }, [phoneCooldown]);

  const normalizedPhone = useMemo(
    () => normalizePhoneVN(phoneInput),
    [phoneInput]
  );

  const handleSignInSubmit = useCallback(() => {
    void onSignInIdentifier(identifier, password).then((ok) => {
      if (ok) {
        setPassword('');
        setScreen('menu');
      }
    });
  }, [identifier, onSignInIdentifier, password, setScreen]);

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
  }, [
    onSignUpAccount,
    setAuthView,
    signUpEmail,
    signUpName,
    signUpPassword,
    signUpUsername,
  ]);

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
  }, [identifier, onResetPassword, setAuthView]);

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
    setScreen,
  ]);

  return {
    normalizedPhone,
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
    setEditAvatarUri,
    handleSignInSubmit,
    handleSignUpSubmit,
    handleSendPhoneOtp,
    handleVerifyPhoneOtp,
    handleSendEmailOtp,
    handleVerifyEmailOtp,
    handleResetPasswordSubmit,
    handleSaveProfile,
  };
}
