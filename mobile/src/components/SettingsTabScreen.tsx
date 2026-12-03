import React, { useCallback, useEffect, useMemo } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { APP_BUILD, APP_VERSION } from '../constants/appInfo';
import {
  useAppAuthContext,
  useAppSessionSyncContext,
  useAppUiContext,
  useAppUpdatesWidgetContext,
} from '../contexts/AppProvider';
import { useUserMenuController } from '../hooks/useUserMenuController';
import { createSettingsStyles } from './settings/settingsStyles';
import { SettingsFeedbackBanner } from './settings/SettingsFeedbackBanner';
import { SettingsMenuView } from './settings/SettingsMenuView';
import { SettingsWidgetView } from './settings/SettingsWidgetView';
import { SettingsAuthView } from './settings/SettingsAuthView';
import { SettingsProfileView } from './settings/SettingsProfileView';
import { SettingsProUpgradeView } from './settings/SettingsProUpgradeView';
import { SettingsAppearanceView } from './settings/SettingsAppearanceView';

export const SettingsTabScreen: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    settingsInitialScreen: initialScreen,
    settingsScreenNonce: initialScreenNonce,
    setSettingsSubHeader: onSubHeaderChange,
    setIsSessionSwitcherVisible,
    floatingBarTotalClearance: bottomPadding,
    themePref,
    themeVersion,
    setThemeMode: onSelectThemeMode,
    setThemeAccent: onSelectThemeAccent,
    resetTheme: onResetTheme,
  } = useAppUiContext();

  const {
    user,
    entitlements,
    authLoading,
    signingOut,
    authFeedback,
    clearAuthFeedback: onClearFeedback,
    signInWithIdentifier: onSignInIdentifier,
    signUpAccount: onSignUpAccount,
    sendPhoneOtp: onSendPhoneOtp,
    verifyPhoneOtp: onVerifyPhoneOtp,
    sendEmailOtp: onSendEmailOtp,
    verifyEmailOtp: onVerifyEmailOtp,
    sendPasswordReset: onResetPassword,
    signInWithOAuth: onSignInOAuth,
    updateProfile: onUpdateProfile,
    refreshEntitlements: onRefreshEntitlements,
    signOut: onSignOut,
  } = useAppAuthContext();

  const { sessions, webOrigin } = useAppSessionSyncContext();
  const {
    isChecking: isCheckingOta,
    isDownloading: isDownloadingOta,
    isUpdateReady: isOtaUpdateReady,
    runtimeVersion,
    updateId: otaUpdateId,
    isEmbeddedLaunch,
    storeUpdateStatus,
    storeUpdateInfo,
    storeProgress,
    checkForOtaUpdate,
    applyOtaUpdate,
    checkStoreUpdate,
    completeStoreUpdate,
    prefs: statusWidgetPrefs,
    capabilities: statusWidgetCaps,
    payload: liveWidgetPayload,
    syncing: syncingWidget,
    setStatusMenuEnabled: onToggleStatusMenu,
    setWidgetEnabled: onToggleWidgetSync,
    syncNow: onSyncWidgetNow,
    requestNotificationAccess: onRequestNotificationAccess,
    pinHomeWidget: onPinHomeWidget,
  } = useAppUpdatesWidgetContext();

  const visible = activeTab === 'settings';
  const sessionsCount = sessions.length;
  const storeAvailableVersion = storeUpdateInfo?.availableVersion ?? null;

  const onOpenSessions = useCallback(
    () => setIsSessionSwitcherVisible(true),
    [setIsSessionSwitcherVisible]
  );
  const onExitSettingsTab = useCallback(
    () => setActiveTab('session'),
    [setActiveTab]
  );
  const onCheckOtaUpdate = useCallback(() => {
    void checkForOtaUpdate(true);
  }, [checkForOtaUpdate]);
  const onApplyOtaUpdate = useCallback(() => {
    void applyOtaUpdate();
  }, [applyOtaUpdate]);
  const onCheckStoreUpdate = useCallback(() => {
    void checkStoreUpdate();
  }, [checkStoreUpdate]);
  const onCompleteStoreUpdate = useCallback(() => {
    void completeStoreUpdate();
  }, [completeStoreUpdate]);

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
      onSubHeaderChange(null);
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
            appVersion={APP_VERSION}
            appBuild={APP_BUILD}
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
