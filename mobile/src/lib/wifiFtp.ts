import { NativeModules, Platform } from 'react-native';

export const WIFI_FTP_PHOTO_EVENT = 'ShotDropWifiFtpPhotoReceived';
export const WIFI_FTP_STATUS_EVENT = 'ShotDropWifiFtpStatusChanged';

export interface WifiFtpStatus {
  running: boolean;
  port: number;
  username: string;
  password: string;
  primaryIp: string | null;
  allIps: string[];
  isHotspotLikely: boolean;
  receivedCount: number;
  lastFilename?: string | null;
  error?: string | null;
}

export interface ReceivedWifiFtpPhoto {
  id: string;
  uri: string;
  filename: string;
  size: number;
  creationTime: number;
  cameraKey?: string;
}

interface ShotDropWifiFtpNativeModule {
  startServer(options?: {
    port?: number;
    username?: string;
    password?: string;
  }): Promise<WifiFtpStatus>;
  stopServer(): Promise<WifiFtpStatus>;
  getStatus(): Promise<WifiFtpStatus>;
  drainPendingPhotos(): Promise<ReceivedWifiFtpPhoto[]>;
  clearInbox(): Promise<boolean>;
}

const nativeWifiFtp: ShotDropWifiFtpNativeModule | undefined =
  Platform.OS === 'android' || Platform.OS === 'ios'
    ? (NativeModules.ShotDropWifiFtp as
        | ShotDropWifiFtpNativeModule
        | undefined)
    : undefined;

export const nativeWifiFtpModule = nativeWifiFtp;

export const isNativeWifiFtpAvailable = Boolean(nativeWifiFtp);

export const DEFAULT_WIFI_FTP_STATUS: WifiFtpStatus = {
  running: false,
  port: 2121,
  username: 'shotdrop',
  password: '1234',
  primaryIp: null,
  allIps: [],
  isHotspotLikely: false,
  receivedCount: 0,
  lastFilename: null,
  error: null,
};

export async function startWifiFtpServer(options?: {
  port?: number;
  username?: string;
  password?: string;
}): Promise<WifiFtpStatus> {
  if (!nativeWifiFtp) {
    return {
      ...DEFAULT_WIFI_FTP_STATUS,
      error: 'Wi-Fi FTP chỉ hỗ trợ trên thiết bị di động (iOS / Android).',
    };
  }
  try {
    return await nativeWifiFtp.startServer(options);
  } catch (err) {
    return {
      ...DEFAULT_WIFI_FTP_STATUS,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function stopWifiFtpServer(): Promise<WifiFtpStatus> {
  if (!nativeWifiFtp) {
    return DEFAULT_WIFI_FTP_STATUS;
  }
  try {
    return await nativeWifiFtp.stopServer();
  } catch (err) {
    return {
      ...DEFAULT_WIFI_FTP_STATUS,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function getWifiFtpStatus(): Promise<WifiFtpStatus> {
  if (!nativeWifiFtp) {
    return DEFAULT_WIFI_FTP_STATUS;
  }
  try {
    return await nativeWifiFtp.getStatus();
  } catch (err) {
    return {
      ...DEFAULT_WIFI_FTP_STATUS,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function drainPendingWifiFtpPhotos(): Promise<
  ReceivedWifiFtpPhoto[]
> {
  if (!nativeWifiFtp) return [];
  try {
    return await nativeWifiFtp.drainPendingPhotos();
  } catch {
    return [];
  }
}

export async function clearWifiFtpInbox(): Promise<void> {
  if (!nativeWifiFtp) return;
  try {
    await nativeWifiFtp.clearInbox();
  } catch {
    // Ignore cleanup errors
  }
}
