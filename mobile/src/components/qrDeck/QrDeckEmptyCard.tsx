import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import {
  CameraApertureIcon,
  QrViewfinderIcon,
  TeamUsersIcon,
} from '../Icons';
import { styles } from '../../styles/appStyles';
import { colors } from '../../theme/tokens';
import type { QrStudioDeckStyles } from './qrStudioDeckStyles';

interface QrDeckEmptyCardProps {
  deckLocalStyles: QrStudioDeckStyles;
  locked: boolean;
  uploading: boolean;
  isOtgConnected: boolean;
  statusMessage: string;
  onPickPhotos: () => void;
  onOpenJoinModal?: () => void;
}

export const QrDeckEmptyCard: React.FC<QrDeckEmptyCardProps> = ({
  deckLocalStyles,
  locked,
  uploading,
  isOtgConnected,
  statusMessage,
  onPickPhotos,
  onOpenJoinModal,
}) => (
  <View style={styles.standbyBox}>
    <View style={styles.standbyIconBadge}>
      <QrViewfinderIcon size={26} color={colors.textPrimary} />
    </View>
    <Text style={styles.standbyHeadline}>Tạo mã QR nhận ảnh</Text>
    <Text style={styles.standbySub}>
      Chọn ảnh hoặc chụp từ máy ảnh để khách quét tải ảnh gốc.
    </Text>

    <Pressable
      onPress={onPickPhotos}
      disabled={locked}
      accessibilityRole="button"
      accessibilityLabel="Chọn ảnh để tạo mã QR nhận ảnh mới"
      style={({ pressed }) => [
        styles.canonConnectHeroBtn,
        deckLocalStyles.standbyPickHeroBtn,
        locked && styles.btnDisabled,
        pressed && styles.primaryPressed,
      ]}
    >
      {uploading ? (
        <View style={styles.uploadingRow}>
          <ActivityIndicator size="small" color={colors.textInverse} />
          <Text style={styles.canonConnectHeroBtnText} numberOfLines={1}>
            {statusMessage}
          </Text>
        </View>
      ) : (
        <View style={styles.canonBtnInner}>
          <View style={styles.canonBtnTitleRow}>
            <CameraApertureIcon size={19} color={colors.textInverse} />
            <Text style={styles.canonConnectHeroBtnText}>
              {isOtgConnected
                ? 'Chọn ảnh từ máy ảnh / thư viện'
                : 'Chọn ảnh từ thư viện điện thoại'}
            </Text>
          </View>
          <Text style={styles.canonConnectHeroBtnSub} numberOfLines={1}>
            {isOtgConnected
              ? 'Mặc định máy ảnh OTG • Có thể lấy từ điện thoại → Tạo QR'
              : 'Chọn ảnh trên điện thoại → Tạo ngay mã QR Live'}
          </Text>
        </View>
      )}
    </Pressable>

    {onOpenJoinModal && (
      <Pressable
        onPress={onOpenJoinModal}
        disabled={locked}
        accessibilityRole="button"
        accessibilityLabel="Tham gia bằng mã Team để đẩy ảnh chung vào mã QR đang mở"
        style={({ pressed }) => [
          deckLocalStyles.standbyJoinTeamBtn,
          locked && styles.btnDisabled,
          pressed && styles.subtlePressed,
        ]}
      >
        <View style={deckLocalStyles.standbyJoinIconWrap}>
          <TeamUsersIcon size={18} color={colors.liveDark} />
        </View>
        <View style={deckLocalStyles.standbyJoinTextCol}>
          <Text style={deckLocalStyles.standbyJoinTitle}>
            Tham gia bằng mã Team
          </Text>
          <Text style={deckLocalStyles.standbyJoinSub} numberOfLines={2}>
            Nhập mã đồng đội để đẩy ảnh chung QR
          </Text>
        </View>
      </Pressable>
    )}
  </View>
);
