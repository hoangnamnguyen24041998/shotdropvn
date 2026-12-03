import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Dimensions,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { AppDragSheet } from './AppDragSheet';
import { CloseIcon, UsbCableIcon, WifiSignalIcon } from './Icons';
import { getAndroidSystemBottomInset } from '../lib/usbOtg';
import { colors, radii, spacing } from '../theme/tokens';
import type { WifiFtpStatus } from '../types';

export type ConnectionMode = 'otg' | 'wifi';
export type CanonModelOption = 'r5_r6_5d4' | 'dslr_no_ftp' | 'r8_r10_r50';

const CAMERA_MODEL_PREF_FILE = 'shotdrop_camera_model_pref.json';

interface ModelChipButtonProps {
  model: (typeof CAMERA_MODELS)[number];
  isSelected: boolean;
  guideStyles: ReturnType<typeof createGuideStyles>;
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

interface GuideStep {
  title: string;
  desc: string;
}

interface GuideBanner {
  tone: 'ok' | 'warn';
  title: string;
  desc: string;
  switchToOtgLabel?: string;
}

interface CameraModelConfig {
  id: CanonModelOption;
  label: string;
  tag: string;
  supportsDirectFtp: boolean;
}

const CAMERA_MODELS: CameraModelConfig[] = [
  {
    id: 'dslr_no_ftp',
    label: 'DSLR / 70D–90D / RP',
    tag: 'Không FTP',
    supportsDirectFtp: false,
  },
  {
    id: 'r5_r6_5d4',
    label: 'R6 / R5 / 5D4',
    tag: 'Có FTP',
    supportsDirectFtp: true,
  },
  {
    id: 'r8_r10_r50',
    label: 'R8 / R7 / R10 / R50',
    tag: 'Cáp / MFT',
    supportsDirectFtp: false,
  },
];

function getGuideContent(
  model: CanonModelOption,
  mode: ConnectionMode,
  wifiFtpStatus: WifiFtpStatus
): { banner: GuideBanner; steps: GuideStep[] } {
  const ipLabel = wifiFtpStatus.primaryIp ?? 'hiển thị trên app';

  if (mode === 'wifi') {
    if (model === 'dslr_no_ftp') {
      return {
        banner: {
          tone: 'warn',
          title: 'Dòng DSLR / RP không hỗ trợ FTP trực tiếp',
          desc: 'Khuyên dùng cáp USB OTG hoặc chuyển ảnh qua Camera Connect.',
          switchToOtgLabel: 'Xem hướng dẫn USB OTG',
        },
        steps: [
          {
            title: 'Cách 1: Cắm cáp USB OTG (tự động 100%)',
            desc: 'Tắt Wi-Fi trên máy → cắm cáp dữ liệu qua OTG để tự đẩy ảnh ngay khi chụp.',
          },
          {
            title: 'Cách 2: Canon Camera Connect → Thư viện',
            desc: 'Chép ảnh về máy qua Camera Connect rồi chọn ảnh trong ShotDrop VN.',
          },
        ],
      };
    }

    if (model === 'r8_r10_r50') {
      return {
        banner: {
          tone: 'warn',
          title: 'R8 / R7 / R10 / R50 cần cáp OTG hoặc Canon MFT',
          desc: 'Thân máy không có menu FTP sẵn; cắm cáp USB-C OTG nhanh và ổn định nhất.',
          switchToOtgLabel: 'Xem hướng dẫn USB-C OTG',
        },
        steps: [
          {
            title: 'Cắm cáp USB-C ↔ USB-C OTG',
            desc: 'Chạy thẳng qua USB PTP, ổn định khi chụp sự kiện đông người.',
          },
          {
            title: 'Hoặc dùng app Canon Mobile File Transfer',
            desc: `Bật Hotspot + Wi-Fi FTP (Port ${wifiFtpStatus.port}) → trỏ FTP tới IP ${ipLabel}, User ${wifiFtpStatus.username}, Pass ${wifiFtpStatus.password}.`,
          },
        ],
      };
    }

    return {
      banner: {
        tone: 'ok',
        title: 'Hỗ trợ Wi-Fi FTP Transfer trực tiếp',
        desc: 'R6 / R5 / R3 / 5D Mark IV tự đẩy JPEG ngay sau mỗi tấm chụp.',
      },
      steps: [
        {
          title: 'Bật Hotspot điện thoại (khuyên dùng)',
          desc: 'Giữ 4G/5G đẩy lên QR trong khi máy ảnh nối Wi-Fi nội bộ.',
        },
        {
          title: 'Bật tab Wi-Fi trên ShotDrop VN',
          desc: `Gạt bật kết nối để mở cổng FTP ${wifiFtpStatus.port}.`,
        },
        {
          title: 'Cài đặt FTP trên máy ảnh Canon',
          desc: `MENU → Wi-Fi → FTP Transfer: IP ${ipLabel} • Port ${wifiFtpStatus.port} • Passive: Enable • ${wifiFtpStatus.username}/${wifiFtpStatus.password}.`,
        },
        {
          title: 'Bật Auto Transfer & chụp',
          desc: 'Ảnh JPEG mới tự động đẩy thẳng lên mã QR.',
        },
      ],
    };
  }

  // OTG mode instructions tailored to selected camera lineup
  if (model === 'dslr_no_ftp') {
    return {
      banner: {
        tone: 'ok',
        title: 'DSLR ổn định qua Cáp USB OTG',
        desc: 'Tắt Wi-Fi trên máy ảnh trước khi cắm cáp.',
      },
      steps: [
        {
          title: 'Tắt Wi-Fi trên máy ảnh (MENU → Wi-Fi → Disable)',
          desc: 'Canon khoá cổng USB nếu Wi-Fi đang bật.',
        },
        {
          title: 'Cắm cáp dữ liệu Mini-USB + đầu chuyển OTG',
          desc: 'Dùng cáp truyền data (không dùng cáp chỉ sạc).',
        },
        {
          title: 'Cấp quyền USB hoặc chọn thư mục DCIM',
          desc: 'Bấm OK khi máy hỏi quyền USB, hoặc dùng đầu đọc thẻ → Chọn thư mục OTG.',
        },
        {
          title: 'Bật AUTO ON & chụp JPEG / RAW+JPEG',
          desc: 'Ảnh chụp mới tự đẩy lên QR.',
        },
      ],
    };
  }

  if (model === 'r8_r10_r50') {
    return {
      banner: {
        tone: 'ok',
        title: 'Cắm trực tiếp cáp USB-C ↔ USB-C OTG',
        desc: 'Tốc độ cao và ổn định nhất cho R8 / R7 / R10 / R50.',
      },
      steps: [
        {
          title: 'Tắt Wi-Fi / Bluetooth trên máy ảnh',
          desc: 'Tránh xung đột khoá cổng USB.',
        },
        {
          title: 'Cắm cáp USB-C truyền dữ liệu',
          desc: 'Tránh cáp chỉ sạc; không chọn USB Power Only.',
        },
        {
          title: 'Cấp quyền USB hoặc chọn DCIM',
          desc: 'Bấm OK trên hộp thoại USB để tự đồng bộ JPEG.',
        },
      ],
    };
  }

  return {
    banner: {
      tone: 'ok',
      title: 'R6 / R5 / 5D4 hỗ trợ cả OTG dây & Wi-Fi FTP',
      desc: 'Dùng cáp OTG khi nơi chụp nhiễu sóng Wi-Fi.',
    },
    steps: [
      {
        title: 'Tắt Wi-Fi / FTP trên thân máy',
        desc: 'Đảm bảo cổng USB không bị khoá.',
      },
      {
        title: 'Cắm cáp dữ liệu USB-C / Mini-USB + OTG',
        desc: 'Hoặc cắm đầu đọc thẻ qua Hub.',
      },
      {
        title: 'Cấp quyền USB / Chọn thư mục DCIM',
        desc: 'Bấm OK quyền USB hoặc trỏ DCIM với đầu đọc thẻ.',
      },
      {
        title: 'Bật AUTO ON & bấm chụp',
        desc: 'JPEG mới chụp tự nối tiếp lên mã QR.',
      },
    ],
  };
}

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

