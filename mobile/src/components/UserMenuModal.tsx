import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  CheckIcon,
  CloseIcon,
  GoogleBrandIcon,
  RefreshIcon,
  SparklesIcon,
  UserProfileIcon,
} from './Icons';
import { normalizePhoneVN } from '../lib/authHelpers';
import { colors, radii, spacing } from '../theme/tokens';
import type {
  ProfileUpdatePayload,
  SignUpAccountPayload,
} from '../hooks/useAuthAndPlan';
import type {
  AuthFeedback,
  AuthUserSummary,
  OAuthProviderId,
  UserEntitlements,
} from '../types';
import type { UpdateStatus } from '@nameisjayant/react-native-in-app-update';

type SheetScreen = 'menu' | 'auth' | 'profile_edit' | 'pro_upgrade';
type AuthView = 'signin' | 'signup' | 'email_otp' | 'reset';
type SignInMethod = 'account' | 'phone';

const WEB_PRO_PORTAL_URL = 'https://web-six-alpha-35.vercel.app';

const PRO_BENEFITS = [
  'Mở tới 20 phiên QR song song cho nhiều studio / sự kiện',
  'Không giới hạn số lượng ảnh tải lên mỗi phiên chụp',
  'Đồng bộ 2 chiều với Desktop App & tắt Watermark',
];

interface UserMenuModalProps {
  visible: boolean;
  user: AuthUserSummary | null;
  entitlements: UserEntitlements;
  sessionsCount?: number;
  authLoading: boolean;
  authFeedback: AuthFeedback | null;
  appVersion: string;
  appBuild: number;
  runtimeVersion: string | null;
  otaUpdateId: string | null;
  isEmbeddedLaunch: boolean;
  isCheckingOta: boolean;
  isDownloadingOta: boolean;
  isOtaUpdateReady: boolean;
  storeUpdateStatus?: UpdateStatus;
  storeProgress?: number;
  storeAvailableVersion?: string | null;
  androidBottomInset?: number;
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
  onClose: () => void;
}

