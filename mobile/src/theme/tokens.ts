export type ThemeModeId = 'light' | 'dark' | 'cream' | 'slate';

export type ThemeAccentId =
  | 'ink'
  | 'emerald'
  | 'indigo'
  | 'rose'
  | 'amber'
  | 'violet'
  | 'cyan'
  | 'custom';

export interface ThemePreference {
  mode: ThemeModeId;
  accentId: ThemeAccentId;
  customHex: string;
}

export interface ThemeColors {
  canvas: string;
  surface: string;
  surfaceElevated: string;
  subtle: string;
  subtlePressed: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;
  textInverseMuted: string;
  accent: string;
  accentSoft: string;
  live: string;
  liveDark: string;
  liveSoft: string;
  liveBorder: string;
  warning: string;
  warningDark: string;
  warningSoft: string;
  warningBorder: string;
  syncing: string;
  syncingSoft: string;
  error: string;
  errorSoft: string;
  errorBorder: string;
  badgeOverlay: string;
  scrimStrong: string;
}

export interface ThemeModePreset {
  id: ThemeModeId;
  label: string;
  subtitle: string;
  isDark: boolean;
  previewCanvas: string;
  previewSurface: string;
  previewText: string;
}

export interface ThemeAccentPreset {
  id: Exclude<ThemeAccentId, 'custom'>;
  label: string;
  hex: string;
}

export const THEME_MODE_PRESETS: ThemeModePreset[] = [
  {
    id: 'light',
    label: 'Studio Sáng',
    subtitle: 'Trắng sạch tối giản',
    isDark: false,
    previewCanvas: '#F7F7F5',
    previewSurface: '#FFFFFF',
    previewText: '#111110',
  },
  {
    id: 'dark',
    label: 'Studio Tối',
    subtitle: 'Tối dịu mắt ban đêm',
    isDark: true,
    previewCanvas: '#0F0F0E',
    previewSurface: '#1B1B19',
    previewText: '#F5F5F3',
  },
  {
    id: 'cream',
    label: 'Giấy Kem',
    subtitle: 'Ấm áp phong cách film',
    isDark: false,
    previewCanvas: '#F5EFE6',
    previewSurface: '#FFFDF9',
    previewText: '#261E18',
  },
  {
    id: 'slate',
    label: 'Midnight Navy',
    subtitle: 'Xanh đêm hiện đại',
    isDark: true,
    previewCanvas: '#0B1120',
    previewSurface: '#131C31',
    previewText: '#F1F5F9',
  },
];

export const THEME_ACCENT_PRESETS: ThemeAccentPreset[] = [
  { id: 'ink', label: 'Mặc định', hex: '#111110' },
  { id: 'emerald', label: 'Xanh Ngọc', hex: '#059669' },
  { id: 'indigo', label: 'Xanh Chàm', hex: '#4F46E5' },
  { id: 'rose', label: 'Đỏ Hồng', hex: '#E11D48' },
  { id: 'amber', label: 'Hổ Phách', hex: '#D97706' },
  { id: 'violet', label: 'Tím Studio', hex: '#7C3AED' },
  { id: 'cyan', label: 'Xanh Biển', hex: '#0284C7' },
];

export const DEFAULT_THEME_PREFERENCE: ThemePreference = {
  mode: 'light',
  accentId: 'ink',
  customHex: '#059669',
};

