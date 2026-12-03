import React, { memo, useCallback, useState } from 'react';
import { Platform, Pressable, Switch, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { BellStatusIcon, QrViewfinderIcon, WidgetGridIcon } from '../Icons';
import { colors } from '../../theme/tokens';
import type { StatusWidgetPreferences } from '../../hooks/useStatusWidgetSettings';
import type {
  LiveSessionWidgetCapabilities,
  LiveSessionWidgetPayload,
} from '../../lib/liveSessionWidget';
import type { SettingsStyles } from './settingsStyles';

interface SettingsWidgetViewProps {
  s: SettingsStyles;
  webOrigin: string;
  statusWidgetPrefs: StatusWidgetPreferences;
  statusWidgetCaps: LiveSessionWidgetCapabilities;
  liveWidgetPayload: LiveSessionWidgetPayload;
  syncingWidget: boolean;
  onToggleStatusMenuSwitch: (value: boolean) => void;
  onToggleWidgetSync: (enabled: boolean) => void;
  onPressRequestNotificationAccess: () => void;
  onPressPinHomeWidget: () => void;
  onPressSyncWidgetNow: () => void;
}

export const SettingsWidgetView = memo(function SettingsWidgetView({
  s,
  webOrigin,
  statusWidgetPrefs,
  statusWidgetCaps,
  liveWidgetPayload,
  syncingWidget,
  onToggleStatusMenuSwitch,
  onToggleWidgetSync,
  onPressRequestNotificationAccess,
  onPressPinHomeWidget,
  onPressSyncWidgetNow,
}: SettingsWidgetViewProps) {
  const [previewMode, setPreviewMode] = useState<'active' | 'empty'>(
    liveWidgetPayload.hasSession ? 'active' : 'empty'
  );

  const handleSelectPreviewActive = useCallback(
    () => setPreviewMode('active'),
    []
  );
  const handleSelectPreviewEmpty = useCallback(
    () => setPreviewMode('empty'),
    []
  );

  const primaryBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [s.primaryBtn, pressed && s.pressed],
    [s]
  );

  const syncBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      s.outlineBtn,
      syncingWidget && s.disabled,
      pressed && s.pressed,
    ],
    [s, syncingWidget]
  );

  const previewSessionName = liveWidgetPayload.hasSession
    ? liveWidgetPayload.eventName
    : 'Tiệc cưới Minh & Anh';
  const previewCode = liveWidgetPayload.hasSession
    ? liveWidgetPayload.sessionCode
    : 'SD8K2M';
  const previewHash = liveWidgetPayload.hasSession
    ? liveWidgetPayload.qrHash
    : 'a8k2m9';
  const previewQrUrl =
    liveWidgetPayload.hasSession && liveWidgetPayload.qrUrl
      ? liveWidgetPayload.qrUrl
      : `${(webOrigin || 'https://shotdropvn.onrender.com').replace(/\/+$/, '')}/s/${previewHash}`;
  const previewPhotoCount = liveWidgetPayload.hasSession
    ? liveWidgetPayload.photoCount
    : 24;
  const previewTeamCount = liveWidgetPayload.hasSession
    ? liveWidgetPayload.teamCount
    : 2;

  return (
    <View style={s.sectionsContainer}>
      {/* Controls Group */}
      <View style={s.groupBlock}>
        <Text style={s.sectionTitle}>Cấu hình hiển thị</Text>
        <View style={s.insetGroup}>
          <View style={s.rowItem}>
            <View
              style={[
                s.rowIconWrap,
                statusWidgetPrefs.statusMenuEnabled && s.rowIconWrapLive,
              ]}
            >
              <BellStatusIcon
                size={17}
                color={
                  statusWidgetPrefs.statusMenuEnabled
                    ? colors.liveDark
                    : colors.textPrimary
                }
              />
            </View>
            <View style={s.rowTextCol}>
              <Text style={s.rowTitle}>
                {Platform.OS === 'ios'
                  ? 'Live Activity (Lock Screen & Island)'
                  : 'Thông báo cố định trên Status Bar'}
              </Text>
              <Text style={s.rowSubtitle}>
                Tự bật khi có phiên đang chạy và tự ẩn khi kết thúc phiên
              </Text>
            </View>
            <Switch
              value={statusWidgetPrefs.statusMenuEnabled}
              onValueChange={onToggleStatusMenuSwitch}
              trackColor={{
                false: colors.borderStrong,
                true: colors.live,
              }}
              thumbColor={colors.surface}
            />
          </View>

          <View style={s.insetDivider} />

          <View style={s.rowItem}>
            <View
              style={[
                s.rowIconWrap,
                statusWidgetPrefs.widgetEnabled && s.rowIconWrapLive,
              ]}
            >
              <WidgetGridIcon
                size={17}
                color={
                  statusWidgetPrefs.widgetEnabled
                    ? colors.liveDark
                    : colors.textPrimary
                }
              />
            </View>
            <View style={s.rowTextCol}>
              <Text style={s.rowTitle}>Đồng bộ Widget màn hình chính</Text>
              <Text style={s.rowSubtitle}>
                Hiển thị tên phiên, mã QR, mã Team/phiên hoặc Empty View
              </Text>
            </View>
            <Switch
              value={statusWidgetPrefs.widgetEnabled}
              onValueChange={onToggleWidgetSync}
              trackColor={{
                false: colors.borderStrong,
                true: colors.live,
              }}
              thumbColor={colors.surface}
            />
          </View>
        </View>
      </View>

      {/* Live Widget Preview */}
      <View style={s.groupBlock}>
        <View style={s.previewHeaderRow}>
          <Text style={s.sectionTitle}>Xem trước Widget</Text>
          <View style={s.previewSegment} accessibilityRole="tablist">
            <Pressable
              onPress={handleSelectPreviewActive}
              accessibilityRole="tab"
              accessibilityState={{ selected: previewMode === 'active' }}
              style={[
                s.previewSegBtn,
                previewMode === 'active' && s.previewSegBtnActive,
              ]}
            >
              <Text
                style={[
                  s.previewSegText,
                  previewMode === 'active' && s.previewSegTextActive,
                ]}
              >
                Đang chạy
              </Text>
            </Pressable>
            <Pressable
              onPress={handleSelectPreviewEmpty}
              accessibilityRole="tab"
              accessibilityState={{ selected: previewMode === 'empty' }}
              style={[
                s.previewSegBtn,
                previewMode === 'empty' && s.previewSegBtnActive,
              ]}
            >
              <Text
                style={[
                  s.previewSegText,
                  previewMode === 'empty' && s.previewSegTextActive,
                ]}
              >
                Empty View
              </Text>
            </Pressable>
          </View>
        </View>

        {previewMode === 'active' ? (
          <View style={s.widgetMockFrame}>
            <View style={s.widgetMockLeft}>
              <View style={s.widgetLiveBadge}>
                <View style={s.widgetLiveDot} />
                <Text style={s.widgetLiveText}>
                  {liveWidgetPayload.hasSession ? 'LIVE' : 'MẪU LIVE'}
                </Text>
              </View>
              <Text style={s.widgetSessionTitle} numberOfLines={3}>
                {previewSessionName}
              </Text>
              <View style={s.widgetCodePill}>
                <Text style={s.widgetCodeLabel}>MÃ</Text>
                <Text style={s.widgetCodeValue}>{previewCode}</Text>
              </View>
              <Text style={s.widgetMetaLine} numberOfLines={2}>
                {previewPhotoCount} ảnh • #{previewHash}
                {previewTeamCount > 1 ? ` • Team ${previewTeamCount} máy` : ''}
              </Text>
            </View>

            <View style={s.widgetQrBox}>
              <QRCode
                value={previewQrUrl}
                size={88}
                color="#111110"
                backgroundColor="#FFFFFF"
              />
            </View>
          </View>
        ) : (
          <View style={s.widgetEmptyFrame}>
            <View style={s.widgetEmptyIcon}>
              <QrViewfinderIcon size={22} color={colors.textSecondary} />
            </View>
            <View style={s.widgetEmptyTextCol}>
              <Text style={s.widgetEmptyTitle}>Chưa có phiên chụp</Text>
              <Text style={s.widgetEmptySub}>
                Mở ShotDropVN để tạo mã QR mới hoặc nhập mã Team chụp chung
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* Platform Actions & Permission */}
      <View style={s.groupBlock}>
        <Text style={s.sectionTitle}>Thao tác nhanh</Text>
        <View style={s.actionsStack}>
          {Platform.OS === 'android' &&
            !statusWidgetCaps.notificationsGranted && (
              <Pressable
                onPress={onPressRequestNotificationAccess}
                accessibilityRole="button"
                style={primaryBtnStyle}
              >
                <Text style={s.primaryBtnText}>
                  Cấp quyền thông báo thanh trạng thái
                </Text>
              </Pressable>
            )}

          {Platform.OS === 'android' && (
            <Pressable
              onPress={onPressPinHomeWidget}
              accessibilityRole="button"
              style={primaryBtnStyle}
            >
              <Text style={s.primaryBtnText}>
                Ghim Widget ra màn hình chính
              </Text>
            </Pressable>
          )}

          <Pressable
            onPress={onPressSyncWidgetNow}
            disabled={syncingWidget}
            accessibilityRole="button"
            style={syncBtnStyle}
          >
            <Text style={s.outlineBtnText}>
              {syncingWidget
                ? 'Đang đồng bộ...'
                : 'Đồng bộ Widget & Status ngay'}
            </Text>
          </Pressable>
        </View>

        <Text style={s.helperCaption}>
          {Platform.OS === 'ios'
            ? 'Cách thêm Widget trên iPhone: chạm giữ màn hình chính → bấm dấu + ở góc trên → tìm "ShotDropVN" và chọn cỡ Nhỏ hoặc Vừa. Live Activity tự hiện trên màn hình khoá khi bạn đang mở phiên.'
            : 'Nếu điện thoại không hỗ trợ ghim tự động, hãy chạm giữ màn hình chính → Widget → chọn "ShotDropVN Phiên QR".'}
        </Text>
      </View>
    </View>
  );
});