export const UserMenuModal: React.FC<UserMenuModalProps> = ({
  visible,
  user,
  entitlements,
  sessionsCount = 0,
  authLoading,
  authFeedback,
  appVersion,
  appBuild,
  runtimeVersion,
  otaUpdateId,
  isEmbeddedLaunch,
  isCheckingOta,
  isDownloadingOta,
  isOtaUpdateReady,
  storeUpdateStatus = 'idle',
  storeProgress = 0,
  storeAvailableVersion = null,
  androidBottomInset = 0,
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
  onClose,
}) => {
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

  const prevUserIdRef = useRef<string | null>(null);
  const screenRef = useRef<SheetScreen>(screen);
  screenRef.current = screen;

  useEffect(() => {
    if (!visible) {
      setScreen('menu');
      setAuthView('signin');
      onClearFeedback();
    }
  }, [onClearFeedback, visible]);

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
    const t = setTimeout(() => setPhoneCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [phoneCooldown]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen === 'profile_edit' || screen === 'pro_upgrade') {
        setScreen('menu');
        return true;
      }
      if (screen === 'auth') {
        if (authView === 'email_otp' || authView === 'reset') {
          setAuthView('signin');
        } else {
          setScreen('menu');
        }
        return true;
      }
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [authView, onClose, screen, visible]);

  if (!visible) return null;

  const otaBusy = isCheckingOta || isDownloadingOta;
  const isPro = Boolean(user) && entitlements.plan === 'pro';
  const normalizedPhone = normalizePhoneVN(phoneInput);

  const screenTitle =
    screen === 'profile_edit'
      ? 'Sửa hồ sơ'
      : screen === 'pro_upgrade'
        ? 'Gói ShotDropVN Pro'
        : screen === 'auth'
          ? authView === 'signup'
            ? 'Đăng ký tài khoản'
            : authView === 'email_otp'
              ? 'OTP qua Email'
              : authView === 'reset'
                ? 'Khôi phục mật khẩu'
                : 'Đăng nhập'
          : 'Tài khoản';

  const switchAuthTab = (next: AuthView) => {
    onClearFeedback();
    setAuthView(next);
  };

  const handleBackPress = () => {
    onClearFeedback();
    if (screen === 'profile_edit' || screen === 'pro_upgrade') {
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
  };

  const handleRefreshPlan = async () => {
    if (!onRefreshEntitlements || planRefreshing) return;
    setPlanRefreshing(true);
    try {
      await onRefreshEntitlements();
    } finally {
      setPlanRefreshing(false);
    }
  };

  const handleSignInSubmit = async () => {
    const ok = await onSignInIdentifier(identifier, password);
    if (ok) {
      setPassword('');
      setScreen('menu');
    }
  };

  const handleSignUpSubmit = async () => {
    const ok = await onSignUpAccount({
      email: signUpEmail,
      password: signUpPassword,
      displayName: signUpName,
      username: signUpUsername,
    });
    if (ok) {
      setSignUpPassword('');
      if (signUpEmail.trim()) {
        setIdentifier(signUpEmail.trim().toLowerCase());
      }
      setAuthView('signin');
    }
  };

  const handleSaveProfile = async () => {
    const ok = await onUpdateProfile({
      displayName: editName,
      username: editUsername,
      studioName: editStudio,
      phoneOrZalo: editPhoneOrZalo,
    });
    if (ok) {
      setScreen('menu');
    }
  };

  const renderGoogleButton = (label: string) => (
    <Pressable
      onPress={() => void onSignInOAuth('google')}
      disabled={authLoading}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        pageStyles.oauthPrimaryBtn,
        authLoading && pageStyles.disabled,
        pressed && pageStyles.pressed,
      ]}
    >
      <GoogleBrandIcon size={18} />
      <Text style={pageStyles.oauthPrimaryText}>{label}</Text>
    </Pressable>
  );

  const renderInlineFeedback = () => {
    if (!authFeedback) return null;
    const isErr = authFeedback.type === 'error';
    const isSuccess = authFeedback.type === 'success';
    return (
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="assertive"
        style={[
          pageStyles.feedbackBanner,
          isErr
            ? pageStyles.feedbackError
            : isSuccess
              ? pageStyles.feedbackSuccess
              : pageStyles.feedbackInfo,
        ]}
      >
        <View
          style={[
            pageStyles.feedbackIconCircle,
            isErr
              ? pageStyles.feedbackIconError
              : isSuccess
                ? pageStyles.feedbackIconSuccess
                : pageStyles.feedbackIconInfo,
          ]}
        >
          {isErr ? (
            <CloseIcon size={13} color={colors.textInverse} />
          ) : isSuccess ? (
            <CheckIcon size={13} color={colors.textInverse} />
          ) : (
            <SparklesIcon size={13} color={colors.textInverse} />
          )}
        </View>
        <Text
          style={[
            pageStyles.feedbackText,
            isErr
              ? pageStyles.feedbackTextError
              : isSuccess
                ? pageStyles.feedbackTextSuccess
                : pageStyles.feedbackTextInfo,
          ]}
        >
          {authFeedback.message}
        </Text>
      </View>
    );
  };

  return (
    <View style={pageStyles.screenOverlay}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={pageStyles.flexRoot}
      >
        {/* Full-screen Studio Navigation Header */}
        <View style={pageStyles.topNav}>
          <Pressable
            onPress={handleBackPress}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={screen === 'menu' ? 'Đóng màn tài khoản' : 'Quay lại'}
            style={({ pressed }) => [
              pageStyles.navBackBtn,
              pressed && pageStyles.pressed,
            ]}
          >
            <Text style={pageStyles.navBackText}>
              {screen === 'menu' ? '← Trang chính' : '← Quay lại'}
            </Text>
          </Pressable>

          <Text style={pageStyles.navTitle} numberOfLines={1}>
            {screenTitle}
          </Text>

          <View style={pageStyles.navRightSpacer} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            pageStyles.scrollContent,
            {
              paddingBottom:
                Platform.OS === 'android'
                  ? Math.max(36, androidBottomInset + 24)
                  : spacing.xxl + 16,
            },
          ]}
        >
          {renderInlineFeedback()}

          {/* ==================== VIEW 1: ACCOUNT OVERVIEW ==================== */}
          {screen === 'menu' && (
            <View style={pageStyles.sectionStack}>
              <View style={pageStyles.profileCard}>
                <View
                  style={[
                    pageStyles.avatarCircle,
                    Boolean(user) && pageStyles.avatarCircleActive,
                  ]}
                >
                  {user ? (
                    <Text style={pageStyles.avatarInitial}>
                      {user.displayName.charAt(0).toUpperCase()}
                    </Text>
                  ) : (
                    <UserProfileIcon size={22} color={colors.textPrimary} />
                  )}
                </View>

                <View style={pageStyles.profileTextCol}>
                  <View style={pageStyles.profileNameRow}>
                    <Text style={pageStyles.profileName} numberOfLines={1}>
                      {user ? user.displayName : 'Chế độ khách'}
                    </Text>
                    {user && (
                      <View
                        style={[
                          pageStyles.planPill,
                          isPro && pageStyles.planPillPro,
                        ]}
                      >
                        <Text
                          style={[
                            pageStyles.planPillText,
                            isPro && pageStyles.planPillTextPro,
                          ]}
                        >
                          {isPro ? 'PRO' : 'FREE'}
                        </Text>
                      </View>
                    )}
                  </View>

                  <Text style={pageStyles.profileSub} numberOfLines={2}>
                    {user
                      ? [
                          user.username ? `@${user.username}` : null,
                          user.email || user.phone || null,
                          user.studioName || null,
                        ]
                          .filter(Boolean)
                          .join(' • ')
                      : 'Đăng nhập để đồng bộ & quản lý phiên chụp'}
                  </Text>
                </View>
              </View>

              {!user ? (
                <View style={pageStyles.guestAuthCard}>
                  <View style={pageStyles.actionRowSplit}>
                    <Pressable
                      onPress={() => {
                        onClearFeedback();
                        setAuthView('signin');
                        setScreen('auth');
                      }}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        pageStyles.primaryBtn,
                        pressed && pageStyles.pressed,
                      ]}
                    >
                      <Text style={pageStyles.primaryBtnText}>Đăng nhập</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        onClearFeedback();
                        setAuthView('signup');
                        setScreen('auth');
                      }}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        pageStyles.outlineBtn,
                        pressed && pageStyles.pressed,
                      ]}
                    >
                      <Text style={pageStyles.outlineBtnText}>Đăng ký</Text>
                    </Pressable>
                  </View>

                  {renderGoogleButton('Tiếp tục với Google')}
                </View>
              ) : (
                <View style={pageStyles.actionRowSplit}>
                  <Pressable
                    onPress={() => {
                      onClearFeedback();
                      setEditName(user.displayName || '');
                      setEditUsername(user.username || '');
                      setEditStudio(user.studioName || '');
                      setEditPhoneOrZalo(user.phoneOrZalo || user.phone || '');
                      setScreen('profile_edit');
                    }}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      pageStyles.outlineBtn,
                      pressed && pageStyles.pressed,
                    ]}
                  >
                    <Text style={pageStyles.outlineBtnText}>Sửa hồ sơ</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void onSignOut()}
                    disabled={authLoading}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      pageStyles.splitBtnDanger,
                      authLoading && pageStyles.disabled,
                      pressed && pageStyles.pressed,
                    ]}
                  >
                    <Text style={pageStyles.splitBtnDangerText}>
                      {authLoading ? 'Đang xử lý...' : 'Đăng xuất'}
                    </Text>
                  </Pressable>
                </View>
              )}

              {user && (
                <View
                  style={[
                    pageStyles.subscriptionCard,
                    isPro && pageStyles.subscriptionCardPro,
                  ]}
                >
                  <View style={pageStyles.subscriptionHeader}>
                    <View
                      style={[
                        pageStyles.listIconBox,
                        isPro
                          ? pageStyles.listIconBoxHighlight
                          : pageStyles.planIconBox,
                      ]}
                    >
                      <SparklesIcon
                        size={17}
                        color={isPro ? colors.textInverse : colors.accent}
                      />
                    </View>
                    <View style={pageStyles.listTextCol}>
                      <View style={pageStyles.profileNameRow}>
                        <Text
                          style={[
                            pageStyles.listItemTitle,
                            isPro && pageStyles.listItemTitleHighlight,
                          ]}
                        >
                          {isPro ? 'Gói ShotDropVN Pro' : 'Gói ShotDropVN Free'}
                        </Text>
                        <View
                          style={[
                            pageStyles.planPill,
                            isPro && pageStyles.planPillPro,
                          ]}
                        >
                          <Text
                            style={[
                              pageStyles.planPillText,
                              isPro && pageStyles.planPillTextPro,
                            ]}
                          >
                            {isPro ? 'PRO' : 'FREE'}
                          </Text>
                        </View>
                      </View>
                      <Text
                        style={[
                          pageStyles.listItemSub,
                          isPro && pageStyles.listItemSubHighlight,
                        ]}
                      >
                        {`Đang có ${sessionsCount}/${entitlements.maxActiveSessions} phiên • ${
                          isPro
                            ? 'Không giới hạn ảnh • Desktop Sync'
                            : 'Hết phiên sẽ xoá khỏi danh sách đang mở'
                        }`}
                      </Text>
                    </View>
                  </View>

                  <View style={pageStyles.actionRowSplit}>
                    <Pressable
                      onPress={() => {
                        onClose();
                        onOpenSessions();
                      }}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        pageStyles.outlineBtn,
                        pressed && pageStyles.pressed,
                      ]}
                    >
                      <Text style={pageStyles.outlineBtnText}>
                        Phiên chụp ({sessionsCount}/{entitlements.maxActiveSessions})
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        onClearFeedback();
                        setScreen('pro_upgrade');
                      }}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        isPro ? pageStyles.outlineBtn : pageStyles.primaryBtn,
                        pressed && pageStyles.pressed,
                      ]}
                    >
                      <Text
                        style={
                          isPro
                            ? pageStyles.outlineBtnText
                            : pageStyles.primaryBtnText
                        }
                      >
                        {isPro ? 'Chi tiết Pro' : 'Đăng ký Pro'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}

              <Pressable
                onPress={() =>
                  isOtaUpdateReady ? onApplyOtaUpdate() : onCheckOtaUpdate()
                }
                disabled={otaBusy}
                accessibilityRole="button"
                style={({ pressed }) => [
                  pageStyles.listItem,
                  isOtaUpdateReady && pageStyles.listItemHighlight,
                  pressed && pageStyles.pressed,
                  otaBusy && pageStyles.disabled,
                ]}
              >
                <View
                  style={[
                    pageStyles.listIconBox,
                    isOtaUpdateReady && pageStyles.listIconBoxHighlight,
                  ]}
                >
                  <RefreshIcon
                    size={17}
                    color={
                      isOtaUpdateReady ? colors.textInverse : colors.textPrimary
                    }
                  />
                </View>
                <View style={pageStyles.listTextCol}>
                  <Text
                    style={[
                      pageStyles.listItemTitle,
                      isOtaUpdateReady && pageStyles.listItemTitleHighlight,
                    ]}
                  >
                    {isOtaUpdateReady
                      ? 'Áp dụng bản cập nhật mới'
                      : 'Kiểm tra bản cập nhật mới nhất'}
                  </Text>
                  <Text
                    style={[
                      pageStyles.listItemSub,
                      isOtaUpdateReady && pageStyles.listItemSubHighlight,
                    ]}
                  >
                    {isOtaUpdateReady
                      ? 'Chạm để khởi động lại'
                      : isDownloadingOta
                        ? 'Đang tải OTA...'
                        : isCheckingOta
                          ? 'Đang kiểm tra...'
                          : `v${appVersion} (Build ${appBuild})${
                              otaUpdateId && !isEmbeddedLaunch
                                ? ` • ${otaUpdateId.slice(0, 6)}`
                                : ''
                            }`}
                  </Text>
                </View>
              </Pressable>

              {onCheckStoreUpdate && (
                <Pressable
                  onPress={() =>
                    storeUpdateStatus === 'downloaded' && onCompleteStoreUpdate
                      ? onCompleteStoreUpdate()
                      : onCheckStoreUpdate()
                  }
                  disabled={
                    storeUpdateStatus === 'checking' ||
                    storeUpdateStatus === 'installing'
                  }
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    pageStyles.listItem,
                    storeUpdateStatus === 'downloaded' &&
                      pageStyles.listItemHighlight,
                    pressed && pageStyles.pressed,
                    (storeUpdateStatus === 'checking' ||
                      storeUpdateStatus === 'installing') &&
                      pageStyles.disabled,
                  ]}
                >
                  <View
                    style={[
                      pageStyles.listIconBox,
                      storeUpdateStatus === 'downloaded' &&
                        pageStyles.listIconBoxHighlight,
                    ]}
                  >
                    <RefreshIcon
                      size={17}
                      color={
                        storeUpdateStatus === 'downloaded'
                          ? colors.textInverse
                          : colors.textPrimary
                      }
                    />
                  </View>
                  <View style={pageStyles.listTextCol}>
                    <Text
                      style={[
                        pageStyles.listItemTitle,
                        storeUpdateStatus === 'downloaded' &&
                          pageStyles.listItemTitleHighlight,
                      ]}
                    >
                      {storeUpdateStatus === 'downloaded'
                        ? 'Cài bản Store mới ngay'
                        : 'Cập nhật ứng dụng qua Store'}
                    </Text>
                    <Text
                      style={[
                        pageStyles.listItemSub,
                        storeUpdateStatus === 'downloaded' &&
                          pageStyles.listItemSubHighlight,
                      ]}
                    >
                      {storeUpdateStatus === 'downloaded'
                        ? 'Chạm để cài đặt và khởi động lại app'
                        : storeUpdateStatus === 'downloading'
                          ? `Đang tải bản Store... ${Math.round(storeProgress * 100)}%`
                          : storeUpdateStatus === 'checking'
                            ? 'Đang kiểm tra Play / App Store...'
                            : storeAvailableVersion
                              ? `Phát hiện bản Store v${storeAvailableVersion}`
                              : 'Google Play / App Store In-App Update'}
                    </Text>
                  </View>
                </Pressable>
              )}

              <View style={pageStyles.metaRow}>
                <Text style={pageStyles.metaText}>
                  v{appVersion} ({appBuild})
                </Text>
                <Text style={pageStyles.metaText}>
                  Runtime {runtimeVersion || appVersion}
                </Text>
              </View>
            </View>
          )}

          {/* ==================== VIEW 2: FULL-SCREEN AUTH FLOW ==================== */}
          {screen === 'auth' && (
            <View style={pageStyles.sectionStack}>
              {(authView === 'signin' || authView === 'signup') && (
                <>
                  {/* Top Mode Switcher: Đăng nhập | Đăng ký */}
                  <View style={pageStyles.segmentTrack} accessibilityRole="tablist">
                    <Pressable
                      onPress={() => switchAuthTab('signin')}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: authView === 'signin' }}
                      style={[
                        pageStyles.segmentBtn,
                        authView === 'signin' && pageStyles.segmentBtnActive,
                      ]}
                    >
                      <Text
                        style={[
                          pageStyles.segmentText,
                          authView === 'signin' && pageStyles.segmentTextActive,
                        ]}
                      >
                        Đăng nhập
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => switchAuthTab('signup')}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: authView === 'signup' }}
                      style={[
                        pageStyles.segmentBtn,
                        authView === 'signup' && pageStyles.segmentBtnActive,
                      ]}
                    >
                      <Text
                        style={[
                          pageStyles.segmentText,
                          authView === 'signup' && pageStyles.segmentTextActive,
                        ]}
                      >
                        Đăng ký
                      </Text>
                    </Pressable>
                  </View>

                  {/* Third-party Google OAuth available equally in BOTH Đăng nhập and Đăng ký */}
                  {renderGoogleButton(
                    authView === 'signup'
                      ? 'Đăng ký nhanh với Google'
                      : 'Tiếp tục với Google'
                  )}

                  <View style={pageStyles.dividerRow}>
                    <View style={pageStyles.dividerLine} />
                    <Text style={pageStyles.dividerText}>
                      {authView === 'signup'
                        ? 'hoặc tạo bằng Email'
                        : 'hoặc'}
                    </Text>
                    <View style={pageStyles.dividerLine} />
                  </View>
                </>
              )}

              {/* Sub-view: Sign In */}
              {authView === 'signin' && (
                <View style={pageStyles.sectionStack}>
                  <View style={pageStyles.segmentTrack}>
                    <Pressable
                      onPress={() => {
                        onClearFeedback();
                        setSignInMethod('account');
                      }}
                      style={[
                        pageStyles.segmentBtn,
                        signInMethod === 'account' && pageStyles.segmentBtnActive,
                      ]}
                    >
                      <Text
                        style={[
                          pageStyles.segmentText,
                          signInMethod === 'account' &&
                            pageStyles.segmentTextActive,
                        ]}
                      >
                        Email / Tài khoản
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        onClearFeedback();
                        setSignInMethod('phone');
                      }}
                      style={[
                        pageStyles.segmentBtn,
                        signInMethod === 'phone' && pageStyles.segmentBtnActive,
                      ]}
                    >
                      <Text
                        style={[
                          pageStyles.segmentText,
                          signInMethod === 'phone' &&
                            pageStyles.segmentTextActive,
                        ]}
                      >
                        Số điện thoại
                      </Text>
                    </Pressable>
                  </View>

                  {signInMethod === 'account' ? (
                    <View style={pageStyles.formCard}>
                      <View style={pageStyles.fieldGroup}>
                        <Text style={pageStyles.fieldLabel}>
                          Email hoặc @username
                        </Text>
                        <TextInput
                          value={identifier}
                          onChangeText={setIdentifier}
                          autoCapitalize="none"
                          autoCorrect={false}
                          keyboardType="email-address"
                          textContentType="username"
                          autoComplete="username"
                          placeholder="studio@email.com hoặc @ten_ban"
                          placeholderTextColor={colors.textMuted}
                          style={pageStyles.input}
                        />
                      </View>

                      <View style={pageStyles.fieldGroup}>
                        <Text style={pageStyles.fieldLabel}>Mật khẩu</Text>
                        <TextInput
                          value={password}
                          onChangeText={setPassword}
                          secureTextEntry
                          textContentType="password"
                          autoComplete="password"
                          placeholder="Nhập mật khẩu"
                          placeholderTextColor={colors.textMuted}
                          style={pageStyles.input}
                        />
                      </View>

                      <View style={pageStyles.inlineLinksRow}>
                        <Pressable onPress={() => switchAuthTab('email_otp')}>
                          <Text style={pageStyles.inlineLinkText}>
                            Dùng OTP Email
                          </Text>
                        </Pressable>
                        <Pressable onPress={() => switchAuthTab('reset')}>
                          <Text style={pageStyles.inlineLinkText}>
                            Quên mật khẩu?
                          </Text>
                        </Pressable>
                      </View>

                      <Pressable
                        onPress={() => void handleSignInSubmit()}
                        disabled={authLoading}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          pageStyles.primaryBtn,
                          authLoading && pageStyles.disabled,
                          pressed && pageStyles.pressed,
                        ]}
                      >
                        {authLoading ? (
                          <ActivityIndicator
                            size="small"
                            color={colors.textInverse}
                          />
                        ) : (
                          <Text style={pageStyles.primaryBtnText}>
                            Đăng nhập
                          </Text>
                        )}
                      </Pressable>
                    </View>
                  ) : (
                    <View style={pageStyles.formCard}>
                      <View style={pageStyles.fieldGroup}>
                        <Text style={pageStyles.fieldLabel}>Số điện thoại</Text>
                        <TextInput
                          value={phoneInput}
                          onChangeText={setPhoneInput}
                          keyboardType="phone-pad"
                          textContentType="telephoneNumber"
                          autoComplete="tel"
                          placeholder="09xx xxx xxx"
                          placeholderTextColor={colors.textMuted}
                          style={pageStyles.input}
                        />
                        {normalizedPhone.length >= 4 && (
                          <Text style={pageStyles.helperNote}>
                            {normalizedPhone}
                          </Text>
                        )}
                      </View>

                      {phoneOtpSentTo && (
                        <View style={pageStyles.fieldGroup}>
                          <Text style={pageStyles.fieldLabel}>Mã OTP 6 số</Text>
                          <TextInput
                            value={phoneOtpCode}
                            onChangeText={setPhoneOtpCode}
                            keyboardType="number-pad"
                            textContentType="oneTimeCode"
                            maxLength={6}
                            placeholder="000000"
                            placeholderTextColor={colors.textMuted}
                            style={[pageStyles.input, pageStyles.otpInput]}
                          />
                        </View>
                      )}

                      <View style={pageStyles.authBtnRow}>
                        <Pressable
                          onPress={() =>
                            void onSendPhoneOtp(phoneInput).then((res) => {
                              if (res.ok) {
                                setPhoneOtpSentTo(res.normalized);
                                setPhoneCooldown(60);
                              }
                            })
                          }
                          disabled={authLoading || phoneCooldown > 0}
                          style={({ pressed }) => [
                            phoneOtpSentTo
                              ? pageStyles.secondaryBtn
                              : pageStyles.primaryBtn,
                            (authLoading || phoneCooldown > 0) &&
                              pageStyles.disabled,
                            pressed && pageStyles.pressed,
                          ]}
                        >
                          <Text
                            style={
                              phoneOtpSentTo
                                ? pageStyles.secondaryBtnText
                                : pageStyles.primaryBtnText
                            }
                          >
                            {phoneCooldown > 0
                              ? `${phoneCooldown}s`
                              : phoneOtpSentTo
                                ? 'Gửi lại'
                                : 'Gửi mã OTP'}
                          </Text>
                        </Pressable>

                        {phoneOtpSentTo && (
                          <Pressable
                            onPress={() =>
                              void onVerifyPhoneOtp(
                                phoneOtpSentTo || phoneInput,
                                phoneOtpCode
                              ).then((ok) => {
                                if (ok) {
                                  setPhoneOtpCode('');
                                  setPhoneOtpSentTo(null);
                                }
                              })
                            }
                            disabled={authLoading}
                            style={({ pressed }) => [
                              pageStyles.primaryBtn,
                              authLoading && pageStyles.disabled,
                              pressed && pageStyles.pressed,
                            ]}
                          >
                            <Text style={pageStyles.primaryBtnText}>
                              Xác thực
                            </Text>
                          </Pressable>
                        )}
                      </View>
                    </View>
                  )}
                </View>
              )}

              {/* Sub-view: Sign Up */}
              {authView === 'signup' && (
                <View style={pageStyles.formCard}>
                  <View style={pageStyles.fieldGroup}>
                    <Text style={pageStyles.fieldLabel}>
                      Tên hiển thị / Studio
                    </Text>
                    <TextInput
                      value={signUpName}
                      onChangeText={setSignUpName}
                      placeholder="VD: Minh Anh Studio"
                      placeholderTextColor={colors.textMuted}
                      style={pageStyles.input}
                    />
                  </View>

                  <View style={pageStyles.fieldGroup}>
                    <Text style={pageStyles.fieldLabel}>
                      @username (tuỳ chọn)
                    </Text>
                    <TextInput
                      value={signUpUsername}
                      onChangeText={setSignUpUsername}
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholder="@minhanh"
                      placeholderTextColor={colors.textMuted}
                      style={pageStyles.input}
                    />
                  </View>

                  <View style={pageStyles.fieldGroup}>
                    <Text style={pageStyles.fieldLabel}>Email *</Text>
                    <TextInput
                      value={signUpEmail}
                      onChangeText={setSignUpEmail}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      textContentType="emailAddress"
                      autoComplete="email"
                      placeholder="studio@email.com"
                      placeholderTextColor={colors.textMuted}
                      style={pageStyles.input}
                    />
                  </View>

                  <View style={pageStyles.fieldGroup}>
                    <Text style={pageStyles.fieldLabel}>
                      Mật khẩu (tối thiểu 6 ký tự) *
                    </Text>
                    <TextInput
                      value={signUpPassword}
                      onChangeText={setSignUpPassword}
                      secureTextEntry
                      textContentType="newPassword"
                      autoComplete="new-password"
                      placeholder="••••••"
                      placeholderTextColor={colors.textMuted}
                      style={pageStyles.input}
                    />
                  </View>

                  <Pressable
                    onPress={() => void handleSignUpSubmit()}
                    disabled={authLoading}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      pageStyles.primaryBtn,
                      authLoading && pageStyles.disabled,
                      pressed && pageStyles.pressed,
                    ]}
                  >
                    {authLoading ? (
                      <ActivityIndicator
                        size="small"
                        color={colors.textInverse}
                      />
                    ) : (
                      <Text style={pageStyles.primaryBtnText}>
                        Tạo tài khoản Free
                      </Text>
                    )}
                  </Pressable>
                </View>
              )}

              {/* Sub-view: Passwordless Email OTP */}
              {authView === 'email_otp' && (
                <View style={pageStyles.formCard}>
                  <View style={pageStyles.fieldGroup}>
                    <Text style={pageStyles.fieldLabel}>Email nhận mã OTP</Text>
                    <TextInput
                      value={otpEmailInput}
                      onChangeText={setOtpEmailInput}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      textContentType="emailAddress"
                      placeholder="studio@email.com"
                      placeholderTextColor={colors.textMuted}
                      style={pageStyles.input}
                    />
                  </View>
                  {emailOtpSent && (
                    <View style={pageStyles.fieldGroup}>
                      <Text style={pageStyles.fieldLabel}>Mã OTP 6 số</Text>
                      <TextInput
                        value={emailOtpCode}
                        onChangeText={setEmailOtpCode}
                        keyboardType="number-pad"
                        textContentType="oneTimeCode"
                        maxLength={6}
                        placeholder="000000"
                        placeholderTextColor={colors.textMuted}
                        style={[pageStyles.input, pageStyles.otpInput]}
                      />
                    </View>
                  )}
                  <View style={pageStyles.authBtnRow}>
                    <Pressable
                      onPress={() =>
                        void onSendEmailOtp(otpEmailInput).then((ok) => {
                          if (ok) setEmailOtpSent(true);
                        })
                      }
                      disabled={authLoading}
                      style={({ pressed }) => [
                        emailOtpSent
                          ? pageStyles.secondaryBtn
                          : pageStyles.primaryBtn,
                        authLoading && pageStyles.disabled,
                        pressed && pageStyles.pressed,
                      ]}
                    >
                      <Text
                        style={
                          emailOtpSent
                            ? pageStyles.secondaryBtnText
                            : pageStyles.primaryBtnText
                        }
                      >
                        {emailOtpSent ? 'Gửi lại' : 'Gửi OTP Email'}
                      </Text>
                    </Pressable>
                    {emailOtpSent && (
                      <Pressable
                        onPress={() =>
                          void onVerifyEmailOtp(otpEmailInput, emailOtpCode).then(
                            (ok) => {
                              if (ok) {
                                setEmailOtpCode('');
                                setEmailOtpSent(false);
                              }
                            }
                          )
                        }
                        disabled={authLoading}
                        style={({ pressed }) => [
                          pageStyles.primaryBtn,
                          authLoading && pageStyles.disabled,
                          pressed && pageStyles.pressed,
                        ]}
                      >
                        <Text style={pageStyles.primaryBtnText}>Xác nhận</Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              )}

              {/* Sub-view: Password Reset */}
              {authView === 'reset' && (
                <View style={pageStyles.formCard}>
                  <View style={pageStyles.fieldGroup}>
                    <Text style={pageStyles.fieldLabel}>
                      Email hoặc @username
                    </Text>
                    <TextInput
                      value={identifier}
                      onChangeText={setIdentifier}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      placeholder="Nhập email hoặc @username"
                      placeholderTextColor={colors.textMuted}
                      style={pageStyles.input}
                    />
                  </View>
                  <Pressable
                    onPress={() =>
                      void onResetPassword(identifier).then((ok) => {
                        if (ok) setAuthView('signin');
                      })
                    }
                    disabled={authLoading}
                    style={({ pressed }) => [
                      pageStyles.primaryBtn,
                      authLoading && pageStyles.disabled,
                      pressed && pageStyles.pressed,
                    ]}
                  >
                    <Text style={pageStyles.primaryBtnText}>
                      Gửi email đặt lại mật khẩu
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          )}

          {/* ==================== VIEW 3: PROFILE EDITOR ==================== */}
          {screen === 'profile_edit' && (
            <View style={pageStyles.formCard}>
              <View style={pageStyles.fieldGroup}>
                <Text style={pageStyles.fieldLabel}>Tên hiển thị</Text>
                <TextInput
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Tên của bạn"
                  placeholderTextColor={colors.textMuted}
                  style={pageStyles.input}
                />
              </View>
              <View style={pageStyles.fieldGroup}>
                <Text style={pageStyles.fieldLabel}>@username</Text>
                <TextInput
                  value={editUsername}
                  onChangeText={setEditUsername}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="@ten_studio"
                  placeholderTextColor={colors.textMuted}
                  style={pageStyles.input}
                />
              </View>
              <View style={pageStyles.fieldGroup}>
                <Text style={pageStyles.fieldLabel}>Tên Studio</Text>
                <TextInput
                  value={editStudio}
                  onChangeText={setEditStudio}
                  placeholder="Tên Studio"
                  placeholderTextColor={colors.textMuted}
                  style={pageStyles.input}
                />
              </View>
              <View style={pageStyles.fieldGroup}>
                <Text style={pageStyles.fieldLabel}>SĐT / Zalo</Text>
                <TextInput
                  value={editPhoneOrZalo}
                  onChangeText={setEditPhoneOrZalo}
                  keyboardType="phone-pad"
                  placeholder="09xx xxx xxx"
                  placeholderTextColor={colors.textMuted}
                  style={pageStyles.input}
                />
              </View>
              <Pressable
                onPress={() => void handleSaveProfile()}
                disabled={authLoading}
                style={({ pressed }) => [
                  pageStyles.primaryBtn,
                  authLoading && pageStyles.disabled,
                  pressed && pageStyles.pressed,
                ]}
              >
                <Text style={pageStyles.primaryBtnText}>
                  {authLoading ? 'Đang lưu...' : 'Lưu hồ sơ'}
                </Text>
              </Pressable>
            </View>
          )}

          {/* ==================== VIEW 4: PRO PLAN & UPGRADE ==================== */}
          {screen === 'pro_upgrade' && (
            <View style={pageStyles.sectionStack}>
              <View style={pageStyles.planHeroCard}>
                <View style={pageStyles.profileNameRow}>
                  <Text style={pageStyles.planHeroTitle}>
                    {isPro ? 'Tài khoản đang ở gói PRO' : 'Gói hiện tại: FREE'}
                  </Text>
                  <View
                    style={[
                      pageStyles.planPill,
                      isPro && pageStyles.planPillPro,
                    ]}
                  >
                    <Text
                      style={[
                        pageStyles.planPillText,
                        isPro && pageStyles.planPillTextPro,
                      ]}
                    >
                      {isPro ? 'PRO' : 'FREE'}
                    </Text>
                  </View>
                </View>
                <Text style={pageStyles.planHeroSub}>
                  {user?.email || user?.phone
                    ? `Tài khoản: ${user.email || user.phone}`
                    : 'Bạn đang dùng chế độ khách. Đăng nhập tài khoản để đồng bộ và kích hoạt gói Pro.'}
                </Text>
                <View style={pageStyles.benefitList}>
                  {PRO_BENEFITS.map((item) => (
                    <View key={item} style={pageStyles.benefitRow}>
                      <CheckIcon size={15} color={colors.liveDark} />
                      <Text style={pageStyles.benefitText}>{item}</Text>
                    </View>
                  ))}
                </View>
              </View>

              <View style={pageStyles.formCard}>
                {!user ? (
                  <Pressable
                    onPress={() => {
                      onClearFeedback();
                      setAuthView('signin');
                      setScreen('auth');
                    }}
                    style={({ pressed }) => [
                      pageStyles.primaryBtn,
                      pressed && pageStyles.pressed,
                    ]}
                  >
                    <Text style={pageStyles.primaryBtnText}>
                      Đăng nhập để nâng cấp Pro
                    </Text>
                  </Pressable>
                ) : isPro ? (
                  <Pressable
                    onPress={() => void handleRefreshPlan()}
                    disabled={planRefreshing}
                    style={({ pressed }) => [
                      pageStyles.outlineBtn,
                      planRefreshing && pageStyles.disabled,
                      pressed && pageStyles.pressed,
                    ]}
                  >
                    <Text style={pageStyles.outlineBtnText}>
                      {planRefreshing ? 'Đang kiểm tra gói...' : 'Làm mới trạng thái gói Pro'}
                    </Text>
                  </Pressable>
                ) : (
                  <>
                    <Pressable
                      onPress={() => void Linking.openURL(WEB_PRO_PORTAL_URL)}
                      style={({ pressed }) => [
                        pageStyles.primaryBtn,
                        pressed && pageStyles.pressed,
                      ]}
                    >
                      <Text style={pageStyles.primaryBtnText}>
                        Đăng ký nâng cấp Pro trên Web
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void handleRefreshPlan()}
                      disabled={planRefreshing}
                      style={({ pressed }) => [
                        pageStyles.outlineBtn,
                        planRefreshing && pageStyles.disabled,
                        pressed && pageStyles.pressed,
                      ]}
                    >
                      <Text style={pageStyles.outlineBtnText}>
                        {planRefreshing
                          ? 'Đang kiểm tra trạng thái...'
                          : 'Đã nâng cấp? Làm mới gói ngay'}
                      </Text>
                    </Pressable>
                  </>
                )}
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

const pageStyles = StyleSheet.create({
  screenOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 4000,
    backgroundColor: colors.canvas,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 48,
  },
  flexRoot: {
    flex: 1,
  },
  topNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.canvas,
    gap: 10,
  },
  navBackBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.subtle,
    minHeight: 34,
    justifyContent: 'center',
  },
  navBackText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  navTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  navRightSpacer: {
    width: 78,
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    gap: 14,
  },
  sectionStack: {
    gap: 14,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: radii.lg,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  feedbackError: {
    backgroundColor: colors.errorSoft,
    borderColor: colors.errorBorder,
  },
  feedbackSuccess: {
    backgroundColor: colors.liveSoft,
    borderColor: colors.liveBorder,
  },
  feedbackInfo: {
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
  },
  feedbackIconCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  feedbackIconError: {
    backgroundColor: colors.error,
  },
  feedbackIconSuccess: {
    backgroundColor: colors.live,
  },
  feedbackIconInfo: {
    backgroundColor: colors.accent,
  },
  feedbackText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 19,
  },
  feedbackTextError: {
    color: colors.error,
  },
  feedbackTextSuccess: {
    color: colors.liveDark,
  },
  feedbackTextInfo: {
    color: colors.textPrimary,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCircleActive: {
    backgroundColor: colors.accent,
  },
  avatarInitial: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textInverse,
  },
  profileTextCol: {
    flex: 1,
    gap: 3,
  },
  profileNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  profileName: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
    flexShrink: 1,
  },
  planPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.subtle,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  planPillPro: {
    backgroundColor: colors.liveSoft,
    borderColor: colors.liveBorder,
  },
  planPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.textSecondary,
    letterSpacing: 0.4,
  },
  planPillTextPro: {
    color: colors.liveDark,
  },
  profileSub: {
    fontSize: 12.5,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  guestAuthCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 10,
  },
  oauthPrimaryBtn: {
    height: 48,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  oauthPrimaryText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 2,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: colors.subtle,
    borderRadius: radii.md,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    height: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: colors.surface,
    shadowColor: '#111110',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  segmentTextActive: {
    color: colors.textPrimary,
  },
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: 14,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  input: {
    height: 48,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 14,
    fontSize: 14.5,
    color: colors.textPrimary,
  },
  otpInput: {
    letterSpacing: 6,
    fontWeight: '800',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  helperNote: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.liveDark,
  },
  inlineLinksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  inlineLinkText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  authBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryBtn: {
    flex: 1,
    height: 48,
    borderRadius: radii.md,
    backgroundColor: colors.subtle,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  primaryBtn: {
    flex: 1,
    height: 48,
    borderRadius: radii.md,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  primaryBtnText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: colors.textInverse,
  },
  outlineBtn: {
    flex: 1,
    height: 48,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  outlineBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  actionRowSplit: {
    flexDirection: 'row',
    gap: 10,
  },
  splitBtnDanger: {
    height: 48,
    borderRadius: radii.md,
    backgroundColor: colors.errorSoft,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  splitBtnDangerText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: colors.error,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
  },
  listItemHighlight: {
    backgroundColor: colors.liveSoft,
    borderColor: colors.liveBorder,
  },
  subscriptionCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.md,
    gap: 12,
  },
  subscriptionCardPro: {
    backgroundColor: colors.liveSoft,
    borderColor: colors.liveBorder,
  },
  subscriptionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  planUpgradeRow: {
    borderColor: colors.borderStrong,
  },
  planIconBox: {
    backgroundColor: colors.subtle,
  },
  planHeroCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.lg,
    gap: 10,
  },
  planHeroTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.3,
    flex: 1,
  },
  planHeroSub: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
  },
  benefitList: {
    gap: 8,
    paddingTop: 4,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  benefitText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.textPrimary,
    lineHeight: 19,
  },
  listIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: colors.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listIconBoxHighlight: {
    backgroundColor: colors.live,
  },
  listTextCol: {
    flex: 1,
    gap: 2,
  },
  listItemTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  listItemTitleHighlight: {
    color: colors.liveDark,
  },
  listItemSub: {
    fontSize: 12.5,
    color: colors.textSecondary,
  },
  listItemSubHighlight: {
    color: colors.liveDark,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    paddingTop: 2,
  },
  metaText: {
    fontSize: 11.5,
    color: colors.textMuted,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.78,
  },
  disabled: {
    opacity: 0.55,
  },
});
