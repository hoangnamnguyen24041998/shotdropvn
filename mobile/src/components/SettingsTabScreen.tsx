import React, { useCallback, useEffect, useMemo } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import type { UpdateStatus } from '@nameisjayant/react-native-in-app-update';
import type { UnifiedSubHeaderState } from './AppHeader';
import type {
  ThemeAccentId,
  ThemeModeId,
  ThemePreference,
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
import { createSettingsStyles } from './settings/settingsStyles';
import { SettingsFeedbackBanner } from './settings/SettingsFeedbackBanner';
import { SettingsMenuView } from './settings/SettingsMenuView';
import { SettingsWidgetView } from './settings/SettingsWidgetView';
import { SettingsAuthView } from './settings/SettingsAuthView';
import { SettingsProfileView } from './settings/SettingsProfileView';
import { SettingsProUpgradeView } from './settings/SettingsProUpgradeView';
import { SettingsAppearanceView } from './settings/SettingsAppearanceView';

export interface SettingsTabScreenProps {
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
  onDispatchLoading?: (
    action:
      | { type: 'SHOW'; title: string; subtitle?: string }
      | { type: 'HIDE' }
  ) => void;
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

  const handleToggleStatusMenuSwitch = useCallback(
    (v: boolean) => {
      void onToggleStatusMenu(v);
    },
    [onToggleStatusMenu]
  );

  const handlePressRequestNotificationAccess = useCallback(() => {
    void onRequestNotificationAccess();
  }, [onRequestNotificationAccess]);

  const handlePressPinHomeWidget = useCallback(() => {
    void onPinHomeWidget();
  }, [onPinHomeWidget]);

  const handlePressSyncWidgetNow = useCallback(() => {
    void onSyncWidgetNow();
  }, [onSyncWidgetNow]);

  const { screen, planRefreshing, otaBusy, isPro, screenTitle } = ctrl;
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

  const scrollContentStyle = useMemo(
    () => [s.scrollContent, { paddingBottom: bottomPadding }],
    [bottomPadding, s.scrollContent]
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={s.flexRoot}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={scrollContentStyle}
      >
        <SettingsFeedbackBanner authFeedback={authFeedback} s={s} />

        {screen === 'menu' && (
          <SettingsMenuView
            s={s}
            user={user}
            entitlements={entitlements}
            sessionsCount={sessionsCount}
            authLoading={authLoading}
            signingOut={signingOut}
            isPro={isPro}
            appVersion={appVersion}
            appBuild={appBuild}
            runtimeVersion={runtimeVersion}
            otaUpdateId={otaUpdateId}
            isEmbeddedLaunch={isEmbeddedLaunch}
            isCheckingOta={isCheckingOta}
            isDownloadingOta={isDownloadingOta}
            isOtaUpdateReady={isOtaUpdateReady}
            otaBusy={otaBusy}
            storeUpdateStatus={storeUpdateStatus}
            storeProgress={storeProgress}
            storeAvailableVersion={storeAvailableVersion}
            hasStoreUpdateHandler={Boolean(onCheckStoreUpdate)}
            themePref={themePref}
            statusWidgetPrefs={statusWidgetPrefs}
            liveWidgetPayload={liveWidgetPayload}
            onToggleStatusMenuSwitch={handleToggleStatusMenuSwitch}
            onOpenSignIn={ctrl.openSignIn}
            onOpenSignUp={ctrl.openSignUp}
            onOpenProfileEdit={ctrl.openProfileEdit}
            onOpenSessions={onOpenSessions}
            onOpenStatusWidgetSettings={ctrl.openStatusWidgetSettings}
            onOpenThemeSettings={ctrl.openThemeSettings}
            onOtaActionPress={ctrl.handleOtaActionPress}
            onStoreUpdateActionPress={ctrl.handleStoreUpdateActionPress}
            onSignOutPress={ctrl.handleSignOutPress}
          />
        )}

        {screen === 'status_widget' && (
          <SettingsWidgetView
            s={s}
            webOrigin={webOrigin}
            statusWidgetPrefs={statusWidgetPrefs}
            statusWidgetCaps={statusWidgetCaps}
            liveWidgetPayload={liveWidgetPayload}
            syncingWidget={syncingWidget}
            onToggleStatusMenuSwitch={handleToggleStatusMenuSwitch}
            onToggleWidgetSync={onToggleWidgetSync}
            onPressRequestNotificationAccess={
              handlePressRequestNotificationAccess
            }
            onPressPinHomeWidget={handlePressPinHomeWidget}
            onPressSyncWidgetNow={handlePressSyncWidgetNow}
          />
        )}

        {screen === 'auth' && (
          <SettingsAuthView s={s} authLoading={authLoading} ctrl={ctrl} />
        )}

        {screen === 'profile_edit' && (
          <SettingsProfileView
            s={s}
            user={user}
            authLoading={authLoading}
            editAvatarUri={ctrl.editAvatarUri}
            editName={ctrl.editName}
            editUsername={ctrl.editUsername}
            editStudio={ctrl.editStudio}
            editPhoneOrZalo={ctrl.editPhoneOrZalo}
            onChangeName={ctrl.setEditName}
            onChangeUsername={ctrl.setEditUsername}
            onChangeStudio={ctrl.setEditStudio}
            onChangePhoneOrZalo={ctrl.setEditPhoneOrZalo}
            onPickAvatar={ctrl.handlePickAvatar}
            onSaveProfile={ctrl.handleSaveProfile}
          />
        )}

        {screen === 'pro_upgrade' && (
          <SettingsProUpgradeView
            s={s}
            user={user}
            entitlements={entitlements}
            isPro={isPro}
            planRefreshing={planRefreshing}
            onOpenSignIn={ctrl.openSignIn}
            onRefreshPlan={ctrl.handleRefreshPlan}
          />
        )}

        {screen === 'theme_settings' && (
          <SettingsAppearanceView
            s={s}
            themePref={themePref}
            onSelectThemeMode={onSelectThemeMode}
            onSelectThemeAccent={onSelectThemeAccent}
            onResetTheme={onResetTheme}
          />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};
