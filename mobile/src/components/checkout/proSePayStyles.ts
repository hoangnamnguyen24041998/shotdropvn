import { StyleSheet } from 'react-native';
import { colors, radii, spacing } from '../../theme/tokens';

export function createProSePayStyles() {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: 12,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 10,
    },
    title: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    subtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
      lineHeight: 17,
    },
    priceBadge: {
      backgroundColor: colors.liveSoft,
      borderWidth: 1,
      borderColor: colors.liveBorder,
      borderRadius: radii.pill,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    priceText: {
      fontSize: 11.5,
      fontWeight: '800',
      color: colors.liveDark,
    },
    durationRow: {
      flexDirection: 'row',
      gap: 8,
    },
    durationBtn: {
      flex: 1,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.subtle,
      paddingVertical: 9,
      paddingHorizontal: 8,
      alignItems: 'center',
      gap: 2,
    },
    durationBtnActive: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    durationLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    durationLabelActive: {
      color: colors.textInverse,
    },
    durationPrice: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    durationPriceActive: {
      color: colors.textInverse,
      opacity: 0.88,
    },
    errorBox: {
      backgroundColor: colors.errorSoft,
      borderWidth: 1,
      borderColor: colors.errorBorder,
      borderRadius: radii.md,
      padding: 10,
    },
    errorText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.error,
      lineHeight: 18,
    },
    successBox: {
      backgroundColor: colors.liveSoft,
      borderWidth: 1,
      borderColor: colors.liveBorder,
      borderRadius: radii.md,
      padding: 16,
      alignItems: 'center',
      gap: 6,
    },
    successIcon: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.live,
      alignItems: 'center',
      justifyContent: 'center',
    },
    successTitle: {
      fontSize: 14.5,
      fontWeight: '800',
      color: colors.liveDark,
      textAlign: 'center',
    },
    successSub: {
      fontSize: 12,
      color: colors.liveDark,
      textAlign: 'center',
      lineHeight: 17,
    },
    payBtn: {
      height: 46,
      borderRadius: radii.md,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    payBtnText: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.textInverse,
    },
    qrSection: {
      alignItems: 'center',
      gap: 12,
    },
    qrFrame: {
      backgroundColor: '#FFFFFF',
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
    },
    qrImage: {
      width: 210,
      height: 210,
    },
    waitingPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: radii.pill,
      backgroundColor: colors.warningSoft,
    },
    waitingDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: colors.warning,
    },
    waitingText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: colors.warning,
    },
    infoBox: {
      width: '100%',
      backgroundColor: colors.subtle,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      gap: 8,
    },
    infoRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
    },
    infoLabel: {
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    infoValue: {
      fontSize: 13,
      color: colors.textPrimary,
      fontWeight: '800',
    },
    memoRow: {
      marginTop: 4,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    memoLabel: {
      fontSize: 12,
      color: colors.liveDark,
      fontWeight: '700',
    },
    memoValue: {
      fontSize: 14,
      color: colors.liveDark,
      fontWeight: '900',
      letterSpacing: 0.8,
    },
    qrActionRow: {
      width: '100%',
      flexDirection: 'row',
      gap: 8,
    },
    secondaryActionBtn: {
      flex: 1,
      height: 40,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    secondaryActionText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    disabled: {
      opacity: 0.5,
    },
    pressed: {
      opacity: 0.82,
    },
  });
}

export type ProSePayStyles = ReturnType<typeof createProSePayStyles>;
