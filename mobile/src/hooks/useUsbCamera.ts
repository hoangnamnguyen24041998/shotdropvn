import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  DeviceEventEmitter,
  NativeEventEmitter,
  Platform,
} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import {
  USB_OTG_CHANGED_EVENT,
  isNativeUsbOtgAvailable,
  nativeUsbOtgModule,
  scanAndConnectUsbCamera,
  selectOtgDirectory,
  type UsbCameraStatus,
} from '../lib/usbOtg';

export function isSameUsbCameraStatus(
  a: UsbCameraStatus,
  b: UsbCameraStatus
): boolean {
  if (a === b) return true;
  const keysA = Object.keys(a) as Array<keyof UsbCameraStatus>;
  const keysB = Object.keys(b) as Array<keyof UsbCameraStatus>;
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

export function useUsbCamera(options?: {
  enabled?: boolean;
  onStatusMessage?: (msg: string) => void;
}) {
  const enabled = options?.enabled ?? true;
  const enabledRef = useRef<boolean>(enabled);
  enabledRef.current = enabled;
  const onStatusMessageRef = useRef(options?.onStatusMessage);
  onStatusMessageRef.current = options?.onStatusMessage;

  const [isOtgLiveEnabled, setIsOtgLiveEnabled] = useState<boolean>(true);
  const [usbCameraStatus, setUsbCameraStatus] = useState<UsbCameraStatus>({
    connected: false,
    usbAttached: false,
    status: 'NO_USB_DEVICE',
    deviceName: null,
    totalPhotosOnCard: 0,
  });
  const [otgDirectoryUri, setOtgDirectoryUri] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      setOtgDirectoryUri(null);
      setUsbCameraStatus({
        connected: false,
        usbAttached: false,
        status: 'NO_USB_DEVICE',
        deviceName: null,
        totalPhotosOnCard: 0,
      });
    }
  }, [enabled]);

  const refreshUsbStatus = useCallback(async (manualRequest = false) => {
    if (!isNativeUsbOtgAvailable || !enabledRef.current) return null;
    const status = await scanAndConnectUsbCamera(manualRequest);
    setUsbCameraStatus((prev) =>
      isSameUsbCameraStatus(prev, status) ? prev : status
    );
    return status;
  }, []);

  // Listen to native USB / OTG change events (Android broadcast & iOS UIDocumentPicker) and app foreground resume
  useEffect(() => {
    if (!enabled) return;
    void refreshUsbStatus(false);

    if (!isNativeUsbOtgAvailable) return;

    const onUsbChanged = () => {
      void refreshUsbStatus(false);
    };
    const usbSub =
      Platform.OS === 'ios' && nativeUsbOtgModule
        ? new NativeEventEmitter(
            nativeUsbOtgModule as unknown as ConstructorParameters<
              typeof NativeEventEmitter
            >[0]
          ).addListener(USB_OTG_CHANGED_EVENT, onUsbChanged)
        : DeviceEventEmitter.addListener(USB_OTG_CHANGED_EVENT, onUsbChanged);

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refreshUsbStatus(false);
      }
    });

    return () => {
      usbSub.remove();
      appStateSub.remove();
    };
  }, [enabled, refreshUsbStatus]);

  const handleConnectUsbOtgCamera = useCallback(async () => {
    const status = await scanAndConnectUsbCamera(true);
    setUsbCameraStatus((prev) =>
      isSameUsbCameraStatus(prev, status) ? prev : status
    );

    if (status.connected) {
      onStatusMessageRef.current?.(
        status.noMemoryCard
          ? `Đã kết nối OTG: ${status.deviceName ?? 'Máy ảnh'} (Không thẻ nhớ • Đồng bộ trực tiếp từ RAM). Bấm chụp để tự đẩy lên QR!`
          : `Đã kết nối OTG: ${status.deviceName ?? 'Máy ảnh'} (${status.totalPhotosOnCard} ảnh trên thẻ). Bấm chụp để tự động đẩy lên QR!`
      );
    } else if (
      status.status === 'REQUESTING_PERMISSION' ||
      status.status === 'PERMISSION_DENIED'
    ) {
      onStatusMessageRef.current?.(
        Platform.OS === 'ios'
          ? `Đang xin quyền truy cập máy ảnh USB (${status.deviceName ?? 'OTG'}) — hãy bấm "Cho phép" trên iPhone/iPad!`
          : `Đang xin quyền USB cho ${status.deviceName ?? 'máy ảnh'} — hãy bấm "Cho phép" (OK) trên hộp thoại Android!`
      );
    } else if (status.status === 'HUB_ONLY') {
      Alert.alert(
        'Đã nhận Hub Type-C, chưa thấy máy ảnh',
        `Thiết bị đã nhận ${status.deviceName ?? 'Hub USB'} nhưng chưa thấy máy ảnh qua cáp dữ liệu.\n\nHãy kiểm tra:\n1. Máy ảnh đã bật nguồn chưa.\n2. Tắt Wi-Fi trên máy ảnh (Canon sẽ khóa cổng USB khi bật Wi-Fi).\n3. Cáp USB phải là cáp truyền dữ liệu (không phải cáp chỉ sạc).`
      );
    } else if (status.status === 'MASS_STORAGE') {
      onStatusMessageRef.current?.(
        `Phát hiện bộ nhớ USB (${status.deviceName ?? 'Thẻ nhớ'}) — hãy chọn thư mục ảnh OTG để đồng bộ.`
      );
    } else if (
      status.status === 'MTP_OPEN_FAILED' ||
      status.status === 'OPEN_FAILED' ||
      status.status === 'ERROR'
    ) {
      Alert.alert(
        'Lỗi giao tiếp USB OTG',
        status.error ||
          'Không mở được phiên PTP/MTP với máy ảnh. Hãy tắt Wi-Fi máy ảnh, đóng app Ảnh mặc định rồi cắm lại cáp.'
      );
    } else if (status.status === 'NO_USB_DEVICE') {
      Alert.alert(
        'Chưa phát hiện thiết bị USB OTG',
        Platform.OS === 'ios'
          ? 'Hãy cắm máy ảnh Canon qua cáp USB-C / Lightning Camera Adapter (tắt Wi-Fi trên máy ảnh) rồi bấm Quét lại, hoặc chọn thư mục DCIM nếu dùng đầu đọc thẻ.'
          : 'Hãy cắm Hub Type-C / cáp OTG vào điện thoại và bật tùy chọn "Kết nối OTG" trong Cài đặt hệ thống Android (nếu máy có mục này).'
      );
    }
  }, []);

  const handleSelectOtgFolder = useCallback(async () => {
    if (Platform.OS === 'ios') {
      try {
        const res = await selectOtgDirectory();
        if (!res.granted) {
          if (res.error) {
            Alert.alert('Lỗi chọn thư mục OTG', res.error);
          }
          return;
        }
        if (res.directoryUri) {
          setOtgDirectoryUri(res.directoryUri);
        }
        await refreshUsbStatus(false);
        onStatusMessageRef.current?.(
          `Đang theo dõi Live thư mục OTG (${res.photoCount ?? 0} ảnh sẵn có). Ảnh mới trong thẻ sẽ tự động đẩy lên QR!`
        );
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Không thể mở thư mục OTG';
        Alert.alert('Lỗi chọn thư mục OTG', msg);
      }
      return;
    }

    if (Platform.OS !== 'android') return;
    try {
      const perm =
        await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
      if (!perm.granted) return;

      const files = await FileSystem.StorageAccessFramework.readDirectoryAsync(
        perm.directoryUri
      );
      const jpegFiles = files.filter((f) =>
        /\.(jpe?g)$/i.test(decodeURIComponent(f))
      );
      setOtgDirectoryUri(perm.directoryUri);
      onStatusMessageRef.current?.(
        `Đang theo dõi Live thư mục OTG (${jpegFiles.length} ảnh sẵn có). Chụp ảnh mới để tự động đẩy lên QR!`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể mở thư mục OTG';
      Alert.alert('Lỗi chọn thư mục OTG', msg);
    }
  }, [refreshUsbStatus]);

  return {
    usbCameraStatus,
    setUsbCameraStatus,
    isOtgLiveEnabled,
    setIsOtgLiveEnabled,
    otgDirectoryUri,
    handleConnectUsbOtgCamera,
    handleSelectOtgFolder,
  };
}
