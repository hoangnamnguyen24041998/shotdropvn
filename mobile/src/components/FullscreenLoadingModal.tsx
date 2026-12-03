import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';

interface FullscreenLoadingModalProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  themeVersion?: number;
}

/**
 * Fullscreen blocking loading overlay rendered as a root View so native iOS/Android
 * pickers and auth sheets never block or swallow its presentation.
 */
export const FullscreenLoadingModal: React.FC<FullscreenLoadingModalProps> = ({
  visible,
  title,
  subtitle,
  icon,
  themeVersion = 0,
}) => {
  const styles = useMemo(() => createStyles(), [themeVersion]);

  if (!visible) return null;

  return (
    <View
      style={styles.overlay}
      pointerEvents="auto"
      accessibilityViewIsModal
      accessibilityRole="progressbar"
      accessibilityLabel={title}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.card}>
        <View style={styles.indicatorRow}>
          {icon ? <View style={styles.iconBadge}>{icon}</View> : null}
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
    </View>
  );
};

function createStyles() {
  return StyleSheet.create({
    overlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 9999,
      elevation: 99,
      backgroundColor: colors.scrimStrong,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
    },
    card: {
      width: '100%',
      maxWidth: 304,
      backgroundColor: colors.surface,
      borderRadius: radii.xl,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: 26,
      paddingHorizontal: 24,
      alignItems: 'center',
      gap: 10,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.2,
      shadowRadius: 24,
      elevation: 14,
    },
    indicatorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
      marginBottom: 4,
    },
    iconBadge: {
      width: 44,
      height: 44,
      borderRadius: radii.md,
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
      textAlign: 'center',
      letterSpacing: -0.2,
    },
    subtitle: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 18,
    },
  });
}
