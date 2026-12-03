import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Dimensions,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { AppDragSheet } from './AppDragSheet';
import { CloseIcon, UsbCableIcon, WifiSignalIcon } from './Icons';
import { getAndroidSystemBottomInset } from '../lib/usbOtg';
import { colors, spacing } from '../theme/tokens';
import type { WifiFtpStatus } from '../types';
import {
  CAMERA_MODELS,
  getGuideContent,
  loadSavedCameraModel,
  saveCameraModel,
  type CameraModelConfig,
  type CanonModelOption,
  type ConnectionMode,
} from './guide/connectionGuideData';
import { createGuideStyles, type GuideStyles } from './guide/connectionGuideStyles';

export type { CanonModelOption, ConnectionMode } from './guide/connectionGuideData';

interface ModelChipButtonProps {
  model: CameraModelConfig;
  isSelected: boolean;
  guideStyles: GuideStyles;
  onSelect: (id: CanonModelOption) => void;
}

const ModelChipButton = memo(function ModelChipButton({
  model,
  isSelected,
  guideStyles,
  onSelect,
}: ModelChipButtonProps) {
  const handlePress = useCallback(() => {
    onSelect(model.id);
  }, [model.id, onSelect]);

  const chipStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      guideStyles.modelChip,
      isSelected && guideStyles.modelChipActive,
      pressed && guideStyles.btnPressed,
    ],
    [guideStyles, isSelected]
  );

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="radio"
      accessibilityState={{ selected: isSelected }}
      style={chipStyle}
    >
      <Text
        style={[
          guideStyles.modelChipLabel,
          isSelected && guideStyles.modelChipLabelActive,
        ]}
        numberOfLines={1}
      >
        {model.label}
      </Text>
      <View
        style={[
          guideStyles.modelTagPill,
          model.supportsDirectFtp
            ? guideStyles.modelTagOk
            : guideStyles.modelTagMuted,
          isSelected && guideStyles.modelTagPillOnActive,
        ]}
      >
        <Text
          style={[
            guideStyles.modelTagText,
            model.supportsDirectFtp
              ? guideStyles.modelTagTextOk
              : guideStyles.modelTagTextMuted,
            isSelected && guideStyles.modelTagTextOnActive,
          ]}
        >
          {model.tag}
        </Text>
      </View>
    </Pressable>
  );
});

const GUIDE_SNAP_POINTS = [0.84, 0.92];

interface ConnectionGuideModalProps {
  visible: boolean;
  initialTab: ConnectionMode;
  wifiFtpStatus: WifiFtpStatus;
  themeVersion?: number;
  onSwitchConnectionMode?: (mode: ConnectionMode) => void;
  onClose: () => void;
}