export function normalizeHexColor(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((ch) => `${ch}${ch}`)
      .join('')
      .toUpperCase();
    return `#${expanded}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

function isLightHex(hex: string): boolean {
  const norm = normalizeHexColor(hex);
  if (!norm) return false;
  const r = parseInt(norm.slice(1, 3), 16);
  const g = parseInt(norm.slice(3, 5), 16);
  const b = parseInt(norm.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.64;
}

function shiftHexBrightness(hex: string, amount: number): string {
  const norm = normalizeHexColor(hex) ?? '#111110';
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(parseInt(norm.slice(1, 3), 16) + amount);
  const g = clamp(parseInt(norm.slice(3, 5), 16) + amount);
  const b = clamp(parseInt(norm.slice(5, 7), 16) + amount);
  const toHex = (v: number) => v.toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

const BASE_PALETTES: Record<ThemeModeId, ThemeColors> = {
  light: {
    canvas: '#F7F7F5',
    surface: '#FFFFFF',
    surfaceElevated: '#FAFAF8',
    subtle: '#EFEFEC',
    subtlePressed: '#E4E4DF',
    border: '#E4E4E0',
    borderStrong: '#CFCEC8',
    textPrimary: '#111110',
    textSecondary: '#4A4945',
    textMuted: '#686761',
    textInverse: '#FFFFFF',
    textInverseMuted: '#D6D6D1',
    accent: '#111110',
    accentSoft: '#262624',
    live: '#16A34A',
    liveDark: '#166534',
    liveSoft: '#DCFCE7',
    liveBorder: '#86EFAC',
    warning: '#D97706',
    warningDark: '#92400E',
    warningSoft: '#FEF3C7',
    warningBorder: '#FDE68A',
    syncing: '#EA580C',
    syncingSoft: '#FFEDD5',
    error: '#DC2626',
    errorSoft: '#FEE2E2',
    errorBorder: '#FECACA',
    badgeOverlay: 'rgba(17, 17, 16, 0.78)',
    scrimStrong: 'rgba(17, 17, 16, 0.82)',
  },
  dark: {
    canvas: '#0F0F0E',
    surface: '#1B1B19',
    surfaceElevated: '#232320',
    subtle: '#282825',
    subtlePressed: '#343430',
    border: '#2E2E2B',
    borderStrong: '#40403B',
    textPrimary: '#F5F5F3',
    textSecondary: '#C2C1BC',
    textMuted: '#92918B',
    textInverse: '#111110',
    textInverseMuted: '#3F3F3A',
    accent: '#F5F5F3',
    accentSoft: '#DCDCD7',
    live: '#22C55E',
    liveDark: '#86EFAC',
    liveSoft: '#0F2E1C',
    liveBorder: '#166534',
    warning: '#F59E0B',
    warningDark: '#FCD34D',
    warningSoft: '#33220A',
    warningBorder: '#78350F',
    syncing: '#FB923C',
    syncingSoft: '#3A1F0B',
    error: '#F87171',
    errorSoft: '#3B1416',
    errorBorder: '#7F1D1D',
    badgeOverlay: 'rgba(0, 0, 0, 0.78)',
    scrimStrong: 'rgba(0, 0, 0, 0.86)',
  },
  cream: {
    canvas: '#F5EFE6',
    surface: '#FFFDF9',
    surfaceElevated: '#FAF4EB',
    subtle: '#EDE4D6',
    subtlePressed: '#E2D6C5',
    border: '#E5DAC9',
    borderStrong: '#D2C3AD',
    textPrimary: '#261E18',
    textSecondary: '#5B4E42',
    textMuted: '#7E6F60',
    textInverse: '#FFFDF9',
    textInverseMuted: '#DFD4C4',
    accent: '#2D221B',
    accentSoft: '#44352B',
    live: '#15803D',
    liveDark: '#166534',
    liveSoft: '#DCFCE7',
    liveBorder: '#86EFAC',
    warning: '#B45309',
    warningDark: '#92400E',
    warningSoft: '#FEF3C7',
    warningBorder: '#FDE68A',
    syncing: '#C2410C',
    syncingSoft: '#FFEDD5',
    error: '#DC2626',
    errorSoft: '#FEE2E2',
    errorBorder: '#FECACA',
    badgeOverlay: 'rgba(38, 30, 24, 0.78)',
    scrimStrong: 'rgba(38, 30, 24, 0.84)',
  },
  slate: {
    canvas: '#0B1120',
    surface: '#131C31',
    surfaceElevated: '#1A2540',
    subtle: '#1E293B',
    subtlePressed: '#293548',
    border: '#25324B',
    borderStrong: '#334155',
    textPrimary: '#F1F5F9',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    textInverse: '#0F172A',
    textInverseMuted: '#334155',
    accent: '#F1F5F9',
    accentSoft: '#CBD5E1',
    live: '#22C55E',
    liveDark: '#86EFAC',
    liveSoft: '#0D2E20',
    liveBorder: '#166534',
    warning: '#F59E0B',
    warningDark: '#FCD34D',
    warningSoft: '#2E200B',
    warningBorder: '#78350F',
    syncing: '#FB923C',
    syncingSoft: '#351D0D',
    error: '#F87171',
    errorSoft: '#38151B',
    errorBorder: '#7F1D1D',
    badgeOverlay: 'rgba(11, 17, 32, 0.82)',
    scrimStrong: 'rgba(11, 17, 32, 0.88)',
  },
};

export function isDarkThemeMode(mode: ThemeModeId): boolean {
  return mode === 'dark' || mode === 'slate';
}

export function buildThemeColors(pref: ThemePreference): ThemeColors {
  const base = { ...(BASE_PALETTES[pref.mode] ?? BASE_PALETTES.light) };
  if (pref.accentId === 'ink') {
    return base;
  }

  let accentHex: string | null = null;
  if (pref.accentId === 'custom') {
    accentHex = normalizeHexColor(pref.customHex);
  } else {
    accentHex =
      THEME_ACCENT_PRESETS.find((p) => p.id === pref.accentId)?.hex ?? null;
  }

  if (!accentHex) return base;

  const lightAccent = isLightHex(accentHex);
  return {
    ...base,
    accent: accentHex,
    accentSoft: shiftHexBrightness(accentHex, lightAccent ? -18 : 22),
    textInverse: lightAccent ? '#111110' : '#FFFFFF',
    textInverseMuted: lightAccent ? '#4A4945' : '#E5E7EB',
  };
}

export function formatThemeSummary(pref: ThemePreference): string {
  const modeLabel =
    THEME_MODE_PRESETS.find((m) => m.id === pref.mode)?.label ?? 'Studio Sáng';
  if (pref.accentId === 'custom') {
    const hex = normalizeHexColor(pref.customHex) ?? pref.customHex;
    return `${modeLabel} • ${hex}`;
  }
  const accentLabel =
    THEME_ACCENT_PRESETS.find((a) => a.id === pref.accentId)?.label ?? 'Mặc định';
  return `${modeLabel} • ${accentLabel}`;
}

export const colors: ThemeColors = buildThemeColors(DEFAULT_THEME_PREFERENCE);

export function applyGlobalThemeColors(next: ThemeColors): void {
  Object.assign(colors, next);
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

export const iconSizes = {
  xs: 14,
  sm: 16,
  md: 18,
  lg: 20,
  xl: 24,
} as const;
