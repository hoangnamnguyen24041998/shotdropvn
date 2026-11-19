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

  let title = 'Chưa có ảnh';
  let subtitle = 'Chọn ảnh hoặc chụp từ máy ảnh để bắt đầu.';

  if (connectionMode === 'otg') {
    if (isOtgConnected) {
      title = 'OTG sẵn sàng';
      subtitle = 'Bấm chụp trên máy ảnh để tự đẩy lên QR.';
    } else {
      title = 'Chưa có ảnh • USB OTG';
      subtitle = 'Cắm cáp OTG hoặc chọn ảnh từ thư viện.';
    }
  } else {
    if (isWifiReady) {
      title = 'Wi-Fi FTP sẵn sàng';
      subtitle = 'Chụp trên Canon để tự đẩy lên QR.';
    } else {
      title = 'Chưa có ảnh • Wi-Fi FTP';
      subtitle = 'Bật Wi-Fi ở dưới hoặc chọn ảnh từ máy.';
    }
  }

  return (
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
  );
};
