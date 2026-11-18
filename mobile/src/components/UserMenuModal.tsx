import React from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CloseIcon, RefreshIcon, UserProfileIcon } from './Icons';
import { colors, radii, spacing } from '../theme/tokens';

interface UserMenuModalProps {
  visible: boolean;
  appVersion: string;
  appBuild: number;
  runtimeVersion: string | null;
  otaUpdateId: string | null;
  isEmbeddedLaunch: boolean;
  isCheckingOta: boolean;
  isDownloadingOta: boolean;
  isOtaUpdateReady: boolean;
  androidBottomInset?: number;
  onCheckOtaUpdate: () => void;
  onApplyOtaUpdate: () => void;
  onClose: () => void;
}

export const UserMenuModal: React.FC<UserMenuModalProps> = ({
  visible,
  appVersion,
  appBuild,
  runtimeVersion,
  otaUpdateId,
  isEmbeddedLaunch,
  isCheckingOta,
  isDownloadingOta,
  isOtaUpdateReady,
  androidBottomInset = 0,
  onCheckOtaUpdate,
  onApplyOtaUpdate,
  onClose,
}) => {
  const otaBusy = isCheckingOta || isDownloadingOta;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={menuStyles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityLabel="Đóng thông tin người dùng"
          onPress={onClose}
        />

        <View
          style={[
            menuStyles.sheet,
            {
              paddingBottom:
                Platform.OS === 'android'
                  ? Math.max(24, androidBottomInset + 12)
                  : spacing.xl,
            },
          ]}
        >
          <View style={menuStyles.handle} />

          <View style={menuStyles.headerRow}>
            <View style={menuStyles.headerTitleCol}>
              <Text style={menuStyles.title}>Thông tin tài khoản</Text>
              <Text style={menuStyles.subtitle}>
                Tài khoản, gói dịch vụ và cập nhật ứng dụng
              </Text>
            </View>

            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Đóng thông tin tài khoản"
              style={({ pressed }) => [
                menuStyles.closeBtn,
                pressed && menuStyles.pressed,
              ]}
            >
              <CloseIcon size={18} color={colors.textPrimary} />
            </Pressable>
          </View>

          {/* Profile summary card (ready for Auth & Free/Pro plan) */}
          <View style={menuStyles.profileCard}>
            <View style={menuStyles.avatarCircle}>
              <UserProfileIcon size={22} color={colors.textPrimary} />
            </View>
            <View style={menuStyles.profileTextCol}>
              <View style={menuStyles.profileNameRow}>
                <Text style={menuStyles.profileName}>Nhiếp ảnh gia</Text>
                <View style={menuStyles.planPill}>
                  <Text style={menuStyles.planPillText}>Free</Text>
                </View>
              </View>
              <Text style={menuStyles.profileSub}>
                Chế độ sử dụng trực tiếp • Đồng bộ QR Live
              </Text>
            </View>
          </View>

          {/* Action list */}
          <View style={menuStyles.listGroup}>
            <Pressable
              onPress={() =>
                isOtaUpdateReady ? onApplyOtaUpdate() : onCheckOtaUpdate()
              }
              disabled={otaBusy}
              accessibilityRole="button"
              accessibilityLabel="Kiểm tra bản cập nhật mới nhất"
              style={({ pressed }) => [
                menuStyles.listItem,
                isOtaUpdateReady && menuStyles.listItemHighlight,
                pressed && menuStyles.pressed,
                otaBusy && menuStyles.disabled,
              ]}
            >
              <View
                style={[
                  menuStyles.listIconBox,
                  isOtaUpdateReady && menuStyles.listIconBoxHighlight,
                ]}
              >
                <RefreshIcon
                  size={17}
                  color={
                    isOtaUpdateReady ? colors.textInverse : colors.textPrimary
                  }
                />
              </View>
              <View style={menuStyles.listTextCol}>
                <Text
                  style={[
                    menuStyles.listItemTitle,
                    isOtaUpdateReady && menuStyles.listItemTitleHighlight,
                  ]}
                >
                  {isOtaUpdateReady
                    ? 'Áp dụng bản cập nhật mới ngay'
                    : 'Kiểm tra bản cập nhật mới nhất'}
                </Text>
                <Text
                  style={[
                    menuStyles.listItemSub,
                    isOtaUpdateReady && menuStyles.listItemSubHighlight,
                  ]}
                >
                  {isOtaUpdateReady
                    ? 'Đã tải xong bản OTA mới • Chạm để khởi động lại'
                    : isDownloadingOta
                      ? 'Đang tải gói cập nhật OTA...'
                      : isCheckingOta
                        ? 'Đang kiểm tra từ máy chủ...'
                        : `Hiện tại: v${appVersion} (Build ${appBuild})${
                            otaUpdateId && !isEmbeddedLaunch
                              ? ` • OTA ${otaUpdateId.slice(0, 6)}`
                              : ''
                          }`}
                </Text>
              </View>
            </Pressable>

            <View style={menuStyles.metaRow}>
              <Text style={menuStyles.metaText}>
                Phiên bản: v{appVersion} (Build {appBuild})
              </Text>
              <Text style={menuStyles.metaText}>
                Runtime: {runtimeVersion || appVersion}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const menuStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  sheet: {
    backgroundColor: colors.canvas,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    gap: 14,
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
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.subtle,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileTextCol: {
    flex: 1,
    gap: 3,
  },
  profileNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  profileName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  planPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.subtle,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  planPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: colors.textSecondary,
  },
  profileSub: {
    fontSize: 12.5,
    color: colors.textSecondary,
  },
  listGroup: {
    gap: 10,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  listItemHighlight: {
    backgroundColor: colors.textPrimary,
    borderColor: colors.textPrimary,
  },
  listIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listIconBoxHighlight: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  listTextCol: {
    flex: 1,
    gap: 2,
  },
  listItemTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  listItemTitleHighlight: {
    color: colors.textInverse,
  },
  listItemSub: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 16,
  },
  listItemSubHighlight: {
    color: 'rgba(255, 255, 255, 0.8)',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  metaText: {
    fontSize: 11.5,
    color: colors.textMuted,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.78,
  },
  disabled: {
    opacity: 0.6,
  },
});
