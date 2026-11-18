import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { UserProfileIcon } from './Icons';
import { styles } from '../styles/appStyles';
import { colors } from '../theme/tokens';
import type {
  ActiveSession,
  AuthUserSummary,
  PlanTier,
  UsbCameraStatus,
} from '../types';

interface AppHeaderProps {
  appVersion: string;
  activeSession: ActiveSession | null;
  usbCameraStatus: UsbCameraStatus;
  wifiFtpRunning?: boolean;
  connectionMode?: 'otg' | 'wifi';
  hasOtaUpdateReady?: boolean;
  authUser?: AuthUserSummary | null;
  plan?: PlanTier;
  onOpenUserMenu?: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  appVersion,
  hasOtaUpdateReady = false,
  authUser = null,
  plan = 'free',
  onOpenUserMenu,
}) => {
  const isPro = plan === 'pro';
  const initial = authUser?.displayName?.trim().charAt(0).toUpperCase() || '';
  const accountLabel = authUser
    ? authUser.username
      ? `@${authUser.username}`
      : authUser.displayName
    : 'Đăng nhập';

  return (
    <View style={styles.header}>
      <View style={styles.brandRow}>
        <Image
          source={require('../../assets/icon.png')}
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
            accessibilityLabel="Mở tài khoản và cài đặt"
            style={({ pressed }) => [
              styles.headerAccountBtn,
              pressed && styles.subtlePressed,
            ]}
          >
            <View
              style={[
                styles.headerAccountAvatar,
                Boolean(authUser) && styles.headerAccountAvatarSignedIn,
              ]}
            >
              {authUser && initial ? (
                <Text style={styles.headerAccountAvatarText}>{initial}</Text>
              ) : (
                <UserProfileIcon size={15} color={colors.textPrimary} />
              )}
            </View>

            <Text style={styles.headerAccountLabel} numberOfLines={1}>
              {accountLabel}
            </Text>

            <View
              style={[
                styles.headerPlanChip,
                isPro && styles.headerPlanChipPro,
              ]}
            >
              <Text
                style={[
                  styles.headerPlanChipText,
                  isPro && styles.headerPlanChipTextPro,
                ]}
              >
                {isPro ? 'PRO' : 'FREE'}
              </Text>
            </View>

            {hasOtaUpdateReady && <View style={styles.headerUserDot} />}
          </Pressable>
        </View>
      )}
    </View>
  );
};
