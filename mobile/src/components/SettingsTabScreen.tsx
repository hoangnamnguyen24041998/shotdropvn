import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import {
  BellStatusIcon,
  CheckIcon,
  ChevronRightIcon,
  CloseIcon,
  DownloadTrayIcon,
  ExternalLinkIcon,
  GoogleBrandIcon,
  PaletteIcon,
  QrViewfinderIcon,
  RefreshIcon,
  SparklesIcon,
  UserProfileIcon,
  WidgetGridIcon,
} from './Icons';
import type { UnifiedSubHeaderState } from './AppHeader';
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
import {
  useUserMenuController,
  type SheetScreen,
} from '../hooks/useUserMenuController';
import type { StatusWidgetPreferences } from '../hooks/useStatusWidgetSettings';
import type {
  LiveSessionWidgetCapabilities,
  LiveSessionWidgetPayload,
} from '../lib/liveSessionWidget';
import type {
  AuthFeedback,
  AuthUserSummary,
  OAuthProviderId,
  UserEntitlements,
} from '../types';
import type { UpdateStatus } from '@nameisjayant/react-native-in-app-update';

const VI_DATE_FORMATTER = new Intl.DateTimeFormat('vi-VN');

const PRO_BENEFITS = [
  'Mở tới 20 phiên QR song song cho nhiều studio / sự kiện',
  'Không giới hạn số lượng ảnh tải lên mỗi phiên chụp',
  'Hẹn giờ tự động kết thúc phiên chụp theo thời lượng hoặc giờ cụ thể',
  'Đồng bộ 2 chiều với Desktop App & tắt Watermark',
];

interface SettingsTabScreenProps {
  visible: boolean;
  initialScreen?: SheetScreen;
  initialScreenNonce?: number;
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
  bottomPadding: number;
  themePref: ThemePreference;
  themeVersion: number;
  webOrigin: string;
  statusWidgetPrefs: StatusWidgetPreferences;
  statusWidgetCaps: LiveSessionWidgetCapabilities;
  liveWidgetPayload: LiveSessionWidgetPayload;
  syncingWidget: boolean;
  onToggleStatusMenu: (enabled: boolean) => Promise<void>;
  onToggleWidgetSync: (enabled: boolean) => void;
  onSyncWidgetNow: () => Promise<void>;
  onRequestNotificationAccess: () => Promise<boolean>;
  onPinHomeWidget: () => Promise<boolean>;
  onSelectThemeMode: (mode: ThemeModeId) => void;
  onSelectThemeAccent: (accentId: ThemeAccentId, customHex?: string) => void;
  onResetTheme: () => void;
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
  onSubHeaderChange?: (state: UnifiedSubHeaderState | null) => void;
  onExitSettingsTab: () => void;
}

