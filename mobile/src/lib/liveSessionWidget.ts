import { NativeModules, Platform } from 'react-native';

export interface LiveSessionWidgetPayload {
  hasSession: boolean;
  sessionId: string;
  eventName: string;
  qrHash: string;
  sessionCode: string;
  qrUrl: string;
  photoCount: number;
  teamCount: number;
  isCollaborator: boolean;
  statusMenuEnabled: boolean;
  widgetEnabled: boolean;
  updatedAt: number;
}

export interface LiveSessionWidgetCapabilities {
  platform: 'ios' | 'android' | 'web';
  nativeAvailable: boolean;
  notificationsGranted: boolean;
  supportsLiveActivity: boolean;
  liveActivityEnabled: boolean;
  canPinWidget: boolean;
}

interface NativeStatusWidgetModule {
  syncSessionState?: (payload: LiveSessionWidgetPayload) => Promise<boolean>;
  getCapabilities?: () => Promise<Partial<LiveSessionWidgetCapabilities>>;
  requestNotificationPermission?: () => Promise<boolean>;
  requestPinWidget?: () => Promise<boolean>;
}

const nativeModule = NativeModules.ShotDropStatusWidget as
  | NativeStatusWidgetModule
  | undefined;

export function isNativeStatusWidgetAvailable(): boolean {
  return Boolean(nativeModule && typeof nativeModule.syncSessionState === 'function');
}

export async function syncLiveSessionWidget(
  payload: LiveSessionWidgetPayload
): Promise<boolean> {
  if (!nativeModule?.syncSessionState) return false;
  try {
    return Boolean(await nativeModule.syncSessionState(payload));
  } catch {
    return false;
  }
}

export async function getLiveSessionWidgetCapabilities(): Promise<LiveSessionWidgetCapabilities> {
  const fallbackPlatform =
    Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';
  if (!nativeModule?.getCapabilities) {
    return {
      platform: fallbackPlatform,
      nativeAvailable: false,
      notificationsGranted: false,
      supportsLiveActivity: false,
      liveActivityEnabled: false,
      canPinWidget: false,
    };
  }
  try {
    const raw = await nativeModule.getCapabilities();
    return {
      platform: fallbackPlatform,
      nativeAvailable: true,
      notificationsGranted: Boolean(raw?.notificationsGranted),
      supportsLiveActivity: Boolean(raw?.supportsLiveActivity),
      liveActivityEnabled: Boolean(raw?.liveActivityEnabled),
      canPinWidget: Boolean(raw?.canPinWidget),
    };
  } catch {
    return {
      platform: fallbackPlatform,
      nativeAvailable: false,
      notificationsGranted: false,
      supportsLiveActivity: false,
      liveActivityEnabled: false,
      canPinWidget: false,
    };
  }
}

export async function requestStatusNotificationPermission(): Promise<boolean> {
  if (!nativeModule?.requestNotificationPermission) return false;
  try {
    return Boolean(await nativeModule.requestNotificationPermission());
  } catch {
    return false;
  }
}

export async function requestPinHomeWidget(): Promise<boolean> {
  if (!nativeModule?.requestPinWidget) return false;
  try {
    return Boolean(await nativeModule.requestPinWidget());
  } catch {
    return false;
  }
}
