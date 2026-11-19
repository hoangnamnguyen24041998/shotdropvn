import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { BookGuideIcon } from './Icons';
import { styles } from '../styles/appStyles';
import { colors } from '../theme/tokens';

interface ConnectionEmptyCardProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  primaryLabel: string;
  primaryA11yLabel: string;
  primaryIcon: React.ReactNode;
  primaryDisabled?: boolean;
  guideDisabled?: boolean;
  onPrimaryPress: () => void;
  onOpenGuide: () => void;
  guideA11yLabel: string;
}

/**
 * Shared dashed empty-state card used when either USB OTG or Wi-Fi Canon FTP is unconnected/off.
 */
export const ConnectionEmptyCard: React.FC<ConnectionEmptyCardProps> = ({
  icon,
  title,
  subtitle,
  primaryLabel,
  primaryA11yLabel,
  primaryIcon,
  primaryDisabled = false,
  guideDisabled = false,
  onPrimaryPress,
  onOpenGuide,
  guideA11yLabel,
}) => {
  return (
    <View style={styles.connectionEmptyCard}>
      <View style={styles.connectionEmptyIconBadge}>{icon}</View>
      <Text style={styles.connectionEmptyTitle}>{title}</Text>
      <Text style={styles.connectionEmptySub}>{subtitle}</Text>

      <View style={styles.otgActionButtonsRow}>
        <Pressable
          onPress={onPrimaryPress}
          disabled={primaryDisabled}
          accessibilityRole="button"
          accessibilityLabel={primaryA11yLabel}
          style={({ pressed }) => [
            styles.otgPrimaryBtn,
            { flex: 1.15 },
            primaryDisabled && styles.otgBtnDisabled,
            pressed && styles.primaryPressed,
          ]}
        >
          {primaryIcon}
          <Text style={styles.otgPrimaryBtnText} numberOfLines={2}>
            {primaryLabel}
          </Text>
        </Pressable>

        <Pressable
          onPress={onOpenGuide}
          disabled={guideDisabled}
          accessibilityRole="button"
          accessibilityLabel={guideA11yLabel}
          style={({ pressed }) => [
            styles.otgSecondaryBtn,
            { flex: 0.85 },
            guideDisabled && styles.otgBtnDisabled,
            pressed && styles.subtlePressed,
          ]}
        >
          <BookGuideIcon size={16} color={colors.textPrimary} />
          <Text style={styles.otgSecondaryBtnText} numberOfLines={2}>
            Hướng dẫn
          </Text>
        </Pressable>
      </View>
    </View>
  );
};
