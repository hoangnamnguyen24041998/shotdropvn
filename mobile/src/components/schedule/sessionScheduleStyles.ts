import { StyleSheet } from 'react-native';
import { colors, radii, spacing } from '../../theme/tokens';

export function createModalStyles() {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(17, 17, 16, 0.5)',
      justifyContent: 'flex-end',
    },
    sheet: {
      flex: 1,
      paddingHorizontal: spacing.lg,
      paddingTop: 4,
      gap: 12,
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.borderStrong,
      alignSelf: 'center',
      marginBottom: 4,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    headerTitleCol: {
      flex: 1,
      gap: 2,
    },
    titleBadgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    title: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.textPrimary,
      letterSpacing: -0.3,
    },
    proPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: radii.pill,
      backgroundColor: colors.liveSoft,
      borderWidth: 1,
      borderColor: colors.liveBorder,
    },
    proPillText: {
      fontSize: 10,
      fontWeight: '800',
      color: colors.liveDark,
    },
    subtitle: {
      fontSize: 12.5,
      color: colors.textSecondary,
    },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.subtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scrollBody: {
      gap: 12,
      paddingBottom: 6,
    },
    sectionLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    presetGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    presetChip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radii.pill,
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    presetChipActive: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    presetChipText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    presetChipTextActive: {
      color: colors.textInverse,
    },
    customBox: {
      backgroundColor: colors.canvas,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: 12,
    },
    dayRow: {
      flexDirection: 'row',
      gap: 6,
    },
    dayChip: {
      flex: 1,
      paddingVertical: 7,
      borderRadius: radii.md,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      alignItems: 'center',
    },
    dayChipActive: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    dayChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    dayChipTextActive: {
      color: colors.textInverse,
    },
    timePickerRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'center',
      gap: 10,
    },
    timeUnitCol: {
      flex: 1,
      gap: 5,
      alignItems: 'center',
    },
    timeUnitLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    stepperRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    stepBtn: {
      width: 34,
      height: 38,
      borderRadius: radii.md,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepBtnText: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    timeInput: {
      width: 52,
      height: 38,
      borderRadius: radii.md,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      textAlign: 'center',
      fontSize: 16,
      fontWeight: '800',
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    timeColon: {
      fontSize: 22,
      fontWeight: '800',
      color: colors.textPrimary,
      paddingBottom: 6,
    },
    previewCard: {
      backgroundColor: colors.liveSoft,
      borderWidth: 1,
      borderColor: colors.liveBorder,
      borderRadius: radii.lg,
      padding: spacing.md,
      gap: 3,
    },
    previewCardError: {
      backgroundColor: colors.errorSoft,
      borderColor: colors.errorBorder,
    },
    previewTitle: {
      fontSize: 13.5,
      fontWeight: '800',
      color: colors.liveDark,
    },
    previewSub: {
      fontSize: 12,
      color: colors.liveDark,
      lineHeight: 17,
    },
    previewErrorText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.error,
      lineHeight: 18,
    },
    saveBtn: {
      height: 48,
      borderRadius: radii.lg,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveBtnText: {
      fontSize: 14.5,
      fontWeight: '800',
      color: colors.textInverse,
    },
    pressed: {
      opacity: 0.78,
    },
    disabled: {
      opacity: 0.45,
    },
  });
}

export type ScheduleModalStyles = ReturnType<typeof createModalStyles>;
