import type React from 'react';
import type { FlatList } from 'react-native';
import type { ConnectionMode } from '../components/ConnectionGuideModal';
import type { useActiveSession } from '../hooks/useActiveSession';
import type { useAppLayoutMetrics } from '../hooks/useAppLayoutMetrics';
import type { useAppNavigationAndPulse } from '../hooks/useAppNavigationAndPulse';
import type { useAuthAndPlan } from '../hooks/useAuthAndPlan';
import type { useLoadingOverlay } from '../hooks/useLoadingOverlay';
import type { useOtaUpdates } from '../hooks/useOtaUpdates';
import type { usePhotoSync } from '../hooks/usePhotoSync';
import type { useStatusWidgetSettings } from '../hooks/useStatusWidgetSettings';
import type { useThemeSettings } from '../hooks/useThemeSettings';
import type { useToast } from '../hooks/useToast';
import type { useUsbCamera } from '../hooks/useUsbCamera';
import type { useWifiFtp } from '../hooks/useWifiFtp';
import type { LocalPhotoItem } from '../types';

export type AppUiContextValue = ReturnType<typeof useThemeSettings> &
  ReturnType<typeof useToast> &
  ReturnType<typeof useLoadingOverlay> &
  ReturnType<typeof useAppNavigationAndPulse> &
  ReturnType<typeof useAppLayoutMetrics> & {
    sessionListRef: React.RefObject<FlatList<LocalPhotoItem> | null>;
    isSelectionMenuExpanded: boolean;
    setIsSelectionMenuExpanded: React.Dispatch<React.SetStateAction<boolean>>;
    isGuideVisible: boolean;
    setIsGuideVisible: React.Dispatch<React.SetStateAction<boolean>>;
    isSessionSwitcherVisible: boolean;
    setIsSessionSwitcherVisible: React.Dispatch<React.SetStateAction<boolean>>;
    isJoinModalVisible: boolean;
    setIsJoinModalVisible: React.Dispatch<React.SetStateAction<boolean>>;
    isScheduleModalVisible: boolean;
    setIsScheduleModalVisible: React.Dispatch<React.SetStateAction<boolean>>;
    isBrandingModalVisible: boolean;
    setIsBrandingModalVisible: React.Dispatch<React.SetStateAction<boolean>>;
    isActionBusy: boolean;
    requireAuth: (message: string) => boolean;
  };

export type AppAuthContextValue = ReturnType<typeof useAuthAndPlan> & {
  isProAccount: boolean;
};

export type AppUpdatesWidgetContextValue = ReturnType<typeof useOtaUpdates> &
  ReturnType<typeof useStatusWidgetSettings>;

export type AppSessionSyncContextValue = ReturnType<typeof useActiveSession> &
  ReturnType<typeof useUsbCamera> &
  ReturnType<typeof usePhotoSync> &
  ReturnType<typeof useWifiFtp> & {
    connectionMode: ConnectionMode;
    setConnectionMode: React.Dispatch<React.SetStateAction<ConnectionMode>>;
    isOtgConnected: boolean;
  };
