import React, { memo, useCallback, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { CheckIcon } from '../Icons';
import {
  THEME_ACCENT_PRESETS,
  THEME_MODE_PRESETS,
  colors,
  normalizeHexColor,
  type ThemeAccentId,
  type ThemeModeId,
  type ThemePreference,
} from '../../theme/tokens';
import type { SettingsStyles } from './settingsStyles';

const SettingsThemeModeCard = memo(function SettingsThemeModeCard({
  preset,
  active,
  s,
  onSelect,
}: {
  preset: (typeof THEME_MODE_PRESETS)[number];
  active: boolean;
  s: SettingsStyles;
  onSelect: (mode: ThemeModeId) => void;
}) {
  const handlePress = useCallback(() => onSelect(preset.id), [onSelect, preset.id]);
  const cardStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      s.themeModeCard,
      active && s.themeModeCardActive,
      pressed && s.pressed,
    ],
    [active, s]
  );

  const stripStyle = useMemo(
    () => [s.themeSwatchStrip, { backgroundColor: preset.previewCanvas }],
    [preset.previewCanvas, s.themeSwatchStrip]
  );
  const innerStyle = useMemo(
    () => [s.themeSwatchInner, { backgroundColor: preset.previewSurface }],
    [preset.previewSurface, s.themeSwatchInner]
  );
  const dotStyle = useMemo(
    () => [s.themeSwatchDot, { backgroundColor: preset.previewText }],
    [preset.previewText, s.themeSwatchDot]
  );

  return (
    <Pressable onPress={handlePress} accessibilityRole="button" style={cardStyle}>
      <View style={stripStyle}>
        <View style={innerStyle}>
          <View style={dotStyle} />
        </View>
      </View>
      <View style={s.themeModeTextRow}>
        <View style={s.flexRoot}>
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
});

const SettingsThemeAccentChip = memo(function SettingsThemeAccentChip({
  preset,
  active,
  swatchColor,
  s,
  onSelect,
}: {
  preset: (typeof THEME_ACCENT_PRESETS)[number];
  active: boolean;
  swatchColor: string;
  s: SettingsStyles;
  onSelect: (accentId: ThemeAccentId) => void;
}) {
  const handlePress = useCallback(() => onSelect(preset.id), [onSelect, preset.id]);
  const chipStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      s.accentChip,
      active && s.accentChipActive,
      pressed && s.pressed,
    ],
    [active, s]
  );
  const circleStyle = useMemo(
    () => [s.accentCircle, { backgroundColor: swatchColor }],
    [s.accentCircle, swatchColor]
  );

  return (
    <Pressable onPress={handlePress} accessibilityRole="button" style={chipStyle}>
      <View style={circleStyle}>
        {active && (
          <CheckIcon
            size={11}
            color={swatchColor === '#F5F5F3' ? '#111110' : '#FFFFFF'}
          />
        )}
      </View>
      <Text style={s.accentLabel}>{preset.label}</Text>
    </Pressable>
  );
});

interface SettingsAppearanceViewProps {
  s: SettingsStyles;
  themePref: ThemePreference;
  onSelectThemeMode: (mode: ThemeModeId) => void;
  onSelectThemeAccent: (accentId: ThemeAccentId, customHex?: string) => void;
  onResetTheme: () => void;
}

export const SettingsAppearanceView = memo(function SettingsAppearanceView({
  s,
  themePref,
  onSelectThemeMode,
  onSelectThemeAccent,
  onResetTheme,
}: SettingsAppearanceViewProps) {
  const [customHexDraft, setCustomHexDraft] = useState<string>(
    themePref.customHex ?? '#059669'
  );

  const normalizedDraft = normalizeHexColor(customHexDraft);

  const handleApplyCustomHex = useCallback(() => {
    const valid = normalizeHexColor(customHexDraft);
    if (valid) {
      setCustomHexDraft(valid);
      onSelectThemeAccent('custom', valid);
    }
  }, [customHexDraft, onSelectThemeAccent]);

  const handleResetThemePress = useCallback(() => {
    onResetTheme();
    setCustomHexDraft('#059669');
  }, [onResetTheme]);

  const applyBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      s.customHexApplyBtn,
      !normalizedDraft && s.disabled,
      pressed && s.pressed,
    ],
    [normalizedDraft, s]
  );

  const resetBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [s.outlineBtn, pressed && s.pressed],
    [s]
  );

  const hexPreviewStyle = useMemo(
    () => [
      s.customHexPreview,
      { backgroundColor: normalizedDraft ?? colors.accent },
    ],
    [normalizedDraft, s.customHexPreview]
  );

  return (
    <View style={s.sectionsContainer}>
      <View style={s.formCard}>
        <Text style={s.sectionTitleInline}>Chế độ nền</Text>
        <View style={s.themeModeGrid}>
          {THEME_MODE_PRESETS.map((preset) => (
            <SettingsThemeModeCard
              key={preset.id}
              preset={preset}
              active={themePref.mode === preset.id}
              s={s}
              onSelect={onSelectThemeMode}
            />
          ))}
        </View>
      </View>

      <View style={s.formCard}>
        <Text style={s.sectionTitleInline}>Màu nhấn chính</Text>
        <View style={s.accentGrid}>
          {THEME_ACCENT_PRESETS.map((preset) => {
            const swatchColor =
              preset.id === 'ink'
                ? themePref.mode === 'dark' || themePref.mode === 'slate'
                  ? '#F5F5F3'
                  : '#111110'
                : preset.hex;
            return (
              <SettingsThemeAccentChip
                key={preset.id}
                preset={preset}
                active={themePref.accentId === preset.id}
                swatchColor={swatchColor}
                s={s}
                onSelect={onSelectThemeAccent}
              />
            );
          })}
        </View>

        <Text style={s.fieldLabel}>Hoặc mã Hex tuỳ chỉnh</Text>
        <View style={s.customHexRow}>
          <View style={hexPreviewStyle} />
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
            onPress={handleApplyCustomHex}
            disabled={!normalizedDraft}
            accessibilityRole="button"
            style={applyBtnStyle}
          >
            <Text style={s.customHexApplyText}>Áp dụng</Text>
          </Pressable>
        </View>
      </View>

      <Pressable
        onPress={handleResetThemePress}
        accessibilityRole="button"
        style={resetBtnStyle}
      >
        <Text style={s.outlineBtnText}>Khôi phục giao diện mặc định</Text>
      </Pressable>
    </View>
  );
});
