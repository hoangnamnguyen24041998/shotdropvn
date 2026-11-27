import { Dimensions, NativeModules, Platform, StatusBar } from 'react-native';

export const USB_OTG_CHANGED_EVENT = 'ShotDropUsbOtgChanged';

export interface UsbCameraStatus {
  connected: boolean;
  usbAttached?: boolean;
  status:
    | 'CONNECTED'
    | 'REQUESTING_PERMISSION'
    | 'PERMISSION_DENIED'
    | 'HUB_ONLY'
    | 'MASS_STORAGE'
    | 'NO_USB_DEVICE'
    | 'NO_USB_SERVICE'
    | 'OPEN_FAILED'
    | 'MTP_OPEN_FAILED'
    | 'PTP_SYNC_ERROR'
    | 'UNSUPPORTED_PLATFORM'
    | 'ERROR';
  deviceName: string | null;
  totalPhotosOnCard: number;
  isCanonEos?: boolean;
  noMemoryCard?: boolean;
  diagnosticInfo?: string;
  error?: string;
}

export interface ImportedOtgPhoto {
  id: string;
  uri: string;
  filename: string;
  handle?: number;
  size?: number;
  cameraKey?: string;
  creationTime: number;
}

export interface SyncUsbCameraResult {
  status: UsbCameraStatus;
  newPhotos: ImportedOtgPhoto[];
}

export interface CameraCardPhotoItem {
  handle: number;
  filename: string;
  size: number;
  cameraKey: string;
  alreadyUploaded?: boolean;
  thumbUri: string | null;
}

export interface CameraPhotosSummaryResult {
  totalCount: number;
  photos: CameraCardPhotoItem[];
  error?: string;
}

export interface SelectOtgDirectoryResult {
  granted: boolean;
  directoryUri?: string;
  deviceName?: string;
  photoCount?: number;
  error?: string;
}

interface ShotDropUsbOtgNativeModule {
  scanAndConnectCamera(): Promise<UsbCameraStatus>;
  pollNewPhotosFromCamera(fetchRecentCount: number): Promise<ImportedOtgPhoto[]>;
  syncUsbCamera?(
    manualRequest: boolean,
    fetchRecentCount: number
  ): Promise<SyncUsbCameraResult>;
  getCameraPhotosSummary?(maxItems: number): Promise<CameraPhotosSummaryResult>;
  getCameraPhotoThumbnail?(handle: number): Promise<{ uri: string | null }>;
  importCameraHandles?(
    handles: number[]
  ): Promise<{ photos: ImportedOtgPhoto[]; error?: string }>;
  selectOtgDirectory?(): Promise<SelectOtgDirectoryResult>;
  listOtgDirectoryJpegs?(directoryUri: string): Promise<string[]>;
  getSystemInsets?(): Promise<{ bottom?: number }>;
  createThumbnailBase64?(
    uriString: string,
    maxEdgePx: number,
    quality: number
  ): Promise<string | null>;
  startBackgroundSyncService?(title: string, subtitle: string): Promise<boolean>;
  stopBackgroundSyncService?(): Promise<boolean>;
}

const NativeUsbOtg = NativeModules.ShotDropUsbOtg as
  | ShotDropUsbOtgNativeModule
  | undefined;

export const nativeUsbOtgModule = NativeUsbOtg;

export const isNativeUsbOtgAvailable =
  (Platform.OS === 'android' || Platform.OS === 'ios') && Boolean(NativeUsbOtg);

const UNSUPPORTED_STATUS: UsbCameraStatus = {
  connected: false,
  usbAttached: false,
  status: 'UNSUPPORTED_PLATFORM',
  deviceName: null,
  totalPhotosOnCard: 0,
};

export async function syncUsbCamera(options?: {
  manualRequest?: boolean;
  fetchRecentCount?: number;
}): Promise<SyncUsbCameraResult> {
  if (!isNativeUsbOtgAvailable || !NativeUsbOtg) {
    return { status: UNSUPPORTED_STATUS, newPhotos: [] };
  }

  const manualRequest = options?.manualRequest ?? false;
  const fetchRecentCount = options?.fetchRecentCount ?? -1;

  try {
    if (typeof NativeUsbOtg.syncUsbCamera === 'function') {
      const result = await NativeUsbOtg.syncUsbCamera(
        manualRequest,
        fetchRecentCount
      );
      return {
        status: result?.status ?? UNSUPPORTED_STATUS,
        newPhotos: Array.isArray(result?.newPhotos) ? result.newPhotos : [],
      };
    }

    const status = await NativeUsbOtg.scanAndConnectCamera();
    if (!status.connected || fetchRecentCount < 0) {
      return { status, newPhotos: [] };
    }
    const items = await NativeUsbOtg.pollNewPhotosFromCamera(fetchRecentCount);
    return {
      status,
      newPhotos: Array.isArray(items) ? items : [],
    };
  } catch (err) {
    return {
      status: {
        connected: false,
        usbAttached: false,
        status: 'ERROR',
        deviceName: null,
        totalPhotosOnCard: 0,
        error: err instanceof Error ? err.message : 'Lỗi kết nối USB OTG',
      },
      newPhotos: [],
    };
  }
}

export async function scanAndConnectUsbCamera(
  manualRequest = true
): Promise<UsbCameraStatus> {
  const { status } = await syncUsbCamera({
    manualRequest,
    fetchRecentCount: -1,
  });
  return status;
}

