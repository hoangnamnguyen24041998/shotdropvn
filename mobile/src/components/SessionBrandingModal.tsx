import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppDragSheet } from './AppDragSheet';
import {
  BarChartIcon,
  CheckIcon,
  CloseIcon,
  LockClosedIcon,
  PaletteIcon,
} from './Icons';
import { colors, radii, spacing } from '../theme/tokens';
import { getStorageAdapter } from '../services/storageRepository';
import type {
  ActiveSession,
  EventFramePreset,
  SessionAnalyticsSummary,
  UpdateSessionBrandingInput,
  UpdateSessionPhase3Input,
  WatermarkPosition,
} from '../types';

type TabKey = 'branding' | 'frame_led' | 'pin' | 'analytics';

const FRAME_PRESETS: Array<{ id: EventFramePreset; label: string }> = [
  { id: 'wedding-editorial', label: 'Cưới Kem Gold' },
  { id: 'polaroid-classic', label: 'Polaroid' },
  { id: 'party-neon', label: 'Tiệc Đêm' },
];

const WATERMARK_POSITIONS: Array<{ id: WatermarkPosition; label: string }> = [
  { id: 'bottom-right', label: 'Phải dưới' },
  { id: 'bottom-left', label: 'Trái dưới' },
  { id: 'bottom-center', label: 'Giữa dưới' },
  { id: 'tiled', label: 'Lặp chéo' },
];

interface SessionBrandingModalProps {
  visible: boolean;
  session: ActiveSession | null;
  defaultStudioName?: string | null;
  defaultContact?: string | null;
  androidBottomInset?: number;
  themeVersion?: number;
  onSaveBranding: (input: UpdateSessionBrandingInput) => Promise<boolean>;
  onSavePhase3?: (input: UpdateSessionPhase3Input) => Promise<boolean>;
  onShowToast?: (type: 'success' | 'error' | 'info', message: string) => void;
  onClose: () => void;
}

