import { StyleSheet } from 'react-native';
import { colors, radii, spacing } from '../../theme/tokens';

export function createSessionSwitcherStyles() {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: 'rgba(15, 23, 42, 0.45)',
    },
    sheet: {
      flex: 1,
      paddingHorizontal: spacing.lg,
      paddingTop: 4,
      gap: 12,
    },
    keyboardAvoid: {
      flex: 1,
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
      fontSize: 12.5,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    closeBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.subtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    createRow: {
      flexDirection: 'row',
      gap: 8,
      alignItems: 'center',
    },
    input: {
      flex: 1,
      height: 42,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
      paddingHorizontal: 12,
      fontSize: 13.5,
      color: colors.textPrimary,
    },
    createBtn: {
      height: 42,
      paddingHorizontal: 14,
      borderRadius: radii.md,
      backgroundColor: colors.textPrimary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    createBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textInverse,
    },
    joinTeamBannerBtn: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: radii.md,
      backgroundColor: colors.liveSoft,
      borderWidth: 1,
      borderColor: colors.liveBorder,
    },
    joinTeamBannerText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.liveDark,
    },
    listScroll: {
      maxHeight: 280,
    },
    listContent: {
      gap: 8,
      paddingBottom: 6,
    },
    emptyText: {
      fontSize: 13,
      color: colors.textMuted,
      textAlign: 'center',
      paddingVertical: 20,
    },
    sessionItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      padding: 13,
      borderRadius: radii.lg,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    sessionItemActive: {
      backgroundColor: colors.textPrimary,
      borderColor: colors.textPrimary,
    },
    sessionItemInfo: {
      flex: 1,
      gap: 2,
    },
    sessionItemTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    sessionItemTitleActive: {
      color: colors.textInverse,
    },
    sessionItemSub: {
      fontSize: 12,
      color: colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    sessionItemSubActive: {
      color: colors.textInverseMuted,
    },
    activeTag: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radii.pill,
      backgroundColor: 'rgba(255, 255, 255, 0.16)',
    },
    activeTagText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textInverse,
    },
    endItemBtn: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radii.pill,
      backgroundColor: colors.errorSoft,
      borderWidth: 1,
      borderColor: colors.errorBorder,
    },
    endItemBtnOnDark: {
      backgroundColor: 'rgba(220, 38, 38, 0.24)',
      borderColor: 'rgba(248, 113, 113, 0.5)',
    },
    endItemBtnText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: colors.error,
    },
    endItemBtnTextOnDark: {
      color: '#FECACA',
    },
    disabled: {
      opacity: 0.5,
    },
    pressed: {
      opacity: 0.78,
    },
  });
}

export type SessionSwitcherStyles = ReturnType<typeof createSessionSwitcherStyles>;
