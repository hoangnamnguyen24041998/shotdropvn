import { StyleSheet } from 'react-native';
import { createSettingsBaseStyles } from './settingsBaseStyles';
import { createSettingsSectionStyles } from './settingsSectionStyles';

export function createSettingsStyles() {
  return StyleSheet.create({
    ...createSettingsBaseStyles(),
    ...createSettingsSectionStyles(),
  });
}

export type SettingsStyles = ReturnType<typeof createSettingsStyles>;