function OptionChipInner<T extends string>({
  id,
  label,
  active,
  chipStyles,
  onSelect,
}: {
  id: T;
  label: string;
  active: boolean;
  chipStyles: ReturnType<typeof createModalStyles>;
  onSelect: (id: T) => void;
}) {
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

const OptionChip = memo(OptionChipInner) as typeof OptionChipInner;

export const SessionBrandingModal: React.FC<SessionBrandingModalProps> = ({
  visible,
  session,
  defaultStudioName,
  defaultContact,
  androidBottomInset = 0,
  themeVersion = 0,
  onSaveBranding,
  onSavePhase3,
  onShowToast,
  onClose,
}) => {
  const modalStyles = useMemo(
    () => createModalStyles(),
    [themeVersion, colors.canvas, colors.accent, colors.live]
  );

  const [tab, setTab] = useState<TabKey>('branding');
  const [brandName, setBrandName] = useState('');
  const [brandContact, setBrandContact] = useState('');
  const [watermarkEnabled, setWatermarkEnabled] = useState(false);
  const [watermarkText, setWatermarkText] = useState('');
  const [watermarkPosition, setWatermarkPosition] =
    useState<WatermarkPosition>('bottom-right');
  const [pinInput, setPinInput] = useState('');
  const [eventFrameEnabled, setEventFrameEnabled] = useState(false);
  const [eventFramePreset, setEventFramePreset] =
    useState<EventFramePreset>('wedding-editorial');
  const [liveWallEnabled, setLiveWallEnabled] = useState(true);
  const [liveWallShowWishes, setLiveWallShowWishes] = useState(true);
  const [liveWallShowQr, setLiveWallShowQr] = useState(true);
  const [saving, setSaving] = useState(false);
  const [analytics, setAnalytics] = useState<SessionAnalyticsSummary | null>(
    null
  );
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  const sessionId = session?.id ?? null;

  useEffect(() => {
    if (!visible || !session) return;
    setTab('branding');
    setBrandName(session.brand_name ?? defaultStudioName ?? '');
    setBrandContact(session.brand_contact ?? defaultContact ?? '');
    setWatermarkEnabled(Boolean(session.watermark_enabled));
    setWatermarkText(
      session.watermark_text ?? session.brand_name ?? defaultStudioName ?? ''
    );
    setWatermarkPosition(session.watermark_position ?? 'bottom-right');
    setEventFrameEnabled(Boolean(session.event_frame_enabled));
    setEventFramePreset(
      session.event_frame_preset && session.event_frame_preset !== 'none'
        ? session.event_frame_preset
        : 'wedding-editorial'
    );
    setLiveWallEnabled(session.live_wall_enabled !== false);
    setLiveWallShowWishes(session.live_wall_show_wishes !== false);
    setLiveWallShowQr(session.live_wall_show_qr !== false);
    setPinInput('');
  }, [defaultContact, defaultStudioName, session, visible]);

  const loadAnalytics = useCallback(async () => {
    if (!sessionId) return;
    setLoadingAnalytics(true);
    try {
      const data = await getStorageAdapter().getSessionAnalytics(sessionId);
      setAnalytics(data);
    } finally {
      setLoadingAnalytics(false);
    }
  }, [sessionId]);

  useEffect(() => {
    if (!visible || tab !== 'analytics' || !sessionId) return;
    void loadAnalytics();
  }, [loadAnalytics, sessionId, tab, visible]);

  const handleSaveBranding = async () => {
    if (!session || saving) return;
    setSaving(true);
    try {
      const ok = await onSaveBranding({
        sessionId: session.id,
        brandName: brandName.trim(),
        brandContact: brandContact.trim(),
        watermarkEnabled,
        watermarkText: watermarkText.trim(),
        watermarkPosition,
      });
      if (ok) {
        onShowToast?.('success', 'Đã lưu thương hiệu & watermark cho phiên QR!');
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSavePin = async () => {
    if (!session || saving) return;
    const cleaned = pinInput.replace(/[^0-9]/g, '');
    if (cleaned.length < 4 || cleaned.length > 6) {
      onShowToast?.('error', 'Mã PIN phải gồm từ 4 đến 6 chữ số.');
      return;
    }
    setSaving(true);
    try {
      const ok = await onSaveBranding({
        sessionId: session.id,
        newPin: cleaned,
      });
      if (ok) {
        setPinInput('');
        onShowToast?.('success', 'Đã bật mã PIN bảo vệ album QR!');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleClearPin = async () => {
    if (!session || saving) return;
    setSaving(true);
    try {
      const ok = await onSaveBranding({
        sessionId: session.id,
        clearPin: true,
      });
      if (ok) {
        setPinInput('');
        onShowToast?.('info', 'Đã gỡ mã PIN — album mở công khai.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFrameAndLed = async () => {
    if (!session || saving || !onSavePhase3) return;
    setSaving(true);
    try {
      const ok = await onSavePhase3({
        sessionId: session.id,
        eventFrameEnabled,
        eventFramePreset: eventFrameEnabled ? eventFramePreset : 'none',
        liveWallEnabled,
        liveWallShowWishes,
        liveWallShowQr,
      });
      if (ok) {
        onShowToast?.('success', 'Đã lưu cài đặt Khung sự kiện & Màn hình LED!');
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  const selectBrandingTab = useCallback(() => setTab('branding'), []);
  const selectFrameLedTab = useCallback(() => setTab('frame_led'), []);
  const selectPinTab = useCallback(() => setTab('pin'), []);
  const selectAnalyticsTab = useCallback(() => setTab('analytics'), []);

  const handlePressSaveBranding = useCallback(() => {
    void handleSaveBranding();
  }, [handleSaveBranding]);

  const handlePressSaveFrameAndLed = useCallback(() => {
    void handleSaveFrameAndLed();
  }, [handleSaveFrameAndLed]);

  const handleChangePinInput = useCallback((txt: string) => {
    setPinInput(txt.replace(/[^0-9]/g, '').slice(0, 6));
  }, []);

  const handlePressSavePin = useCallback(() => {
    void handleSavePin();
  }, [handleSavePin]);

  const handlePressClearPin = useCallback(() => {
    void handleClearPin();
  }, [handleClearPin]);

  const handlePressLoadAnalytics = useCallback(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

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
      snapPoints={[0.82, 0.92]}
      initialSnapIndex={0}
      contentContainerStyle={sheetContentStyle}
    >
      {/* Header */}
      <View style={modalStyles.headerRow}>
        <View style={modalStyles.headerTitleCol}>
          <Text style={modalStyles.title}>Thương hiệu, PIN & Thống kê</Text>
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

      {/* 4-Tab Switcher */}
      <View style={modalStyles.tabBar}>
        <Pressable
          onPress={selectBrandingTab}
          style={[
            modalStyles.tabItem,
            tab === 'branding' && modalStyles.tabItemActive,
          ]}
        >
          <Text
            style={[
              modalStyles.tabLabel,
              tab === 'branding' && modalStyles.tabLabelActive,
            ]}
            numberOfLines={1}
          >
            Thương hiệu
          </Text>
        </Pressable>

        <Pressable
          onPress={selectFrameLedTab}
          style={[
            modalStyles.tabItem,
            tab === 'frame_led' && modalStyles.tabItemActive,
          ]}
        >
          <Text
            style={[
              modalStyles.tabLabel,
              tab === 'frame_led' && modalStyles.tabLabelActive,
            ]}
            numberOfLines={1}
          >
            Khung &amp; LED
          </Text>
        </Pressable>

        <Pressable
          onPress={selectPinTab}
          style={[
            modalStyles.tabItem,
            tab === 'pin' && modalStyles.tabItemActive,
          ]}
        >
          <Text
            style={[
              modalStyles.tabLabel,
              tab === 'pin' && modalStyles.tabLabelActive,
            ]}
            numberOfLines={1}
          >
            Mã PIN
          </Text>
        </Pressable>

        <Pressable
          onPress={selectAnalyticsTab}
          style={[
            modalStyles.tabItem,
            tab === 'analytics' && modalStyles.tabItemActive,
          ]}
        >
          <Text
            style={[
              modalStyles.tabLabel,
              tab === 'analytics' && modalStyles.tabLabelActive,
            ]}
            numberOfLines={1}
          >
            Thống kê
          </Text>
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={modalStyles.scrollBody}
      >
        {tab === 'branding' && (
          <>
            <View style={modalStyles.fieldGroup}>
              <Text style={modalStyles.fieldLabel}>Tên Studio / Nhiếp ảnh gia</Text>
              <TextInput
                value={brandName}
                onChangeText={setBrandName}
                placeholder="Vd: Nam Studio Photography"
                placeholderTextColor={colors.textMuted}
                maxLength={120}
                style={modalStyles.input}
              />
            </View>

            <View style={modalStyles.fieldGroup}>
              <Text style={modalStyles.fieldLabel}>
                Liên hệ đặt lịch (SĐT / Zalo / Link)
              </Text>
              <TextInput
                value={brandContact}
                onChangeText={setBrandContact}
                placeholder="Vd: 0912345678 hoặc zalo.me/..."
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                maxLength={200}
                style={modalStyles.input}
              />
            </View>

            <View style={modalStyles.cardBox}>
              <View style={modalStyles.switchRow}>
                <View style={modalStyles.switchTextCol}>
                  <Text style={modalStyles.cardTitle}>Đóng dấu Watermark</Text>
                  <Text style={modalStyles.cardSub}>
                    Tự chèn chữ ký studio khi khách xem &amp; tải ảnh
                  </Text>
                </View>
                <Switch
                  value={watermarkEnabled}
                  onValueChange={setWatermarkEnabled}
                  trackColor={{ false: colors.borderStrong, true: colors.live }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {watermarkEnabled && (
                <>
                  <View style={modalStyles.fieldGroup}>
                    <Text style={modalStyles.fieldLabel}>Nội dung Watermark</Text>
                    <TextInput
                      value={watermarkText}
                      onChangeText={setWatermarkText}
                      placeholder="Vd: © Nam Studio • 0912.345.678"
                      placeholderTextColor={colors.textMuted}
                      maxLength={80}
                      style={modalStyles.inputSurface}
                    />
                  </View>

                  <View style={modalStyles.fieldGroup}>
                    <Text style={modalStyles.fieldLabel}>Vị trí hiển thị</Text>
                    <View style={modalStyles.posGrid}>
                      {WATERMARK_POSITIONS.map((pos) => (
                        <OptionChip
                          key={pos.id}
                          id={pos.id}
                          label={pos.label}
                          active={watermarkPosition === pos.id}
                          chipStyles={modalStyles}
                          onSelect={setWatermarkPosition}
                        />
                      ))}
                    </View>
                  </View>
                </>
              )}
            </View>

            <Pressable
              onPress={handlePressSaveBranding}
              disabled={saving}
              accessibilityRole="button"
              style={({ pressed }) => [
                modalStyles.primaryBtn,
                saving && modalStyles.disabled,
                pressed && modalStyles.pressed,
              ]}
            >
              {saving ? (
                <ActivityIndicator size="small" color={colors.textInverse} />
              ) : (
                <Text style={modalStyles.primaryBtnText}>
                  Lưu thương hiệu &amp; Watermark
                </Text>
              )}
            </Pressable>
          </>
        )}

        {tab === 'frame_led' && (
          <>
            <View style={modalStyles.cardBox}>
              <View style={modalStyles.switchRow}>
                <View style={modalStyles.switchTextCol}>
                  <Text style={modalStyles.cardTitle}>Khung ảnh Sự kiện</Text>
                  <Text style={modalStyles.cardSub}>
                    Tự lồng khung sự kiện khi khách tải ảnh về máy
                  </Text>
                </View>
                <Switch
                  value={eventFrameEnabled}
                  onValueChange={setEventFrameEnabled}
                  trackColor={{ false: colors.borderStrong, true: colors.live }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {eventFrameEnabled && (
                <View style={modalStyles.posGrid}>
                  {FRAME_PRESETS.map((preset) => (
                    <OptionChip
                      key={preset.id}
                      id={preset.id}
                      label={preset.label}
                      active={eventFramePreset === preset.id}
                      chipStyles={modalStyles}
                      onSelect={setEventFramePreset}
                    />
                  ))}
                </View>
              )}
            </View>

            <View style={modalStyles.cardBox}>
              <View style={modalStyles.switchRow}>
                <View style={modalStyles.switchTextCol}>
                  <Text style={modalStyles.cardTitle}>
                    Màn hình LED / TV Live Wall
                  </Text>
                  <Text style={modalStyles.cardSub}>
                    Bật chế độ trình chiếu /s/{session?.qr_code_hash}/live
                  </Text>
                </View>
                <Switch
                  value={liveWallEnabled}
                  onValueChange={setLiveWallEnabled}
                  trackColor={{ false: colors.borderStrong, true: colors.live }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {liveWallEnabled && (
                <>
                  <View style={modalStyles.switchRow}>
                    <View style={modalStyles.switchTextCol}>
                      <Text style={modalStyles.fieldLabel}>
                        Hiện lời chúc khách trên LED
                      </Text>
                    </View>
                    <Switch
                      value={liveWallShowWishes}
                      onValueChange={setLiveWallShowWishes}
                      trackColor={{
                        false: colors.borderStrong,
                        true: colors.live,
                      }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  <View style={modalStyles.switchRow}>
                    <View style={modalStyles.switchTextCol}>
                      <Text style={modalStyles.fieldLabel}>
                        Hiện mã QR góc màn hình LED
                      </Text>
                    </View>
                    <Switch
                      value={liveWallShowQr}
                      onValueChange={setLiveWallShowQr}
                      trackColor={{
                        false: colors.borderStrong,
                        true: colors.live,
                      }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                </>
              )}
            </View>

            <Pressable
              onPress={handlePressSaveFrameAndLed}
              disabled={saving}
              accessibilityRole="button"
              style={({ pressed }) => [
                modalStyles.primaryBtn,
                saving && modalStyles.disabled,
                pressed && modalStyles.pressed,
              ]}
            >
              {saving ? (
                <ActivityIndicator size="small" color={colors.textInverse} />
              ) : (
                <Text style={modalStyles.primaryBtnText}>
                  Lưu cài đặt Khung &amp; LED
                </Text>
              )}
            </Pressable>
          </>
        )}

        {tab === 'pin' && (
          <>
            <View
              style={[
                modalStyles.statusCard,
                session?.pin_required && modalStyles.statusCardActive,
              ]}
            >
              <View style={modalStyles.switchTextCol}>
                <Text style={modalStyles.cardTitle}>
                  {session?.pin_required
                    ? 'Album đang khoá bằng mã PIN'
                    : 'Album đang mở công khai'}
                </Text>
                <Text style={modalStyles.cardSub}>
                  {session?.pin_required
                    ? 'Khách quét QR cần nhập đúng PIN để xem và tải ảnh.'
                    : 'Bất kỳ ai quét QR đều có thể xem ảnh ngay.'}
                </Text>
              </View>
              <LockClosedIcon
                size={20}
                color={
                  session?.pin_required ? colors.liveDark : colors.textSecondary
                }
              />
            </View>

            <View style={modalStyles.fieldGroup}>
              <Text style={modalStyles.fieldLabel}>
                {session?.pin_required
                  ? 'Đổi mã PIN mới (4–6 chữ số)'
                  : 'Tạo mã PIN bảo vệ (4–6 chữ số)'}
              </Text>
              <TextInput
                value={pinInput}
                onChangeText={handleChangePinInput}
                placeholder="Vd: 2026"
                placeholderTextColor={colors.textMuted}
                keyboardType="number-pad"
                maxLength={6}
                style={modalStyles.pinInput}
              />
            </View>

            <Pressable
              onPress={handlePressSavePin}
              disabled={saving || pinInput.length < 4}
              accessibilityRole="button"
              style={({ pressed }) => [
                modalStyles.primaryBtn,
                (saving || pinInput.length < 4) && modalStyles.disabled,
                pressed && modalStyles.pressed,
              ]}
            >
              {saving ? (
                <ActivityIndicator size="small" color={colors.textInverse} />
              ) : (
                <Text style={modalStyles.primaryBtnText}>
                  {session?.pin_required ? 'Cập nhật mã PIN' : 'Bật khoá mã PIN'}
                </Text>
              )}
            </Pressable>

            {session?.pin_required && (
              <Pressable
                onPress={handlePressClearPin}
                disabled={saving}
                accessibilityRole="button"
                style={({ pressed }) => [
                  modalStyles.dangerBtn,
                  saving && modalStyles.disabled,
                  pressed && modalStyles.pressed,
                ]}
              >
                <Text style={modalStyles.dangerBtnText}>
                  Gỡ mã PIN (Mở công khai)
                </Text>
              </Pressable>
            )}
          </>
        )}

        {tab === 'analytics' && (
          <>
            <View style={modalStyles.kpiRow}>
              <View style={modalStyles.kpiCard}>
                <Text style={modalStyles.kpiNumber}>
                  {analytics?.view_count ?? session?.view_count ?? 0}
                </Text>
                <Text style={modalStyles.kpiLabel}>Lượt xem</Text>
              </View>
              <View style={[modalStyles.kpiCard, modalStyles.kpiCardLive]}>
                <Text style={[modalStyles.kpiNumber, modalStyles.kpiNumberLive]}>
                  {analytics?.download_count ?? session?.download_count ?? 0}
                </Text>
                <Text style={modalStyles.kpiLabel}>Lượt tải ảnh</Text>
              </View>
              <View style={modalStyles.kpiCard}>
                <Text style={modalStyles.kpiNumber}>
                  {analytics?.photo_count ?? '—'}
                </Text>
                <Text style={modalStyles.kpiLabel}>Ảnh hiện có</Text>
              </View>
            </View>

            <View style={modalStyles.cardBox}>
              <View style={modalStyles.metaRow}>
                <CheckIcon size={14} color={colors.liveDark} />
                <Text style={modalStyles.metaText}>
                  Số liệu được cập nhật tự động theo thời gian thực khi khách quét QR xem &amp; tải ảnh gốc.
                </Text>
              </View>
            </View>

            <Pressable
              onPress={handlePressLoadAnalytics}
              disabled={loadingAnalytics}
              accessibilityRole="button"
              style={({ pressed }) => [
                modalStyles.secondaryBtn,
                loadingAnalytics && modalStyles.disabled,
                pressed && modalStyles.pressed,
              ]}
            >
              {loadingAnalytics ? (
                <ActivityIndicator size="small" color={colors.textPrimary} />
              ) : (
                <Text style={modalStyles.secondaryBtnText}>
                  Làm mới số liệu
                </Text>
              )}
            </Pressable>
          </>
        )}
      </ScrollView>
    </AppDragSheet>
  );
};

function createModalStyles() {
  return StyleSheet.create({
    sheet: {
      flex: 1,
      paddingHorizontal: spacing.lg,
      paddingTop: 4,
      gap: 12,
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
    title: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.textPrimary,
      letterSpacing: -0.3,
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
    tabBar: {
      flexDirection: 'row',
      gap: 6,
      padding: 4,
      borderRadius: radii.lg,
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tabItem: {
      flex: 1,
      minHeight: 38,
      borderRadius: radii.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingHorizontal: 6,
    },
    tabItemActive: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    tabLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    tabLabelActive: {
      color: colors.textPrimary,
      fontWeight: '800',
    },
    scrollBody: {
      gap: 12,
      paddingBottom: 10,
    },
    fieldGroup: {
      gap: 6,
    },
    fieldLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    input: {
      minHeight: 46,
      borderRadius: radii.md,
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      paddingHorizontal: 14,
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    inputSurface: {
      minHeight: 44,
      borderRadius: radii.md,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      paddingHorizontal: 12,
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    pinInput: {
      minHeight: 52,
      borderRadius: radii.md,
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      paddingHorizontal: 16,
      fontSize: 22,
      fontWeight: '800',
      letterSpacing: 8,
      textAlign: 'center',
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    cardBox: {
      borderRadius: radii.lg,
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: spacing.md,
      gap: 12,
    },
    statusCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      borderRadius: radii.lg,
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: spacing.md,
    },
    statusCardActive: {
      backgroundColor: colors.liveSoft,
      borderColor: colors.liveBorder,
    },
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    switchTextCol: {
      flex: 1,
      gap: 2,
    },
    cardTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    cardSub: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    posGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    posChip: {
      width: '48%',
      minHeight: 40,
      borderRadius: radii.md,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 10,
    },
    posChipActive: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    posChipText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    posChipTextActive: {
      color: colors.textInverse,
    },
    kpiRow: {
      flexDirection: 'row',
      gap: 8,
    },
    kpiCard: {
      flex: 1,
      borderRadius: radii.lg,
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      paddingVertical: 14,
      paddingHorizontal: 8,
      alignItems: 'center',
      gap: 4,
    },
    kpiCardLive: {
      backgroundColor: colors.liveSoft,
      borderColor: colors.liveBorder,
    },
    kpiNumber: {
      fontSize: 22,
      fontWeight: '800',
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    kpiNumberLive: {
      color: colors.liveDark,
    },
    kpiLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
    },
    metaText: {
      flex: 1,
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    primaryBtn: {
      minHeight: 48,
      borderRadius: radii.lg,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 16,
    },
    primaryBtnText: {
      fontSize: 14.5,
      fontWeight: '800',
      color: colors.textInverse,
    },
    secondaryBtn: {
      minHeight: 46,
      borderRadius: radii.lg,
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    secondaryBtnText: {
      fontSize: 13.5,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    dangerBtn: {
      minHeight: 44,
      borderRadius: radii.lg,
      backgroundColor: colors.errorSoft,
      borderWidth: 1,
      borderColor: colors.errorBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dangerBtnText: {
      fontSize: 13.5,
      fontWeight: '800',
      color: colors.error,
    },
    pressed: {
      opacity: 0.78,
    },
    disabled: {
      opacity: 0.45,
    },
  });
}
