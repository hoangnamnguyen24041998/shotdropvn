import { StyleSheet } from 'react-native';
import { colors, radii, spacing } from '../../theme/tokens';

export function createCameraOtgPickerStyles() {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(17, 17, 16, 0.55)',
      justifyContent: 'flex-end',
    },
    sheet: {
      flex: 1,
      overflow: 'hidden',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg,
      paddingBottom: spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    titleCol: {
      flex: 1,
      gap: 2,
      paddingRight: spacing.sm,
    },
    title: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    subtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    closeBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.subtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    closeBtnDisabled: {
      opacity: 0.45,
    },
    quickBar: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.canvas,
    },
    quickSyncBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: radii.pill,
      backgroundColor: colors.live,
    },
    quickSyncText: {
      fontSize: 12,
      fontWeight: '800',
      color: colors.textInverse,
    },
    phoneGalleryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: radii.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    phoneGalleryBtnDisabled: {
      opacity: 0.45,
    },
    phoneGalleryText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    centerBox: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.xl,
      gap: 10,
    },
    loadingText: {
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: 'center',
      fontWeight: '600',
    },
    gridContent: {
      padding: spacing.md,
      gap: 8,
    },
    gridRow: {
      gap: 8,
    },
    tile: {
      flex: 1 / 3,
      aspectRatio: 1,
      borderRadius: radii.md,
      overflow: 'hidden',
      backgroundColor: colors.subtle,
      borderWidth: 2,
      borderColor: 'transparent',
      position: 'relative',
    },
    tileSelected: {
      borderColor: colors.live,
    },
    tileImg: {
      width: '100%',
      height: '100%',
    },
    tilePlaceholder: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 6,
      gap: 4,
    },
    tileFileName: {
      fontSize: 10,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    uploadedBadge: {
      position: 'absolute',
      bottom: 5,
      left: 5,
      backgroundColor: 'rgba(22, 163, 74, 0.88)',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
    },
    uploadedBadgeText: {
      fontSize: 9.5,
      fontWeight: '800',
      color: '#FFFFFF',
    },
    checkCircle: {
      position: 'absolute',
      top: 6,
      right: 6,
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 1.5,
      borderColor: '#FFFFFF',
      backgroundColor: 'rgba(17, 17, 16, 0.35)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkCircleSelected: {
      backgroundColor: colors.live,
      borderColor: colors.live,
    },
    footer: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
    uploadBtn: {
      minHeight: 48,
      borderRadius: radii.md,
      backgroundColor: colors.accent,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: spacing.md,
    },
    uploadBtnDisabled: {
      opacity: 0.5,
    },
    uploadBtnText: {
      fontSize: 13.5,
      fontWeight: '800',
      color: colors.textInverse,
    },
    pressed: {
      opacity: 0.85,
    },
  });
}

export type CameraOtgPickerStyles = ReturnType<typeof createCameraOtgPickerStyles>;
