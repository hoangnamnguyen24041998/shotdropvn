import React, { memo, useCallback } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';
import type { UpdateStatus } from '@nameisjayant/react-native-in-app-update';
import { DownloadTrayIcon, ExternalLinkIcon, RefreshIcon } from '../Icons';
import { colors } from '../../theme/tokens';
import type { SettingsStyles } from './settingsStyles';

interface SettingsUpdatesSectionProps {
  s: SettingsStyles;
  otaUpdateId: string | null;
  isEmbeddedLaunch: boolean;
  isCheckingOta: boolean;
  isDownloadingOta: boolean;
  isOtaUpdateReady: boolean;
  otaBusy: boolean;
  storeUpdateStatus: UpdateStatus;
  storeProgress: number;
  storeAvailableVersion: string | null;
  hasStoreUpdateHandler: boolean;
  onOtaActionPress: () => void;
  onStoreUpdateActionPress: () => void;
}

export const SettingsUpdatesSection = memo(function SettingsUpdatesSection({
  s,
  otaUpdateId,
  isEmbeddedLaunch,
  isCheckingOta,
  isDownloadingOta,
  isOtaUpdateReady,
  otaBusy,
  storeUpdateStatus,
  storeProgress,
  storeAvailableVersion,
  hasStoreUpdateHandler,
  onOtaActionPress,
  onStoreUpdateActionPress,
}: SettingsUpdatesSectionProps) {
  const storeBusy =
    storeUpdateStatus === 'checking' || storeUpdateStatus === 'installing';

  const otaRowStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      s.rowItem,
      pressed && s.rowPressed,
      otaBusy && s.disabled,
    ],
    [otaBusy, s]
  );

  const storeRowStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      s.rowItem,
      pressed && s.rowPressed,
      storeBusy && s.disabled,
    ],
    [s, storeBusy]
  );

  return (
    <View style={s.groupBlock}>
      <Text style={s.sectionTitle}>Cập nhật ứng dụng</Text>
      <View style={s.insetGroup}>
        <Pressable
          onPress={onOtaActionPress}
          disabled={otaBusy}
          accessibilityRole="button"
          accessibilityLabel={
            isOtaUpdateReady
              ? 'Cài bản cập nhật ngay'
              : 'Kiểm tra bản cập nhật ứng dụng'
          }
          style={otaRowStyle}
        >
          <View
            style={[s.rowIconWrap, isOtaUpdateReady && s.rowIconWrapLive]}
          >
            <RefreshIcon
              size={17}
              color={isOtaUpdateReady ? colors.liveDark : colors.textPrimary}
            />
          </View>
          <View style={s.rowTextCol}>
            <Text style={s.rowTitle}>
              {isOtaUpdateReady
                ? 'Cài bản cập nhật ngay'
                : isDownloadingOta
                  ? 'Đang tải bản cập nhật...'
                  : isCheckingOta
                    ? 'Đang kiểm tra cập nhật...'
                    : 'Kiểm tra cập nhật'}
            </Text>
            <Text style={s.rowSubtitle}>
              {isOtaUpdateReady
                ? 'Đã tải xong • Chạm để áp dụng'
                : isDownloadingOta
                  ? 'Vui lòng chờ trong giây lát'
                  : isCheckingOta
                    ? 'Đang kết nối máy chủ cập nhật'
                    : otaUpdateId && !isEmbeddedLaunch
                      ? `Bản vá trực tuyến #${otaUpdateId.slice(0, 6)}`
                      : 'Cập nhật nhanh bản vá mới qua mạng'}
            </Text>
          </View>
          {otaBusy ? (
            <ActivityIndicator size="small" color={colors.accent} />
          ) : isOtaUpdateReady ? (
            <View style={s.actionPillLive}>
              <Text style={s.actionPillLiveText}>Áp dụng</Text>
            </View>
          ) : (
            <View style={s.rowActionIconWrap}>
              <DownloadTrayIcon size={15} color={colors.textSecondary} />
            </View>
          )}
        </Pressable>

        {hasStoreUpdateHandler && (
          <>
            <View style={s.insetDivider} />
            <Pressable
              onPress={onStoreUpdateActionPress}
              disabled={storeBusy}
              accessibilityRole="button"
              accessibilityLabel={
                Platform.OS === 'ios'
                  ? 'Cập nhật trên App Store'
                  : 'Cập nhật trên Google Play'
              }
              style={storeRowStyle}
            >
              <View
                style={[
                  s.rowIconWrap,
                  storeUpdateStatus === 'downloaded' && s.rowIconWrapLive,
                ]}
              >
                <DownloadTrayIcon
                  size={17}
                  color={
                    storeUpdateStatus === 'downloaded'
                      ? colors.liveDark
                      : colors.textPrimary
                  }
                />
              </View>
              <View style={s.rowTextCol}>
                <Text style={s.rowTitle}>
                  {storeUpdateStatus === 'downloaded'
                    ? 'Cài bản mới từ Store'
                    : Platform.OS === 'ios'
                      ? 'Cập nhật trên App Store'
                      : 'Cập nhật trên Google Play'}
                </Text>
                <Text style={s.rowSubtitle}>
                  {storeUpdateStatus === 'downloaded'
                    ? 'Chạm để cài đặt và khởi động lại'
                    : storeUpdateStatus === 'downloading'
                      ? `Đang tải xuống... ${Math.round(storeProgress * 100)}%`
                      : storeUpdateStatus === 'checking'
                        ? 'Đang kiểm tra phiên bản trên Store...'
                        : storeAvailableVersion
                          ? `Đã có phiên bản mới v${storeAvailableVersion}`
                          : 'Kiểm tra bản phát hành mới trên cửa hàng'}
                </Text>
              </View>
              {storeUpdateStatus === 'checking' ||
              storeUpdateStatus === 'downloading' ||
              storeUpdateStatus === 'installing' ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : storeUpdateStatus === 'downloaded' ? (
                <View style={s.actionPillLive}>
                  <Text style={s.actionPillLiveText}>Cài ngay</Text>
                </View>
              ) : (
                <View style={s.rowActionIconWrap}>
                  <ExternalLinkIcon size={15} color={colors.textSecondary} />
                </View>
              )}
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
});
