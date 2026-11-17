import React from 'react';
import { Text, View } from 'react-native';
import {
  CameraApertureIcon,
  UsbCableIcon,
  WifiSignalIcon,
} from './Icons';
import { styles } from '../styles/appStyles';
import { colors } from '../theme/tokens';
import type { ConnectionMode } from './ConnectionGuideModal';

interface EmptyPhotoViewProps {
  connectionMode: ConnectionMode;
  isOtgConnected: boolean;
  isWifiReady: boolean;
}

export const EmptyPhotoView: React.FC<EmptyPhotoViewProps> = ({
  connectionMode,
  isOtgConnected,
  isWifiReady,
}) => {
  const isReady =
    connectionMode === 'otg' ? isOtgConnected : isWifiReady;

  let title = 'Chưa có ảnh nào được upload';
  let subtitle =
    'Chọn ảnh từ thư viện phía trên hoặc kết nối máy ảnh để bắt đầu phiên QR.';

  if (connectionMode === 'otg') {
    if (isOtgConnected) {
      title = 'OTG đã sẵn sàng nhận ảnh';
      subtitle =
        'Bấm chụp trên máy ảnh để tự đẩy lên QR, hoặc nhấn Upload thêm ảnh để chọn từ thẻ nhớ.';
    } else {
      title = 'Chưa có ảnh • Chế độ USB OTG';
      subtitle =
        'Cắm cáp OTG từ máy ảnh hoặc chọn ảnh từ thư viện điện thoại phía trên để tạo mã QR.';
    }
  } else {
    if (isWifiReady) {
      title = 'Wi-Fi FTP đã sẵn sàng nhận ảnh';
      subtitle =
        'Chụp ảnh trên Canon (đã bật FTP Transfer) để ảnh tự đồng bộ lên mã QR.';
    } else {
      title = 'Chưa có ảnh • Chế độ Wi-Fi Canon';
      subtitle =
        'Bật kết nối Wi-Fi ở khung phía trên để nhận ảnh từ Canon, hoặc chọn ảnh từ thư viện điện thoại.';
    }
  }

  return (
    <View style={styles.emptySectionWrap}>
      <View style={styles.emptySectionHeaderRow}>
        <Text style={styles.emptySectionTitle}>ẢNH ĐÃ UPLOAD</Text>
        <View style={styles.emptySectionCountPill}>
          <Text style={styles.emptySectionCountText}>0 ảnh</Text>
        </View>
      </View>

      <View style={styles.emptyBox}>
        <View
          style={[
            styles.emptyIconCircle,
            isReady && styles.emptyIconCircleReady,
          ]}
        >
          {connectionMode === 'wifi' ? (
            <WifiSignalIcon
              size={24}
              color={isReady ? colors.liveDark : colors.textSecondary}
            />
          ) : isOtgConnected ? (
            <UsbCableIcon size={24} color={colors.liveDark} />
          ) : (
            <CameraApertureIcon size={24} color={colors.textSecondary} />
          )}
        </View>
        <Text style={styles.emptyTitle}>{title}</Text>
        <Text style={styles.emptySub}>{subtitle}</Text>
      </View>
    </View>
  );
};
