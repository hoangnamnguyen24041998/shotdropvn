import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
} from 'react-native';
import { CheckIcon } from '../Icons';
import { colors } from '../../theme/tokens';
import type { ActiveSession, SessionAnalyticsSummary } from '../../types';
import type { SessionBrandingStyles } from './sessionBrandingStyles';

interface AnalyticsTabViewProps {
  modalStyles: SessionBrandingStyles;
  session: ActiveSession | null;
  analytics: SessionAnalyticsSummary | null;
  loadingAnalytics: boolean;
  onPressRefresh: () => void;
}

export const AnalyticsTabView: React.FC<AnalyticsTabViewProps> = ({
  modalStyles,
  session,
  analytics,
  loadingAnalytics,
  onPressRefresh,
}) => (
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
      onPress={onPressRefresh}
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
        <Text style={modalStyles.secondaryBtnText}>Làm mới số liệu</Text>
      )}
    </Pressable>
  </>
);
