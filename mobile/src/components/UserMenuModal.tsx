import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AppleBrandIcon,
  CloseIcon,
  FacebookBrandIcon,
  GitHubBrandIcon,
  GoogleBrandIcon,
  RefreshIcon,
  UserProfileIcon,
} from './Icons';
import { normalizePhoneVN } from '../lib/authHelpers';
import { colors, radii, spacing } from '../theme/tokens';
import type {
  ProfileUpdatePayload,
  SignUpAccountPayload,
} from '../hooks/useAuthAndPlan';
import type {
  AuthUserSummary,
  OAuthProviderId,
  UserEntitlements,
} from '../types';

type SheetScreen = 'menu' | 'auth' | 'profile_edit';
type AuthView = 'signin' | 'signup' | 'email_otp' | 'reset';
type SignInMethod = 'account' | 'phone';

interface UserMenuModalProps {
  visible: boolean;
  user: AuthUserSummary | null;
  entitlements: UserEntitlements;
  authLoading: boolean;
  appVersion: string;
  appBuild: number;
  runtimeVersion: string | null;
  otaUpdateId: string | null;
  isEmbeddedLaunch: boolean;
  isCheckingOta: boolean;
  isDownloadingOta: boolean;
  isOtaUpdateReady: boolean;
  androidBottomInset?: number;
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
  onSignOut: () => Promise<void>;
  onOpenSessions: () => void;
  onCheckOtaUpdate: () => void;
  onApplyOtaUpdate: () => void;
  onClose: () => void;
}

