import { StyleSheet } from 'react-native';
import { colors, radii, spacing } from '../../theme/tokens';

export function createGuideStyles() {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(17, 17, 16, 0.56)',
      justifyContent: 'flex-end',
    },
    sheet: {
      flex: 1,
      paddingHorizontal: spacing.lg,
      paddingTop: 4,
      gap: spacing.sm + 2,
    },
    handle: {
      alignSelf: 'center',
      width: 38,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.borderStrong,
      marginBottom: 2,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    headerTitleCol: {
      flex: 1,
      gap: 2,
    },
    title: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.textPrimary,
      letterSpacing: -0.3,
    },
    subtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    closeBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.subtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modelSection: {
      gap: 6,
    },
    modelSectionLabel: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.7,
      color: colors.textMuted,
    },
    modelChipGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    modelChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 38,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: radii.md,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    modelChipActive: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    modelChipLabel: {
      fontSize: 12.5,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    modelChipLabelActive: {
      color: colors.textInverse,
    },
    modelTagPill: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: radii.pill,
    },
    modelTagOk: {
      backgroundColor: colors.liveSoft,
    },
    modelTagMuted: {
      backgroundColor: colors.subtle,
    },
    modelTagPillOnActive: {
      backgroundColor: 'rgba(255, 255, 255, 0.18)',
    },
    modelTagText: {
      fontSize: 10.5,
      fontWeight: '700',
    },
    modelTagTextOk: {
      color: colors.liveDark,
    },
    modelTagTextMuted: {
      color: colors.textSecondary,
    },
    modelTagTextOnActive: {
      color: colors.textInverse,
    },
    tabRow: {
      flexDirection: 'row',
      backgroundColor: colors.subtle,
      borderRadius: radii.md,
      padding: 4,
      gap: 4,
    },
    tabBtn: {
      flex: 1,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      borderRadius: radii.sm,
      paddingHorizontal: spacing.sm,
    },
    tabBtnActive: {
      backgroundColor: colors.accent,
    },
    tabText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    tabTextActive: {
      color: colors.textInverse,
    },
    scroll: {
      flexGrow: 0,
    },
    scrollContent: {
      gap: spacing.sm,
      paddingBottom: spacing.xs,
    },
    compatBanner: {
      padding: spacing.md,
      borderRadius: radii.lg,
      borderWidth: 1,
      gap: 6,
    },
    compatBannerWarn: {
      backgroundColor: colors.warningSoft,
      borderColor: colors.warningBorder,
    },
    compatBannerOk: {
      backgroundColor: colors.liveSoft,
      borderColor: colors.liveBorder,
    },
    compatTitle: {
      fontSize: 13.5,
      fontWeight: '800',
    },
    compatTitleWarn: {
      color: colors.warningDark,
    },
    compatTitleOk: {
      color: colors.liveDark,
    },
    compatDesc: {
      fontSize: 12.5,
      color: colors.textPrimary,
      lineHeight: 18,
    },
    switchOtgBtn: {
      marginTop: 4,
      minHeight: 40,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radii.md,
      backgroundColor: colors.accent,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      alignSelf: 'flex-start',
    },
    switchOtgBtnText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: colors.textInverse,
    },
    stepCard: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
      padding: spacing.md,
      borderRadius: radii.lg,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    stepNumBadge: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    stepNumText: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.textInverse,
    },
    stepBody: {
      flex: 1,
      gap: 3,
    },
    stepTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    stepDesc: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 19,
    },
    doneBtn: {
      minHeight: 48,
      borderRadius: radii.md,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    doneBtnText: {
      fontSize: 14.5,
      fontWeight: '800',
      color: colors.textInverse,
    },
    btnPressed: {
      opacity: 0.84,
    },
  });
}

export type GuideStyles = ReturnType<typeof createGuideStyles>;
