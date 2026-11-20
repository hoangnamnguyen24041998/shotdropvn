import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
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
  BackArrowIcon,
  CheckIcon,
  CloseIcon,
  GoogleBrandIcon,
  PaletteIcon,
  RefreshIcon,
  SparklesIcon,
  UserProfileIcon,
} from './Icons';
import { ProSePayCheckout } from './ProSePayCheckout';
import {
  THEME_ACCENT_PRESETS,
  THEME_MODE_PRESETS,
  colors,
  formatThemeSummary,
  normalizeHexColor,
  radii,
  spacing,
  type ThemeAccentId,
  type ThemeModeId,
  type ThemePreference,
} from '../theme/tokens';
import type {
  ProfileUpdatePayload,
  SignUpAccountPayload,
} from '../hooks/useAuthAndPlan';
import { useUserMenuController } from '../hooks/useUserMenuController';
import type {
  AuthFeedback,
  AuthUserSummary,
  OAuthProviderId,
  UserEntitlements,
} from '../types';
import type { UpdateStatus } from '@nameisjayant/react-native-in-app-update';

const PRO_BENEFITS = [
  'Mở tới 20 phiên QR song song cho nhiều studio / sự kiện',
  'Không giới hạn số lượng ảnh tải lên mỗi phiên chụp',
  'Hẹn giờ tự động kết thúc phiên chụp theo thời lượng hoặc giờ cụ thể',
  'Đồng bộ 2 chiều với Desktop App & tắt Watermark',
];

interface UserMenuModalProps {
  visible: boolean;
  user: AuthUserSummary | null;
  entitlements: UserEntitlements;
  sessionsCount?: number;
  authLoading: boolean;
  signingOut?: boolean;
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
  themePref?: ThemePreference;
  themeVersion?: number;
  onSelectThemeMode?: (mode: ThemeModeId) => void;
  onSelectThemeAccent?: (accentId: ThemeAccentId, customHex?: string) => void;
  onResetTheme?: () => void;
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
  signingOut = false,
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
  themePref,
  themeVersion = 0,
  onSelectThemeMode,
  onSelectThemeAccent,
  onResetTheme,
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
  const ctrl = useUserMenuController({
    visible,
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
    onClose,
  });

  const pageStyles = useMemo(() => createPageStyles(), [themeVersion]);
  const [customHexDraft, setCustomHexDraft] = useState<string>(
    themePref?.customHex ?? '#059669'
  );

  if (!visible) return null;

  const {
    screen,
    authView,
    signInMethod,
    planRefreshing,
    otaBusy,
    isPro,
    normalizedPhone,
    screenTitle,
  } = ctrl;

