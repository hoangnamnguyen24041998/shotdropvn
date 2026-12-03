import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CameraApertureIcon, CheckIcon, CloseIcon, TrashIcon } from './Icons';
import { styles } from '../styles/appStyles';
import { colors } from '../theme/tokens';
import type { LocalPhotoItem } from '../types';

const localStyles = StyleSheet.create({
  flexOne: { flex: 1 },
});

interface PhotoTileProps {
  item: LocalPhotoItem;
  tileWidth?: number;
  themeVersion?: number;
  isSelected: boolean;
  isUploaded: boolean;
  isLongPressed: boolean;
  uploading: boolean;
  isDeletingPhotos: boolean;
  busy?: boolean;
  onPress: (id: string) => void;
  onLongPress: (id: string) => void;
  onCloseOverlay: () => void;
  onDeleteSingle: (id: string) => void;
}

export const PhotoTile: React.FC<PhotoTileProps> = memo(function PhotoTile({
  item,
  tileWidth,
  themeVersion: _themeVersion = 0,
  isSelected,
  isUploaded,
  isLongPressed,
  uploading,
  isDeletingPhotos,
  busy = false,
  onPress,
  onLongPress,
  onCloseOverlay,
  onDeleteSingle,
}) {
  const locked = Boolean(busy || uploading || isDeletingPhotos);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
  }, [item.uri]);

  const handlePress = useCallback(() => {
    onPress(item.id);
  }, [item.id, onPress]);

  const handleLongPress = useCallback(() => {
    onLongPress(item.id);
  }, [item.id, onLongPress]);

  const handleDelete = useCallback(() => {
    onDeleteSingle(item.id);
  }, [item.id, onDeleteSingle]);

  const handleImageError = useCallback(() => {
    setImageError(true);
  }, []);

  const containerStyle = useMemo(
    () => [
      styles.photoTile,
      tileWidth ? { width: tileWidth } : localStyles.flexOne,
      isSelected && styles.photoTileSelected,
    ],
    [isSelected, tileWidth]
  );

  const uploadingBadgeStyle = useMemo(
    () => [styles.uploadedBadge, { backgroundColor: colors.scrimStrong }],
    [_themeVersion]
  );

  const deleteBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      styles.iconCircleBtn,
      styles.iconCircleDelete,
      locked && styles.btnDisabled,
      pressed && styles.primaryPressed,
    ],
    [locked]
  );

  return (
    <Pressable
      onPress={handlePress}
      onLongPress={handleLongPress}
      disabled={locked}
      delayLongPress={240}
      accessibilityRole="imagebutton"
      accessibilityState={{ selected: isSelected }}
      style={containerStyle}
    >
      <View style={styles.photoImageWrap}>
        {!imageError && item.uri ? (
          <Image
            source={{ uri: item.uri }}
            resizeMode="cover"
            onError={handleImageError}
            style={styles.photoImage}
          />
        ) : (
          <View style={styles.photoImageFallback}>
            <CameraApertureIcon size={22} color={colors.textMuted} />
          </View>
        )}

        {isUploaded && !isLongPressed && (
          <View style={styles.uploadedBadge}>
            <CheckIcon size={10} color={colors.textInverse} />
            <Text style={styles.uploadedBadgeText}>Đã lên Web</Text>
          </View>
        )}

        {!isUploaded && uploading && !isLongPressed && (
          <View style={uploadingBadgeStyle}>
            <ActivityIndicator size="small" color={colors.textInverse} />
            <Text style={styles.uploadedBadgeText}>Đang đẩy...</Text>
          </View>
        )}

        {!isLongPressed && (
          <View
            style={[
              styles.checkCircle,
              isSelected && styles.checkCircleSelected,
            ]}
          >
            {isSelected && <CheckIcon size={13} color={colors.textInverse} />}
          </View>
        )}

        {/* Long-Press Quick Action Overlay */}
        {isLongPressed && (
          <View style={styles.longPressOverlay}>
            <Pressable
              onPress={onCloseOverlay}
              style={styles.overlayCloseBtn}
              hitSlop={10}
              accessibilityLabel="Đóng menu thao tác nhanh"
            >
              <CloseIcon size={12} color={colors.textInverse} />
            </Pressable>

            <View style={styles.longPressButtonsRow}>
              <Pressable
                onPress={handleDelete}
                disabled={locked}
                accessibilityLabel="Xoá ảnh này"
                style={deleteBtnStyle}
              >
                <TrashIcon size={17} color={colors.textInverse} />
                <Text style={styles.iconCircleLabel}>Xoá</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>

      <View style={styles.photoCaptionStrip}>
        <Text style={styles.photoCaptionText} numberOfLines={1}>
          {item.filename || 'IMG.JPG'}
        </Text>
      </View>
    </Pressable>
  );
});
