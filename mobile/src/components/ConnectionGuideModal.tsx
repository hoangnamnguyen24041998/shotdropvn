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
import { CloseIcon, UsbCableIcon, WifiSignalIcon } from './Icons';
import { getAndroidSystemBottomInset } from '../lib/usbOtg';
import { colors, radii, spacing } from '../theme/tokens';
import type { WifiFtpStatus } from '../types';

export type ConnectionMode = 'otg' | 'wifi';

interface ConnectionGuideModalProps {
  visible: boolean;
  initialTab: ConnectionMode;
  wifiFtpStatus: WifiFtpStatus;
  onClose: () => void;
}

export const ConnectionGuideModal: React.FC<ConnectionGuideModalProps> = ({
  visible,
  initialTab,
  wifiFtpStatus,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ConnectionMode>(initialTab);
  const [androidBottomInset, setAndroidBottomInset] = useState<number>(
    Platform.OS === 'android' ? 48 : 0
  );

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

  const otgSteps = [
    {
      title: 'Tắt Wi-Fi trên thân máy ảnh Canon',
      desc: 'Nhiều dòng Canon sẽ tự khoá giao tiếp cổng USB nếu Wi-Fi/Bluetooth đang bật.',
    },
    {
      title: 'Cắm cáp Mini-USB / Hub OTG vào điện thoại',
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
  ];

  const wifiSteps = [
    {
      title: 'Bật Hotspot trên điện thoại (khuyên dùng)',
      desc: 'Phát Wi-Fi từ điện thoại để máy ảnh nối vào mạng nội bộ mà điện thoại vẫn giữ 4G/5G đẩy ảnh lên server (hoặc cho cả 2 vào chung 1 Wi-Fi).',
    },
    {
      title: 'Bật chế độ Wi-Fi FTP trên ShotDrop VN',
      desc: 'Chọn tab Wi-Fi Canon → gạt bật kết nối Wi-Fi để app mở trạm nhận FTP ở cổng 2121.',
    },
    {
      title: 'Nhập thông số vào Canon FTP Transfer',
      desc: `Trên máy ảnh Canon: vào Wi-Fi / Communication → FTP transfer → FTP, nhập IP ${wifiFtpStatus.primaryIp ?? 'hiển thị trên app'}, Port ${wifiFtpStatus.port}, Passive Mode: Enable, User ${wifiFtpStatus.username} / Pass ${wifiFtpStatus.password}.`,
    },
    {
      title: 'Bật Automatic transfer & chụp',
      desc: 'Chụp xong tấm nào trên máy ảnh, JPEG tự đẩy qua Wi-Fi vào app và hiển thị ngay trên web QR.',
    },
  ];

  const activeSteps = activeTab === 'wifi' ? wifiSteps : otgSteps;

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
                Chọn đúng phương thức bạn đang dùng tại buổi chụp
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
            {activeSteps.map((step, index) => (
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
    maxHeight: '86%',
    gap: spacing.md,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
    marginBottom: 4,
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
    fontSize: 12.5,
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
    fontSize: 12.5,
    color: colors.textSecondary,
    lineHeight: 18,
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
