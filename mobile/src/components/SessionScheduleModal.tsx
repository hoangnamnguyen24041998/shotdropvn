import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppDragSheet } from './AppDragSheet';
import { CloseIcon, SparklesIcon } from './Icons';
import { colors, radii, spacing } from '../theme/tokens';
import {
  formatAutoEndDateTime,
  formatAutoEndRemaining,
} from '../lib/sessionSchedule';
import type { ActiveSession } from '../types';

interface DurationPreset {
  id: string;
  label: string;
  minutes: number | null;
}

const DURATION_PRESETS: DurationPreset[] = [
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

const DAY_OFFSETS = [
  { offset: 0, label: 'Hôm nay' },
  { offset: 1, label: 'Ngày mai' },
  { offset: 2, label: '+2 ngày' },
  { offset: 3, label: '+3 ngày' },
];

const SchedulePresetChip = memo(function SchedulePresetChip({
  preset,
  active,
  disabled,
  chipStyles,
  onSelect,
}: {
  preset: DurationPreset;
  active: boolean;
  disabled: boolean;
  chipStyles: ReturnType<typeof createModalStyles>;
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
  chipStyles: ReturnType<typeof createModalStyles>;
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

interface SessionScheduleModalProps {
  visible: boolean;
  session: ActiveSession | null;
  androidBottomInset?: number;
  onSaveSchedule: (sessionId: string, autoEndAt: string | null) => Promise<boolean>;
  onClose: () => void;
}

function clampInt(raw: string, min: number, max: number, fallback: number): number {
  const n = parseInt(raw.replace(/[^0-9]/g, ''), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export const SessionScheduleModal: React.FC<SessionScheduleModalProps> = ({
  visible,
  session,
  androidBottomInset = 0,
  onSaveSchedule,
  onClose,
}) => {
  const modalStyles = useMemo(
    () => createModalStyles(),
    [colors.canvas, colors.accent, colors.live]
  );
  const [mode, setMode] = useState<'manual' | 'preset' | 'custom'>('manual');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('manual');
  const [dayOffset, setDayOffset] = useState<number>(0);
  const [hourText, setHourText] = useState<string>('22');
  const [minuteText, setMinuteText] = useState<string>('00');
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    if (!visible) return;
    if (session?.auto_end_at) {
      const target = new Date(session.auto_end_at);
      if (Number.isFinite(target.getTime()) && target.getTime() > Date.now()) {
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const targetStart = new Date(target);
        targetStart.setHours(0, 0, 0, 0);
        const diffDays = Math.round(
          (targetStart.getTime() - todayStart.getTime()) / 86400000
        );
        setMode('custom');
        setSelectedPresetId('custom');
        setDayOffset(Math.max(0, Math.min(3, diffDays)));
        setHourText(String(target.getHours()).padStart(2, '0'));
        setMinuteText(String(target.getMinutes()).padStart(2, '0'));
        return;
      }
    }
    const defaultTarget = new Date(Date.now() + 2 * 60 * 60 * 1000);
    setMode('manual');
    setSelectedPresetId('manual');
    setDayOffset(0);
    setHourText(String(defaultTarget.getHours()).padStart(2, '0'));
    setMinuteText(String(defaultTarget.getMinutes()).padStart(2, '0'));
  }, [session?.auto_end_at, visible]);

  const computedIso = useMemo<string | null>(() => {
    if (mode === 'manual') return null;
    if (mode === 'preset') {
      const preset = DURATION_PRESETS.find((p) => p.id === selectedPresetId);
      if (!preset || preset.minutes == null) return null;
      return new Date(Date.now() + preset.minutes * 60000).toISOString();
    }
    const h = clampInt(hourText, 0, 23, 22);
    const m = clampInt(minuteText, 0, 59, 0);
    const target = new Date();
    target.setDate(target.getDate() + dayOffset);
    target.setHours(h, m, 0, 0);
    return target.toISOString();
  }, [dayOffset, hourText, minuteText, mode, selectedPresetId]);

  const isCustomInPast = useMemo(() => {
    if (mode !== 'custom' || !computedIso) return false;
    return new Date(computedIso).getTime() <= Date.now() + 30000;
  }, [computedIso, mode]);

  const adjustHour = useCallback(
    (delta: number) => {
      const cur = clampInt(hourText, 0, 23, 0);
      const next = (cur + delta + 24) % 24;
      setMode('custom');
      setSelectedPresetId('custom');
      setHourText(String(next).padStart(2, '0'));
    },
    [hourText]
  );

  const adjustMinute = useCallback(
    (delta: number) => {
      const cur = clampInt(minuteText, 0, 59, 0);
      const next = (cur + delta + 60) % 60;
      setMode('custom');
      setSelectedPresetId('custom');
      setMinuteText(String(next).padStart(2, '0'));
    },
    [minuteText]
  );

  const handleSave = useCallback(async () => {
    if (!session || saving || isCustomInPast) return;
    setSaving(true);
    try {
      const ok = await onSaveSchedule(session.id, computedIso);
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  }, [computedIso, isCustomInPast, onClose, onSaveSchedule, saving, session]);

  const handleSelectPreset = useCallback((preset: DurationPreset) => {
    if (preset.minutes === null) {
      setMode('manual');
      setSelectedPresetId('manual');
    } else {
      setMode('preset');
      setSelectedPresetId(preset.id);
    }
  }, []);

  const handleSelectDayOffset = useCallback((offset: number) => {
    setMode('custom');
    setSelectedPresetId('custom');
    setDayOffset(offset);
  }, []);

  const handleDecHour = useCallback(() => adjustHour(-1), [adjustHour]);
  const handleIncHour = useCallback(() => adjustHour(1), [adjustHour]);
  const handleDecMinute = useCallback(() => adjustMinute(-5), [adjustMinute]);
  const handleIncMinute = useCallback(() => adjustMinute(5), [adjustMinute]);

  const handleChangeHourText = useCallback((txt: string) => {
    setMode('custom');
    setSelectedPresetId('custom');
    setHourText(txt.replace(/[^0-9]/g, '').slice(0, 2));
  }, []);

  const handleBlurHourText = useCallback(() => {
    setHourText(String(clampInt(hourText, 0, 23, 22)).padStart(2, '0'));
  }, [hourText]);

  const handleChangeMinuteText = useCallback((txt: string) => {
    setMode('custom');
    setSelectedPresetId('custom');
    setMinuteText(txt.replace(/[^0-9]/g, '').slice(0, 2));
  }, []);

  const handleBlurMinuteText = useCallback(() => {
    setMinuteText(String(clampInt(minuteText, 0, 59, 0)).padStart(2, '0'));
  }, [minuteText]);

  const handlePressSave = useCallback(() => {
    void handleSave();
  }, [handleSave]);

  const sheetContentStyle = useMemo(
    () => [
      modalStyles.sheet,
      {
        paddingBottom:
          Platform.OS === 'android'
            ? Math.max(24, androidBottomInset + 14)
            : spacing.xl,
      },
    ],
    [androidBottomInset]
  );

  return (
    <AppDragSheet
      visible={Boolean(visible && session)}
      onClose={onClose}
      preventDismiss={saving}
      snapPoints={[0.8, 0.9]}
      initialSnapIndex={1}
      contentContainerStyle={sheetContentStyle}
    >
          <View style={modalStyles.headerRow}>
            <View style={modalStyles.headerTitleCol}>
              <View style={modalStyles.titleBadgeRow}>
                <Text style={modalStyles.title}>Hẹn giờ tự kết thúc</Text>
                <View style={modalStyles.proPill}>
                  <SparklesIcon size={10} color={colors.liveDark} />
                  <Text style={modalStyles.proPillText}>PRO</Text>
                </View>
              </View>
              <Text style={modalStyles.subtitle} numberOfLines={1}>
                #{session?.qr_code_hash ?? ''} • {session?.event_name ?? ''}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              disabled={saving}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              style={({ pressed }) => [
                modalStyles.closeBtn,
                pressed && modalStyles.pressed,
              ]}
            >
              <CloseIcon size={18} color={colors.textPrimary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={modalStyles.scrollBody}
          >
            {/* Quick duration presets */}
            <Text style={modalStyles.sectionLabel}>Chọn nhanh thời lượng</Text>
            <View style={modalStyles.presetGrid}>
              {DURATION_PRESETS.map((preset) => {
                const active =
                  (preset.minutes === null && mode === 'manual') ||
                  (mode === 'preset' && selectedPresetId === preset.id);
                return (
                  <SchedulePresetChip
                    key={preset.id}
                    preset={preset}
                    active={active}
                    disabled={saving}
                    chipStyles={modalStyles}
                    onSelect={handleSelectPreset}
                  />
                );
              })}
            </View>

            {/* Custom exact date & time */}
            <Text style={modalStyles.sectionLabel}>
              Hoặc chọn giờ kết thúc cụ thể
            </Text>
            <View style={modalStyles.customBox}>
              <View style={modalStyles.dayRow}>
                {DAY_OFFSETS.map((d) => (
                  <ScheduleDayChip
                    key={d.offset}
                    offset={d.offset}
                    label={d.label}
                    active={mode === 'custom' && dayOffset === d.offset}
                    disabled={saving}
                    chipStyles={modalStyles}
                    onSelect={handleSelectDayOffset}
                  />
                ))}
              </View>

              <View style={modalStyles.timePickerRow}>
                {/* Hour */}
                <View style={modalStyles.timeUnitCol}>
                  <Text style={modalStyles.timeUnitLabel}>Giờ (00–23)</Text>
                  <View style={modalStyles.stepperRow}>
                    <Pressable
                      onPress={handleDecHour}
                      disabled={saving}
                      style={modalStyles.stepBtn}
                    >
                      <Text style={modalStyles.stepBtnText}>−</Text>
                    </Pressable>
                    <TextInput
                      value={hourText}
                      onChangeText={handleChangeHourText}
                      onBlur={handleBlurHourText}
                      keyboardType="number-pad"
                      maxLength={2}
                      style={modalStyles.timeInput}
                    />
                    <Pressable
                      onPress={handleIncHour}
                      disabled={saving}
                      style={modalStyles.stepBtn}
                    >
                      <Text style={modalStyles.stepBtnText}>+</Text>
                    </Pressable>
                  </View>
                </View>

                <Text style={modalStyles.timeColon}>:</Text>

                {/* Minute */}
                <View style={modalStyles.timeUnitCol}>
                  <Text style={modalStyles.timeUnitLabel}>Phút (00–59)</Text>
                  <View style={modalStyles.stepperRow}>
                    <Pressable
                      onPress={handleDecMinute}
                      disabled={saving}
                      style={modalStyles.stepBtn}
                    >
                      <Text style={modalStyles.stepBtnText}>−</Text>
                    </Pressable>
                    <TextInput
                      value={minuteText}
                      onChangeText={handleChangeMinuteText}
                      onBlur={handleBlurMinuteText}
                      keyboardType="number-pad"
                      maxLength={2}
                      style={modalStyles.timeInput}
                    />
                    <Pressable
                      onPress={handleIncMinute}
                      disabled={saving}
                      style={modalStyles.stepBtn}
                    >
                      <Text style={modalStyles.stepBtnText}>+</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            </View>

            {/* Preview summary */}
            <View
              style={[
                modalStyles.previewCard,
                isCustomInPast && modalStyles.previewCardError,
              ]}
            >
              {isCustomInPast ? (
                <Text style={modalStyles.previewErrorText}>
                  Giờ kết thúc phải lớn hơn thời điểm hiện tại. Hãy chọn giờ muộn hơn hoặc chuyển sang Ngày mai.
                </Text>
              ) : computedIso ? (
                <>
                  <Text style={modalStyles.previewTitle}>
                    Tự kết thúc lúc {formatAutoEndDateTime(computedIso)}
                  </Text>
                  <Text style={modalStyles.previewSub}>
                    {`Dự kiến ${formatAutoEndRemaining(computedIso) ?? ''} • Hết giờ link QR sẽ tự đóng & dọn phiên.`}
                  </Text>
                </>
              ) : (
                <>
                  <Text style={modalStyles.previewTitle}>
                    Kết thúc thủ công (không hẹn giờ)
                  </Text>
                  <Text style={modalStyles.previewSub}>
                    Phiên sẽ mở liên tục cho đến khi bạn tự bấm Kết thúc phiên.
                  </Text>
                </>
              )}
            </View>
          </ScrollView>

          <Pressable
            onPress={handlePressSave}
            disabled={saving || isCustomInPast}
            accessibilityRole="button"
            style={({ pressed }) => [
              modalStyles.saveBtn,
              (saving || isCustomInPast) && modalStyles.disabled,
              pressed && modalStyles.pressed,
            ]}
          >
            {saving ? (
              <ActivityIndicator size="small" color={colors.textInverse} />
            ) : (
              <Text style={modalStyles.saveBtnText}>
                {computedIso
                  ? 'Lưu lịch tự kết thúc'
                  : 'Chuyển về kết thúc thủ công'}
              </Text>
            )}
          </Pressable>
    </AppDragSheet>
  );
};

function createModalStyles() {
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