  // Restore saved camera model choice once
  useEffect(() => {
    let active = true;
    const prefPath = `${FileSystem.documentDirectory ?? ''}${CAMERA_MODEL_PREF_FILE}`;
    if (!prefPath) return;

    void (async () => {
      try {
        const info = await FileSystem.getInfoAsync(prefPath);
        if (!info.exists) return;
        const raw = await FileSystem.readAsStringAsync(prefPath);
        const parsed = JSON.parse(raw) as { model?: CanonModelOption } | null;
        if (
          active &&
          parsed?.model &&
          CAMERA_MODELS.some((m) => m.id === parsed.model)
        ) {
          setSelectedModel(parsed.model);
        }
      } catch {
        // Ignore corrupt stored preference
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (visible) {
      setActiveTab(initialTab);
    }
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
    const prefPath = `${FileSystem.documentDirectory ?? ''}${CAMERA_MODEL_PREF_FILE}`;
    if (prefPath) {
      void FileSystem.writeAsStringAsync(
        prefPath,
        JSON.stringify({ model: modelId })
      ).catch(() => {});
    }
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
              style={({ pressed }) => [
                guideStyles.closeBtn,
                pressed && guideStyles.btnPressed,
              ]}
            >
              <CloseIcon size={16} color={colors.textPrimary} />
            </Pressable>
          </View>

          {/* Camera Model Selector */}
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

          {/* Mode Tabs */}
          <View style={guideStyles.tabRow}>
            <Pressable
              onPress={handleSelectOtgTab}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'otg' }}
              style={[
                guideStyles.tabBtn,
                activeTab === 'otg' && guideStyles.tabBtnActive,
              ]}
            >
              <UsbCableIcon
                size={15}
                color={
                  activeTab === 'otg' ? colors.textInverse : colors.textSecondary
                }
              />
              <Text
                style={[
                  guideStyles.tabText,
                  activeTab === 'otg' && guideStyles.tabTextActive,
                ]}
              >
                Cáp USB OTG
              </Text>
            </Pressable>

            <Pressable
              onPress={handleSelectWifiTab}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'wifi' }}
              style={[
                guideStyles.tabBtn,
                activeTab === 'wifi' && guideStyles.tabBtnActive,
              ]}
            >
              <WifiSignalIcon
                size={15}
                color={
                  activeTab === 'wifi' ? colors.textInverse : colors.textSecondary
                }
              />
              <Text
                style={[
                  guideStyles.tabText,
                  activeTab === 'wifi' && guideStyles.tabTextActive,
                ]}
              >
                Wi-Fi Canon FTP
              </Text>
            </Pressable>
          </View>

          <ScrollView
            style={guideStyles.scroll}
            contentContainerStyle={guideStyles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Dynamic Model Compatibility Banner */}
            <View
              style={[
                guideStyles.compatBanner,
                banner.tone === 'warn'
                  ? guideStyles.compatBannerWarn
                  : guideStyles.compatBannerOk,
              ]}
            >
              <Text
                style={[
                  guideStyles.compatTitle,
                  banner.tone === 'warn'
                    ? guideStyles.compatTitleWarn
                    : guideStyles.compatTitleOk,
                ]}
              >
                {banner.title}
              </Text>
              <Text style={guideStyles.compatDesc}>{banner.desc}</Text>

              {banner.switchToOtgLabel ? (
                <Pressable
                  onPress={handleQuickSwitchToOtg}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    guideStyles.switchOtgBtn,
                    pressed && guideStyles.btnPressed,
                  ]}
                >
                  <UsbCableIcon size={14} color={colors.textInverse} />
                  <Text style={guideStyles.switchOtgBtnText}>
                    {banner.switchToOtgLabel}
                  </Text>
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

          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            style={({ pressed }) => [
              guideStyles.doneBtn,
              pressed && guideStyles.btnPressed,
            ]}
          >
            <Text style={guideStyles.doneBtnText}>Đã hiểu</Text>
          </Pressable>
    </AppDragSheet>
  );
};

