import './src/lib/suppressWarnings';
import React, { useCallback, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { SmartBottomBar } from 'react-native-smart-bottom-bars';
import { AppErrorBoundary } from './src/components/AppErrorBoundary';
import { AppHeader } from './src/components/AppHeader';
import { AppModalsHost } from './src/components/AppModalsHost';
import { ConnectCameraScreen } from './src/components/ConnectCameraScreen';
import { SelectionFloatingBar } from './src/components/SelectionFloatingBar';
import { SessionTabScreen } from './src/components/SessionTabScreen';
import { SettingsTabScreen } from './src/components/SettingsTabScreen';
import { APP_VERSION } from './src/constants/appInfo';
import {
  AppProvider,
  useAppAuthContext,
  useAppSessionSyncContext,
  useAppUiContext,
  useAppUpdatesWidgetContext,
} from './src/contexts/AppProvider';
import type { AppTabRoute } from './src/navigation/routes';
import { styles } from './src/styles/appStyles';
import { colors } from './src/theme/tokens';

export { APP_BUILD, APP_VERSION } from './src/constants/appInfo';

const localStyles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  tabletRowReverse: {
    flexDirection: 'row-reverse',
  },
});

export default function App() {
  useEffect(() => {
    const globalWithErrorUtils = globalThis as unknown as {
      ErrorUtils?: {
        getGlobalHandler?: () => (error: unknown, isFatal?: boolean) => void;
        setGlobalHandler?: (
          handler: (error: unknown, isFatal?: boolean) => void
        ) => void;
      };
    };
    const errorUtils = globalWithErrorUtils.ErrorUtils;
    if (!errorUtils?.setGlobalHandler) return;
    const prevHandler = errorUtils.getGlobalHandler?.();
    errorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
      console.warn('[ShotDropVN] Unhandled JS error:', { isFatal, error });
      if (!isFatal && prevHandler) {
        prevHandler(error, isFatal);
      }
    });
    return () => {
      if (prevHandler && errorUtils.setGlobalHandler) {
        errorUtils.setGlobalHandler(prevHandler);
      }
    };
  }, []);

  return (
    <AppErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </AppErrorBoundary>
  );
}

function AppShell() {
  const {
    themeVersion,
    isDarkTheme,
    activeTab,
    setActiveTab,
    settingsSubHeader,
    setSettingsSubHeader,
    navigateToSettings,
    sessionListRef,
    topSafeInset,
    isTabletWide,
    bottomBarInset,
    bottomBarItems,
    barColors,
    isSelectionMenuExpanded,
    setIsSelectionMenuExpanded,
    isActionBusy,
  } = useAppUiContext();

  const { user: authUser, entitlements } = useAppAuthContext();
  const { isUpdateReady: isOtaUpdateReady } = useAppUpdatesWidgetContext();
  const {
    activeSession,
    usbCameraStatus,
    isWifiFtpEnabled,
    wifiFtpStatus,
    connectionMode,
    recentPhotos,
    selectedPhotoIds,
    handleSelectAll,
    clearSelection,
  } = useAppSessionSyncContext();

  const rootContainerStyle = useMemo(
    () => [
      styles.safeArea,
      { paddingTop: topSafeInset },
      isTabletWide && localStyles.tabletRowReverse,
    ],
    [isTabletWide, topSafeInset]
  );

  const bottomBarInsets = useMemo(
    () => ({ top: 0, right: 0, bottom: bottomBarInset, left: 0 }),
    [bottomBarInset]
  );

  const bottomBarStyle = useMemo(
    () => ({
      container: { zIndex: 120, elevation: 14 },
      bar: {
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 28,
        elevation: 10,
      },
      label: { fontSize: 10.5, fontWeight: '600' as const, letterSpacing: 0.1 },
      activeLabel: { fontWeight: '700' as const },
    }),
    [themeVersion]
  );

  const handleOpenSettingsMenu = useCallback(
    () => navigateToSettings('menu'),
    [navigateToSettings]
  );

  const handleExpandSelectionMenu = useCallback(
    () => setIsSelectionMenuExpanded(true),
    [setIsSelectionMenuExpanded]
  );

  const handleBottomBarChange = useCallback(
    (key: string) => {
      const next = key as AppTabRoute;
      if (next === 'settings' && activeTab === 'settings') {
        navigateToSettings('menu');
        return;
      }
      if (next !== 'settings') {
        setSettingsSubHeader(null);
      }
      setActiveTab(next);
    },
    [activeTab, navigateToSettings, setActiveTab, setSettingsSubHeader]
  );

  const handleBottomBarScrollToTop = useCallback(
    (key: string) => {
      if (key === 'session') {
        sessionListRef.current?.scrollToOffset({ offset: 0, animated: true });
      } else if (key === 'settings') {
        navigateToSettings('menu');
      }
    },
    [navigateToSettings, sessionListRef]
  );

  return (
    <View style={rootContainerStyle}>
      <ExpoStatusBar style={isDarkTheme ? 'light' : 'dark'} />

      <View style={localStyles.flex1}>
        <AppHeader
          activeTab={activeTab}
          subHeader={activeTab === 'settings' ? settingsSubHeader : null}
          appVersion={APP_VERSION}
          activeSession={activeSession}
          usbCameraStatus={usbCameraStatus}
          wifiFtpRunning={isWifiFtpEnabled && wifiFtpStatus.running}
          connectionMode={connectionMode}
          hasOtaUpdateReady={isOtaUpdateReady}
          authUser={authUser}
          plan={entitlements.plan}
          busy={isActionBusy}
          onOpenSettingsTab={handleOpenSettingsMenu}
        />

        {activeTab === 'session' && <SessionTabScreen />}
        {activeTab === 'connect' && <ConnectCameraScreen />}
        {activeTab === 'settings' && <SettingsTabScreen />}

        <SelectionFloatingBar
          visible={
            activeTab === 'session' &&
            selectedPhotoIds.length > 0 &&
            !isSelectionMenuExpanded
          }
          selectedCount={selectedPhotoIds.length}
          totalCount={recentPhotos.length}
          disabled={isActionBusy}
          bottomOffset={isTabletWide ? 24 : bottomBarInset + 76}
          onSelectAll={handleSelectAll}
          onClearSelection={clearSelection}
          onExpand={handleExpandSelectionMenu}
        />
      </View>

      <SmartBottomBar
        variant="floating"
        placement={isTabletWide ? 'docked' : 'overlay'}
        breakpoint={768}
        sidebarWidth={84}
        items={bottomBarItems}
        activeKey={activeTab}
        onChange={handleBottomBarChange}
        onScrollToTop={handleBottomBarScrollToTop}
        colorScheme={isDarkTheme ? 'dark' : 'light'}
        colors={barColors}
        iconSize={20}
        height={56}
        floatingMargin={10}
        insets={bottomBarInsets}
        keyboardBehavior="hide"
        style={bottomBarStyle}
      />

      <AppModalsHost />
    </View>
  );
}
