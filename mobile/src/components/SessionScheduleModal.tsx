import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { AppDragSheet } from './AppDragSheet';
import { CloseIcon, SparklesIcon } from './Icons';
import { colors, spacing } from '../theme/tokens';
import {
  formatAutoEndDateTime,
  formatAutoEndRemaining,
} from '../lib/sessionSchedule';
import type { ActiveSession } from '../types';
import { createModalStyles } from './schedule/sessionScheduleStyles';
import {
  clampInt,
  DURATION_PRESETS,
  SchedulePresetChip,
  ScheduleTimePicker,
  type DurationPreset,
} from './schedule/ScheduleTimePicker';

interface SessionScheduleModalProps {
  visible: boolean;
  session: ActiveSession | null;
  androidBottomInset?: number;
  onSaveSchedule: (sessionId: string, autoEndAt: string | null) => Promise<boolean>;
  onClose: () => void;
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

  const closeBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      modalStyles.closeBtn,
      pressed && modalStyles.pressed,
    ],
    [modalStyles]
  );

  const saveBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      modalStyles.saveBtn,
      (saving || isCustomInPast) && modalStyles.disabled,
      pressed && modalStyles.pressed,
    ],
    [isCustomInPast, modalStyles, saving]
  );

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
    [androidBottomInset, modalStyles.sheet]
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
          style={closeBtnStyle}
        >
          <CloseIcon size={18} color={colors.textPrimary} />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={modalStyles.scrollBody}
      >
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

        <Text style={modalStyles.sectionLabel}>
          Hoặc chọn giờ kết thúc cụ thể
        </Text>
        <ScheduleTimePicker
          mode={mode}
          dayOffset={dayOffset}
          hourText={hourText}
          minuteText={minuteText}
          disabled={saving}
          styles={modalStyles}
          onSelectDayOffset={handleSelectDayOffset}
          onDecHour={handleDecHour}
          onIncHour={handleIncHour}
          onChangeHourText={handleChangeHourText}
          onBlurHourText={handleBlurHourText}
          onDecMinute={handleDecMinute}
          onIncMinute={handleIncMinute}
          onChangeMinuteText={handleChangeMinuteText}
          onBlurMinuteText={handleBlurMinuteText}
        />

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
        style={saveBtnStyle}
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
