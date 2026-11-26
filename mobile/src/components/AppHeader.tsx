import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { UserProfileIcon } from './Icons';
import { APP_TAB_ROUTES, type AppTabRoute } from '../navigation/routes';
import { styles } from '../styles/appStyles';
import { colors } from '../theme/tokens';
import type {
  ActiveSession,
  AuthUserSummary,
  PlanTier,
  UsbCameraStatus,
} from '../types';

interface AppHeaderProps {
  activeTab: AppTabRoute;
  appVersion: string;
  activeSession: ActiveSession | null;
  usbCameraStatus: UsbCameraStatus;
  wifiFtpRunning?: boolean;
  connectionMode?: 'otg' | 'wifi';
  hasOtaUpdateReady?: boolean;
  authUser?: AuthUserSummary | null;
  plan?: PlanTier;
  busy?: boolean;
  onOpenSettingsTab?: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  activeTab,
  appVersion,
  activeSession,
  usbCameraStatus,
  wifiFtpRunning = false,
  hasOtaUpdateReady = false,
  authUser = null,
  plan = 'free',
  busy = false,
  onOpenSettingsTab,
}) => {
  const isPro = plan === 'pro';
  const initial = authUser?.displayName?.trim().charAt(0).toUpperCase() || '';
  const routeMeta = APP_TAB_ROUTES[activeTab];
  const isCameraConnected = usbCameraStatus.connected || wifiFtpRunning;

  return (
    <View style={styles.header}>
      <View style={styles.brandRow}>
        {activeTab === 'session' && (
          <Image
            source={require('../../assets/icon.png')}
            style={styles.brandLogo}
          />
        )}
        <View style={styles.brandTextCol}>
          <View style={styles.brandTitleRow}>
            <Text style={styles.brandTitle}>{routeMeta.headerTitle}</Text>
            {activeTab === 'session' && (
              <View style={styles.versionBadge}>
                <Text style={styles.versionBadgeText}>
                  {activeSession
                    ? `#${activeSession.qr_code_hash}`
                    : `v${appVersion}`}
                </Text>
              </View>
            )}
            {activeTab === 'connect' && (
              <View
                style={[
                  styles.versionBadge,
                  isCameraConnected && {
                    backgroundColor: colors.liveSoft,
                    borderColor: colors.liveBorder,
                    borderWidth: 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.versionBadgeText,
                    isCameraConnected && { color: colors.liveDark },
                  ]}
                >
                  {usbCameraStatus.connected
                    ? 'OTG Live'
                    : wifiFtpRunning
                      ? 'Wi-Fi FTP'
                      : 'Sẵn sàng'}
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>

      {onOpenSettingsTab && activeTab !== 'settings' && (
        <View style={styles.headerActionsRow}>
          <Pressable
            onPress={onOpenSettingsTab}
            disabled={busy}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Mở tab Cài đặt và tài khoản"
            style={({ pressed }) => [
              styles.headerSettingsBtn,
              Boolean(authUser) && styles.headerSettingsBtnSignedIn,
              Boolean(authUser) && isPro && styles.headerSettingsBtnPro,
              busy && styles.btnDisabled,
              pressed && styles.subtlePressed,
            ]}
          >
            {authUser?.avatarUrl ? (
              <Image
                source={{ uri: authUser.avatarUrl }}
                style={styles.headerAccountAvatarImg}
              />
            ) : authUser && initial ? (
              <Text style={styles.headerAccountAvatarText}>{initial}</Text>
            ) : (
              <UserProfileIcon size={18} color={colors.textPrimary} />
            )}
            {hasOtaUpdateReady && <View style={styles.headerUserDot} />}
          </Pressable>
        </View>
      )}
    </View>
  );
};