export const SettingsTabScreen: React.FC<SettingsTabScreenProps> = ({
  visible,
  initialScreen = 'menu',
  initialScreenNonce = 0,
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
  bottomPadding,
  themePref,
  themeVersion,
  webOrigin,
  statusWidgetPrefs,
  statusWidgetCaps,
  liveWidgetPayload,
  syncingWidget,
  onToggleStatusMenu,
  onToggleWidgetSync,
  onSyncWidgetNow,
  onRequestNotificationAccess,
  onPinHomeWidget,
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
  onSubHeaderChange,
  onExitSettingsTab,
}) => {
  const ctrl = useUserMenuController({
    visible,
    embedded: true,
    initialScreen,
    initialScreenNonce,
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
    onClose: onExitSettingsTab,
  });

  const s = useMemo(() => createSettingsStyles(), [themeVersion]);
  const [customHexDraft, setCustomHexDraft] = useState<string>(
    themePref.customHex ?? '#059669'
  );
  const [previewMode, setPreviewMode] = useState<'active' | 'empty'>(
    liveWidgetPayload.hasSession ? 'active' : 'empty'
  );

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

  const isSubScreen = screen !== 'menu';

  useEffect(() => {
    if (!onSubHeaderChange) return;
    if (!visible || !isSubScreen) {
      onSubHeaderChange(null);
      return;
    }
    onSubHeaderChange({
      title: screenTitle,
      onBack: ctrl.handleBackPress,
    });
  }, [ctrl.handleBackPress, isSubScreen, onSubHeaderChange, screenTitle, visible]);

  useEffect(() => {
    return () => {
      onSubHeaderChange?.(null);
    };
  }, [onSubHeaderChange]);

  const previewSessionName = liveWidgetPayload.hasSession
    ? liveWidgetPayload.eventName
    : 'Tiệc cưới Minh & Anh';
  const previewCode = liveWidgetPayload.hasSession
    ? liveWidgetPayload.sessionCode
    : 'SD8K2M';
  const previewHash = liveWidgetPayload.hasSession
    ? liveWidgetPayload.qrHash
    : 'a8k2m9';
  const previewQrUrl =
    liveWidgetPayload.hasSession && liveWidgetPayload.qrUrl
      ? liveWidgetPayload.qrUrl
      : `${(webOrigin || 'https://web-six-alpha-35.vercel.app').replace(/\/+$/, '')}/s/${previewHash}`;
  const previewPhotoCount = liveWidgetPayload.hasSession
    ? liveWidgetPayload.photoCount
    : 24;
  const previewTeamCount = liveWidgetPayload.hasSession
    ? liveWidgetPayload.teamCount
    : 2;

  const renderGoogleButton = (label: string) => (
    <Pressable
      onPress={ctrl.handleGoogleAuth}
      disabled={authLoading}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        s.oauthPrimaryBtn,
        authLoading && s.disabled,
        pressed && s.pressed,
      ]}
    >
      <GoogleBrandIcon size={18} />
      <Text style={s.oauthPrimaryText}>{label}</Text>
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
          s.feedbackBanner,
          isErr
            ? s.feedbackError
            : isSuccess
              ? s.feedbackSuccess
              : s.feedbackInfo,
        ]}
      >
        <View
          style={[
            s.feedbackIconCircle,
            isErr
              ? s.feedbackIconError
              : isSuccess
                ? s.feedbackIconSuccess
                : s.feedbackIconInfo,
          ]}
        >
          {isErr ? (
            <CloseIcon size={12} color={colors.textInverse} />
          ) : isSuccess ? (
            <CheckIcon size={12} color={colors.textInverse} />
          ) : (
            <SparklesIcon size={12} color={colors.textInverse} />
          )}
        </View>
        <Text
          style={[
            s.feedbackText,
            isErr
              ? s.feedbackTextError
              : isSuccess
                ? s.feedbackTextSuccess
                : s.feedbackTextInfo,
          ]}
        >
          {authFeedback.message}
        </Text>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={s.flexRoot}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.scrollContent, { paddingBottom: bottomPadding }]}
      >
        {renderInlineFeedback()}

        {/* ==================== ROOT: GROUPED INSET SETTINGS ==================== */}
        {screen === 'menu' && (
          <View style={s.sectionsContainer}>
            {/* Section 1: Account & Studio Profile */}
            <View style={s.groupBlock}>
              <Text style={s.sectionTitle}>Tài khoản Studio</Text>
              <View style={s.insetGroup}>
                <View style={s.profileRow}>
                  <View
                    style={[
                      s.avatarCircle,
                      Boolean(user) && s.avatarCircleActive,
                    ]}
                  >
                    {user?.avatarUrl ? (
                      <Image
                        source={{ uri: user.avatarUrl }}
                        style={s.avatarImage}
                      />
                    ) : user ? (
                      <Text style={s.avatarInitial}>
                        {user.displayName.charAt(0).toUpperCase()}
                      </Text>
                    ) : (
                      <UserProfileIcon size={22} color={colors.textPrimary} />
                    )}
                  </View>

                  <View style={s.profileInfoCol}>
                    <View style={s.nameBadgeRow}>
                      <Text style={s.profileName} numberOfLines={1}>
                        {user ? user.displayName : 'Chưa đăng nhập'}
                      </Text>
                      {user && (
                        <View style={[s.planChip, isPro && s.planChipPro]}>
                          <Text
                            style={[s.planChipText, isPro && s.planChipTextPro]}
                          >
                            {isPro ? 'Pro' : 'Free'}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text style={s.profileMeta} numberOfLines={2}>
                      {user
                        ? [
                            user.username ? `@${user.username}` : null,
                            user.email || user.phone || null,
                            user.studioName || null,
                          ]
                            .filter(Boolean)
                            .join(' • ')
                        : 'Đăng nhập để đồng bộ ảnh, cắm OTG và tạo mã QR'}
                    </Text>
                  </View>
                </View>

                <View style={s.hairline} />

                {!user ? (
                  <View style={s.inlineActionRow}>
                    <Pressable
                      onPress={ctrl.openSignIn}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        s.primaryBtn,
                        pressed && s.pressed,
                      ]}
                    >
                      <Text style={s.primaryBtnText}>Đăng nhập</Text>
                    </Pressable>
                    <Pressable
                      onPress={ctrl.openSignUp}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        s.outlineBtn,
                        pressed && s.pressed,
                      ]}
                    >
                      <Text style={s.outlineBtnText}>Đăng ký</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    onPress={ctrl.openProfileEdit}
                    accessibilityRole="button"
                    style={({ pressed }) => [s.rowItem, pressed && s.rowPressed]}
                  >
                    <View style={s.rowIconWrap}>
                      <UserProfileIcon size={17} color={colors.textPrimary} />
                    </View>
                    <View style={s.rowTextCol}>
                      <Text style={s.rowTitle}>Chỉnh sửa hồ sơ</Text>
                      <Text style={s.rowSubtitle}>
                        Tên hiển thị, ảnh đại diện, Studio & Zalo
                      </Text>
                    </View>
                    <ChevronRightIcon size={16} color={colors.textMuted} />
                  </Pressable>
                )}
              </View>
            </View>

            {/* Section 2: Plan & Multi-Session */}
            <View style={s.groupBlock}>
              <Text style={s.sectionTitle}>Gói dịch vụ</Text>
              <View style={s.insetGroup}>
                <Pressable
                  onPress={ctrl.openProUpgrade}
                  accessibilityRole="button"
                  style={({ pressed }) => [s.rowItem, pressed && s.rowPressed]}
                >
                  <View
                    style={[
                      s.rowIconWrap,
                      isPro && s.rowIconWrapLive,
                    ]}
                  >
                    <SparklesIcon
                      size={17}
                      color={isPro ? colors.liveDark : colors.accent}
                    />
                  </View>
                  <View style={s.rowTextCol}>
                    <Text style={s.rowTitle}>
                      {isPro ? 'Gói ShotDropVN Pro' : 'Nâng cấp ShotDropVN Pro'}
                    </Text>
                    <Text style={s.rowSubtitle} numberOfLines={2}>
                      {isPro
                        ? `${sessionsCount}/${entitlements.maxActiveSessions} phiên • Không giới hạn ảnh • Desktop Sync`
                        : '100.000đ/tháng • 20 phiên song song, hẹn giờ & Desktop Sync'}
                    </Text>
                  </View>
                  <ChevronRightIcon size={16} color={colors.textMuted} />
                </Pressable>

                {user && isPro && (
                  <>
                    <View style={s.insetDivider} />
                    <Pressable
                      onPress={onOpenSessions}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        s.rowItem,
                        pressed && s.rowPressed,
                      ]}
                    >
                      <View style={s.rowIconWrap}>
                        <QrViewfinderIcon
                          size={17}
                          color={colors.textPrimary}
                        />
                      </View>
                      <View style={s.rowTextCol}>
                        <Text style={s.rowTitle}>Quản lý phiên chụp</Text>
                        <Text style={s.rowSubtitle}>
                          Đang mở {sessionsCount}/{entitlements.maxActiveSessions} phiên QR
                        </Text>
                      </View>
                      <ChevronRightIcon size={16} color={colors.textMuted} />
                    </Pressable>
                  </>
                )}
              </View>
            </View>

            {/* Section 3: Status Menu & Home Screen Widget (NEW!) */}
            <View style={s.groupBlock}>
              <Text style={s.sectionTitle}>Status Menu & Widget</Text>
              <View style={s.insetGroup}>
                <View style={s.rowItem}>
                  <View
                    style={[
                      s.rowIconWrap,
                      statusWidgetPrefs.statusMenuEnabled && s.rowIconWrapLive,
                    ]}
                  >
                    <BellStatusIcon
                      size={17}
                      color={
                        statusWidgetPrefs.statusMenuEnabled
                          ? colors.liveDark
                          : colors.textPrimary
                      }
                    />
                  </View>
                  <View style={s.rowTextCol}>
                    <Text style={s.rowTitle}>
                      {Platform.OS === 'ios'
                        ? 'Live Activity & Dynamic Island'
                        : 'Phiên trên thanh trạng thái'}
                    </Text>
                    <Text style={s.rowSubtitle} numberOfLines={2}>
                      {Platform.OS === 'ios'
                        ? 'Hiển thị phiên đang chạy & mã QR ở màn hình khoá'
                        : 'Thông báo cố định kèm mã phiên & nút mở nhanh QR'}
                    </Text>
                  </View>
                  <Switch
                    value={statusWidgetPrefs.statusMenuEnabled}
                    onValueChange={(v) => void onToggleStatusMenu(v)}
                    trackColor={{
                      false: colors.borderStrong,
                      true: colors.live,
                    }}
                    thumbColor={colors.surface}
                    accessibilityLabel="Bật hiển thị phiên trên thanh trạng thái"
                  />
                </View>

                <View style={s.insetDivider} />

                <Pressable
                  onPress={ctrl.openStatusWidgetSettings}
                  accessibilityRole="button"
                  style={({ pressed }) => [s.rowItem, pressed && s.rowPressed]}
                >
                  <View style={s.rowIconWrap}>
                    <WidgetGridIcon size={17} color={colors.textPrimary} />
                  </View>
                  <View style={s.rowTextCol}>
                    <Text style={s.rowTitle}>Widget màn hình chính</Text>
                    <Text style={s.rowSubtitle} numberOfLines={2}>
                      {statusWidgetPrefs.widgetEnabled
                        ? liveWidgetPayload.hasSession
                          ? `Đang đồng bộ: ${liveWidgetPayload.sessionCode} • ${liveWidgetPayload.photoCount} ảnh`
                          : 'Bật • Hiển thị Empty View khi chưa có phiên'
                        : 'Đang tắt tự đồng bộ Widget'}
                    </Text>
                  </View>
                  <ChevronRightIcon size={16} color={colors.textMuted} />
                </Pressable>
              </View>
            </View>

            {/* Section 4: Appearance */}
            <View style={s.groupBlock}>
              <Text style={s.sectionTitle}>Giao diện</Text>
              <View style={s.insetGroup}>
                <Pressable
                  onPress={ctrl.openThemeSettings}
                  accessibilityRole="button"
                  style={({ pressed }) => [s.rowItem, pressed && s.rowPressed]}
                >
                  <View style={s.rowIconWrap}>
                    <PaletteIcon size={17} color={colors.textPrimary} />
                  </View>
                  <View style={s.rowTextCol}>
                    <Text style={s.rowTitle}>Chủ đề & Màu nhấn</Text>
                    <Text style={s.rowSubtitle}>
                      {formatThemeSummary(themePref)}
                    </Text>
                  </View>
                  <View
                    style={[
                      s.themeDotPreview,
                      { backgroundColor: colors.accent },
                    ]}
                  />
                  <ChevronRightIcon size={16} color={colors.textMuted} />
                </Pressable>
              </View>
            </View>

            {/* Section 5: App Updates */}
            <View style={s.groupBlock}>
              <Text style={s.sectionTitle}>Cập nhật ứng dụng</Text>
              <View style={s.insetGroup}>
                <Pressable
                  onPress={ctrl.handleOtaActionPress}
                  disabled={otaBusy}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isOtaUpdateReady
                      ? 'Cài bản cập nhật ngay'
                      : 'Kiểm tra bản cập nhật ứng dụng'
                  }
                  style={({ pressed }) => [
                    s.rowItem,
                    pressed && s.rowPressed,
                    otaBusy && s.disabled,
                  ]}
                >
                  <View
                    style={[
                      s.rowIconWrap,
                      isOtaUpdateReady && s.rowIconWrapLive,
                    ]}
                  >
                    <RefreshIcon
                      size={17}
                      color={
                        isOtaUpdateReady ? colors.liveDark : colors.textPrimary
                      }
                    />
                  </View>
                  <View style={s.rowTextCol}>
                    <Text style={s.rowTitle}>
                      {isOtaUpdateReady
                        ? 'Cài bản cập nhật ngay'
                        : isDownloadingOta
                          ? 'Đang tải bản cập nhật...'
                          : isCheckingOta
                            ? 'Đang kiểm tra cập nhật...'
                            : 'Kiểm tra cập nhật'}
                    </Text>
                    <Text style={s.rowSubtitle}>
                      {isOtaUpdateReady
                        ? 'Đã tải xong • Chạm để áp dụng'
                        : isDownloadingOta
                          ? 'Vui lòng chờ trong giây lát'
                          : isCheckingOta
                            ? 'Đang kết nối máy chủ cập nhật'
                            : otaUpdateId && !isEmbeddedLaunch
                              ? `Bản vá trực tuyến #${otaUpdateId.slice(0, 6)}`
                              : 'Cập nhật nhanh bản vá mới qua mạng'}
                    </Text>
                  </View>
                  {otaBusy ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                  ) : isOtaUpdateReady ? (
                    <View style={s.actionPillLive}>
                      <Text style={s.actionPillLiveText}>Áp dụng</Text>
                    </View>
                  ) : (
                    <View style={s.rowActionIconWrap}>
                      <DownloadTrayIcon size={15} color={colors.textSecondary} />
                    </View>
                  )}
                </Pressable>

                {onCheckStoreUpdate && (
                  <>
                    <View style={s.insetDivider} />
                    <Pressable
                      onPress={ctrl.handleStoreUpdateActionPress}
                      disabled={
                        storeUpdateStatus === 'checking' ||
                        storeUpdateStatus === 'installing'
                      }
                      accessibilityRole="button"
                      accessibilityLabel={
                        Platform.OS === 'ios'
                          ? 'Cập nhật trên App Store'
                          : 'Cập nhật trên Google Play'
                      }
                      style={({ pressed }) => [
                        s.rowItem,
                        pressed && s.rowPressed,
                        (storeUpdateStatus === 'checking' ||
                          storeUpdateStatus === 'installing') &&
                          s.disabled,
                      ]}
                    >
                      <View
                        style={[
                          s.rowIconWrap,
                          storeUpdateStatus === 'downloaded' &&
                            s.rowIconWrapLive,
                        ]}
                      >
                        <DownloadTrayIcon
                          size={17}
                          color={
                            storeUpdateStatus === 'downloaded'
                              ? colors.liveDark
                              : colors.textPrimary
                          }
                        />
                      </View>
                      <View style={s.rowTextCol}>
                        <Text style={s.rowTitle}>
                          {storeUpdateStatus === 'downloaded'
                            ? 'Cài bản mới từ Store'
                            : Platform.OS === 'ios'
                              ? 'Cập nhật trên App Store'
                              : 'Cập nhật trên Google Play'}
                        </Text>
                        <Text style={s.rowSubtitle}>
                          {storeUpdateStatus === 'downloaded'
                            ? 'Chạm để cài đặt và khởi động lại'
                            : storeUpdateStatus === 'downloading'
                              ? `Đang tải xuống... ${Math.round(storeProgress * 100)}%`
                              : storeUpdateStatus === 'checking'
                                ? 'Đang kiểm tra phiên bản trên Store...'
                                : storeAvailableVersion
                                  ? `Đã có phiên bản mới v${storeAvailableVersion}`
                                  : 'Kiểm tra bản phát hành mới trên cửa hàng'}
                        </Text>
                      </View>
                      {storeUpdateStatus === 'checking' ||
                      storeUpdateStatus === 'downloading' ||
                      storeUpdateStatus === 'installing' ? (
                        <ActivityIndicator size="small" color={colors.accent} />
                      ) : storeUpdateStatus === 'downloaded' ? (
                        <View style={s.actionPillLive}>
                          <Text style={s.actionPillLiveText}>Cài ngay</Text>
                        </View>
                      ) : (
                        <View style={s.rowActionIconWrap}>
                          <ExternalLinkIcon
                            size={15}
                            color={colors.textSecondary}
                          />
                        </View>
                      )}
                    </Pressable>
                  </>
                )}
              </View>
            </View>

            {/* Sign out action separated cleanly at bottom */}
            {user && (
              <Pressable
                onPress={ctrl.handleSignOutPress}
                disabled={authLoading || signingOut}
                accessibilityRole="button"
                style={({ pressed }) => [
                  s.signOutBtn,
                  (authLoading || signingOut) && s.disabled,
                  pressed && s.pressed,
                ]}
              >
                <Text style={s.signOutBtnText}>Đăng xuất tài khoản</Text>
              </Pressable>
            )}

            {/* Understated App Version Footer */}
            <View style={s.versionFooter}>
              <Text style={s.versionFooterText}>
                ShotDropVN • Phiên bản {appVersion} (Build {appBuild})
              </Text>
              {runtimeVersion && runtimeVersion !== appVersion ? (
                <Text style={s.versionFooterSub}>
                  Runtime {runtimeVersion}
                </Text>
              ) : null}
            </View>
          </View>
        )}

        {/* ==================== SUB-SCREEN: STATUS MENU & WIDGET ==================== */}
        {screen === 'status_widget' && (
          <View style={s.sectionsContainer}>
            {/* Controls Group */}
            <View style={s.groupBlock}>
              <Text style={s.sectionTitle}>Cấu hình hiển thị</Text>
              <View style={s.insetGroup}>
                <View style={s.rowItem}>
                  <View
                    style={[
                      s.rowIconWrap,
                      statusWidgetPrefs.statusMenuEnabled && s.rowIconWrapLive,
                    ]}
                  >
                    <BellStatusIcon
                      size={17}
                      color={
                        statusWidgetPrefs.statusMenuEnabled
                          ? colors.liveDark
                          : colors.textPrimary
                      }
                    />
                  </View>
                  <View style={s.rowTextCol}>
                    <Text style={s.rowTitle}>
                      {Platform.OS === 'ios'
                        ? 'Live Activity (Lock Screen & Island)'
                        : 'Thông báo cố định trên Status Bar'}
                    </Text>
                    <Text style={s.rowSubtitle}>
                      Tự bật khi có phiên đang chạy và tự ẩn khi kết thúc phiên
                    </Text>
                  </View>
                  <Switch
                    value={statusWidgetPrefs.statusMenuEnabled}
                    onValueChange={(v) => void onToggleStatusMenu(v)}
                    trackColor={{
                      false: colors.borderStrong,
                      true: colors.live,
                    }}
                    thumbColor={colors.surface}
                  />
                </View>

                <View style={s.insetDivider} />

                <View style={s.rowItem}>
                  <View
                    style={[
                      s.rowIconWrap,
                      statusWidgetPrefs.widgetEnabled && s.rowIconWrapLive,
                    ]}
                  >
                    <WidgetGridIcon
                      size={17}
                      color={
                        statusWidgetPrefs.widgetEnabled
                          ? colors.liveDark
                          : colors.textPrimary
                      }
                    />
                  </View>
                  <View style={s.rowTextCol}>
                    <Text style={s.rowTitle}>Đồng bộ Widget màn hình chính</Text>
                    <Text style={s.rowSubtitle}>
                      Hiển thị tên phiên, mã QR, mã Team/phiên hoặc Empty View
                    </Text>
                  </View>
                  <Switch
                    value={statusWidgetPrefs.widgetEnabled}
                    onValueChange={onToggleWidgetSync}
                    trackColor={{
                      false: colors.borderStrong,
                      true: colors.live,
                    }}
                    thumbColor={colors.surface}
                  />
                </View>
              </View>
            </View>

            {/* Live Widget Preview */}
            <View style={s.groupBlock}>
              <View style={s.previewHeaderRow}>
                <Text style={s.sectionTitle}>Xem trước Widget</Text>
                <View style={s.previewSegment} accessibilityRole="tablist">
                  <Pressable
                    onPress={() => setPreviewMode('active')}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: previewMode === 'active' }}
                    style={[
                      s.previewSegBtn,
                      previewMode === 'active' && s.previewSegBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        s.previewSegText,
                        previewMode === 'active' && s.previewSegTextActive,
                      ]}
                    >
                      Đang chạy
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setPreviewMode('empty')}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: previewMode === 'empty' }}
                    style={[
                      s.previewSegBtn,
                      previewMode === 'empty' && s.previewSegBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        s.previewSegText,
                        previewMode === 'empty' && s.previewSegTextActive,
                      ]}
                    >
                      Empty View
                    </Text>
                  </Pressable>
                </View>
              </View>

              {previewMode === 'active' ? (
                <View style={s.widgetMockFrame}>
                  <View style={s.widgetMockLeft}>
                    <View style={s.widgetLiveBadge}>
                      <View style={s.widgetLiveDot} />
                      <Text style={s.widgetLiveText}>
                        {liveWidgetPayload.hasSession ? 'LIVE' : 'MẪU LIVE'}
                      </Text>
                    </View>
                    <Text style={s.widgetSessionTitle} numberOfLines={2}>
                      {previewSessionName}
                    </Text>
                    <View style={s.widgetCodePill}>
                      <Text style={s.widgetCodeLabel}>MÃ</Text>
                      <Text style={s.widgetCodeValue}>{previewCode}</Text>
                    </View>
                    <Text style={s.widgetMetaLine} numberOfLines={1}>
                      {previewPhotoCount} ảnh • #{previewHash}
                      {previewTeamCount > 1
                        ? ` • Team ${previewTeamCount} máy`
                        : ''}
                    </Text>
                  </View>

                  <View style={s.widgetQrBox}>
                    <QRCode
                      value={previewQrUrl}
                      size={88}
                      color="#111110"
                      backgroundColor="#FFFFFF"
                    />
                  </View>
                </View>
              ) : (
                <View style={s.widgetEmptyFrame}>
                  <View style={s.widgetEmptyIcon}>
                    <QrViewfinderIcon size={22} color={colors.textSecondary} />
                  </View>
                  <View style={s.widgetEmptyTextCol}>
                    <Text style={s.widgetEmptyTitle}>Chưa có phiên chụp</Text>
                    <Text style={s.widgetEmptySub}>
                      Mở ShotDropVN để tạo mã QR mới hoặc nhập mã Team chụp chung
                    </Text>
                  </View>
                </View>
              )}
            </View>

            {/* Platform Actions & Permission */}
            <View style={s.groupBlock}>
              <Text style={s.sectionTitle}>Thao tác nhanh</Text>
              <View style={s.actionsStack}>
                {Platform.OS === 'android' &&
                  !statusWidgetCaps.notificationsGranted && (
                    <Pressable
                      onPress={() => void onRequestNotificationAccess()}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        s.primaryBtn,
                        pressed && s.pressed,
                      ]}
                    >
                      <Text style={s.primaryBtnText}>
                        Cấp quyền thông báo thanh trạng thái
                      </Text>
                    </Pressable>
                  )}

                {Platform.OS === 'android' && (
                  <Pressable
                    onPress={() => void onPinHomeWidget()}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      s.primaryBtn,
                      pressed && s.pressed,
                    ]}
                  >
                    <Text style={s.primaryBtnText}>
                      Ghim Widget ra màn hình chính
                    </Text>
                  </Pressable>
                )}

                <Pressable
                  onPress={() => void onSyncWidgetNow()}
                  disabled={syncingWidget}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    s.outlineBtn,
                    syncingWidget && s.disabled,
                    pressed && s.pressed,
                  ]}
                >
                  <Text style={s.outlineBtnText}>
                    {syncingWidget
                      ? 'Đang đồng bộ...'
                      : 'Đồng bộ Widget & Status ngay'}
                  </Text>
                </Pressable>
              </View>

              <Text style={s.helperCaption}>
                {Platform.OS === 'ios'
                  ? 'Cách thêm Widget trên iPhone: chạm giữ màn hình chính → bấm dấu + ở góc trên → tìm "ShotDropVN" và chọn cỡ Nhỏ hoặc Vừa. Live Activity tự hiện trên màn hình khoá khi bạn đang mở phiên.'
                  : 'Nếu điện thoại không hỗ trợ ghim tự động, hãy chạm giữ màn hình chính → Widget → chọn "ShotDropVN Phiên QR".'}
              </Text>
            </View>
          </View>
        )}

        {/* ==================== SUB-SCREEN: AUTH FLOW ==================== */}
        {screen === 'auth' && (
          <View style={s.sectionsContainer}>
            {(authView === 'signin' || authView === 'signup') && (
              <>
                <View style={s.segmentTrack} accessibilityRole="tablist">
                  <Pressable
                    onPress={ctrl.selectSignInTab}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: authView === 'signin' }}
                    style={[
                      s.segmentBtn,
                      authView === 'signin' && s.segmentBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        s.segmentText,
                        authView === 'signin' && s.segmentTextActive,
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
                      s.segmentBtn,
                      authView === 'signup' && s.segmentBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        s.segmentText,
                        authView === 'signup' && s.segmentTextActive,
                      ]}
                    >
                      Đăng ký
                    </Text>
                  </Pressable>
                </View>

                {renderGoogleButton(
                  authView === 'signup'
                    ? 'Đăng ký nhanh với Google'
                    : 'Tiếp tục với Google'
                )}

                <View style={s.dividerRow}>
                  <View style={s.dividerLine} />
                  <Text style={s.dividerText}>
                    {authView === 'signup' ? 'hoặc tạo bằng Email' : 'hoặc'}
                  </Text>
                  <View style={s.dividerLine} />
                </View>
              </>
            )}

            {authView === 'signin' && (
              <View style={s.sectionsContainer}>
                <View style={s.segmentTrack}>
                  <Pressable
                    onPress={ctrl.selectAccountMethod}
                    style={[
                      s.segmentBtn,
                      signInMethod === 'account' && s.segmentBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        s.segmentText,
                        signInMethod === 'account' && s.segmentTextActive,
                      ]}
                    >
                      Email / Tài khoản
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={ctrl.selectPhoneMethod}
                    style={[
                      s.segmentBtn,
                      signInMethod === 'phone' && s.segmentBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        s.segmentText,
                        signInMethod === 'phone' && s.segmentTextActive,
                      ]}
                    >
                      Số điện thoại
                    </Text>
                  </Pressable>
                </View>

                {signInMethod === 'account' ? (
                  <View style={s.formCard}>
                    <View style={s.fieldGroup}>
                      <Text style={s.fieldLabel}>Email hoặc @username</Text>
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
                        style={s.input}
                      />
                    </View>

                    <View style={s.fieldGroup}>
                      <Text style={s.fieldLabel}>Mật khẩu</Text>
                      <TextInput
                        value={ctrl.password}
                        onChangeText={ctrl.setPassword}
                        secureTextEntry
                        textContentType="password"
                        autoComplete="password"
                        placeholder="Nhập mật khẩu"
                        placeholderTextColor={colors.textMuted}
                        style={s.input}
                      />
                    </View>

                    <View style={s.inlineLinksRow}>
                      <Pressable onPress={ctrl.selectEmailOtpTab} hitSlop={6}>
                        <Text style={s.inlineLinkText}>Dùng OTP Email</Text>
                      </Pressable>
                      <Pressable onPress={ctrl.selectResetTab} hitSlop={6}>
                        <Text style={s.inlineLinkText}>Quên mật khẩu?</Text>
                      </Pressable>
                    </View>

                    <Pressable
                      onPress={ctrl.handleSignInSubmit}
                      disabled={authLoading}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        s.primaryBtn,
                        authLoading && s.disabled,
                        pressed && s.pressed,
                      ]}
                    >
                      {authLoading ? (
                        <ActivityIndicator
                          size="small"
                          color={colors.textInverse}
                        />
                      ) : (
                        <Text style={s.primaryBtnText}>Đăng nhập</Text>
                      )}
                    </Pressable>
                  </View>
                ) : (
                  <View style={s.formCard}>
                    <View style={s.fieldGroup}>
                      <Text style={s.fieldLabel}>Số điện thoại</Text>
                      <TextInput
                        value={ctrl.phoneInput}
                        onChangeText={ctrl.setPhoneInput}
                        keyboardType="phone-pad"
                        textContentType="telephoneNumber"
                        autoComplete="tel"
                        placeholder="09xx xxx xxx"
                        placeholderTextColor={colors.textMuted}
                        style={s.input}
                      />
                      {normalizedPhone.length >= 4 && (
                        <Text style={s.helperNote}>{normalizedPhone}</Text>
                      )}
                    </View>

                    {ctrl.phoneOtpSentTo ? (
                      <View style={s.fieldGroup}>
                        <Text style={s.fieldLabel}>Mã OTP 6 số</Text>
                        <TextInput
                          value={ctrl.phoneOtpCode}
                          onChangeText={ctrl.setPhoneOtpCode}
                          keyboardType="number-pad"
                          textContentType="oneTimeCode"
                          maxLength={6}
                          placeholder="000000"
                          placeholderTextColor={colors.textMuted}
                          style={[s.input, s.otpInput]}
                        />
                      </View>
                    ) : null}

                    <View style={s.authBtnRow}>
                      <Pressable
                        onPress={ctrl.handleSendPhoneOtp}
                        disabled={authLoading || ctrl.phoneCooldown > 0}
                        style={({ pressed }) => [
                          ctrl.phoneOtpSentTo ? s.outlineBtn : s.primaryBtn,
                          (authLoading || ctrl.phoneCooldown > 0) && s.disabled,
                          pressed && s.pressed,
                        ]}
                      >
                        <Text
                          style={
                            ctrl.phoneOtpSentTo
                              ? s.outlineBtnText
                              : s.primaryBtnText
                          }
                        >
                          {ctrl.phoneCooldown > 0
                            ? `${ctrl.phoneCooldown}s`
                            : ctrl.phoneOtpSentTo
                              ? 'Gửi lại'
                              : 'Gửi mã OTP'}
                        </Text>
                      </Pressable>

                      {ctrl.phoneOtpSentTo ? (
                        <Pressable
                          onPress={ctrl.handleVerifyPhoneOtp}
                          disabled={authLoading}
                          style={({ pressed }) => [
                            s.primaryBtn,
                            authLoading && s.disabled,
                            pressed && s.pressed,
                          ]}
                        >
                          <Text style={s.primaryBtnText}>Xác thực</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                )}
              </View>
            )}

            {authView === 'signup' && (
              <View style={s.formCard}>
                <View style={s.fieldGroup}>
                  <Text style={s.fieldLabel}>Tên hiển thị / Studio</Text>
                  <TextInput
                    value={ctrl.signUpName}
                    onChangeText={ctrl.setSignUpName}
                    placeholder="VD: Minh Anh Studio"
                    placeholderTextColor={colors.textMuted}
                    style={s.input}
                  />
                </View>

                <View style={s.fieldGroup}>
                  <Text style={s.fieldLabel}>@username (tuỳ chọn)</Text>
                  <TextInput
                    value={ctrl.signUpUsername}
                    onChangeText={ctrl.setSignUpUsername}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="@minhanh"
                    placeholderTextColor={colors.textMuted}
                    style={s.input}
                  />
                </View>

                <View style={s.fieldGroup}>
                  <Text style={s.fieldLabel}>Email *</Text>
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
                    style={s.input}
                  />
                </View>

                <View style={s.fieldGroup}>
                  <Text style={s.fieldLabel}>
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
                    style={s.input}
                  />
                </View>

                <Pressable
                  onPress={ctrl.handleSignUpSubmit}
                  disabled={authLoading}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    s.primaryBtn,
                    authLoading && s.disabled,
                    pressed && s.pressed,
                  ]}
                >
                  {authLoading ? (
                    <ActivityIndicator
                      size="small"
                      color={colors.textInverse}
                    />
                  ) : (
                    <Text style={s.primaryBtnText}>Tạo tài khoản Free</Text>
                  )}
                </Pressable>
              </View>
            )}

            {authView === 'email_otp' && (
              <View style={s.formCard}>
                <View style={s.fieldGroup}>
                  <Text style={s.fieldLabel}>Email nhận mã OTP</Text>
                  <TextInput
                    value={ctrl.otpEmailInput}
                    onChangeText={ctrl.setOtpEmailInput}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    placeholder="studio@email.com"
                    placeholderTextColor={colors.textMuted}
                    style={s.input}
                  />
                </View>
                {ctrl.emailOtpSent && (
                  <View style={s.fieldGroup}>
                    <Text style={s.fieldLabel}>Mã OTP 6 số</Text>
                    <TextInput
                      value={ctrl.emailOtpCode}
                      onChangeText={ctrl.setEmailOtpCode}
                      keyboardType="number-pad"
                      textContentType="oneTimeCode"
                      maxLength={6}
                      placeholder="000000"
                      placeholderTextColor={colors.textMuted}
                      style={[s.input, s.otpInput]}
                    />
                  </View>
                )}
                <View style={s.authBtnRow}>
                  <Pressable
                    onPress={ctrl.handleSendEmailOtp}
                    disabled={authLoading}
                    style={({ pressed }) => [
                      ctrl.emailOtpSent ? s.outlineBtn : s.primaryBtn,
                      authLoading && s.disabled,
                      pressed && s.pressed,
                    ]}
                  >
                    <Text
                      style={
                        ctrl.emailOtpSent ? s.outlineBtnText : s.primaryBtnText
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
                        s.primaryBtn,
                        authLoading && s.disabled,
                        pressed && s.pressed,
                      ]}
                    >
                      <Text style={s.primaryBtnText}>Xác nhận</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            )}

            {authView === 'reset' && (
              <View style={s.formCard}>
                <View style={s.fieldGroup}>
                  <Text style={s.fieldLabel}>Email hoặc @username</Text>
                  <TextInput
                    value={ctrl.identifier}
                    onChangeText={ctrl.setIdentifier}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    placeholder="Nhập email hoặc @username"
                    placeholderTextColor={colors.textMuted}
                    style={s.input}
                  />
                </View>
                <Pressable
                  onPress={ctrl.handleResetPasswordSubmit}
                  disabled={authLoading}
                  style={({ pressed }) => [
                    s.primaryBtn,
                    authLoading && s.disabled,
                    pressed && s.pressed,
                  ]}
                >
                  <Text style={s.primaryBtnText}>
                    Gửi email đặt lại mật khẩu
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        )}

        {/* ==================== SUB-SCREEN: PROFILE EDITOR ==================== */}
        {screen === 'profile_edit' && (
          <View style={s.formCard}>
            <View style={s.avatarEditRow}>
              <Pressable
                onPress={ctrl.handlePickAvatar}
                accessibilityRole="button"
                accessibilityLabel="Chọn ảnh đại diện mới"
                style={({ pressed }) => [
                  s.avatarEditCircle,
                  pressed && s.pressed,
                ]}
              >
                {ctrl.editAvatarUri || user?.avatarUrl ? (
                  <Image
                    source={{
                      uri: (ctrl.editAvatarUri || user?.avatarUrl) as string,
                    }}
                    style={s.avatarEditImage}
                  />
                ) : (
                  <Text style={s.avatarEditInitial}>
                    {(user?.displayName || 'N').charAt(0).toUpperCase()}
                  </Text>
                )}
              </Pressable>
              <View style={s.avatarEditCol}>
                <Text style={s.rowTitle}>Ảnh đại diện</Text>
                <Pressable
                  onPress={ctrl.handlePickAvatar}
                  disabled={authLoading}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    s.avatarPickBtn,
                    authLoading && s.disabled,
                    pressed && s.pressed,
                  ]}
                >
                  <Text style={s.avatarPickBtnText}>
                    {ctrl.editAvatarUri ? 'Chọn ảnh khác' : 'Đổi ảnh đại diện'}
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={s.fieldGroup}>
              <Text style={s.fieldLabel}>Tên hiển thị</Text>
              <TextInput
                value={ctrl.editName}
                onChangeText={ctrl.setEditName}
                placeholder="Tên của bạn"
                placeholderTextColor={colors.textMuted}
                style={s.input}
              />
            </View>
            <View style={s.fieldGroup}>
              <Text style={s.fieldLabel}>@username</Text>
              <TextInput
                value={ctrl.editUsername}
                onChangeText={ctrl.setEditUsername}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="@ten_studio"
                placeholderTextColor={colors.textMuted}
                style={s.input}
              />
            </View>
            <View style={s.fieldGroup}>
              <Text style={s.fieldLabel}>Tên Studio</Text>
              <TextInput
                value={ctrl.editStudio}
                onChangeText={ctrl.setEditStudio}
                placeholder="Tên Studio"
                placeholderTextColor={colors.textMuted}
                style={s.input}
              />
            </View>
            <View style={s.fieldGroup}>
              <Text style={s.fieldLabel}>SĐT / Zalo</Text>
              <TextInput
                value={ctrl.editPhoneOrZalo}
                onChangeText={ctrl.setEditPhoneOrZalo}
                keyboardType="phone-pad"
                placeholder="09xx xxx xxx"
                placeholderTextColor={colors.textMuted}
                style={s.input}
              />
            </View>
            <Pressable
              onPress={ctrl.handleSaveProfile}
              disabled={authLoading}
              style={({ pressed }) => [
                s.primaryBtn,
                authLoading && s.disabled,
                pressed && s.pressed,
              ]}
            >
              <Text style={s.primaryBtnText}>
                {authLoading ? 'Đang lưu...' : 'Lưu hồ sơ'}
              </Text>
            </Pressable>
          </View>
        )}

        {/* ==================== SUB-SCREEN: PRO PLAN & CHECKOUT ==================== */}
        {screen === 'pro_upgrade' && (
          <View style={s.sectionsContainer}>
            <View style={s.formCard}>
              <View style={s.nameBadgeRow}>
                <Text style={s.planHeroTitle}>
                  {isPro ? 'Đang sử dụng gói Pro' : 'Gói hiện tại: Free'}
                </Text>
                <View style={[s.planChip, isPro && s.planChipPro]}>
                  <Text style={[s.planChipText, isPro && s.planChipTextPro]}>
                    {isPro ? 'Pro' : 'Free'}
                  </Text>
                </View>
              </View>
              <Text style={s.rowSubtitle}>
                {user?.email || user?.phone
                  ? `Tài khoản: ${user.email || user.phone}${
                      isPro && entitlements.expiresAt
                        ? ` • Hiệu lực đến ${VI_DATE_FORMATTER.format(
                            new Date(entitlements.expiresAt)
                          )}`
                        : ' • 100.000đ / tháng'
                    }`
                  : 'Đăng nhập tài khoản để đồng bộ và kích hoạt gói Pro (100.000đ/tháng).'}
              </Text>
              <View style={s.benefitList}>
                {PRO_BENEFITS.map((item) => (
                  <View key={item} style={s.benefitRow}>
                    <CheckIcon size={15} color={colors.liveDark} />
                    <Text style={s.benefitText}>{item}</Text>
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

            <View style={s.formCard}>
              {!user ? (
                <Pressable
                  onPress={ctrl.openSignIn}
                  style={({ pressed }) => [s.primaryBtn, pressed && s.pressed]}
                >
                  <Text style={s.primaryBtnText}>
                    Đăng nhập để nâng cấp Pro
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={ctrl.handleRefreshPlan}
                  disabled={planRefreshing}
                  style={({ pressed }) => [
                    s.outlineBtn,
                    planRefreshing && s.disabled,
                    pressed && s.pressed,
                  ]}
                >
                  <Text style={s.outlineBtnText}>
                    {planRefreshing
                      ? 'Đang kiểm tra trạng thái...'
                      : isPro
                        ? 'Làm mới trạng thái gói Pro'
                        : 'Đã chuyển khoản? Kiểm tra gói ngay'}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        )}

        {/* ==================== SUB-SCREEN: THEME CUSTOMIZER ==================== */}
        {screen === 'theme_settings' && (
          <View style={s.sectionsContainer}>
            <View style={s.formCard}>
              <Text style={s.sectionTitleInline}>Chế độ nền</Text>
              <View style={s.themeModeGrid}>
                {THEME_MODE_PRESETS.map((preset) => {
                  const active = themePref.mode === preset.id;
                  return (
                    <Pressable
                      key={preset.id}
                      onPress={() => onSelectThemeMode(preset.id)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        s.themeModeCard,
                        active && s.themeModeCardActive,
                        pressed && s.pressed,
                      ]}
                    >
                      <View
                        style={[
                          s.themeSwatchStrip,
                          { backgroundColor: preset.previewCanvas },
                        ]}
                      >
                        <View
                          style={[
                            s.themeSwatchInner,
                            { backgroundColor: preset.previewSurface },
                          ]}
                        >
                          <View
                            style={[
                              s.themeSwatchDot,
                              { backgroundColor: preset.previewText },
                            ]}
                          />
                        </View>
                      </View>
                      <View style={s.themeModeTextRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={s.themeModeTitle} numberOfLines={1}>
                            {preset.label}
                          </Text>
                          <Text style={s.themeModeSub} numberOfLines={1}>
                            {preset.subtitle}
                          </Text>
                        </View>
                        {active && (
                          <View style={s.themeCheckBadge}>
                            <CheckIcon size={11} color={colors.textInverse} />
                          </View>
                        )}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={s.formCard}>
              <Text style={s.sectionTitleInline}>Màu nhấn chính</Text>
              <View style={s.accentGrid}>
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
                        s.accentChip,
                        active && s.accentChipActive,
                        pressed && s.pressed,
                      ]}
                    >
                      <View
                        style={[
                          s.accentCircle,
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
                      <Text style={s.accentLabel}>{preset.label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={s.fieldLabel}>Hoặc mã Hex tuỳ chỉnh</Text>
              <View style={s.customHexRow}>
                <View
                  style={[
                    s.customHexPreview,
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
                  style={s.customHexInput}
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
                    s.customHexApplyBtn,
                    !normalizeHexColor(customHexDraft) && s.disabled,
                    pressed && s.pressed,
                  ]}
                >
                  <Text style={s.customHexApplyText}>Áp dụng</Text>
                </Pressable>
              </View>
            </View>

            <Pressable
              onPress={() => {
                onResetTheme();
                setCustomHexDraft('#059669');
              }}
              accessibilityRole="button"
              style={({ pressed }) => [s.outlineBtn, pressed && s.pressed]}
            >
              <Text style={s.outlineBtnText}>Khôi phục giao diện mặc định</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

function createSettingsStyles() {
  return StyleSheet.create({
    flexRoot: {
      flex: 1,
      backgroundColor: colors.canvas,
    },
    subNavBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    subNavBackBtn: {
      width: 44,
      height: 44,
      borderRadius: radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: -8,
    },
    subNavTitle: {
      flex: 1,
      textAlign: 'center',
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    subNavSpacer: {
      width: 36,
    },
    scrollContent: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      gap: spacing.lg,
    },
    sectionsContainer: {
      gap: spacing.lg,
    },
    groupBlock: {
      gap: spacing.sm,
    },
    sectionTitle: {
      fontSize: 13.5,
      fontWeight: '700',
      color: colors.textSecondary,
      paddingHorizontal: 4,
    },
    sectionTitleInline: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    insetGroup: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    profileRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
    },
    avatarCircle: {
      width: 48,
      height: 48,
      borderRadius: radii.pill,
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    avatarCircleActive: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    avatarImage: {
      width: 48,
      height: 48,
      borderRadius: radii.pill,
    },
    avatarInitial: {
      fontSize: 19,
      fontWeight: '800',
      color: colors.textInverse,
    },
    profileInfoCol: {
      flex: 1,
      gap: 3,
    },
    nameBadgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    profileName: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
      flexShrink: 1,
    },
    profileMeta: {
      fontSize: 12.5,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    planChip: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: radii.pill,
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    planChipPro: {
      backgroundColor: colors.liveSoft,
      borderColor: colors.liveBorder,
    },
    planChipText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    planChipTextPro: {
      color: colors.liveDark,
    },
    hairline: {
      height: 1,
      backgroundColor: colors.border,
    },
    insetDivider: {
      height: 1,
      backgroundColor: colors.border,
      marginLeft: 66,
    },
    inlineActionRow: {
      flexDirection: 'row',
      gap: spacing.sm,
      padding: spacing.md,
    },
    rowItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.md,
      paddingVertical: 13,
      minHeight: 56,
    },
    rowPressed: {
      backgroundColor: colors.subtle,
    },
    rowIconWrap: {
      width: 36,
      height: 36,
      borderRadius: radii.md,
      backgroundColor: colors.subtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowIconWrapLive: {
      backgroundColor: colors.liveSoft,
      borderWidth: 1,
      borderColor: colors.liveBorder,
    },
    rowTextCol: {
      flex: 1,
      gap: 2,
    },
    rowTitle: {
      fontSize: 14.5,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    rowSubtitle: {
      fontSize: 12.5,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    themeDotPreview: {
      width: 14,
      height: 14,
      borderRadius: radii.pill,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    liveBadgeDot: {
      width: 8,
      height: 8,
      borderRadius: radii.pill,
      backgroundColor: colors.live,
    },
    signOutBtn: {
      minHeight: 48,
      borderRadius: radii.lg,
      backgroundColor: colors.errorSoft,
      borderWidth: 1,
      borderColor: colors.errorBorder,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
    },
    signOutBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.error,
    },
    // Preview Widget styles
    previewHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    previewSegment: {
      flexDirection: 'row',
      backgroundColor: colors.subtle,
      borderRadius: radii.pill,
      padding: 3,
      borderWidth: 1,
      borderColor: colors.border,
    },
    previewSegBtn: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radii.pill,
    },
    previewSegBtnActive: {
      backgroundColor: colors.surface,
    },
    previewSegText: {
      fontSize: 11.5,
      fontWeight: '600',
      color: colors.textMuted,
    },
    previewSegTextActive: {
      color: colors.textPrimary,
      fontWeight: '700',
    },
    widgetMockFrame: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      backgroundColor: '#141413',
      borderRadius: 22,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: '#2B2B28',
    },
    widgetMockLeft: {
      flex: 1,
      gap: 7,
    },
    widgetLiveBadge: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: 'rgba(34, 197, 94, 0.16)',
      borderColor: 'rgba(74, 222, 128, 0.35)',
      borderWidth: 1,
      borderRadius: radii.pill,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    widgetLiveDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: '#22C55E',
    },
    widgetLiveText: {
      fontSize: 10.5,
      fontWeight: '800',
      color: '#86EFAC',
      letterSpacing: 0.4,
    },
    widgetSessionTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: '#F5F5F3',
      lineHeight: 20,
    },
    widgetCodePill: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: '#232320',
      borderWidth: 1,
      borderColor: '#3A3A35',
      borderRadius: radii.sm,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    widgetCodeLabel: {
      fontSize: 10,
      fontWeight: '700',
      color: '#A1A19A',
    },
    widgetCodeValue: {
      fontSize: 13.5,
      fontWeight: '800',
      color: '#FFFFFF',
      fontVariant: ['tabular-nums'],
      letterSpacing: 1.2,
    },
    widgetMetaLine: {
      fontSize: 11.5,
      color: '#B5B4AE',
    },
    widgetQrBox: {
      padding: 8,
      backgroundColor: '#FFFFFF',
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    widgetEmptyFrame: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      backgroundColor: colors.surface,
      borderRadius: 22,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
      minHeight: 112,
    },
    widgetEmptyIcon: {
      width: 48,
      height: 48,
      borderRadius: radii.md,
      backgroundColor: colors.subtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    widgetEmptyTextCol: {
      flex: 1,
      gap: 4,
    },
    widgetEmptyTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    widgetEmptySub: {
      fontSize: 12.5,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    actionsStack: {
      gap: spacing.sm,
    },
    helperCaption: {
      fontSize: 12,
      color: colors.textMuted,
      lineHeight: 18,
      paddingHorizontal: 4,
      marginTop: 4,
    },
    // Shared buttons, forms, feedback
    primaryBtn: {
      flex: 1,
      minHeight: 46,
      borderRadius: radii.md,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
    },
    primaryBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textInverse,
    },
    outlineBtn: {
      flex: 1,
      minHeight: 46,
      borderRadius: radii.md,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
    },
    outlineBtnText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    oauthPrimaryBtn: {
      minHeight: 48,
      borderRadius: radii.md,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      paddingHorizontal: spacing.lg,
    },
    oauthPrimaryText: {
      fontSize: 14.5,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    segmentTrack: {
      flexDirection: 'row',
      backgroundColor: colors.subtle,
      borderRadius: radii.md,
      padding: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    segmentBtn: {
      flex: 1,
      minHeight: 40,
      borderRadius: radii.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    segmentBtnActive: {
      backgroundColor: colors.surface,
    },
    segmentText: {
      fontSize: 13.5,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    segmentTextActive: {
      color: colors.textPrimary,
      fontWeight: '700',
    },
    dividerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    dividerLine: {
      flex: 1,
      height: 1,
      backgroundColor: colors.border,
    },
    dividerText: {
      fontSize: 12,
      color: colors.textMuted,
    },
    formCard: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.lg,
      gap: spacing.md,
    },
    fieldGroup: {
      gap: 6,
    },
    fieldLabel: {
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    input: {
      minHeight: 46,
      borderRadius: radii.md,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      paddingHorizontal: 14,
      fontSize: 14.5,
      color: colors.textPrimary,
    },
    otpInput: {
      textAlign: 'center',
      fontSize: 18,
      fontWeight: '800',
      letterSpacing: 6,
    },
    helperNote: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.liveDark,
    },
    inlineLinksRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    inlineLinkText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    authBtnRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    avatarEditRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    avatarEditCircle: {
      width: 64,
      height: 64,
      borderRadius: radii.pill,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    avatarEditImage: {
      width: 64,
      height: 64,
      borderRadius: radii.pill,
    },
    avatarEditInitial: {
      fontSize: 24,
      fontWeight: '800',
      color: colors.textInverse,
    },
    avatarEditCol: {
      flex: 1,
      gap: 6,
    },
    avatarPickBtn: {
      alignSelf: 'flex-start',
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: radii.sm,
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    avatarPickBtnText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    planHeroTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.textPrimary,
      flexShrink: 1,
    },
    benefitList: {
      gap: 8,
    },
    benefitRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
    },
    benefitText: {
      flex: 1,
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 19,
    },
    // Theme controls
    themeModeGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    themeModeCard: {
      width: '48%',
      flexGrow: 1,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceElevated,
      overflow: 'hidden',
    },
    themeModeCardActive: {
      borderColor: colors.accent,
      borderWidth: 1.5,
    },
    themeSwatchStrip: {
      height: 44,
      padding: 8,
      justifyContent: 'flex-end',
    },
    themeSwatchInner: {
      height: 22,
      borderRadius: 6,
      paddingHorizontal: 8,
      justifyContent: 'center',
    },
    themeSwatchDot: {
      width: 18,
      height: 5,
      borderRadius: 3,
    },
    themeModeTextRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      padding: 10,
    },
    themeModeTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    themeModeSub: {
      fontSize: 11,
      color: colors.textMuted,
    },
    themeCheckBadge: {
      width: 18,
      height: 18,
      borderRadius: 9,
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
      paddingVertical: 8,
      borderRadius: radii.pill,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    accentChipActive: {
      borderColor: colors.accent,
      borderWidth: 1.5,
    },
    accentCircle: {
      width: 18,
      height: 18,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    accentLabel: {
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    customHexRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    customHexPreview: {
      width: 36,
      height: 36,
      borderRadius: radii.sm,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    customHexInput: {
      flex: 1,
      height: 42,
      borderRadius: radii.sm,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      paddingHorizontal: 12,
      fontSize: 13.5,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    customHexApplyBtn: {
      height: 42,
      paddingHorizontal: 14,
      borderRadius: radii.sm,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    customHexApplyText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textInverse,
    },
    // Feedback banner
    feedbackBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      borderRadius: radii.md,
      borderWidth: 1,
      paddingHorizontal: spacing.md,
      paddingVertical: 11,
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
      backgroundColor: colors.subtle,
      borderColor: colors.borderStrong,
    },
    feedbackIconCircle: {
      width: 20,
      height: 20,
      borderRadius: 10,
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
      lineHeight: 18,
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
    pressed: {
      opacity: 0.78,
    },
    disabled: {
      opacity: 0.5,
    },
    rowActionIconWrap: {
      width: 30,
      height: 30,
      borderRadius: radii.pill,
      backgroundColor: colors.subtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionPillLive: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radii.pill,
      backgroundColor: colors.liveSoft,
      borderWidth: 1,
      borderColor: colors.liveBorder,
    },
    actionPillLiveText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: colors.liveDark,
    },
    versionFooter: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingTop: spacing.xs,
      paddingBottom: spacing.sm,
      gap: 2,
    },
    versionFooterText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
      letterSpacing: 0.1,
    },
    versionFooterSub: {
      fontSize: 11,
      color: colors.textMuted,
    },
  });
}