  const renderGoogleButton = (label: string) => (
    <Pressable
      onPress={ctrl.handleGoogleAuth}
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
            onPress={ctrl.handleBackPress}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={screen === 'menu' ? 'Đóng màn tài khoản' : 'Quay lại'}
            style={({ pressed }) => [
              pageStyles.navBackBtn,
              pressed && pageStyles.pressed,
            ]}
          >
            <BackArrowIcon size={20} color={colors.textPrimary} />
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
                  key={user ? 'avatar-signed-in' : 'avatar-guest'}
                  style={[
                    pageStyles.avatarCircle,
                    Boolean(user) && pageStyles.avatarCircleActive,
                  ]}
                >
                  {user?.avatarUrl ? (
                    <Image
                      source={{ uri: user.avatarUrl }}
                      style={pageStyles.avatarImage}
                    />
                  ) : user ? (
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
                <View key="guest-actions" style={pageStyles.actionRowSplit}>
                  <Pressable
                    onPress={ctrl.openSignIn}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      pageStyles.primaryBtn,
                      pressed && pageStyles.pressed,
                    ]}
                  >
                    <Text style={pageStyles.primaryBtnText}>Đăng nhập</Text>
                  </Pressable>
                  <Pressable
                    onPress={ctrl.openSignUp}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      pageStyles.outlineBtn,
                      pressed && pageStyles.pressed,
                    ]}
                  >
                    <Text style={pageStyles.outlineBtnText}>Đăng ký</Text>
                  </Pressable>
                </View>
              ) : (
                <View key="user-actions" style={pageStyles.actionRowSplit}>
                  <Pressable
                    onPress={ctrl.openProfileEdit}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      pageStyles.outlineBtn,
                      pressed && pageStyles.pressed,
                    ]}
                  >
                    <Text style={pageStyles.outlineBtnText}>Sửa hồ sơ</Text>
                  </Pressable>
                  <Pressable
                    onPress={ctrl.handleSignOutPress}
                    disabled={authLoading || signingOut}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      pageStyles.splitBtnDanger,
                      (authLoading || signingOut) && pageStyles.disabled,
                      pressed && pageStyles.pressed,
                    ]}
                  >
                    <Text style={pageStyles.splitBtnDangerText}>
                      Đăng xuất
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
                      onPress={ctrl.openSessionsFromMenu}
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
                      onPress={ctrl.openProUpgrade}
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

              {themePref && onSelectThemeMode && (
                <Pressable
                  onPress={ctrl.openThemeSettings}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    pageStyles.listItem,
                    pressed && pageStyles.pressed,
                  ]}
                >
                  <View style={pageStyles.listIconBox}>
                    <PaletteIcon size={18} color={colors.textPrimary} />
                  </View>
                  <View style={pageStyles.listTextCol}>
                    <Text style={pageStyles.listItemTitle}>
                      Giao diện & Chủ đề (Theme)
                    </Text>
                    <Text style={pageStyles.listItemSub}>
                      {formatThemeSummary(themePref)}
                    </Text>
                  </View>
                </Pressable>
              )}

              <Pressable
                onPress={ctrl.handleOtaActionPress}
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
                  onPress={ctrl.handleStoreUpdateActionPress}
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
                      onPress={ctrl.selectSignInTab}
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
                      onPress={ctrl.selectSignUpTab}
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
                      onPress={ctrl.selectAccountMethod}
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
                      onPress={ctrl.selectPhoneMethod}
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
                          value={ctrl.identifier}
                          onChangeText={ctrl.setIdentifier}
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
                          value={ctrl.password}
                          onChangeText={ctrl.setPassword}
                          secureTextEntry
                          textContentType="password"
                          autoComplete="password"
                          placeholder="Nhập mật khẩu"
                          placeholderTextColor={colors.textMuted}
                          style={pageStyles.input}
                        />
                      </View>

                      <View style={pageStyles.inlineLinksRow}>
                        <Pressable onPress={ctrl.selectEmailOtpTab}>
                          <Text style={pageStyles.inlineLinkText}>
                            Dùng OTP Email
                          </Text>
                        </Pressable>
                        <Pressable onPress={ctrl.selectResetTab}>
                          <Text style={pageStyles.inlineLinkText}>
                            Quên mật khẩu?
                          </Text>
                        </Pressable>
                      </View>

                      <Pressable
                        onPress={ctrl.handleSignInSubmit}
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
                          value={ctrl.phoneInput}
                          onChangeText={ctrl.setPhoneInput}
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

                      {ctrl.phoneOtpSentTo && (
                        <View style={pageStyles.fieldGroup}>
                          <Text style={pageStyles.fieldLabel}>Mã OTP 6 số</Text>
                          <TextInput
                            value={ctrl.phoneOtpCode}
                            onChangeText={ctrl.setPhoneOtpCode}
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
                          onPress={ctrl.handleSendPhoneOtp}
                          disabled={authLoading || ctrl.phoneCooldown > 0}
                          style={({ pressed }) => [
                            ctrl.phoneOtpSentTo
                              ? pageStyles.secondaryBtn
                              : pageStyles.primaryBtn,
                            (authLoading || ctrl.phoneCooldown > 0) &&
                              pageStyles.disabled,
                            pressed && pageStyles.pressed,
                          ]}
                        >
                          <Text
                            style={
                              ctrl.phoneOtpSentTo
                                ? pageStyles.secondaryBtnText
                                : pageStyles.primaryBtnText
                            }
                          >
                            {ctrl.phoneCooldown > 0
                              ? `${ctrl.phoneCooldown}s`
                              : ctrl.phoneOtpSentTo
                                ? 'Gửi lại'
                                : 'Gửi mã OTP'}
                          </Text>
                        </Pressable>

                        {ctrl.phoneOtpSentTo && (
                          <Pressable
                            onPress={ctrl.handleVerifyPhoneOtp}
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
                      value={ctrl.signUpName}
                      onChangeText={ctrl.setSignUpName}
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
                      value={ctrl.signUpUsername}
                      onChangeText={ctrl.setSignUpUsername}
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
                      value={ctrl.signUpEmail}
                      onChangeText={ctrl.setSignUpEmail}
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
                      value={ctrl.signUpPassword}
                      onChangeText={ctrl.setSignUpPassword}
                      secureTextEntry
                      textContentType="newPassword"
                      autoComplete="new-password"
                      placeholder="••••••"
                      placeholderTextColor={colors.textMuted}
                      style={pageStyles.input}
                    />
                  </View>

                  <Pressable
                    onPress={ctrl.handleSignUpSubmit}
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
                      value={ctrl.otpEmailInput}
                      onChangeText={ctrl.setOtpEmailInput}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      textContentType="emailAddress"
                      placeholder="studio@email.com"
                      placeholderTextColor={colors.textMuted}
                      style={pageStyles.input}
                    />
                  </View>
                  {ctrl.emailOtpSent && (
                    <View style={pageStyles.fieldGroup}>
                      <Text style={pageStyles.fieldLabel}>Mã OTP 6 số</Text>
                      <TextInput
                        value={ctrl.emailOtpCode}
                        onChangeText={ctrl.setEmailOtpCode}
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
                      onPress={ctrl.handleSendEmailOtp}
                      disabled={authLoading}
                      style={({ pressed }) => [
                        ctrl.emailOtpSent
                          ? pageStyles.secondaryBtn
                          : pageStyles.primaryBtn,
                        authLoading && pageStyles.disabled,
                        pressed && pageStyles.pressed,
                      ]}
                    >
                      <Text
                        style={
                          ctrl.emailOtpSent
                            ? pageStyles.secondaryBtnText
                            : pageStyles.primaryBtnText
                        }
                      >
                        {ctrl.emailOtpSent ? 'Gửi lại' : 'Gửi OTP Email'}
                      </Text>
                    </Pressable>
                    {ctrl.emailOtpSent && (
                      <Pressable
                        onPress={ctrl.handleVerifyEmailOtp}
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
                      value={ctrl.identifier}
                      onChangeText={ctrl.setIdentifier}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      placeholder="Nhập email hoặc @username"
                      placeholderTextColor={colors.textMuted}
                      style={pageStyles.input}
                    />
                  </View>
                  <Pressable
                    onPress={ctrl.handleResetPasswordSubmit}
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
              <View style={pageStyles.avatarEditRow}>
                <Pressable
                  onPress={ctrl.handlePickAvatar}
                  accessibilityRole="button"
                  accessibilityLabel="Chọn ảnh đại diện mới"
                  style={({ pressed }) => [
                    pageStyles.avatarEditCircle,
                    pressed && pageStyles.pressed,
                  ]}
                >
                  {ctrl.editAvatarUri || user?.avatarUrl ? (
                    <Image
                      source={{
                        uri: (ctrl.editAvatarUri || user?.avatarUrl) as string,
                      }}
                      style={pageStyles.avatarEditImage}
                    />
                  ) : (
                    <Text style={pageStyles.avatarEditInitial}>
                      {(user?.displayName || 'N').charAt(0).toUpperCase()}
                    </Text>
                  )}
                </Pressable>
                <View style={pageStyles.avatarEditCol}>
                  <Text style={pageStyles.avatarEditTitle}>Ảnh đại diện</Text>
                  <Pressable
                    onPress={ctrl.handlePickAvatar}
                    disabled={authLoading}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      pageStyles.avatarPickBtn,
                      authLoading && pageStyles.disabled,
                      pressed && pageStyles.pressed,
                    ]}
                  >
                    <Text style={pageStyles.avatarPickBtnText}>
                      {ctrl.editAvatarUri
                        ? 'Chọn ảnh khác'
                        : 'Đổi ảnh đại diện'}
                    </Text>
                  </Pressable>
                </View>
              </View>

              <View style={pageStyles.fieldGroup}>
                <Text style={pageStyles.fieldLabel}>Tên hiển thị</Text>
                <TextInput
                  value={ctrl.editName}
                  onChangeText={ctrl.setEditName}
                  placeholder="Tên của bạn"
                  placeholderTextColor={colors.textMuted}
                  style={pageStyles.input}
                />
              </View>
              <View style={pageStyles.fieldGroup}>
                <Text style={pageStyles.fieldLabel}>@username</Text>
                <TextInput
                  value={ctrl.editUsername}
                  onChangeText={ctrl.setEditUsername}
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
                  value={ctrl.editStudio}
                  onChangeText={ctrl.setEditStudio}
                  placeholder="Tên Studio"
                  placeholderTextColor={colors.textMuted}
                  style={pageStyles.input}
                />
              </View>
              <View style={pageStyles.fieldGroup}>
                <Text style={pageStyles.fieldLabel}>SĐT / Zalo</Text>
                <TextInput
                  value={ctrl.editPhoneOrZalo}
                  onChangeText={ctrl.setEditPhoneOrZalo}
                  keyboardType="phone-pad"
                  placeholder="09xx xxx xxx"
                  placeholderTextColor={colors.textMuted}
                  style={pageStyles.input}
                />
              </View>
              <Pressable
                onPress={ctrl.handleSaveProfile}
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
                    ? `Tài khoản: ${user.email || user.phone}${
                        isPro && entitlements.expiresAt
                          ? ` • Hiệu lực đến ${new Date(
                              entitlements.expiresAt
                            ).toLocaleDateString('vi-VN')}`
                          : ' • Giá 100.000đ / tháng'
                      }`
                    : 'Bạn đang dùng chế độ khách. Đăng nhập tài khoản để đồng bộ và kích hoạt gói Pro (100.000đ/tháng).'}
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

              {user && (
                <ProSePayCheckout
                  userId={user.id}
                  isPro={isPro}
                  themeVersion={themeVersion}
                  onUpgraded={onRefreshEntitlements}
                />
              )}

              <View style={pageStyles.formCard}>
                {!user ? (
                  <Pressable
                    onPress={ctrl.openSignIn}
                    style={({ pressed }) => [
                      pageStyles.primaryBtn,
                      pressed && pageStyles.pressed,
                    ]}
                  >
                    <Text style={pageStyles.primaryBtnText}>
                      Đăng nhập để nâng cấp Pro
                    </Text>
                  </Pressable>
                ) : (
                  <>
                    <Pressable
                      onPress={ctrl.handleOpenProPortal}
                      style={({ pressed }) => [
                        pageStyles.outlineBtn,
                        pressed && pageStyles.pressed,
                      ]}
                    >
                      <Text style={pageStyles.outlineBtnText}>
                        Mở trang thanh toán trên Web
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={ctrl.handleRefreshPlan}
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
                          : isPro
                            ? 'Làm mới trạng thái gói Pro'
                            : 'Đã chuyển khoản? Kiểm tra gói ngay'}
                      </Text>
                    </Pressable>
                  </>
                )}
              </View>
            </View>
          )}

          {/* ==================== VIEW 5: CUSTOM THEME SETTINGS ==================== */}
          {screen === 'theme_settings' && themePref && onSelectThemeMode && onSelectThemeAccent && (
            <View style={pageStyles.sectionStack}>
              {/* Live Mini Preview */}
              <View style={pageStyles.themePreviewCard}>
                <View style={pageStyles.themePreviewTop}>
                  <View style={pageStyles.themePreviewBadge}>
                    <PaletteIcon size={15} color={colors.textInverse} />
                  </View>
                  <View style={pageStyles.listTextCol}>
                    <Text style={pageStyles.listItemTitle}>
                      Xem trước trực tiếp
                    </Text>
                    <Text style={pageStyles.listItemSub}>
                      {formatThemeSummary(themePref)}
                    </Text>
                  </View>
                </View>
                <View style={pageStyles.themePreviewBtnRow}>
                  <View style={pageStyles.themePreviewPrimaryBtn}>
                    <Text style={pageStyles.themePreviewPrimaryText}>
                      Nút chính (QR)
                    </Text>
                  </View>
                  <View style={pageStyles.themePreviewLivePill}>
                    <Text style={pageStyles.themePreviewLiveText}>LIVE</Text>
                  </View>
                </View>
              </View>

              {/* Base Mode Selector */}
              <View style={pageStyles.formCard}>
                <Text style={pageStyles.themeSectionLabel}>Chế độ nền</Text>
                <View style={pageStyles.themeModeGrid}>
                  {THEME_MODE_PRESETS.map((preset) => {
                    const active = themePref.mode === preset.id;
                    return (
                      <Pressable
                        key={preset.id}
                        onPress={() => onSelectThemeMode(preset.id)}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          pageStyles.themeModeCard,
                          active && pageStyles.themeModeCardActive,
                          pressed && pageStyles.pressed,
                        ]}
                      >
                        <View
                          style={[
                            pageStyles.themeSwatchStrip,
                            { backgroundColor: preset.previewCanvas },
                          ]}
                        >
                          <View
                            style={[
                              pageStyles.themeSwatchInner,
                              { backgroundColor: preset.previewSurface },
                            ]}
                          >
                            <View
                              style={[
                                pageStyles.themeSwatchDot,
                                { backgroundColor: preset.previewText },
                              ]}
                            />
                          </View>
                        </View>
                        <View style={pageStyles.themeModeTextRow}>
                          <View style={{ flex: 1 }}>
                            <Text
                              style={pageStyles.themeModeTitle}
                              numberOfLines={1}
                            >
                              {preset.label}
                            </Text>
                            <Text
                              style={pageStyles.themeModeSub}
                              numberOfLines={1}
                            >
                              {preset.subtitle}
                            </Text>
                          </View>
                          {active && (
                            <View style={pageStyles.themeCheckBadge}>
                              <CheckIcon size={11} color={colors.textInverse} />
                            </View>
                          )}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Accent Color Selector */}
              <View style={pageStyles.formCard}>
                <Text style={pageStyles.themeSectionLabel}>
                  Màu nhấn chính (Accent)
                </Text>
                <View style={pageStyles.accentGrid}>
                  {THEME_ACCENT_PRESETS.map((preset) => {
                    const active = themePref.accentId === preset.id;
                    const swatchColor =
                      preset.id === 'ink'
                        ? themePref.mode === 'dark' || themePref.mode === 'slate'
                          ? '#F5F5F3'
                          : '#111110'
                        : preset.hex;
                    return (
                      <Pressable
                        key={preset.id}
                        onPress={() => onSelectThemeAccent(preset.id)}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          pageStyles.accentChip,
                          active && pageStyles.accentChipActive,
                          pressed && pageStyles.pressed,
                        ]}
                      >
                        <View
                          style={[
                            pageStyles.accentCircle,
                            { backgroundColor: swatchColor },
                          ]}
                        >
                          {active && (
                            <CheckIcon
                              size={11}
                              color={
                                swatchColor === '#F5F5F3' ? '#111110' : '#FFFFFF'
                              }
                            />
                          )}
                        </View>
                        <Text style={pageStyles.accentLabel}>
                          {preset.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {/* Custom Hex Color Input */}
                <Text style={pageStyles.themeSectionLabel}>
                  Hoặc nhập mã màu Hex tuỳ chỉnh
                </Text>
                <View style={pageStyles.customHexRow}>
                  <View
                    style={[
                      pageStyles.customHexPreview,
                      {
                        backgroundColor:
                          normalizeHexColor(customHexDraft) ?? colors.accent,
                      },
                    ]}
                  />
                  <TextInput
                    value={customHexDraft}
                    onChangeText={setCustomHexDraft}
                    placeholder="#059669"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={7}
                    style={pageStyles.customHexInput}
                  />
                  <Pressable
                    onPress={() => {
                      const valid = normalizeHexColor(customHexDraft);
                      if (valid) {
                        setCustomHexDraft(valid);
                        onSelectThemeAccent('custom', valid);
                      }
                    }}
                    disabled={!normalizeHexColor(customHexDraft)}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      pageStyles.customHexApplyBtn,
                      !normalizeHexColor(customHexDraft) && pageStyles.disabled,
                      pressed && pageStyles.pressed,
                    ]}
                  >
                    <Text style={pageStyles.customHexApplyText}>Áp dụng</Text>
                  </Pressable>
                </View>
              </View>

              {onResetTheme && (
                <Pressable
                  onPress={() => {
                    onResetTheme();
                    setCustomHexDraft('#059669');
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    pageStyles.outlineBtn,
                    pressed && pageStyles.pressed,
                  ]}
                >
                  <Text style={pageStyles.outlineBtnText}>
                    Khôi phục giao diện mặc định
                  </Text>
                </Pressable>
              )}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

function createPageStyles() {
  return StyleSheet.create({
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
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.subtle,
    alignItems: 'center',
    justifyContent: 'center',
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
    width: 36,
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
    overflow: 'hidden',
  },
  avatarImage: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  avatarCircleActive: {
    backgroundColor: colors.accent,
  },
  avatarInitial: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textInverse,
  },
  avatarEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingBottom: 6,
  },
  avatarEditCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarEditImage: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  avatarEditInitial: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.textInverse,
  },
  avatarEditCol: {
    flex: 1,
    gap: 6,
    alignItems: 'flex-start',
  },
  avatarEditTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  avatarPickBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.subtle,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  avatarPickBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.textPrimary,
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
  themePreviewCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.md,
    gap: 12,
  },
  themePreviewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  themePreviewBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themePreviewBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  themePreviewPrimaryBtn: {
    flex: 1,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themePreviewPrimaryText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: colors.textInverse,
  },
  themePreviewLivePill: {
    paddingHorizontal: 12,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: colors.liveSoft,
    borderWidth: 1,
    borderColor: colors.liveBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themePreviewLiveText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: colors.liveDark,
  },
  themeSectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  themeModeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  themeModeCard: {
    width: '48%',
    backgroundColor: colors.canvas,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    padding: 8,
    gap: 8,
  },
  themeModeCardActive: {
    borderColor: colors.accent,
  },
  themeSwatchStrip: {
    height: 44,
    borderRadius: radii.sm,
    padding: 6,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  themeSwatchInner: {
    flex: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  themeSwatchDot: {
    width: 18,
    height: 6,
    borderRadius: 3,
  },
  themeModeTextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  themeModeTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  themeModeSub: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  themeCheckBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accentGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  accentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.canvas,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  accentChipActive: {
    borderColor: colors.accent,
    backgroundColor: colors.subtle,
  },
  accentCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  accentLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  customHexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  customHexPreview: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  customHexInput: {
    flex: 1,
    height: 40,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.canvas,
    paddingHorizontal: 12,
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  customHexApplyBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customHexApplyText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: colors.textInverse,
  },
});
}
