import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { AppDragSheet } from './AppDragSheet';
import { CloseIcon } from './Icons';
import { colors, spacing } from '../theme/tokens';
import { getStorageAdapter } from '../services/storageRepository';
import type {
  ActiveSession,
  EventFramePreset,
  SessionAnalyticsSummary,
  UpdateSessionBrandingInput,
  UpdateSessionPhase3Input,
  WatermarkPosition,
} from '../types';
import { createSessionBrandingStyles } from './branding/sessionBrandingStyles';
import { BrandingTabBar, type BrandingTabKey } from './branding/BrandingTabBar';
import { BrandingTabView } from './branding/BrandingTabView';
import { FrameLedTabView } from './branding/FrameLedTabView';
import { PinTabView } from './branding/PinTabView';
import { AnalyticsTabView } from './branding/AnalyticsTabView';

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
    () => createSessionBrandingStyles(),
    [themeVersion, colors.canvas, colors.accent, colors.live]
  );

  const [tab, setTab] = useState<BrandingTabKey>('branding');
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

  const runSave = useCallback(
    async (task: () => Promise<void>) => {
      if (!session || saving) return;
      setSaving(true);
      try {
        await task();
      } finally {
        setSaving(false);
      }
    },
    [saving, session]
  );

  const handlePressSaveBranding = useCallback(() => {
    void runSave(async () => {
      if (!session) return;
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
    });
  }, [
    brandContact,
    brandName,
    onClose,
    onSaveBranding,
    onShowToast,
    runSave,
    session,
    watermarkEnabled,
    watermarkPosition,
    watermarkText,
  ]);

  const handlePressSavePin = useCallback(() => {
    const cleaned = pinInput.replace(/[^0-9]/g, '');
    if (cleaned.length < 4 || cleaned.length > 6) {
      onShowToast?.('error', 'Mã PIN phải gồm từ 4 đến 6 chữ số.');
      return;
    }
    void runSave(async () => {
      if (!session) return;
      const ok = await onSaveBranding({
        sessionId: session.id,
        newPin: cleaned,
      });
      if (ok) {
        setPinInput('');
        onShowToast?.('success', 'Đã bật mã PIN bảo vệ album QR!');
      }
    });
  }, [onSaveBranding, onShowToast, pinInput, runSave, session]);

  const handlePressClearPin = useCallback(() => {
    void runSave(async () => {
      if (!session) return;
      const ok = await onSaveBranding({
        sessionId: session.id,
        clearPin: true,
      });
      if (ok) {
        setPinInput('');
        onShowToast?.('info', 'Đã gỡ mã PIN — album mở công khai.');
      }
    });
  }, [onSaveBranding, onShowToast, runSave, session]);

  const handlePressSaveFrameAndLed = useCallback(() => {
    if (!onSavePhase3) return;
    void runSave(async () => {
      if (!session) return;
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
    });
  }, [
    eventFrameEnabled,
    eventFramePreset,
    liveWallEnabled,
    liveWallShowQr,
    liveWallShowWishes,
    onClose,
    onSavePhase3,
    onShowToast,
    runSave,
    session,
  ]);

  const handleChangePinInput = useCallback((txt: string) => {
    setPinInput(txt.replace(/[^0-9]/g, '').slice(0, 6));
  }, []);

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
    [androidBottomInset, modalStyles.sheet]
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
      <View style={modalStyles.headerRow}>
        <View style={modalStyles.headerTitleCol}>
          <Text style={modalStyles.title}>Thương hiệu, PIN &amp; Thống kê</Text>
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

      <BrandingTabBar
        activeTab={tab}
        modalStyles={modalStyles}
        onSelectTab={setTab}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={modalStyles.scrollBody}
      >
        {tab === 'branding' && (
          <BrandingTabView
            modalStyles={modalStyles}
            brandName={brandName}
            brandContact={brandContact}
            watermarkEnabled={watermarkEnabled}
            watermarkText={watermarkText}
            watermarkPosition={watermarkPosition}
            saving={saving}
            onChangeBrandName={setBrandName}
            onChangeBrandContact={setBrandContact}
            onChangeWatermarkEnabled={setWatermarkEnabled}
            onChangeWatermarkText={setWatermarkText}
            onSelectWatermarkPosition={setWatermarkPosition}
            onPressSave={handlePressSaveBranding}
          />
        )}

        {tab === 'frame_led' && (
          <FrameLedTabView
            modalStyles={modalStyles}
            qrCodeHash={session?.qr_code_hash}
            eventFrameEnabled={eventFrameEnabled}
            eventFramePreset={eventFramePreset}
            liveWallEnabled={liveWallEnabled}
            liveWallShowWishes={liveWallShowWishes}
            liveWallShowQr={liveWallShowQr}
            saving={saving}
            onChangeEventFrameEnabled={setEventFrameEnabled}
            onSelectEventFramePreset={setEventFramePreset}
            onChangeLiveWallEnabled={setLiveWallEnabled}
            onChangeLiveWallShowWishes={setLiveWallShowWishes}
            onChangeLiveWallShowQr={setLiveWallShowQr}
            onPressSave={handlePressSaveFrameAndLed}
          />
        )}

        {tab === 'pin' && (
          <PinTabView
            modalStyles={modalStyles}
            pinRequired={Boolean(session?.pin_required)}
            pinInput={pinInput}
            saving={saving}
            onChangePinInput={handleChangePinInput}
            onPressSavePin={handlePressSavePin}
            onPressClearPin={handlePressClearPin}
          />
        )}

        {tab === 'analytics' && (
          <AnalyticsTabView
            modalStyles={modalStyles}
            session={session}
            analytics={analytics}
            loadingAnalytics={loadingAnalytics}
            onPressRefresh={handlePressLoadAnalytics}
          />
        )}
      </ScrollView>
    </AppDragSheet>
  );
};
