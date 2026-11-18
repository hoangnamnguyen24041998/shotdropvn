import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { UserProfileIcon } from './Icons';
import { styles } from '../styles/appStyles';
import { colors } from '../theme/tokens';
import type { ActiveSession, UsbCameraStatus } from '../types';

interface AppHeaderProps {
  appVersion: string;
  activeSession: ActiveSession | null;
  usbCameraStatus: UsbCameraStatus;
  wifiFtpRunning?: boolean;
  connectionMode?: 'otg' | 'wifi';
  hasOtaUpdateReady?: boolean;
  onOpenUserMenu?: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  appVersion,
  hasOtaUpdateReady = false,
  onOpenUserMenu,
}) => {
  return (
    <View style={styles.header}>
      <View style={styles.brandRow}>
        <Image
          source={require("../../assets/icon.png")}
          style={styles.brandLogo}
        />
        <View style={styles.brandTextCol}>
          <View style={styles.brandTitleRow}>
            <Text style={styles.brandTitle}>ShotDrop VN</Text>
            <View style={styles.versionBadge}>
              <Text style={styles.versionBadgeText}>v{appVersion}</Text>
            </View>
          </View>
        </View>
      </View>

      {onOpenUserMenu && (
        <View style={styles.headerActionsRow}>
          <Pressable
            onPress={onOpenUserMenu}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Mở thông tin người dùng và cài đặt"
            style={({ pressed }) => [
              styles.headerSettingsBtn,
              pressed && styles.subtlePressed,
            ]}
          >
            <UserProfileIcon size={18} color={colors.textPrimary} />
            {hasOtaUpdateReady && <View style={styles.headerUserDot} />}
          </Pressable>
        </View>
      )}
    </View>
  );
};