export const ConnectionGuideModal: React.FC<ConnectionGuideModalProps> = ({
  visible,
  initialTab,
  wifiFtpStatus,
  themeVersion = 0,
  onSwitchConnectionMode,
  onClose,
}) => {
  const guideStyles = useMemo(() => createGuideStyles(), [themeVersion]);
  const [activeTab, setActiveTab] = useState<ConnectionMode>(initialTab);
  const [selectedModel, setSelectedModel] =
    useState<CanonModelOption>('dslr_no_ftp');
  const [androidBottomInset, setAndroidBottomInset] = useState<number>(
    Platform.OS === 'android' ? 48 : 0
  );

  useEffect(() => {
    let active = true;
    void loadSavedCameraModel().then((saved) => {
      if (active && saved) setSelectedModel(saved);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (visible) setActiveTab(initialTab);
  }, [initialTab, visible]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let active = true;
    const measure = () => {
      void getAndroidSystemBottomInset().then((inset) => {
        if (active) setAndroidBottomInset(inset);
      });
    };
    if (visible) measure();
    const sub = Dimensions.addEventListener('change', measure);
    return () => {
      active = false;
      sub.remove();
    };
  }, [visible]);

  const handleSelectModel = useCallback((modelId: CanonModelOption) => {
    setSelectedModel(modelId);
    saveCameraModel(modelId);
  }, []);

  const handleSelectOtgTab = useCallback(() => setActiveTab('otg'), []);
  const handleSelectWifiTab = useCallback(() => setActiveTab('wifi'), []);

  const { banner, steps } = getGuideContent(
    selectedModel,
    activeTab,
    wifiFtpStatus
  );

  const handleQuickSwitchToOtg = useCallback(() => {
    setActiveTab('otg');
    onSwitchConnectionMode?.('otg');
  }, [onSwitchConnectionMode]);

  const sheetContentStyle = useMemo(
    () => [
      guideStyles.sheet,
      {
        paddingBottom:
          Platform.OS === 'android'
            ? Math.max(24, androidBottomInset + 12)
            : spacing.xl,
      },
    ],
    [androidBottomInset, guideStyles.sheet]
  );

  const closeBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      guideStyles.closeBtn,
      pressed && guideStyles.btnPressed,
    ],
    [guideStyles]
  );

  const switchOtgBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      guideStyles.switchOtgBtn,
      pressed && guideStyles.btnPressed,
    ],
    [guideStyles]
  );

  const doneBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      guideStyles.doneBtn,
      pressed && guideStyles.btnPressed,
    ],
    [guideStyles]
  );

  return (
    <AppDragSheet
      visible={visible}
      onClose={onClose}
      snapPoints={GUIDE_SNAP_POINTS}
      initialSnapIndex={1}
      contentContainerStyle={sheetContentStyle}
    >
      <View style={guideStyles.headerRow}>
        <View style={guideStyles.headerTitleCol}>
          <Text style={guideStyles.title}>Hướng dẫn kết nối máy ảnh</Text>
          <Text style={guideStyles.subtitle}>
            Chọn dòng máy Canon & phương thức kết nối phù hợp
          </Text>
        </View>
        <Pressable
          onPress={onClose}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Đóng hộp thoại hướng dẫn"
          style={closeBtnStyle}
        >
          <CloseIcon size={16} color={colors.textPrimary} />
        </Pressable>
      </View>

      <View style={guideStyles.modelSection}>
        <Text style={guideStyles.modelSectionLabel}>DÒNG MÁY CANON</Text>
        <View style={guideStyles.modelChipGrid}>
          {CAMERA_MODELS.map((model) => (
            <ModelChipButton
              key={model.id}
              model={model}
              isSelected={selectedModel === model.id}
              guideStyles={guideStyles}
              onSelect={handleSelectModel}
            />
          ))}
        </View>
      </View>

      <View style={guideStyles.tabRow}>
        <Pressable
          onPress={handleSelectOtgTab}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'otg' }}
          style={[guideStyles.tabBtn, activeTab === 'otg' && guideStyles.tabBtnActive]}
        >
          <UsbCableIcon
            size={15}
            color={activeTab === 'otg' ? colors.textInverse : colors.textSecondary}
          />
          <Text style={[guideStyles.tabText, activeTab === 'otg' && guideStyles.tabTextActive]}>
            Cáp USB OTG
          </Text>
        </Pressable>

        <Pressable
          onPress={handleSelectWifiTab}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'wifi' }}
          style={[guideStyles.tabBtn, activeTab === 'wifi' && guideStyles.tabBtnActive]}
        >
          <WifiSignalIcon
            size={15}
            color={activeTab === 'wifi' ? colors.textInverse : colors.textSecondary}
          />
          <Text style={[guideStyles.tabText, activeTab === 'wifi' && guideStyles.tabTextActive]}>
            Wi-Fi Canon FTP
          </Text>
        </Pressable>
      </View>

      <ScrollView
        style={guideStyles.scroll}
        contentContainerStyle={guideStyles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            guideStyles.compatBanner,
            banner.tone === 'warn' ? guideStyles.compatBannerWarn : guideStyles.compatBannerOk,
          ]}
        >
          <Text
            style={[
              guideStyles.compatTitle,
              banner.tone === 'warn' ? guideStyles.compatTitleWarn : guideStyles.compatTitleOk,
            ]}
          >
            {banner.title}
          </Text>
          <Text style={guideStyles.compatDesc}>{banner.desc}</Text>

          {banner.switchToOtgLabel ? (
            <Pressable
              onPress={handleQuickSwitchToOtg}
              accessibilityRole="button"
              style={switchOtgBtnStyle}
            >
              <UsbCableIcon size={14} color={colors.textInverse} />
              <Text style={guideStyles.switchOtgBtnText}>{banner.switchToOtgLabel}</Text>
            </Pressable>
          ) : null}
        </View>

        {steps.map((step, index) => (
          <View key={step.title} style={guideStyles.stepCard}>
            <View style={guideStyles.stepNumBadge}>
              <Text style={guideStyles.stepNumText}>{index + 1}</Text>
            </View>
            <View style={guideStyles.stepBody}>
              <Text style={guideStyles.stepTitle}>{step.title}</Text>
              <Text style={guideStyles.stepDesc}>{step.desc}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <Pressable onPress={onClose} accessibilityRole="button" style={doneBtnStyle}>
        <Text style={guideStyles.doneBtnText}>Đã hiểu</Text>
      </Pressable>
    </AppDragSheet>
  );
};
