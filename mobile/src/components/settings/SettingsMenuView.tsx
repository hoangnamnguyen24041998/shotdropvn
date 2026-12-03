import React, { memo, useCallback, useMemo } from 'react';
import { Image, Platform, Pressable, Switch, Text, View } from 'react-native';
import type { UpdateStatus } from '@nameisjayant/react-native-in-app-update';
import {
  BellStatusIcon,
  ChevronRightIcon,
  PaletteIcon,
  QrViewfinderIcon,
  UserProfileIcon,
  WidgetGridIcon,
} from '../Icons';
import { colors, formatThemeSummary, type ThemePreference } from '../../theme/tokens';
import type { StatusWidgetPreferences } from '../../hooks/useStatusWidgetSettings';
import type { LiveSessionWidgetPayload } from '../../lib/liveSessionWidget';
import type { AuthUserSummary, UserEntitlements } from '../../types';
import type { SettingsStyles } from './settingsStyles';
import { SettingsUpdatesSection } from './SettingsUpdatesSection';

interface SettingsMenuViewProps {
  s: SettingsStyles;
  user: AuthUserSummary | null;
  entitlements: UserEntitlements;
  sessionsCount: number;
  authLoading: boolean;
  signingOut: boolean;
  isPro: boolean;
  appVersion: string;
  appBuild: number;
  runtimeVersion: string | null;
  otaUpdateId: string | null;
  isEmbeddedLaunch: boolean;
  isCheckingOta: boolean;
  isDownloadingOta: boolean;
  isOtaUpdateReady: boolean;
  otaBusy: boolean;
  storeUpdateStatus: UpdateStatus;
  storeProgress: number;
  storeAvailableVersion: string | null;
  hasStoreUpdateHandler: boolean;
  themePref: ThemePreference;
  statusWidgetPrefs: StatusWidgetPreferences;
  liveWidgetPayload: LiveSessionWidgetPayload;
  onToggleStatusMenuSwitch: (value: boolean) => void;
  onOpenSignIn: () => void;
  onOpenSignUp: () => void;
  onOpenProfileEdit: () => void;
  onOpenSessions: () => void;
  onOpenStatusWidgetSettings: () => void;
  onOpenThemeSettings: () => void;
  onOtaActionPress: () => void;
  onStoreUpdateActionPress: () => void;
  onSignOutPress: () => void;
}

export const SettingsMenuView = memo(function SettingsMenuView({
  s,
  user,
  entitlements,
  sessionsCount,
  authLoading,
  signingOut,
  isPro,
  appVersion,
  appBuild,
  runtimeVersion,
  otaUpdateId,
  isEmbeddedLaunch,
  isCheckingOta,
  isDownloadingOta,
  isOtaUpdateReady,
  otaBusy,
  storeUpdateStatus,
  storeProgress,
  storeAvailableVersion,
  hasStoreUpdateHandler,
  themePref,
  statusWidgetPrefs,
  liveWidgetPayload,
  onToggleStatusMenuSwitch,
  onOpenSignIn,
  onOpenSignUp,
  onOpenProfileEdit,
  onOpenSessions,
  onOpenStatusWidgetSettings,
  onOpenThemeSettings,
  onOtaActionPress,
  onStoreUpdateActionPress,
  onSignOutPress,
}: SettingsMenuViewProps) {
  const rowStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [s.rowItem, pressed && s.rowPressed],
    [s]
  );

  const primaryBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [s.primaryBtn, pressed && s.pressed],
    [s]
  );

  const outlineBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [s.outlineBtn, pressed && s.pressed],
    [s]
  );

  const signOutBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      s.signOutBtn,
      (authLoading || signingOut) && s.disabled,
      pressed && s.pressed,
    ],
    [authLoading, s, signingOut]
  );

  const themeDotStyle = useMemo(
    () => [s.themeDotPreview, { backgroundColor: colors.accent }],
    [s.themeDotPreview]
  );

  return (
    <View style={s.sectionsContainer}>
      {/* Section 1: Account & Studio Profile */}
      <View style={s.groupBlock}>
        <Text style={s.sectionTitle}>Tài khoản Studio</Text>
        <View style={s.insetGroup}>
          <View style={s.profileRow}>
            <View
              style={[
                s.avatarCircle,
                Boolean(user) && !user?.avatarUrl && s.avatarCircleActive,
                Boolean(user?.avatarUrl) && s.avatarCircleTransparent,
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
                    <Text style={[s.planChipText, isPro && s.planChipTextPro]}>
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
                onPress={onOpenSignIn}
                accessibilityRole="button"
                style={primaryBtnStyle}
              >
                <Text style={s.primaryBtnText}>Đăng nhập</Text>
              </Pressable>
              <Pressable
                onPress={onOpenSignUp}
                accessibilityRole="button"
                style={outlineBtnStyle}
              >
                <Text style={s.outlineBtnText}>Đăng ký</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={onOpenProfileEdit}
              accessibilityRole="button"
              style={rowStyle}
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

      {/* Section 2: Active Sessions (Pro only; upgrade section hidden) */}
      {user && isPro && (
        <View style={s.groupBlock}>
          <Text style={s.sectionTitle}>Phiên chụp</Text>
          <View style={s.insetGroup}>
            <Pressable
              onPress={onOpenSessions}
              accessibilityRole="button"
              style={rowStyle}
            >
              <View style={s.rowIconWrap}>
                <QrViewfinderIcon size={17} color={colors.textPrimary} />
              </View>
              <View style={s.rowTextCol}>
                <Text style={s.rowTitle}>Quản lý phiên chụp</Text>
                <Text style={s.rowSubtitle}>
                  Đang mở {sessionsCount}/{entitlements.maxActiveSessions} phiên QR
                </Text>
              </View>
              <ChevronRightIcon size={16} color={colors.textMuted} />
            </Pressable>
          </View>
        </View>
      )}

      {/* Section 3: Status Menu & Home Screen Widget */}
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
              onValueChange={onToggleStatusMenuSwitch}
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
            onPress={onOpenStatusWidgetSettings}
            accessibilityRole="button"
            style={rowStyle}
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
            onPress={onOpenThemeSettings}
            accessibilityRole="button"
            style={rowStyle}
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
            <View style={themeDotStyle} />
            <ChevronRightIcon size={16} color={colors.textMuted} />
          </Pressable>
        </View>
      </View>

      {/* Section 5: App Updates */}
      <SettingsUpdatesSection
        s={s}
        otaUpdateId={otaUpdateId}
        isEmbeddedLaunch={isEmbeddedLaunch}
        isCheckingOta={isCheckingOta}
        isDownloadingOta={isDownloadingOta}
        isOtaUpdateReady={isOtaUpdateReady}
        otaBusy={otaBusy}
        storeUpdateStatus={storeUpdateStatus}
        storeProgress={storeProgress}
        storeAvailableVersion={storeAvailableVersion}
        hasStoreUpdateHandler={hasStoreUpdateHandler}
        onOtaActionPress={onOtaActionPress}
        onStoreUpdateActionPress={onStoreUpdateActionPress}
      />

      {/* Sign out action separated cleanly at bottom */}
      {user && (
        <Pressable
          onPress={onSignOutPress}
          disabled={authLoading || signingOut}
          accessibilityRole="button"
          style={signOutBtnStyle}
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
          <Text style={s.versionFooterSub}>Runtime {runtimeVersion}</Text>
        ) : null}
      </View>
    </View>
  );
});