export const UserMenuModal: React.FC<UserMenuModalProps> = ({
  visible,
  user,
  entitlements,
  authLoading,
  appVersion,
  appBuild,
  runtimeVersion,
  otaUpdateId,
  isEmbeddedLaunch,
  isCheckingOta,
  isDownloadingOta,
  isOtaUpdateReady,
  androidBottomInset = 0,
  onSignInIdentifier,
  onSignUpAccount,
  onSendPhoneOtp,
  onVerifyPhoneOtp,
  onSendEmailOtp,
  onVerifyEmailOtp,
  onResetPassword,
  onSignInOAuth,
  onUpdateProfile,
  onSignOut,
  onOpenSessions,
  onCheckOtaUpdate,
  onApplyOtaUpdate,
  onClose,
}) => {
  const [screen, setScreen] = useState<SheetScreen>('menu');
  const [authView, setAuthView] = useState<AuthView>('signin');
  const [signInMethod, setSignInMethod] = useState<SignInMethod>('account');

  // Sign in / reset / sign up
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [signUpName, setSignUpName] = useState('');
  const [signUpUsername, setSignUpUsername] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');

  // Phone OTP
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneOtpSentTo, setPhoneOtpSentTo] = useState<string | null>(null);
  const [phoneOtpCode, setPhoneOtpCode] = useState('');
  const [phoneCooldown, setPhoneCooldown] = useState(0);

  // Email OTP
  const [otpEmailInput, setOtpEmailInput] = useState('');
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpCode, setEmailOtpCode] = useState('');

  // Profile Editor
  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editStudio, setEditStudio] = useState('');
  const [editPhoneOrZalo, setEditPhoneOrZalo] = useState('');

  useEffect(() => {
    if (!visible) {
      setScreen('menu');
      setAuthView('signin');
    }
  }, [visible]);

  useEffect(() => {
    if (user) {
      setEditName(user.displayName || '');
      setEditUsername(user.username || '');
      setEditStudio(user.studioName || '');
      setEditPhoneOrZalo(user.phoneOrZalo || user.phone || '');
      setScreen('menu');
    }
  }, [user]);

  useEffect(() => {
    if (phoneCooldown <= 0) return;
    const t = setTimeout(() => setPhoneCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [phoneCooldown]);

  const otaBusy = isCheckingOta || isDownloadingOta;
  const isPro = entitlements.plan === 'pro';
  const normalizedPhone = normalizePhoneVN(phoneInput);

  const sheetTitle =
    screen === 'profile_edit'
      ? 'Sửa hồ sơ'
      : screen === 'auth'
        ? authView === 'signup'
          ? 'Tạo tài khoản'
          : authView === 'email_otp'
            ? 'OTP qua Email'
            : authView === 'reset'
              ? 'Khôi phục mật khẩu'
              : 'Đăng nhập'
        : 'Tài khoản';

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

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={menuStyles.backdrop}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityLabel="Đóng"
          onPress={onClose}
        />

        <View
          style={[
            menuStyles.sheet,
            {
              paddingBottom:
                Platform.OS === 'android'
                  ? Math.max(24, androidBottomInset + 12)
                  : spacing.xl,
            },
          ]}
        >
          <View style={menuStyles.handle} />

          {/* Clean Sheet Top Bar */}
          <View style={menuStyles.headerRow}>
            <View style={menuStyles.headerLeftGroup}>
              {screen !== 'menu' && (
                <Pressable
                  onPress={() => {
                    if (screen === 'auth' && authView !== 'signin') {
                      setAuthView('signin');
                    } else {
                      setScreen('menu');
                    }
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    menuStyles.backPillBtn,
                    pressed && menuStyles.pressed,
                  ]}
                >
                  <Text style={menuStyles.backPillText}>← Quay lại</Text>
                </Pressable>
              )}
              <Text style={menuStyles.title}>{sheetTitle}</Text>
            </View>

            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              style={({ pressed }) => [
                menuStyles.closeBtn,
                pressed && menuStyles.pressed,
              ]}
            >
              <CloseIcon size={18} color={colors.textPrimary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={menuStyles.scrollBody}
          >
            {/* ==================== SCREEN 1: ACCOUNT MENU ==================== */}
            {screen === 'menu' && (
              <>
                <View style={menuStyles.profileCard}>
                  <View
                    style={[
                      menuStyles.avatarCircle,
                      Boolean(user) && menuStyles.avatarCircleActive,
                    ]}
                  >
                    {user ? (
                      <Text style={menuStyles.avatarInitial}>
                        {user.displayName.charAt(0).toUpperCase()}
                      </Text>
                    ) : (
                      <UserProfileIcon size={20} color={colors.textPrimary} />
                    )}
                  </View>

                  <View style={menuStyles.profileTextCol}>
                    <View style={menuStyles.profileNameRow}>
                      <Text style={menuStyles.profileName} numberOfLines={1}>
                        {user ? user.displayName : 'Chế độ khách'}
                      </Text>
                      <View
                        style={[
                          menuStyles.planPill,
                          isPro && menuStyles.planPillPro,
                        ]}
                      >
                        <Text
                          style={[
                            menuStyles.planPillText,
                            isPro && menuStyles.planPillTextPro,
                          ]}
                        >
                          {isPro ? 'PRO' : 'FREE'}
                        </Text>
                      </View>
                    </View>

                    <Text style={menuStyles.profileSub} numberOfLines={1}>
                      {user
                        ? [
                            user.username ? `@${user.username}` : null,
                            user.email || user.phone || null,
                          ]
                            .filter(Boolean)
                            .join(' • ')
                        : `Tối đa ${entitlements.maxActiveSessions} phiên`}
                    </Text>
                  </View>
                </View>

                {!user ? (
                  <Pressable
                    onPress={() => {
                      setAuthView('signin');
                      setScreen('auth');
                    }}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      menuStyles.primaryLaunchBtn,
                      pressed && menuStyles.pressed,
                    ]}
                  >
                    <Text style={menuStyles.primaryLaunchBtnText}>
                      Đăng nhập / Tạo tài khoản
                    </Text>
                    <Text style={menuStyles.primaryLaunchBtnSub}>
                      Email • @username • SĐT • Google • OAuth
                    </Text>
                  </Pressable>
                ) : (
                  <View style={menuStyles.actionRowSplit}>
                    <Pressable
                      onPress={() => setScreen('profile_edit')}
                      style={({ pressed }) => [
                        menuStyles.splitBtn,
                        pressed && menuStyles.pressed,
                      ]}
                    >
                      <Text style={menuStyles.splitBtnText}>Sửa hồ sơ</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void onSignOut()}
                      disabled={authLoading}
                      style={({ pressed }) => [
                        menuStyles.splitBtnDanger,
                        pressed && menuStyles.pressed,
                      ]}
                    >
                      <Text style={menuStyles.splitBtnDangerText}>
                        Đăng xuất
                      </Text>
                    </Pressable>
                  </View>
                )}

                <Pressable
                  onPress={() => {
                    onClose();
                    onOpenSessions();
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    menuStyles.listItem,
                    pressed && menuStyles.pressed,
                  ]}
                >
                  <View style={menuStyles.listTextCol}>
                    <Text style={menuStyles.listItemTitle}>Phiên chụp</Text>
                    <Text style={menuStyles.listItemSub}>
                      {isPro
                        ? `Pro • Tối đa ${entitlements.maxActiveSessions} phiên`
                        : 'Free • Tối đa 1 phiên'}
                    </Text>
                  </View>
                </Pressable>

                <Pressable
                  onPress={() =>
                    isOtaUpdateReady ? onApplyOtaUpdate() : onCheckOtaUpdate()
                  }
                  disabled={otaBusy}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    menuStyles.listItem,
                    isOtaUpdateReady && menuStyles.listItemHighlight,
                    pressed && menuStyles.pressed,
                    otaBusy && menuStyles.disabled,
                  ]}
                >
                  <View
                    style={[
                      menuStyles.listIconBox,
                      isOtaUpdateReady && menuStyles.listIconBoxHighlight,
                    ]}
                  >
                    <RefreshIcon
                      size={17}
                      color={
                        isOtaUpdateReady
                          ? colors.textInverse
                          : colors.textPrimary
                      }
                    />
                  </View>
                  <View style={menuStyles.listTextCol}>
                    <Text
                      style={[
                        menuStyles.listItemTitle,
                        isOtaUpdateReady && menuStyles.listItemTitleHighlight,
                      ]}
                    >
                      {isOtaUpdateReady
                        ? 'Áp dụng bản cập nhật mới'
                        : 'Kiểm tra bản cập nhật mới nhất'}
                    </Text>
                    <Text
                      style={[
                        menuStyles.listItemSub,
                        isOtaUpdateReady && menuStyles.listItemSubHighlight,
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

                <View style={menuStyles.metaRow}>
                  <Text style={menuStyles.metaText}>
                    v{appVersion} ({appBuild})
                  </Text>
                  <Text style={menuStyles.metaText}>
                    Runtime {runtimeVersion || appVersion}
                  </Text>
                </View>
              </>
            )}

            {/* ==================== SCREEN 2: CLEAN AUTH FLOW ==================== */}
            {screen === 'auth' && authView === 'signin' && (
              <View style={menuStyles.authStack}>
                {/* 1. Primary Google OAuth */}
                <Pressable
                  onPress={() => void onSignInOAuth('google')}
                  disabled={authLoading}
                  style={({ pressed }) => [
                    menuStyles.oauthPrimaryBtn,
                    pressed && menuStyles.pressed,
                  ]}
                >
                  <GoogleBrandIcon size={18} />
                  <Text style={menuStyles.oauthPrimaryText}>
                    Tiếp tục với Google
                  </Text>
                </Pressable>

                {/* 2. Secondary OAuth row: Apple, Facebook, GitHub */}
                <View style={menuStyles.oauthSecondaryRow}>
                  <Pressable
                    onPress={() => void onSignInOAuth('apple')}
                    disabled={authLoading}
                    style={({ pressed }) => [
                      menuStyles.oauthChipBtn,
                      pressed && menuStyles.pressed,
                    ]}
                  >
                    <AppleBrandIcon size={16} color={colors.textPrimary} />
                    <Text style={menuStyles.oauthChipText}>Apple</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void onSignInOAuth('facebook')}
                    disabled={authLoading}
                    style={({ pressed }) => [
                      menuStyles.oauthChipBtn,
                      pressed && menuStyles.pressed,
                    ]}
                  >
                    <FacebookBrandIcon size={16} />
                    <Text style={menuStyles.oauthChipText}>Facebook</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void onSignInOAuth('github')}
                    disabled={authLoading}
                    style={({ pressed }) => [
                      menuStyles.oauthChipBtn,
                      pressed && menuStyles.pressed,
                    ]}
                  >
                    <GitHubBrandIcon size={16} color={colors.textPrimary} />
                    <Text style={menuStyles.oauthChipText}>GitHub</Text>
                  </Pressable>
                </View>

                <View style={menuStyles.dividerRow}>
                  <View style={menuStyles.dividerLine} />
                  <Text style={menuStyles.dividerText}>hoặc</Text>
                  <View style={menuStyles.dividerLine} />
                </View>

                {/* 3. Single clean switcher: Tài khoản vs Số điện thoại */}
                <View style={menuStyles.segmentTrack}>
                  <Pressable
                    onPress={() => setSignInMethod('account')}
                    style={[
                      menuStyles.segmentBtn,
                      signInMethod === 'account' && menuStyles.segmentBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        menuStyles.segmentText,
                        signInMethod === 'account' &&
                          menuStyles.segmentTextActive,
                      ]}
                    >
                      Email / Tài khoản
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setSignInMethod('phone')}
                    style={[
                      menuStyles.segmentBtn,
                      signInMethod === 'phone' && menuStyles.segmentBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        menuStyles.segmentText,
                        signInMethod === 'phone' && menuStyles.segmentTextActive,
                      ]}
                    >
                      Số điện thoại
                    </Text>
                  </Pressable>
                </View>

                {signInMethod === 'account' ? (
                  <View style={menuStyles.formCard}>
                    <TextInput
                      value={identifier}
                      onChangeText={setIdentifier}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      placeholder="Email hoặc @username"
                      placeholderTextColor={colors.textMuted}
                      style={menuStyles.input}
                    />
                    <TextInput
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry
                      placeholder="Mật khẩu"
                      placeholderTextColor={colors.textMuted}
                      style={menuStyles.input}
                    />

                    <View style={menuStyles.inlineLinksRow}>
                      <Pressable onPress={() => setAuthView('email_otp')}>
                        <Text style={menuStyles.inlineLinkText}>
                          Dùng OTP Email
                        </Text>
                      </Pressable>
                      <Pressable onPress={() => setAuthView('reset')}>
                        <Text style={menuStyles.inlineLinkText}>
                          Quên mật khẩu?
                        </Text>
                      </Pressable>
                    </View>

                    <Pressable
                      onPress={() => void handleSignInSubmit()}
                      disabled={authLoading}
                      style={({ pressed }) => [
                        menuStyles.primaryBtn,
                        authLoading && menuStyles.disabled,
                        pressed && menuStyles.pressed,
                      ]}
                    >
                      {authLoading ? (
                        <ActivityIndicator
                          size="small"
                          color={colors.textInverse}
                        />
                      ) : (
                        <Text style={menuStyles.primaryBtnText}>Đăng nhập</Text>
                      )}
                    </Pressable>
                  </View>
                ) : (
                  <View style={menuStyles.formCard}>
                    <TextInput
                      value={phoneInput}
                      onChangeText={setPhoneInput}
                      keyboardType="phone-pad"
                      placeholder="Số điện thoại (09xx...)"
                      placeholderTextColor={colors.textMuted}
                      style={menuStyles.input}
                    />
                    {normalizedPhone.length >= 4 && (
                      <Text style={menuStyles.helperNote}>
                        {normalizedPhone}
                      </Text>
                    )}

                    {phoneOtpSentTo && (
                      <TextInput
                        value={phoneOtpCode}
                        onChangeText={setPhoneOtpCode}
                        keyboardType="number-pad"
                        maxLength={6}
                        placeholder="Mã OTP 6 số"
                        placeholderTextColor={colors.textMuted}
                        style={[menuStyles.input, menuStyles.otpInput]}
                      />
                    )}

                    <View style={menuStyles.authBtnRow}>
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
                            ? menuStyles.secondaryBtn
                            : menuStyles.primaryBtn,
                          (authLoading || phoneCooldown > 0) &&
                            menuStyles.disabled,
                          pressed && menuStyles.pressed,
                        ]}
                      >
                        <Text
                          style={
                            phoneOtpSentTo
                              ? menuStyles.secondaryBtnText
                              : menuStyles.primaryBtnText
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
                            menuStyles.primaryBtn,
                            authLoading && menuStyles.disabled,
                            pressed && menuStyles.pressed,
                          ]}
                        >
                          <Text style={menuStyles.primaryBtnText}>
                            Xác thực
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                )}

                <Pressable
                  onPress={() => setAuthView('signup')}
                  style={menuStyles.footerSwitchBtn}
                >
                  <Text style={menuStyles.footerSwitchMuted}>
                    Chưa có tài khoản?{' '}
                    <Text style={menuStyles.footerSwitchStrong}>
                      Đăng ký ngay
                    </Text>
                  </Text>
                </Pressable>
              </View>
            )}

            {/* Sub-view: Sign Up */}
            {screen === 'auth' && authView === 'signup' && (
              <View style={menuStyles.formCard}>
                <TextInput
                  value={signUpName}
                  onChangeText={setSignUpName}
                  placeholder="Tên hiển thị / Studio"
                  placeholderTextColor={colors.textMuted}
                  style={menuStyles.input}
                />
                <TextInput
                  value={signUpUsername}
                  onChangeText={setSignUpUsername}
                  autoCapitalize="none"
                  placeholder="@username (tuỳ chọn)"
                  placeholderTextColor={colors.textMuted}
                  style={menuStyles.input}
                />
                <TextInput
                  value={signUpEmail}
                  onChangeText={setSignUpEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="Email *"
                  placeholderTextColor={colors.textMuted}
                  style={menuStyles.input}
                />
                <TextInput
                  value={signUpPassword}
                  onChangeText={setSignUpPassword}
                  secureTextEntry
                  placeholder="Mật khẩu (>= 6 ký tự) *"
                  placeholderTextColor={colors.textMuted}
                  style={menuStyles.input}
                />
                <Pressable
                  onPress={() => void handleSignUpSubmit()}
                  disabled={authLoading}
                  style={({ pressed }) => [
                    menuStyles.primaryBtn,
                    authLoading && menuStyles.disabled,
                    pressed && menuStyles.pressed,
                  ]}
                >
                  <Text style={menuStyles.primaryBtnText}>
                    {authLoading ? 'Đang tạo...' : 'Tạo tài khoản Free'}
                  </Text>
                </Pressable>
              </View>
            )}

            {/* Sub-view: Passwordless Email OTP */}
            {screen === 'auth' && authView === 'email_otp' && (
              <View style={menuStyles.formCard}>
                <TextInput
                  value={otpEmailInput}
                  onChangeText={setOtpEmailInput}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="Email nhận mã OTP"
                  placeholderTextColor={colors.textMuted}
                  style={menuStyles.input}
                />
                {emailOtpSent && (
                  <TextInput
                    value={emailOtpCode}
                    onChangeText={setEmailOtpCode}
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder="Mã OTP 6 số"
                    placeholderTextColor={colors.textMuted}
                    style={[menuStyles.input, menuStyles.otpInput]}
                  />
                )}
                <View style={menuStyles.authBtnRow}>
                  <Pressable
                    onPress={() =>
                      void onSendEmailOtp(otpEmailInput).then((ok) => {
                        if (ok) setEmailOtpSent(true);
                      })
                    }
                    disabled={authLoading}
                    style={({ pressed }) => [
                      emailOtpSent
                        ? menuStyles.secondaryBtn
                        : menuStyles.primaryBtn,
                      authLoading && menuStyles.disabled,
                      pressed && menuStyles.pressed,
                    ]}
                  >
                    <Text
                      style={
                        emailOtpSent
                          ? menuStyles.secondaryBtnText
                          : menuStyles.primaryBtnText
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
                        menuStyles.primaryBtn,
                        authLoading && menuStyles.disabled,
                        pressed && menuStyles.pressed,
                      ]}
                    >
                      <Text style={menuStyles.primaryBtnText}>Xác nhận</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            )}

            {/* Sub-view: Password Reset */}
            {screen === 'auth' && authView === 'reset' && (
              <View style={menuStyles.formCard}>
                <TextInput
                  value={identifier}
                  onChangeText={setIdentifier}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="Email hoặc @username"
                  placeholderTextColor={colors.textMuted}
                  style={menuStyles.input}
                />
                <Pressable
                  onPress={() =>
                    void onResetPassword(identifier).then((ok) => {
                      if (ok) setAuthView('signin');
                    })
                  }
                  disabled={authLoading}
                  style={({ pressed }) => [
                    menuStyles.primaryBtn,
                    authLoading && menuStyles.disabled,
                    pressed && menuStyles.pressed,
                  ]}
                >
                  <Text style={menuStyles.primaryBtnText}>
                    Gửi email đặt lại mật khẩu
                  </Text>
                </Pressable>
              </View>
            )}

            {/* ==================== SCREEN 3: PROFILE EDITOR ==================== */}
            {screen === 'profile_edit' && (
              <View style={menuStyles.formCard}>
                <TextInput
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Tên hiển thị"
                  placeholderTextColor={colors.textMuted}
                  style={menuStyles.input}
                />
                <TextInput
                  value={editUsername}
                  onChangeText={setEditUsername}
                  autoCapitalize="none"
                  placeholder="@username"
                  placeholderTextColor={colors.textMuted}
                  style={menuStyles.input}
                />
                <TextInput
                  value={editStudio}
                  onChangeText={setEditStudio}
                  placeholder="Tên Studio"
                  placeholderTextColor={colors.textMuted}
                  style={menuStyles.input}
                />
                <TextInput
                  value={editPhoneOrZalo}
                  onChangeText={setEditPhoneOrZalo}
                  keyboardType="phone-pad"
                  placeholder="SĐT / Zalo"
                  placeholderTextColor={colors.textMuted}
                  style={menuStyles.input}
                />
                <Pressable
                  onPress={() => void handleSaveProfile()}
                  disabled={authLoading}
                  style={({ pressed }) => [
                    menuStyles.primaryBtn,
                    authLoading && menuStyles.disabled,
                    pressed && menuStyles.pressed,
                  ]}
                >
                  <Text style={menuStyles.primaryBtnText}>
                    {authLoading ? 'Đang lưu...' : 'Lưu hồ sơ'}
                  </Text>
                </Pressable>
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const menuStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  sheet: {
    maxHeight: '88%',
    backgroundColor: colors.canvas,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    gap: 12,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
    marginBottom: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  headerLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  backPillBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.subtle,
  },
  backPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    gap: 12,
    paddingBottom: spacing.sm,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCircleActive: {
    backgroundColor: colors.accent,
  },
  avatarInitial: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.textInverse,
  },
  profileTextCol: {
    flex: 1,
    gap: 2,
  },
  profileNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  profileName: {
    fontSize: 15,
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
    fontSize: 12,
    color: colors.textSecondary,
  },
  primaryLaunchBtn: {
    backgroundColor: colors.accent,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 2,
  },
  primaryLaunchBtnText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: colors.textInverse,
  },
  primaryLaunchBtnSub: {
    fontSize: 11.5,
    color: colors.textInverseMuted,
  },
  authStack: {
    gap: 12,
  },
  oauthPrimaryBtn: {
    height: 46,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  oauthPrimaryText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  oauthSecondaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  oauthChipBtn: {
    flex: 1,
    height: 42,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  oauthChipText: {
    fontSize: 12.5,
    fontWeight: '600',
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
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.textMuted,
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: colors.subtle,
    borderRadius: radii.md,
    padding: 3,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    height: 36,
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
    fontSize: 12.5,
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
    padding: spacing.md,
    gap: 10,
  },
  input: {
    height: 46,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 13,
    fontSize: 14,
    color: colors.textPrimary,
  },
  otpInput: {
    letterSpacing: 6,
    fontWeight: '800',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  helperNote: {
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.liveDark,
    marginTop: -4,
  },
  inlineLinksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  inlineLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  authBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  secondaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: radii.md,
    backgroundColor: colors.subtle,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  secondaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  primaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: radii.md,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textInverse,
  },
  footerSwitchBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  footerSwitchMuted: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  footerSwitchStrong: {
    fontWeight: '800',
    color: colors.textPrimary,
  },
  actionRowSplit: {
    flexDirection: 'row',
    gap: 8,
  },
  splitBtn: {
    flex: 1,
    height: 44,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  splitBtnDanger: {
    height: 44,
    borderRadius: radii.lg,
    backgroundColor: colors.errorSoft,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  splitBtnDangerText: {
    fontSize: 13,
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
    paddingVertical: 13,
  },
  listItemHighlight: {
    backgroundColor: colors.liveSoft,
    borderColor: colors.liveBorder,
  },
  listIconBox: {
    width: 36,
    height: 36,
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
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  listItemTitleHighlight: {
    color: colors.liveDark,
  },
  listItemSub: {
    fontSize: 12,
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
