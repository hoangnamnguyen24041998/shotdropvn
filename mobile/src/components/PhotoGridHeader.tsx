import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { CameraApertureIcon, CheckIcon } from './Icons';
import { styles } from '../styles/appStyles';
import { colors } from '../theme/tokens';

interface PhotoGridHeaderProps {
  totalCount: number;
  uploadedCount: number;
  selectedCount: number;
  maxPhotosPerSession?: number | null;
  uploading?: boolean;
  statusMessage?: string;
  disabled?: boolean;
  onSelectAllUploaded: () => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
}

export const PhotoGridHeader: React.FC<PhotoGridHeaderProps> = ({
  totalCount,
  uploadedCount,
  selectedCount,
  maxPhotosPerSession = null,
  uploading = false,
  statusMessage,
  disabled = false,
  onSelectAllUploaded,
  onSelectAll,
  onClearSelection,
}) => {
  const isEmpty = totalCount === 0;
  const isAtFreeLimit =
    maxPhotosPerSession != null && totalCount >= maxPhotosPerSession;
  const pillLabel =
    maxPhotosPerSession != null
      ? `${totalCount}/${maxPhotosPerSession} ảnh`
      : `${totalCount} ảnh`;

  return (
    <View style={styles.gridHeaderRow}>
      <View style={styles.uploadedSectionCard}>
        <View style={styles.uploadedSectionTopRow}>
          <View style={styles.gridTitleGroup}>
            <View style={styles.uploadedSectionIconBadge}>
              <CameraApertureIcon size={16} color={colors.liveDark} />
            </View>
            <Text style={styles.gridHeaderTitle}>Ảnh đã upload</Text>
          </View>

          <View
            style={[
              styles.gridCountPill,
              isEmpty && styles.gridCountPillEmpty,
              isAtFreeLimit && {
                backgroundColor: colors.warningSoft,
                borderColor: colors.warningBorder,
              },
            ]}
          >
            <Text
              style={[
                styles.gridCountPillText,
                isEmpty && styles.gridCountPillTextEmpty,
                isAtFreeLimit && { color: colors.warningDark },
              ]}
            >
              {pillLabel}
            </Text>
          </View>
        </View>

        {!isEmpty && (
          <>
            <Text
              style={[
                styles.uploadedSectionHint,
                selectedCount > 0 && styles.uploadedSectionHintSelected,
              ]}
            >
              {selectedCount > 0
                ? `Đang chọn ${selectedCount}/${totalCount}`
                : uploading && statusMessage
                  ? statusMessage
                  : `Đã lên Web ${uploadedCount}/${totalCount} • Chạm chọn, giữ xoá`}
            </Text>

            {uploading && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  paddingVertical: 4,
                }}
              >
                <ActivityIndicator size="small" color={colors.accent} />
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '600',
                    color: colors.textSecondary,
                    flex: 1,
                  }}
                  numberOfLines={1}
                >
                  {statusMessage || 'Đang đẩy ảnh lên Web ở chế độ nền...'}
                </Text>
              </View>
            )}

            <View style={styles.gridHeaderActions}>
              {uploadedCount > 0 && (
                <Pressable
                  onPress={onSelectAllUploaded}
                  disabled={disabled}
                  hitSlop={6}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.filterChip,
                    disabled && styles.btnDisabled,
                    pressed && styles.subtlePressed,
                  ]}
                >
                  <CheckIcon size={13} color={colors.liveDark} />
                  <Text style={styles.filterChipText}>
                    {`Đã đẩy (${uploadedCount})`}
                  </Text>
                </Pressable>
              )}

              {totalCount > 0 && selectedCount < totalCount && (
                <Pressable
                  onPress={onSelectAll}
                  disabled={disabled}
                  hitSlop={6}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.filterChip,
                    disabled && styles.btnDisabled,
                    pressed && styles.subtlePressed,
                  ]}
                >
                  <Text style={styles.filterChipText}>Chọn tất cả</Text>
                </Pressable>
              )}

              {selectedCount > 0 && (
                <Pressable
                  onPress={onClearSelection}
                  disabled={disabled}
                  hitSlop={8}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.clearSelectionBtn,
                    disabled && styles.btnDisabled,
                    pressed && styles.subtlePressed,
                  ]}
                >
                  <Text style={styles.clearSelectionText}>Bỏ chọn</Text>
                </Pressable>
              )}
            </View>
          </>
        )}
      </View>
    </View>
  );
};
