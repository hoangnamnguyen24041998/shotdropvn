import React, { memo, useCallback } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import type { ScheduleModalStyles } from './sessionScheduleStyles';

export interface DurationPreset {
  id: string;
  label: string;
  minutes: number | null;
}

export const DURATION_PRESETS: DurationPreset[] = [
  { id: 'manual', label: 'Thủ công', minutes: null },
  { id: '30m', label: '+30 phút', minutes: 30 },
  { id: '1h', label: '+1 giờ', minutes: 60 },
  { id: '2h', label: '+2 giờ', minutes: 120 },
  { id: '4h', label: '+4 giờ', minutes: 240 },
  { id: '6h', label: '+6 giờ', minutes: 360 },
  { id: '12h', label: '+12 giờ', minutes: 720 },
  { id: '24h', label: '+24 giờ', minutes: 1440 },
  { id: '3d', label: '+3 ngày', minutes: 4320 },
  { id: '7d', label: '+7 ngày', minutes: 10080 },
];

export function clampInt(
  raw: string,
  min: number,
  max: number,
  fallback: number
): number {
  const n = parseInt(raw.replace(/[^0-9]/g, ''), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export const SchedulePresetChip = memo(function SchedulePresetChip({
  preset,
  active,
  disabled,
  chipStyles,
  onSelect,
}: {
  preset: DurationPreset;
  active: boolean;
  disabled: boolean;
  chipStyles: ScheduleModalStyles;
  onSelect: (preset: DurationPreset) => void;
}) {
  const handlePress = useCallback(() => onSelect(preset), [onSelect, preset]);
  const chipStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      chipStyles.presetChip,
      active && chipStyles.presetChipActive,
      pressed && chipStyles.pressed,
    ],
    [active, chipStyles]
  );

  return (
    <Pressable disabled={disabled} onPress={handlePress} style={chipStyle}>
      <Text
        style={[
          chipStyles.presetChipText,
          active && chipStyles.presetChipTextActive,
        ]}
      >
        {preset.label}
      </Text>
    </Pressable>
  );
});

const DAY_OFFSETS = [
  { offset: 0, label: 'Hôm nay' },
  { offset: 1, label: 'Ngày mai' },
  { offset: 2, label: '+2 ngày' },
  { offset: 3, label: '+3 ngày' },
];

const ScheduleDayChip = memo(function ScheduleDayChip({
  offset,
  label,
  active,
  disabled,
  chipStyles,
  onSelect,
}: {
  offset: number;
  label: string;
  active: boolean;
  disabled: boolean;
  chipStyles: ScheduleModalStyles;
  onSelect: (offset: number) => void;
}) {
  const handlePress = useCallback(() => onSelect(offset), [offset, onSelect]);
  return (
    <Pressable
      disabled={disabled}
      onPress={handlePress}
      style={[chipStyles.dayChip, active && chipStyles.dayChipActive]}
    >
      <Text
        style={[
          chipStyles.dayChipText,
          active && chipStyles.dayChipTextActive,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
});

interface ScheduleTimePickerProps {
  mode: 'manual' | 'preset' | 'custom';
  dayOffset: number;
  hourText: string;
  minuteText: string;
  disabled: boolean;
  styles: ScheduleModalStyles;
  onSelectDayOffset: (offset: number) => void;
  onDecHour: () => void;
  onIncHour: () => void;
  onChangeHourText: (text: string) => void;
  onBlurHourText: () => void;
  onDecMinute: () => void;
  onIncMinute: () => void;
  onChangeMinuteText: (text: string) => void;
  onBlurMinuteText: () => void;
}

export const ScheduleTimePicker = memo(function ScheduleTimePicker({
  mode,
  dayOffset,
  hourText,
  minuteText,
  disabled,
  styles,
  onSelectDayOffset,
  onDecHour,
  onIncHour,
  onChangeHourText,
  onBlurHourText,
  onDecMinute,
  onIncMinute,
  onChangeMinuteText,
  onBlurMinuteText,
}: ScheduleTimePickerProps) {
  return (
    <View style={styles.customBox}>
      <View style={styles.dayRow}>
        {DAY_OFFSETS.map((d) => (
          <ScheduleDayChip
            key={d.offset}
            offset={d.offset}
            label={d.label}
            active={mode === 'custom' && dayOffset === d.offset}
            disabled={disabled}
            chipStyles={styles}
            onSelect={onSelectDayOffset}
          />
        ))}
      </View>

      <View style={styles.timePickerRow}>
        <View style={styles.timeUnitCol}>
          <Text style={styles.timeUnitLabel}>Giờ (00–23)</Text>
          <View style={styles.stepperRow}>
            <Pressable onPress={onDecHour} disabled={disabled} style={styles.stepBtn}>
              <Text style={styles.stepBtnText}>−</Text>
            </Pressable>
            <TextInput
              value={hourText}
              onChangeText={onChangeHourText}
              onBlur={onBlurHourText}
              keyboardType="number-pad"
              maxLength={2}
              style={styles.timeInput}
            />
            <Pressable onPress={onIncHour} disabled={disabled} style={styles.stepBtn}>
              <Text style={styles.stepBtnText}>+</Text>
            </Pressable>
          </View>
        </View>

        <Text style={styles.timeColon}>:</Text>

        <View style={styles.timeUnitCol}>
          <Text style={styles.timeUnitLabel}>Phút (00–59)</Text>
          <View style={styles.stepperRow}>
            <Pressable onPress={onDecMinute} disabled={disabled} style={styles.stepBtn}>
              <Text style={styles.stepBtnText}>−</Text>
            </Pressable>
            <TextInput
              value={minuteText}
              onChangeText={onChangeMinuteText}
              onBlur={onBlurMinuteText}
              keyboardType="number-pad"
              maxLength={2}
              style={styles.timeInput}
            />
            <Pressable onPress={onIncMinute} disabled={disabled} style={styles.stepBtn}>
              <Text style={styles.stepBtnText}>+</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
});
