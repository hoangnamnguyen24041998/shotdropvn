import { useEffect, useMemo, useState } from 'react';
import {
  Dimensions,
  Platform,
  StatusBar,
  useWindowDimensions,
} from 'react-native';
import type { UpdateStatus } from '@nameisjayant/react-native-in-app-update';
import { getAndroidSystemBottomInset } from '../lib/usbOtg';
import { buildAppBottomBarItems } from '../navigation/routes';
import { styles } from '../styles/appStyles';
import { colors, spacing } from '../theme/tokens';
import type { ActiveSession } from '../types';

interface UseAppLayoutMetricsParams {
  themeVersion: number;
  hasSelectedPhotos: boolean;
  activeSession: ActiveSession | null;
  sessionPhotosCount: number;
  uploadedCount: number;
  isOtgConnected: boolean;
  isWifiFtpRunning: boolean;
  isOtaUpdateReady: boolean;
  storeUpdateStatus: UpdateStatus;
}

/**
 * Computes responsive dimensions, safe insets, floating bottom bar items,
 * and FlatList clearance for ShotDropVN Mobile.
 */
export function useAppLayoutMetrics({
  themeVersion,
  hasSelectedPhotos,
  activeSession,
  sessionPhotosCount,
  uploadedCount,
  isOtgConnected,
  isWifiFtpRunning,
  isOtaUpdateReady,
  storeUpdateStatus,
}: UseAppLayoutMetricsParams) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isTabletWide = windowWidth >= 768;
  const contentWidth = isTabletWide ? windowWidth - 84 : windowWidth;
  const photoTileWidth = Math.max(
    84,
    Math.floor((contentWidth - spacing.lg * 2 - spacing.sm * 2) / 3)
  );

  const [androidBottomInset, setAndroidBottomInset] = useState<number>(
    Platform.OS === 'android' ? 24 : 0
  );

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void getAndroidSystemBottomInset().then(setAndroidBottomInset);
  }, []);

  const screenHeight = Dimensions.get('screen').height;
  const androidStatusBarH =
    Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
  const androidWindowAlreadyClearsNavBar =
    Platform.OS === 'android' && screenHeight - windowHeight >= 32;

  const topSafeInset = useMemo(() => {
    if (Platform.OS === 'ios') {
      return screenHeight >= 812 ? 54 : 24;
    }
    return Math.max(androidStatusBarH, 28) + 6;
  }, [androidStatusBarH, screenHeight]);

  const bottomBarInset = useMemo(() => {
    if (Platform.OS === 'ios') {
      return screenHeight >= 812 ? 18 : 6;
    }
    if (androidWindowAlreadyClearsNavBar) {
      return 0;
    }
    return Math.max(0, androidBottomInset - 8);
  }, [androidBottomInset, androidWindowAlreadyClearsNavBar, screenHeight]);

  const floatingBarTotalClearance = isTabletWide ? 36 : bottomBarInset + 80;

  const listContentContainerStyle = useMemo(
    () => [
      styles.listContent,
      {
        paddingBottom: hasSelectedPhotos
          ? floatingBarTotalClearance + 108
          : floatingBarTotalClearance,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [floatingBarTotalClearance, hasSelectedPhotos, themeVersion]
  );

  const bottomBarItems = useMemo(
    () =>
      buildAppBottomBarItems({
        hasActiveSession: Boolean(activeSession),
        sessionPhotoCount: Math.max(sessionPhotosCount, uploadedCount),
        isCameraLive: isOtgConnected || isWifiFtpRunning,
        hasUpdateBadge:
          isOtaUpdateReady || storeUpdateStatus === 'downloaded',
        liveBadgeColor: colors.live,
        accentBadgeColor: colors.accent,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      activeSession,
      isOtaUpdateReady,
      isOtgConnected,
      isWifiFtpRunning,
      sessionPhotosCount,
      storeUpdateStatus,
      themeVersion,
      uploadedCount,
    ]
  );

  const barColors = useMemo(
    () => ({
      bar: colors.surface,
      active: colors.accent,
      label: colors.accent,
      inactive: colors.textMuted,
      inactiveLabel: colors.textMuted,
      border: colors.border,
      badge: colors.live,
      badgeText: '#FFFFFF',
      scene: colors.canvas,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [themeVersion]
  );

  return {
    isTabletWide,
    photoTileWidth,
    androidBottomInset,
    topSafeInset,
    bottomBarInset,
    floatingBarTotalClearance,
    listContentContainerStyle,
    bottomBarItems,
    barColors,
  };
}
