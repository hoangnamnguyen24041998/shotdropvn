import React from 'react';
import type { BottomBarItem } from 'react-native-smart-bottom-bars';
import {
  CameraApertureIcon,
  QrViewfinderIcon,
  SettingsSlidersIcon,
} from '../components/Icons';

export type AppTabRoute = 'session' | 'connect' | 'settings';

export type SettingsSubRoute =
  | 'menu'
  | 'auth'
  | 'profile_edit'
  | 'pro_upgrade'
  | 'theme_settings'
  | 'status_widget';

export interface AppTabRouteMeta {
  key: AppTabRoute;
  label: string;
  headerTitle: string;
  accessibilityLabel: string;
  accessibilityHint: string;
}

export const APP_TAB_ROUTES: Record<AppTabRoute, AppTabRouteMeta> = {
  session: {
    key: 'session',
    label: 'Phiên QR',
    headerTitle: 'ShotDrop VN',
    accessibilityLabel: 'Tab Phiên QR và ảnh đang chụp',
    accessibilityHint: 'Hiển thị mã QR phiên đang chạy và danh sách ảnh đã đẩy',
  },
  connect: {
    key: 'connect',
    label: 'Kết nối',
    headerTitle: 'Kết nối máy ảnh',
    accessibilityLabel: 'Tab Kết nối máy ảnh USB OTG và Wi-Fi FTP',
    accessibilityHint: 'Cấu hình và theo dõi kết nối cáp USB OTG hoặc Wi-Fi Canon FTP',
  },
  settings: {
    key: 'settings',
    label: 'Cài đặt',
    headerTitle: 'Cài đặt',
    accessibilityLabel: 'Tab Cài đặt tài khoản, gói Pro, giao diện và widget',
    accessibilityHint: 'Quản lý tài khoản, gói dịch vụ, status bar, widget và giao diện',
  },
};

export interface BuildBottomBarItemsParams {
  hasActiveSession: boolean;
  sessionPhotoCount: number;
  isCameraLive: boolean;
  hasUpdateBadge: boolean;
  liveBadgeColor: string;
  accentBadgeColor: string;
}

export function buildAppBottomBarItems({
  hasActiveSession,
  sessionPhotoCount,
  isCameraLive,
  hasUpdateBadge,
  liveBadgeColor,
  accentBadgeColor,
}: BuildBottomBarItemsParams): BottomBarItem[] {
  const sessionBadge: number | boolean | undefined = hasActiveSession
    ? sessionPhotoCount > 0
      ? sessionPhotoCount
      : true
    : undefined;

  return [
    {
      key: 'session',
      label: APP_TAB_ROUTES.session.label,
      accessibilityLabel: APP_TAB_ROUTES.session.accessibilityLabel,
      accessibilityHint: APP_TAB_ROUTES.session.accessibilityHint,
      badge: sessionBadge,
      badgeColor: liveBadgeColor,
      icon: ({ color, size }) =>
        React.createElement(QrViewfinderIcon, { size, color }),
    },
    {
      key: 'connect',
      label: APP_TAB_ROUTES.connect.label,
      accessibilityLabel: APP_TAB_ROUTES.connect.accessibilityLabel,
      accessibilityHint: APP_TAB_ROUTES.connect.accessibilityHint,
      badge: isCameraLive ? true : undefined,
      badgeColor: liveBadgeColor,
      icon: ({ color, size }) =>
        React.createElement(CameraApertureIcon, { size, color }),
    },
    {
      key: 'settings',
      label: APP_TAB_ROUTES.settings.label,
      accessibilityLabel: APP_TAB_ROUTES.settings.accessibilityLabel,
      accessibilityHint: APP_TAB_ROUTES.settings.accessibilityHint,
      badge: hasUpdateBadge ? true : undefined,
      badgeColor: accentBadgeColor,
      icon: ({ color, size }) =>
        React.createElement(SettingsSlidersIcon, { size, color }),
    },
  ];
}

export function parseAppDeepLink(url: string | null | undefined): {
  tab: AppTabRoute;
  settingsScreen?: SettingsSubRoute;
} | null {
  if (!url || typeof url !== 'string') return null;
  const lower = url.trim().toLowerCase();
  if (!lower.startsWith('vn.shotdrop.mobile://')) return null;

  const afterScheme = lower.slice('vn.shotdrop.mobile://'.length);
  const host = afterScheme.split(/[/?#]/)[0] ?? '';

  if (host === 'session' || host === 'qr' || host === 'widget') {
    return { tab: 'session' };
  }
  if (host === 'connect' || host === 'camera' || host === 'otg' || host === 'wifi') {
    return { tab: 'connect' };
  }
  if (host === 'settings' || host === 'account') {
    if (afterScheme.includes('widget') || afterScheme.includes('status')) {
      return { tab: 'settings', settingsScreen: 'status_widget' };
    }
    if (afterScheme.includes('pro')) {
      return { tab: 'settings', settingsScreen: 'pro_upgrade' };
    }
    if (afterScheme.includes('theme')) {
      return { tab: 'settings', settingsScreen: 'theme_settings' };
    }
    return { tab: 'settings', settingsScreen: 'menu' };
  }

  return null;
}
