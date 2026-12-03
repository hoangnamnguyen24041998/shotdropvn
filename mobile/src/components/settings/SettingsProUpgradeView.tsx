import React, { memo, useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CheckIcon } from '../Icons';
import { colors } from '../../theme/tokens';
import type { AuthUserSummary, UserEntitlements } from '../../types';
import type { SettingsStyles } from './settingsStyles';

const VI_DATE_FORMATTER = new Intl.DateTimeFormat('vi-VN');

const PRO_BENEFITS = [
  'Mở tới 20 phiên QR song song cho nhiều studio / sự kiện',
  'Không giới hạn số lượng ảnh tải lên mỗi phiên chụp',
  'Hẹn giờ tự động kết thúc phiên chụp theo thời lượng hoặc giờ cụ thể',
  'Đồng bộ 2 chiều với Desktop App & tắt Watermark',
];

interface SettingsProUpgradeViewProps {
  s: SettingsStyles;
  user: AuthUserSummary | null;
  entitlements: UserEntitlements;
  isPro: boolean;
  planRefreshing: boolean;
  onOpenSignIn: () => void;
  onRefreshPlan: () => void;
}

export const SettingsProUpgradeView = memo(function SettingsProUpgradeView({
  s,
  user,
  entitlements,
  isPro,
  planRefreshing,
  onOpenSignIn,
  onRefreshPlan,
}: SettingsProUpgradeViewProps) {
  const primaryBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [s.primaryBtn, pressed && s.pressed],
    [s]
  );

  const outlineBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      s.outlineBtn,
      planRefreshing && s.disabled,
      pressed && s.pressed,
    ],
    [planRefreshing, s]
  );

  return (
    <View style={s.sectionsContainer}>
      <View style={s.formCard}>
        <View style={s.nameBadgeRow}>
          <Text style={s.planHeroTitle}>
            {isPro ? 'Đang sử dụng gói Pro' : 'Gói hiện tại: Free'}
          </Text>
          <View style={[s.planChip, isPro && s.planChipPro]}>
            <Text style={[s.planChipText, isPro && s.planChipTextPro]}>
              {isPro ? 'Pro' : 'Free'}
            </Text>
          </View>
        </View>
        <Text style={s.rowSubtitle}>
          {user?.email || user?.phone
            ? `Tài khoản: ${user.email || user.phone}${
                isPro && entitlements.expiresAt
                  ? ` • Hiệu lực đến ${VI_DATE_FORMATTER.format(
                      new Date(entitlements.expiresAt)
                    )}`
                  : ' • 100.000đ / tháng'
              }`
            : 'Đăng nhập tài khoản để đồng bộ và kích hoạt gói Pro (100.000đ/tháng).'}
        </Text>
        <View style={s.benefitList}>
          {PRO_BENEFITS.map((item) => (
            <View key={item} style={s.benefitRow}>
              <CheckIcon size={15} color={colors.liveDark} />
              <Text style={s.benefitText}>{item}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={s.formCard}>
        {!user ? (
          <Pressable onPress={onOpenSignIn} style={primaryBtnStyle}>
            <Text style={s.primaryBtnText}>Đăng nhập để nâng cấp Pro</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={onRefreshPlan}
            disabled={planRefreshing}
            style={outlineBtnStyle}
          >
            <Text style={s.outlineBtnText}>
              {planRefreshing
                ? 'Đang kiểm tra trạng thái...'
                : 'Làm mới trạng thái gói Pro'}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
});
