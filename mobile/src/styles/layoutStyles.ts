import { Platform, StyleSheet } from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';

export function createLayoutStyles() {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.canvas,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 56,
      paddingHorizontal: spacing.lg,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.canvas,
    },
    brandRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
      marginRight: 8,
    },
    brandTextCol: {
      flex: 1,
    },
    brandLogo: {
      width: 36,
      height: 36,
      borderRadius: 10,
    },
    brandTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    brandTitle: {
      fontSize: 18.5,
      fontWeight: '800',
      color: colors.textPrimary,
      letterSpacing: -0.4,
      flexShrink: 1,
    },
    versionBadge: {
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      borderRadius: radii.pill,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    versionBadgeText: {
      fontSize: 10.5,
      fontWeight: '800',
      color: colors.textSecondary,
      letterSpacing: 0.2,
    },
    headerActionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    headerSettingsBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.subtle,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
      overflow: 'hidden',
    },
    headerAccountAvatarImg: {
      width: 38,
      height: 38,
      borderRadius: 19,
    },
    headerSettingsBtnSignedIn: {
      backgroundColor: colors.accent,
    },
    headerSettingsBtnPro: {
      borderWidth: 2,
      borderColor: colors.live,
    },
    headerAccountAvatarText: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.textInverse,
    },
    headerUserDot: {
      position: 'absolute',
      top: 0,
      right: 0,
      width: 9,
      height: 9,
      borderRadius: 5,
      backgroundColor: colors.live,
      borderWidth: 1.5,
      borderColor: colors.canvas,
    },
    versionFooterWrap: {
      paddingVertical: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    versionFooterText: {
      fontSize: 11.5,
      fontWeight: '600',
      color: colors.textMuted,
      letterSpacing: 0.2,
    },
    brandSub: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 1,
      fontWeight: '500',
    },
    statusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: radii.pill,
      borderWidth: 1,
      gap: 6,
    },
    statusBadgeLive: {
      backgroundColor: colors.liveSoft,
      borderColor: colors.liveBorder,
    },
    statusBadgeStandby: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
    },
    statusDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    dotLive: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.live,
    },
    dotLiveSmall: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.live,
    },
    dotWarning: {
      backgroundColor: colors.warning,
    },
    dotStandby: {
      backgroundColor: colors.textMuted,
    },
    statusBadgeText: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.textSecondary,
      letterSpacing: 0.4,
    },
    statusBadgeTextLive: {
      color: colors.liveDark,
    },
    listContent: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      paddingBottom: spacing.xxl * 2,
    },
    listContentWithBottomBar: {
      paddingBottom: Platform.OS === 'android' ? 280 : 248,
    },
    headerStack: {
      gap: spacing.md,
      marginBottom: spacing.md,
    },
    connectionFooterSection: {
      gap: spacing.md,
      marginTop: spacing.lg,
      paddingTop: spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.borderStrong,
    },
  });
}
