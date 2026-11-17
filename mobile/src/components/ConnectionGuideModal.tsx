import React, { useEffect, useState } from 'react';
import {
  Dimensions,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { CloseIcon, UsbCableIcon, WifiSignalIcon } from './Icons';
import { getAndroidSystemBottomInset } from '../lib/usbOtg';
import { colors, radii, spacing } from '../theme/tokens';
import type { WifiFtpStatus } from '../types';

export type ConnectionMode = 'otg' | 'wifi';
export type CanonModelOption = 'r5_r6_5d4' | 'dslr_no_ftp' | 'r8_r10_r50';

const CAMERA_MODEL_PREF_FILE = 'shotdrop_camera_model_pref.json';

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
          title: 'Canon DSLR / RP không có Wi-Fi FTP Transfer',
          desc:
            'Wi-Fi tích hợp trên các dòng DSLR phổ thông (70D/80D/90D, RP…) chỉ hỗ trợ Camera Connect và EOS Utility (PTP/IP), nên không có mục FTP để tự đẩy ảnh vào app.',
          switchToOtgLabel: 'Chuyển sang hướng dẫn Cáp USB OTG',
        },
        steps: [
          {
            title: 'Vì sao không xài được Wi-Fi FTP trực tiếp?',
            desc: 'Trong menu Communication/Wi-Fi của máy DSLR phổ thông không có tuỳ chọn FTP Transfer (tính năng này chỉ có từ 5D Mark IV, EOS R5/R6/R3 trở lên).',
          },
          {
            title: 'Cách 1 (Khuyên dùng): Cáp USB OTG tự động 100%',
            desc: 'Tắt Wi-Fi trên máy ảnh rồi cắm cáp Mini-USB + đầu OTG vào điện thoại. ShotDrop VN dùng Canon EOS PTP kéo JPEG lên QR ngay khi bấm chụp.',
          },
          {
            title: 'Cách 2 (Không dây): Canon Camera Connect → Thư viện',
            desc: 'Nếu bắt buộc chụp không dây: bật Wi-Fi máy ảnh nối app chính hãng Canon Camera Connect để chép ảnh về máy → bấm "Chọn ảnh từ thư viện điện thoại" trong ShotDrop VN.',
          },
        ],
      };
    }

    if (model === 'r8_r10_r50') {
      return {
        banner: {
          tone: 'warn',
          title: 'R8 / R7 / R10 / R50 không có FTP menu trên thân máy',
          desc:
            'Các dòng máy này cần app Canon Mobile File Transfer (MFT) làm cầu nối FTP, hoặc cắm cáp USB-C ↔ USB-C OTG để tự động nhanh hơn.',
          switchToOtgLabel: 'Xem hướng dẫn Cáp USB-C OTG',
        },
        steps: [
          {
            title: 'Khuyên dùng: Cắm cáp USB-C ↔ USB-C OTG',
            desc: 'Chạy thẳng qua USB PTP không cần app trung gian, ổn định hơn Wi-Fi khi chụp sự kiện đông người.',
          },
          {
            title: 'Nếu vẫn muốn bắn FTP qua app Canon MFT',
            desc: `Mở Wi-Fi Hotspot điện thoại, bật Wi-Fi FTP trên ShotDrop VN (Port ${wifiFtpStatus.port}), rồi cấu hình điểm đến FTP trong app Mobile File Transfer tới IP ${ipLabel}, User ${wifiFtpStatus.username}, Pass ${wifiFtpStatus.password}.`,
          },
          {
            title: 'Hoặc dùng Camera Connect → Thư viện điện thoại',
            desc: 'Chép ảnh JPEG về album điện thoại bằng Canon Camera Connect rồi chọn ảnh trong ShotDrop VN để tạo mã QR.',
          },
        ],
      };
    }

    return {
      banner: {
        tone: 'ok',
        title: 'Hỗ trợ Wi-Fi FTP Transfer trực tiếp',
        desc: 'R6 / R6 II / R6 III, R5 / R5 II, R3 / R1 và 5D Mark IV hỗ trợ đẩy JPEG tự động ngay sau mỗi tấm chụp.',
      },
      steps: [
        {
          title: 'Bật Hotspot trên điện thoại (khuyên dùng)',
          desc: 'Phát Wi-Fi từ điện thoại để máy ảnh nối vào mạng nội bộ mà điện thoại vẫn giữ 4G/5G đẩy ảnh lên server (hoặc dùng chung 1 router Wi-Fi).',
        },
        {
          title: 'Bật chế độ Wi-Fi trên ShotDrop VN',
          desc: `Chọn tab Wi-Fi → gạt bật kết nối để app mở trạm nhận FTP ở cổng ${wifiFtpStatus.port}.`,
        },
        {
          title: 'Nhập thông số vào Canon FTP Transfer',
          desc: `Trên máy ảnh: vào MENU → Communication / Wi-Fi settings → FTP transfer → FTP, nhập IP ${ipLabel}, Port ${wifiFtpStatus.port}, Passive Mode: Enable, User ${wifiFtpStatus.username} / Pass ${wifiFtpStatus.password}.`,
        },
        {
          title: 'Bật Automatic transfer & chụp',
          desc: 'Chụp xong tấm nào trên máy ảnh, JPEG tự đẩy qua Wi-Fi vào app và hiển thị ngay trên web QR.',
        },
      ],
    };
  }

  // OTG mode instructions tailored to selected camera lineup
  if (model === 'dslr_no_ftp') {
    return {
      banner: {
        tone: 'ok',
        title: 'DSLR chạy ổn định qua Cáp USB OTG',
        desc: 'Đây là cách tối ưu nhất cho dòng máy DSLR để ảnh tự động lên mã QR ngay khi bấm chụp (nhớ tắt Wi-Fi trên máy ảnh trước khi cắm cáp).',
      },
      steps: [
        {
          title: 'Bắt buộc tắt Wi-Fi trên thân máy ảnh (Wi-Fi: Disable)',
          desc: 'Nhiều dòng Canon DSLR tự khoá cổng Mini-USB nếu Wi-Fi còn bật. Vào MENU → Wi-Fi → Disable (nếu trước đó vừa bật Wi-Fi, hãy tắt nguồn máy ảnh rồi bật lại).',
        },
        {
          title: 'Cắm đúng cáp Mini-USB dữ liệu + đầu OTG',
          desc: 'Đa số DSLR đời trước dùng cổng Mini-USB (loại đầu thang 5-pin, không phải Micro-USB). Nối vào cổng Type-C điện thoại qua đầu chuyển OTG hoặc Hub Type-C.',
        },
        {
          title: 'Bấm Cho phép (OK) quyền USB Android',
          desc: 'Khi hộp thoại hệ thống hiện ra, chạm OK để ShotDrop VN mở phiên Canon EOS PTP. Hoặc dùng đầu đọc thẻ SD qua Hub → "Chọn thư mục OTG" trỏ DCIM.',
        },
        {
          title: 'Bật AUTO ON & chụp (ưu tiên JPEG hoặc RAW+S/M JPEG)',
          desc: 'Để tiết kiệm băng thông tại sự kiện, đặt chất lượng chụp JPEG / S1 hoặc RAW+JPEG trên máy ảnh — ảnh chụp mới tự động đẩy thẳng lên QR.',
        },
      ],
    };
  }

  if (model === 'r8_r10_r50') {
    return {
      banner: {
        tone: 'ok',
        title: 'Tương thích nhanh qua cáp USB-C ↔ USB-C OTG',
        desc: 'R8 / R7 / R10 / R50 dùng cổng USB Type-C, cắm trực tiếp cáp dữ liệu C-to-C vào điện thoại Android.',
      },
      steps: [
        {
          title: 'Tắt Wi-Fi / Bluetooth & kiểm tra cổng USB',
          desc: 'Vào MENU → Wi-Fi/Bluetooth connection → Disable nếu cổng USB bị khoá phiên kết nối không dây.',
        },
        {
          title: 'Cắm cáp USB-C truyền dữ liệu vào điện thoại',
          desc: 'Dùng cáp hỗ trợ truyền data (tránh cáp chỉ sạc). Trên màn hình máy ảnh không chọn chế độ USB Power Only.',
        },
        {
          title: 'Cấp quyền USB Android hoặc chọn thẻ nhớ OTG',
          desc: 'Chạm OK khi Android hỏi quyền truy cập USB để app kết nối Canon PTP và đồng bộ ảnh JPEG ngay khi chụp.',
        },
      ],
    };
  }

  return {
    banner: {
      tone: 'ok',
      title: 'R6 / R5 / 5D4 hỗ trợ cả OTG dây và Wi-Fi FTP',
      desc: 'Cắm dây OTG khi cần tốc độ & độ ổn định tối đa tại nơi nhiễu sóng Wi-Fi.',
    },
    steps: [
      {
        title: 'Tắt Wi-Fi trên thân máy ảnh Canon',
        desc: 'Nhiều thân máy Canon sẽ tự khoá giao tiếp cổng USB nếu Wi-Fi/Bluetooth hoặc FTP đang bật.',
      },
      {
        title: 'Cắm cáp USB-C / Mini-USB + Hub OTG vào điện thoại',
        desc: 'Dùng cáp truyền dữ liệu (không phải cáp chỉ sạc) nối từ máy ảnh hoặc đầu đọc thẻ vào cổng Type-C điện thoại.',
      },
      {
        title: 'Cấp quyền USB hoặc chọn thư mục thẻ',
        desc: 'Chạm "Cho phép (OK)" khi Android hỏi quyền USB. Nếu dùng đầu đọc thẻ Mass Storage, bấm "Chọn thư mục OTG" trỏ vào DCIM.',
      },
      {
        title: 'Bấm chụp để tự động đẩy lên QR',
        desc: 'Bật công tắc AUTO ON — ảnh JPEG mới chụp tự động upload và nối tiếp vào cùng mã QR.',
      },
    ],
  };
}

