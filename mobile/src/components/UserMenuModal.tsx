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
  MailIcon,
  PhoneIcon,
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

type AuthChannelTab = 'account' | 'phone' | 'email_otp';
type AccountSubMode = 'signin' | 'signup' | 'reset';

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
  const [channelTab, setChannelTab] = useState<AuthChannelTab>('account');
  const [accountMode, setAccountMode] = useState<AccountSubMode>('signin');

  // Account / Email credentials
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpUsername, setSignUpUsername] = useState('');
  const [signUpName, setSignUpName] = useState('');
  const [signUpStudio, setSignUpStudio] = useState('');

  // Phone OTP
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneOtpSentTo, setPhoneOtpSentTo] = useState<string | null>(null);
  const [phoneOtpCode, setPhoneOtpCode] = useState('');
  const [phoneCooldown, setPhoneCooldown] = useState(0);

  // Email OTP
  const [otpEmailInput, setOtpEmailInput] = useState('');
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpCode, setEmailOtpCode] = useState('');

  // Profile editor when signed in
  const [editingProfile, setEditingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editStudio, setEditStudio] = useState('');
  const [editPhoneOrZalo, setEditPhoneOrZalo] = useState('');

  useEffect(() => {
    if (user) {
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

  const otaBusy = isCheckingOta || isDownloadingOta;
  const isPro = entitlements.plan === 'pro';
  const normalizedPhonePreview = normalizePhoneVN(phoneInput);

  const handleAccountSubmit = async () => {
    if (accountMode === 'signin') {
      const ok = await onSignInIdentifier(identifier, password);
      if (ok) {
        setPassword('');
      }
      return;
    }
    if (accountMode === 'signup') {
      const ok = await onSignUpAccount({
        email: signUpEmail,
        password,
        displayName: signUpName,
        username: signUpUsername,
        studioName: signUpStudio,
      });
      if (ok) {
        setPassword('');
      }
      return;
    }
    await onResetPassword(identifier);
  };

  const handleSendPhoneOtpPress = async () => {
    const res = await onSendPhoneOtp(phoneInput);
    if (res.ok) {
      setPhoneOtpSentTo(res.normalized);
      setPhoneCooldown(60);
    }
  };

  const handleVerifyPhoneOtpPress = async () => {
    const ok = await onVerifyPhoneOtp(phoneOtpSentTo || phoneInput, phoneOtpCode);
    if (ok) {
      setPhoneOtpCode('');
      setPhoneOtpSentTo(null);
    }
  };

  const handleSendEmailOtpPress = async () => {
    const ok = await onSendEmailOtp(otpEmailInput);
    if (ok) {
      setEmailOtpSent(true);
    }
  };

  const handleVerifyEmailOtpPress = async () => {
    const ok = await onVerifyEmailOtp(otpEmailInput, emailOtpCode);
    if (ok) {
      setEmailOtpCode('');
      setEmailOtpSent(false);
    }
  };

  const handleSaveProfilePress = async () => {
    const ok = await onUpdateProfile({
      displayName: editName,
      username: editUsername,
      studioName: editStudio,
      phoneOrZalo: editPhoneOrZalo,
    });
    if (ok) {
      setEditingProfile(false);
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
          accessibilityLabel="Đóng thông tin tài khoản"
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

          <View style={menuStyles.headerRow}>
            <View style={menuStyles.headerTitleCol}>
              <Text style={menuStyles.title}>Tài khoản</Text>
            </View>

            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Đóng thông tin tài khoản"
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
            {/* Identity & Plan Card */}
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
                  <UserProfileIcon size={22} color={colors.textPrimary} />
                )}
              </View>

              <View style={menuStyles.profileTextCol}>
                <View style={menuStyles.profileNameRow}>
                  <Text style={menuStyles.profileName} numberOfLines={1}>
                    {user ? user.displayName : 'Chế độ khách (Guest)'}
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
                        user.studioName || null,
                      ]
                        .filter(Boolean)
                        .join(' • ')
                    : `Free (${entitlements.maxActiveSessions} phiên) • Đăng nhập để đồng bộ`}
                </Text>
              </View>
            </View>

            {/* Full Auth Section (when signed out) */}
            {!user ? (
              <View style={menuStyles.authBox}>
                {/* Method Selector Tabs */}
                <View style={menuStyles.channelTabBar}>
                  <Pressable
                    onPress={() => setChannelTab('account')}
                    style={[
                      menuStyles.channelTabBtn,
                      channelTab === 'account' && menuStyles.channelTabBtnActive,
                    ]}
                  >
                    <UserProfileIcon
                      size={13}
                      color={
                        channelTab === 'account'
                          ? colors.textPrimary
                          : colors.textSecondary
                      }
                    />
                    <Text
                      style={[
                        menuStyles.channelTabText,
                        channelTab === 'account' &&
                          menuStyles.channelTabTextActive,
                      ]}
                    >
                      Tài khoản
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setChannelTab('phone')}
                    style={[
                      menuStyles.channelTabBtn,
                      channelTab === 'phone' && menuStyles.channelTabBtnActive,
                    ]}
                  >
                    <PhoneIcon
                      size={13}
                      color={
                        channelTab === 'phone'
                          ? colors.textPrimary
                          : colors.textSecondary
                      }
                    />
                    <Text
                      style={[
                        menuStyles.channelTabText,
                        channelTab === 'phone' &&
                          menuStyles.channelTabTextActive,
                      ]}
                    >
                      SĐT OTP
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setChannelTab('email_otp')}
                    style={[
                      menuStyles.channelTabBtn,
                      channelTab === 'email_otp' &&
                        menuStyles.channelTabBtnActive,
                    ]}
                  >
                    <MailIcon
                      size={13}
                      color={
                        channelTab === 'email_otp'
                          ? colors.textPrimary
                          : colors.textSecondary
                      }
                    />
                    <Text
                      style={[
                        menuStyles.channelTabText,
                        channelTab === 'email_otp' &&
                          menuStyles.channelTabTextActive,
                      ]}
                    >
                      OTP Email
                    </Text>
                  </Pressable>
                </View>

                {/* Tab 1: Account / Email + Password */}
                {channelTab === 'account' && (
                  <View style={menuStyles.formStack}>
                    <View style={menuStyles.subModeRow}>
                      {(
                        [
                          { id: 'signin', label: 'Đăng nhập' },
                          { id: 'signup', label: 'Đăng ký' },
                          { id: 'reset', label: 'Quên MK' },
                        ] as const
                      ).map((item) => (
                        <Pressable
                          key={item.id}
                          onPress={() => setAccountMode(item.id)}
                          style={[
                            menuStyles.subModePill,
                            accountMode === item.id &&
                              menuStyles.subModePillActive,
                          ]}
                        >
                          <Text
                            style={[
                              menuStyles.subModeText,
                              accountMode === item.id &&
                                menuStyles.subModeTextActive,
                            ]}
                          >
                            {item.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>

                    {accountMode === 'signup' ? (
                      <>
                        <TextInput
                          value={signUpName}
                          onChangeText={setSignUpName}
                          placeholder="Họ tên / Tên nhiếp ảnh gia"
                          placeholderTextColor={colors.textMuted}
                          style={menuStyles.input}
                        />
                        <View style={menuStyles.twoColInputs}>
                          <TextInput
                            value={signUpUsername}
                            onChangeText={setSignUpUsername}
                            autoCapitalize="none"
                            placeholder="@username (tuỳ chọn)"
                            placeholderTextColor={colors.textMuted}
                            style={[menuStyles.input, menuStyles.halfInput]}
                          />
                          <TextInput
                            value={signUpStudio}
                            onChangeText={setSignUpStudio}
                            placeholder="Tên Studio"
                            placeholderTextColor={colors.textMuted}
                            style={[menuStyles.input, menuStyles.halfInput]}
                          />
                        </View>
                        <TextInput
                          value={signUpEmail}
                          onChangeText={setSignUpEmail}
                          autoCapitalize="none"
                          keyboardType="email-address"
                          placeholder="Email đăng ký *"
                          placeholderTextColor={colors.textMuted}
                          style={menuStyles.input}
                        />
                        <TextInput
                          value={password}
                          onChangeText={setPassword}
                          secureTextEntry
                          placeholder="Mật khẩu (tối thiểu 6 ký tự) *"
                          placeholderTextColor={colors.textMuted}
                          style={menuStyles.input}
                        />
                      </>
                    ) : (
                      <>
                        <TextInput
                          value={identifier}
                          onChangeText={setIdentifier}
                          autoCapitalize="none"
                          keyboardType="email-address"
                          placeholder={
                            accountMode === 'reset'
                              ? 'Email hoặc @username cần khôi phục'
                              : 'Email, @username hoặc SĐT'
                          }
                          placeholderTextColor={colors.textMuted}
                          style={menuStyles.input}
                        />
                        {accountMode === 'signin' && (
                          <TextInput
                            value={password}
                            onChangeText={setPassword}
                            secureTextEntry
                            placeholder="Mật khẩu"
                            placeholderTextColor={colors.textMuted}
                            style={menuStyles.input}
                          />
                        )}
                      </>
                    )}

                    <Pressable
                      onPress={() => void handleAccountSubmit()}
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
                        <Text style={menuStyles.primaryBtnText}>
                          {accountMode === 'signin'
                            ? 'Đăng nhập tài khoản'
                            : accountMode === 'signup'
                              ? 'Tạo tài khoản Free'
                              : 'Gửi email đặt lại mật khẩu'}
                        </Text>
                      )}
                    </Pressable>
                  </View>
                )}

                {/* Tab 2: Phone OTP */}
                {channelTab === 'phone' && (
                  <View style={menuStyles.formStack}>
                    <TextInput
                      value={phoneInput}
                      onChangeText={setPhoneInput}
                      keyboardType="phone-pad"
                      placeholder="Số điện thoại VN (vd: 0912 345 678)"
                      placeholderTextColor={colors.textMuted}
                      style={menuStyles.input}
                    />
                    {normalizedPhonePreview.length >= 4 && (
                      <Text style={menuStyles.helperNote}>
                        Chuẩn quốc tế: {normalizedPhonePreview}
                      </Text>
                    )}

                    {phoneOtpSentTo && (
                      <TextInput
                        value={phoneOtpCode}
                        onChangeText={setPhoneOtpCode}
                        keyboardType="number-pad"
                        maxLength={6}
                        placeholder="Nhập mã OTP 6 chữ số"
                        placeholderTextColor={colors.textMuted}
                        style={[menuStyles.input, menuStyles.otpInput]}
                      />
                    )}

                    <View style={menuStyles.authBtnRow}>
                      <Pressable
                        onPress={() => void handleSendPhoneOtpPress()}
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
                            ? `Gửi lại (${phoneCooldown}s)`
                            : phoneOtpSentTo
                              ? 'Gửi lại OTP'
                              : 'Gửi mã OTP SMS'}
                        </Text>
                      </Pressable>

                      {phoneOtpSentTo && (
                        <Pressable
                          onPress={() => void handleVerifyPhoneOtpPress()}
                          disabled={authLoading}
                          style={({ pressed }) => [
                            menuStyles.primaryBtn,
                            authLoading && menuStyles.disabled,
                            pressed && menuStyles.pressed,
                          ]}
                        >
                          <Text style={menuStyles.primaryBtnText}>
                            Xác thực SĐT
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                )}

                {/* Tab 3: Passwordless Email OTP */}
                {channelTab === 'email_otp' && (
                  <View style={menuStyles.formStack}>
                    <TextInput
                      value={otpEmailInput}
                      onChangeText={setOtpEmailInput}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      placeholder="Nhập email để nhận mã OTP 6 số"
                      placeholderTextColor={colors.textMuted}
                      style={menuStyles.input}
                    />
                    {emailOtpSent && (
                      <TextInput
                        value={emailOtpCode}
                        onChangeText={setEmailOtpCode}
                        keyboardType="number-pad"
                        maxLength={6}
                        placeholder="Nhập mã OTP từ hộp thư"
                        placeholderTextColor={colors.textMuted}
                        style={[menuStyles.input, menuStyles.otpInput]}
                      />
                    )}
                    <View style={menuStyles.authBtnRow}>
                      <Pressable
                        onPress={() => void handleSendEmailOtpPress()}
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
                          {emailOtpSent ? 'Gửi lại OTP' : 'Gửi OTP qua Email'}
                        </Text>
                      </Pressable>
                      {emailOtpSent && (
                        <Pressable
                          onPress={() => void handleVerifyEmailOtpPress()}
                          disabled={authLoading}
                          style={({ pressed }) => [
                            menuStyles.primaryBtn,
                            authLoading && menuStyles.disabled,
                            pressed && menuStyles.pressed,
                          ]}
                        >
                          <Text style={menuStyles.primaryBtnText}>
                            Xác nhận OTP
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                )}

                {/* OAuth Providers Divider + Buttons */}
                <View style={menuStyles.oauthDividerRow}>
                  <View style={menuStyles.oauthDividerLine} />
                  <Text style={menuStyles.oauthDividerText}>
                    HOẶC ĐĂNG NHẬP NHANH
                  </Text>
                  <View style={menuStyles.oauthDividerLine} />
                </View>

                <View style={menuStyles.oauthGrid}>
                  <Pressable
                    onPress={() => void onSignInOAuth('google')}
                    disabled={authLoading}
                    accessibilityRole="button"
                    accessibilityLabel="Đăng nhập bằng Google"
                    style={({ pressed }) => [
                      menuStyles.oauthBtn,
                      pressed && menuStyles.pressed,
                    ]}
                  >
                    <GoogleBrandIcon size={17} />
                    <Text style={menuStyles.oauthBtnText}>Google</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => void onSignInOAuth('apple')}
                    disabled={authLoading}
                    accessibilityRole="button"
                    accessibilityLabel="Đăng nhập bằng Apple"
                    style={({ pressed }) => [
                      menuStyles.oauthBtn,
                      pressed && menuStyles.pressed,
                    ]}
                  >
                    <AppleBrandIcon size={17} color={colors.textPrimary} />
                    <Text style={menuStyles.oauthBtnText}>Apple</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => void onSignInOAuth('facebook')}
                    disabled={authLoading}
                    accessibilityRole="button"
                    accessibilityLabel="Đăng nhập bằng Facebook"
                    style={({ pressed }) => [
                      menuStyles.oauthBtn,
                      pressed && menuStyles.pressed,
                    ]}
                  >
                    <FacebookBrandIcon size={17} />
                    <Text style={menuStyles.oauthBtnText}>Facebook</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => void onSignInOAuth('github')}
                    disabled={authLoading}
                    accessibilityRole="button"
                    accessibilityLabel="Đăng nhập bằng GitHub"
                    style={({ pressed }) => [
                      menuStyles.oauthBtn,
                      pressed && menuStyles.pressed,
                    ]}
                  >
                    <GitHubBrandIcon size={17} color={colors.textPrimary} />
                    <Text style={menuStyles.oauthBtnText}>GitHub</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <>
                {/* Signed-in Profile Editor Toggle & Form */}
                {editingProfile ? (
                  <View style={menuStyles.authBox}>
                    <Text style={menuStyles.sectionLabel}>
                      Cập nhật hồ sơ Studio
                    </Text>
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
                      placeholder="@username (dùng để đăng nhập nhanh)"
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
                      placeholder="Số điện thoại / Zalo liên hệ"
                      placeholderTextColor={colors.textMuted}
                      style={menuStyles.input}
                    />
                    <View style={menuStyles.authBtnRow}>
                      <Pressable
                        onPress={() => setEditingProfile(false)}
                        style={menuStyles.secondaryBtn}
                      >
                        <Text style={menuStyles.secondaryBtnText}>Huỷ</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => void handleSaveProfilePress()}
                        disabled={authLoading}
                        style={[
                          menuStyles.primaryBtn,
                          authLoading && menuStyles.disabled,
                        ]}
                      >
                        <Text style={menuStyles.primaryBtnText}>
                          {authLoading ? 'Đang lưu...' : 'Lưu hồ sơ'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <View style={menuStyles.actionRowSplit}>
                    <Pressable
                      onPress={() => setEditingProfile(true)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        menuStyles.splitBtn,
                        pressed && menuStyles.pressed,
                      ]}
                    >
                      <Text style={menuStyles.splitBtnText}>
                        Chỉnh sửa hồ sơ (@username / Studio)
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => void onSignOut()}
                      disabled={authLoading}
                      accessibilityRole="button"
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
              </>
            )}

            {/* Sessions management quick link */}
            <Pressable
              onPress={() => {
                onClose();
                onOpenSessions();
              }}
              accessibilityRole="button"
              accessibilityLabel="Quản lý danh sách phiên chụp"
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

            {/* OTA Check / Apply row */}
            <Pressable
              onPress={() =>
                isOtaUpdateReady ? onApplyOtaUpdate() : onCheckOtaUpdate()
              }
              disabled={otaBusy}
              accessibilityRole="button"
              accessibilityLabel="Kiểm tra bản cập nhật mới nhất"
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
                    isOtaUpdateReady ? colors.textInverse : colors.textPrimary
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
                    ? 'Áp dụng bản cập nhật mới ngay'
                    : 'Kiểm tra bản cập nhật mới nhất'}
                </Text>
                <Text
                  style={[
                    menuStyles.listItemSub,
                    isOtaUpdateReady && menuStyles.listItemSubHighlight,
                  ]}
                >
                  {isOtaUpdateReady
                    ? 'Đã tải xong bản OTA mới • Chạm để khởi động lại'
                    : isDownloadingOta
                      ? 'Đang tải gói cập nhật OTA...'
                      : isCheckingOta
                        ? 'Đang kiểm tra từ máy chủ...'
                        : `Hiện tại: v${appVersion} (Build ${appBuild})${
                            otaUpdateId && !isEmbeddedLaunch
                              ? ` • OTA ${otaUpdateId.slice(0, 6)}`
                              : ''
                          }`}
                </Text>
              </View>
            </Pressable>

            <View style={menuStyles.metaRow}>
              <Text style={menuStyles.metaText}>
                Phiên bản: v{appVersion} (Build {appBuild})
              </Text>
              <Text style={menuStyles.metaText}>
                Runtime: {runtimeVersion || appVersion}
              </Text>
            </View>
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
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
  },
  sheet: {
    maxHeight: '90%',
    backgroundColor: colors.canvas,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    gap: 10,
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
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  headerTitleCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 16,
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
    gap: 10,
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
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCircleActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  avatarInitial: {
    fontSize: 17,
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
    fontSize: 10.5,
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
    lineHeight: 16,
  },
  authBox: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 10,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  channelTabBar: {
    flexDirection: 'row',
    backgroundColor: colors.subtle,
    borderRadius: radii.md,
    padding: 3,
    gap: 4,
  },
  channelTabBtn: {
    flex: 1,
    height: 36,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  channelTabBtnActive: {
    backgroundColor: colors.surface,
    shadowColor: '#111110',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  channelTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  channelTabTextActive: {
    color: colors.textPrimary,
  },
  formStack: {
    gap: 8,
  },
  subModeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  subModePill: {
    flex: 1,
    height: 32,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subModePillActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  subModeText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  subModeTextActive: {
    color: colors.textInverse,
  },
  twoColInputs: {
    flexDirection: 'row',
    gap: 8,
  },
  halfInput: {
    flex: 1,
  },
  input: {
    height: 44,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 12,
    fontSize: 13.5,
    color: colors.textPrimary,
  },
  otpInput: {
    letterSpacing: 4,
    fontWeight: '800',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  helperNote: {
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.liveDark,
    marginTop: -2,
  },
  authBtnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  secondaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.subtle,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  primaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  primaryBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: colors.textInverse,
  },
  oauthDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  oauthDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  oauthDividerText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.textMuted,
    letterSpacing: 0.6,
  },
  oauthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  oauthBtn: {
    width: '48.5%',
    height: 42,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  oauthBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  actionRowSplit: {
    flexDirection: 'row',
    gap: 8,
  },
  splitBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  splitBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  splitBtnDanger: {
    minHeight: 44,
    borderRadius: radii.lg,
    backgroundColor: colors.errorSoft,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  splitBtnDangerText: {
    fontSize: 12.5,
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
