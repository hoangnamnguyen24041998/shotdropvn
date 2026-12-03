import React, { memo, useCallback } from 'react';
import { Pressable, Text } from 'react-native';
import type { SessionBrandingStyles } from './sessionBrandingStyles';

interface OptionChipProps<T extends string> {
  id: T;
  label: string;
  active: boolean;
  chipStyles: SessionBrandingStyles;
  onSelect: (id: T) => void;
}

function OptionChipInner<T extends string>({
  id,
  label,
  active,
  chipStyles,
  onSelect,
}: OptionChipProps<T>) {
  const handlePress = useCallback(() => onSelect(id), [id, onSelect]);
  return (
    <Pressable
      onPress={handlePress}
      style={[chipStyles.posChip, active && chipStyles.posChipActive]}
    >
      <Text
        style={[chipStyles.posChipText, active && chipStyles.posChipTextActive]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export const OptionChip = memo(OptionChipInner) as typeof OptionChipInner;