export async function pollNewUsbCameraPhotos(
  fetchRecentCount = 0
): Promise<ImportedOtgPhoto[]> {
  if (!isNativeUsbOtgAvailable || !NativeUsbOtg) {
    return [];
  }

  try {
    const items = await NativeUsbOtg.pollNewPhotosFromCamera(fetchRecentCount);
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export async function getCameraPhotosSummary(
  maxItems = 120
): Promise<CameraPhotosSummaryResult> {
  if (
    !isNativeUsbOtgAvailable ||
    !NativeUsbOtg ||
    typeof NativeUsbOtg.getCameraPhotosSummary !== 'function'
  ) {
    return { totalCount: 0, photos: [] };
  }
  try {
    const res = await NativeUsbOtg.getCameraPhotosSummary(maxItems);
    return {
      totalCount: res?.totalCount ?? 0,
      photos: Array.isArray(res?.photos) ? res.photos : [],
      error: res?.error,
    };
  } catch (err) {
    return {
      totalCount: 0,
      photos: [],
      error: err instanceof Error ? err.message : 'Lỗi đọc thẻ nhớ máy ảnh',
    };
  }
}

export async function getCameraPhotoThumbnail(
  handle: number
): Promise<string | null> {
  if (
    !isNativeUsbOtgAvailable ||
    !NativeUsbOtg ||
    typeof NativeUsbOtg.getCameraPhotoThumbnail !== 'function'
  ) {
    return null;
  }
  try {
    const res = await NativeUsbOtg.getCameraPhotoThumbnail(handle);
    return res?.uri ?? null;
  } catch {
    return null;
  }
}

export async function importCameraHandles(
  handles: number[]
): Promise<{ photos: ImportedOtgPhoto[]; error?: string }> {
  if (
    !isNativeUsbOtgAvailable ||
    !NativeUsbOtg ||
    typeof NativeUsbOtg.importCameraHandles !== 'function'
  ) {
    return { photos: [] };
  }
  try {
    const res = await NativeUsbOtg.importCameraHandles(handles);
    return {
      photos: Array.isArray(res?.photos) ? res.photos : [],
      error: res?.error,
    };
  } catch (err) {
    return {
      photos: [],
      error: err instanceof Error ? err.message : 'Lỗi tải ảnh từ máy ảnh',
    };
  }
}

export async function selectOtgDirectory(): Promise<SelectOtgDirectoryResult> {
  if (
    !isNativeUsbOtgAvailable ||
    !NativeUsbOtg ||
    typeof NativeUsbOtg.selectOtgDirectory !== 'function'
  ) {
    return { granted: false };
  }
  try {
    const res = await NativeUsbOtg.selectOtgDirectory();
    return res ?? { granted: false };
  } catch (err) {
    return {
      granted: false,
      error: err instanceof Error ? err.message : 'Không thể mở thư mục OTG',
    };
  }
}

export async function listOtgDirectoryJpegs(
  directoryUri: string
): Promise<string[]> {
  if (
    !isNativeUsbOtgAvailable ||
    !NativeUsbOtg ||
    typeof NativeUsbOtg.listOtgDirectoryJpegs !== 'function'
  ) {
    return [];
  }
  try {
    const res = await NativeUsbOtg.listOtgDirectoryJpegs(directoryUri);
    return Array.isArray(res) ? res : [];
  } catch {
    return [];
  }
}

export async function getAndroidSystemBottomInset(): Promise<number> {
  if (Platform.OS !== 'android') return 0;

  const screenH = Dimensions.get('screen').height;
  const windowH = Dimensions.get('window').height;
  const heuristicDiff = Math.max(
    0,
    screenH - windowH - (StatusBar.currentHeight ?? 0)
  );

  try {
    if (NativeUsbOtg && typeof NativeUsbOtg.getSystemInsets === 'function') {
      const res = await NativeUsbOtg.getSystemInsets();
      const nativeBottom =
        typeof res?.bottom === 'number' && Number.isFinite(res.bottom)
          ? res.bottom
          : 0;
      return Math.max(nativeBottom, heuristicDiff, 24);
    }
  } catch {
    // Fallback cleanly below
  }
  return Math.max(heuristicDiff, 48);
}

/**
 * Generates a lightweight JPEG thumbnail (~640px, ~35-60 KB) natively on Android (BitmapFactory)
 * and iOS (ImageIO CGImageSource) for Dual-Stream Web Gallery acceleration.
 */
export async function createUploadThumbnailBase64(
  uri: string,
  maxEdgePx = 640,
  quality = 0.78
): Promise<string | null> {
  if (
    !uri ||
    !NativeUsbOtg ||
    typeof NativeUsbOtg.createThumbnailBase64 !== 'function'
  ) {
    return null;
  }
  try {
    const res = await NativeUsbOtg.createThumbnailBase64(
      uri,
      maxEdgePx,
      quality
    );
    return typeof res === 'string' && res.length > 64 ? res : null;
  } catch {
    return null;
  }
}

export async function startBackgroundSyncService(
  title: string,
  subtitle: string
): Promise<void> {
  if (
    Platform.OS !== 'android' ||
    !NativeUsbOtg ||
    typeof NativeUsbOtg.startBackgroundSyncService !== 'function'
  ) {
    return;
  }
  try {
    await NativeUsbOtg.startBackgroundSyncService(title, subtitle);
  } catch {
    // Best-effort background keep-alive
  }
}

export async function stopBackgroundSyncService(): Promise<void> {
  if (
    Platform.OS !== 'android' ||
    !NativeUsbOtg ||
    typeof NativeUsbOtg.stopBackgroundSyncService !== 'function'
  ) {
    return;
  }
  try {
    await NativeUsbOtg.stopBackgroundSyncService();
  } catch {
    // Ignore stop error
  }
}
