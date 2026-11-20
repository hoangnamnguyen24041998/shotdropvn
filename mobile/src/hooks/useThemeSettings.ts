import { useCallback, useEffect, useState } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import {
  DEFAULT_THEME_PREFERENCE,
  applyGlobalThemeColors,
  buildThemeColors,
  isDarkThemeMode,
  normalizeHexColor,
  type ThemeAccentId,
  type ThemeModeId,
  type ThemePreference,
} from '../theme/tokens';
import { rebuildAppStyles } from '../styles/appStyles';

const THEME_PREF_FILE = 'shotdrop_theme_pref.json';

export function useThemeSettings() {
  const [themePref, setThemePref] = useState<ThemePreference>(
    DEFAULT_THEME_PREFERENCE
  );
  const [themeVersion, setThemeVersion] = useState<number>(0);

  const prefPath = FileSystem.documentDirectory
    ? `${FileSystem.documentDirectory}${THEME_PREF_FILE}`
    : '';

  const commitTheme = useCallback(
    (next: ThemePreference, persist = true) => {
      applyGlobalThemeColors(buildThemeColors(next));
      rebuildAppStyles();
      setThemePref(next);
      setThemeVersion((v) => v + 1);
      if (persist && prefPath) {
        void FileSystem.writeAsStringAsync(prefPath, JSON.stringify(next)).catch(
          () => undefined
        );
      }
    },
    [prefPath]
  );

  useEffect(() => {
    let alive = true;
    async function restoreTheme() {
      if (!prefPath) return;
      try {
        const info = await FileSystem.getInfoAsync(prefPath);
        if (!info.exists || !alive) return;
        const raw = await FileSystem.readAsStringAsync(prefPath);
        const parsed = JSON.parse(raw) as Partial<ThemePreference>;
        const restored: ThemePreference = {
          mode:
            parsed.mode === 'dark' ||
            parsed.mode === 'cream' ||
            parsed.mode === 'slate'
              ? parsed.mode
              : 'light',
          accentId:
            parsed.accentId === 'emerald' ||
            parsed.accentId === 'indigo' ||
            parsed.accentId === 'rose' ||
            parsed.accentId === 'amber' ||
            parsed.accentId === 'violet' ||
            parsed.accentId === 'cyan' ||
            parsed.accentId === 'custom'
              ? parsed.accentId
              : 'ink',
          customHex:
            (parsed.customHex && normalizeHexColor(parsed.customHex)) ||
            DEFAULT_THEME_PREFERENCE.customHex,
        };
        if (alive) {
          commitTheme(restored, false);
        }
      } catch {
        // Fallback to default light theme cleanly
      }
    }
    void restoreTheme();
    return () => {
      alive = false;
    };
  }, [commitTheme, prefPath]);

  const setThemeMode = useCallback(
    (mode: ThemeModeId) => {
      commitTheme({ ...themePref, mode });
    },
    [commitTheme, themePref]
  );

  const setThemeAccent = useCallback(
    (accentId: ThemeAccentId, customHex?: string) => {
      const normalized = customHex ? normalizeHexColor(customHex) : null;
      commitTheme({
        ...themePref,
        accentId,
        customHex: normalized ?? themePref.customHex,
      });
    },
    [commitTheme, themePref]
  );

  const resetTheme = useCallback(() => {
    commitTheme(DEFAULT_THEME_PREFERENCE);
  }, [commitTheme]);

  return {
    themePref,
    themeVersion,
    isDarkTheme: isDarkThemeMode(themePref.mode),
    setThemeMode,
    setThemeAccent,
    resetTheme,
  };
}