interface ConnectionGuideModalProps {
  visible: boolean;
  initialTab: ConnectionMode;
  wifiFtpStatus: WifiFtpStatus;
  onSwitchConnectionMode?: (mode: ConnectionMode) => void;
  onClose: () => void;
}

export const ConnectionGuideModal: React.FC<ConnectionGuideModalProps> = ({
  visible,
  initialTab,
  wifiFtpStatus,
  onSwitchConnectionMode,
  onClose,
}) => {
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

  const handleSelectModel = (modelId: CanonModelOption) => {
    setSelectedModel(modelId);
    const prefPath = `${FileSystem.documentDirectory ?? ''}${CAMERA_MODEL_PREF_FILE}`;
    if (prefPath) {
      void FileSystem.writeAsStringAsync(
        prefPath,
        JSON.stringify({ model: modelId })
      ).catch(() => {});
    }
  };

  const { banner, steps } = getGuideContent(
    selectedModel,
    activeTab,
    wifiFtpStatus
  );

  const handleQuickSwitchToOtg = () => {
    setActiveTab('otg');
    onSwitchConnectionMode?.('otg');
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={guideStyles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityLabel="Đóng hướng dẫn kết nối"
          onPress={onClose}
        />

        <View
          style={[
            guideStyles.sheet,
            {
              paddingBottom:
                Platform.OS === 'android'
                  ? Math.max(24, androidBottomInset + 12)
                  : spacing.xl,
            },
          ]}
        >
          <View style={guideStyles.handle} />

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
              {CAMERA_MODELS.map((model) => {
                const isSelected = selectedModel === model.id;
                return (
                  <Pressable
                    key={model.id}
                    onPress={() => handleSelectModel(model.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isSelected }}
                    style={({ pressed }) => [
                      guideStyles.modelChip,
                      isSelected && guideStyles.modelChipActive,
                      pressed && guideStyles.btnPressed,
                    ]}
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
              })}
            </View>
          </View>

          {/* Mode Tabs */}
          <View style={guideStyles.tabRow}>
            <Pressable
              onPress={() => setActiveTab('otg')}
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
              onPress={() => setActiveTab('wifi')}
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

              {banner.switchToOtgLabel && (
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
              )}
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
        </View>
      </View>
    </Modal>
  );
};

const guideStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 17, 16, 0.56)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    maxHeight: '90%',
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
