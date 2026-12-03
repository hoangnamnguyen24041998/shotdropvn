import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Linking,
  Platform,
} from 'react-native';
import type { UnifiedSubHeaderState } from '../components/AppHeader';
import {
  parseAppDeepLink,
  type AppTabRoute,
  type SettingsSubRoute,
} from '../navigation/routes';

/**
 * Manages root tab navigation, deep-link routing, Android hardware back,
 * and reduced-motion-aware live status pulse animation.
 */
export function useAppNavigationAndPulse(hasLivePulse: boolean) {
  const [activeTab, setActiveTab] = useState<AppTabRoute>('session');
  const [settingsSubHeader, setSettingsSubHeader] =
    useState<UnifiedSubHeaderState | null>(null);
  const [settingsInitialScreen, setSettingsInitialScreen] =
    useState<SettingsSubRoute>('menu');
  const [settingsScreenNonce, setSettingsScreenNonce] = useState<number>(0);

  const activeTabRef = useRef<AppTabRoute>(activeTab);
  activeTabRef.current = activeTab;

  const navigateToSettings = useCallback((screen: SettingsSubRoute = 'menu') => {
    setSettingsInitialScreen(screen);
    setSettingsScreenNonce((n) => n + 1);
    setActiveTab('settings');
  }, []);

  useEffect(() => {
    const handleUrl = (url: string | null | undefined) => {
      const target = parseAppDeepLink(url);
      if (!target) return;
      if (target.tab === 'settings') {
        navigateToSettings(target.settingsScreen ?? 'menu');
      } else {
        setActiveTab(target.tab);
      }
    };

    void Linking.getInitialURL()
      .then(handleUrl)
      .catch(() => undefined);

    const sub = Linking.addEventListener('url', (evt) => handleUrl(evt.url));
    return () => sub.remove();
  }, [navigateToSettings]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (activeTabRef.current !== 'session') {
        setActiveTab('session');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const [reduceMotionEnabled, setReduceMotionEnabled] = useState(false);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) setReduceMotionEnabled(enabled);
    });
    const sub = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduceMotionEnabled
    );
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotionEnabled || !hasLivePulse) {
      pulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.35,
          duration: 1100,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1100,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [hasLivePulse, pulseAnim, reduceMotionEnabled]);

  return {
    activeTab,
    setActiveTab,
    activeTabRef,
    settingsSubHeader,
    setSettingsSubHeader,
    settingsInitialScreen,
    settingsScreenNonce,
    navigateToSettings,
    pulseAnim,
  };
}
