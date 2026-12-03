import React, { memo, useCallback } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { CameraApertureIcon, CheckIcon } from '../Icons';
import type { CameraCardPhotoItem } from '../../lib/usbOtg';
import { colors } from '../../theme/tokens';
import type { CameraOtgPickerStyles } from './cameraOtgPickerStyles';

export interface CameraCardTileProps {
  item: CameraCardPhotoItem;
  isSelected: boolean;
  thumbUri?: string;
  syncing: boolean;
  modalStyles: CameraOtgPickerStyles;
  onToggle: (handle: number) => void;
}

export const CameraCardTile = memo(function CameraCardTile({
  item,
  isSelected,
  thumbUri,
  syncing,
  modalStyles,
  onToggle,
}: CameraCardTileProps) {
  const handlePress = useCallback(() => {
    onToggle(item.handle);
  }, [item.handle, onToggle]);

  return (
    <Pressable
      onPress={handlePress}
      disabled={syncing}
      style={[modalStyles.tile, isSelected && modalStyles.tileSelected]}
    >
      {thumbUri ? (
        <Image
          source={{ uri: thumbUri }}
          style={modalStyles.tileImg}
          resizeMode="cover"
        />
      ) : (
        <View style={modalStyles.tilePlaceholder}>
          <CameraApertureIcon size={18} color={colors.textMuted} />
          <Text style={modalStyles.tileFileName} numberOfLines={1}>
            {item.filename}
          </Text>
        </View>
      )}

      {item.alreadyUploaded ? (
        <View style={modalStyles.uploadedBadge}>
          <Text style={modalStyles.uploadedBadgeText}>Đã lên QR</Text>
        </View>
      ) : null}

      <View
        style={[
          modalStyles.checkCircle,
          isSelected && modalStyles.checkCircleSelected,
        ]}
      >
        {isSelected ? (
          <CheckIcon size={11} color={colors.textInverse} />
        ) : null}
      </View>
    </Pressable>
  );
});