function createGuideStyles() {
  return StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 17, 16, 0.56)',
    justifyContent: 'flex-end',
  },
  sheet: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: 4,
    gap: spacing.sm + 2,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
    marginBottom: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  headerTitleCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modelSection: {
    gap: 6,
  },
  modelSectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: colors.textMuted,
  },
  modelChipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  modelChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  modelChipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  modelChipLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  modelChipLabelActive: {
    color: colors.textInverse,
  },
  modelTagPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  modelTagOk: {
    backgroundColor: colors.liveSoft,
  },
  modelTagMuted: {
    backgroundColor: colors.subtle,
  },
  modelTagPillOnActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  modelTagText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  modelTagTextOk: {
    color: colors.liveDark,
  },
  modelTagTextMuted: {
    color: colors.textSecondary,
  },
  modelTagTextOnActive: {
    color: colors.textInverse,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: colors.subtle,
    borderRadius: radii.md,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
  },
  tabBtnActive: {
    backgroundColor: colors.accent,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  tabTextActive: {
    color: colors.textInverse,
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    gap: spacing.sm,
    paddingBottom: spacing.xs,
  },
  compatBanner: {
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: 6,
  },
  compatBannerWarn: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.warningBorder,
  },
  compatBannerOk: {
    backgroundColor: colors.liveSoft,
    borderColor: colors.liveBorder,
  },
  compatTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  compatTitleWarn: {
    color: colors.warningDark,
  },
  compatTitleOk: {
    color: colors.liveDark,
  },
  compatDesc: {
    fontSize: 12.5,
    color: colors.textPrimary,
    lineHeight: 18,
  },
  switchOtgBtn: {
    marginTop: 4,
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.md,
    backgroundColor: colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  switchOtgBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.textInverse,
  },
  stepCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  stepNumBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepNumText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textInverse,
  },
  stepBody: {
    flex: 1,
    gap: 3,
  },
  stepTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  stepDesc: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
  },
  doneBtn: {
    minHeight: 48,
    borderRadius: radii.md,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: colors.textInverse,
  },
  btnPressed: {
    opacity: 0.84,
  },
  });
}
