import React, { memo, useCallback, useMemo } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { AppDragSheet } from './AppDragSheet';
import {
  CheckIcon,
  CloseIcon,
  SparklesIcon,
  TrashIcon,
} from './Icons';
import { styles } from '../styles/appStyles';
import { colors } from '../theme/tokens';
import type { ActiveSession, LocalPhotoItem } from '../types';

const SELECTION_SNAP_POINTS = [0.64, 0.84];
const SHEET_CONTENT_STYLE = { paddingHorizontal: 16, paddingBottom: 24 } as const;
const modalPhotoKeyExtractor = (item: LocalPhotoItem) => `modal-${item.id}`;

interface SelectedThumbItemProps {
  item: LocalPhotoItem;
  locked: boolean;
  onToggleSelectPhoto: (id: string) => void;
}

const SelectedThumbItem = memo(function SelectedThumbItem({
  item,
  locked,
  onToggleSelectPhoto,
}: SelectedThumbItemProps) {
  const handlePress = useCallback(() => {
    onToggleSelectPhoto(item.id);
  }, [item.id, onToggleSelectPhoto]);

  return (
    <Pressable
      onPress={handlePress}
      disabled={locked}
      style={[styles.centerStripThumbWrap, styles.centerStripThumbSelected]}
    >
      <Image source={{ uri: item.uri }} style={styles.centerStripThumbImg} />
      <View
        style={[
          styles.centerStripCheckBadge,
          styles.centerStripCheckBadgeActive,
        ]}
      >
        <CheckIcon size={10} color={colors.textInverse} />
      </View>
    </Pressable>
  );
});

interface SelectionMenuModalProps {
  visible: boolean;
  isPro?: boolean;
  selectedPhotoIds: string[];
  uploadedPhotoIds: string[];
  recentPhotos: LocalPhotoItem[];
  activeSession: ActiveSession | null;
  uploading: boolean;
  busy?: boolean;
  onClose: () => void;
  onToggleSelectPhoto: (id: string) => void;
  onSelectAll: () => void;
  onSelectAllUploaded: () => void;
  onClearSelection: () => void;
  onUploadSelected: (forceNewSession: boolean) => void;
  onDeleteSelected: () => void;
}

export const SelectionMenuModal: React.FC<SelectionMenuModalProps> = ({
  visible,
  isPro = false,
  selectedPhotoIds,
  recentPhotos,
  uploading,
  busy = false,
  onClose,
  onToggleSelectPhoto,
  onSelectAll,
  onClearSelection,
  onUploadSelected,
  onDeleteSelected,
}) => {
  const locked = Boolean(busy || uploading);
  const selectedPhotos = useMemo(() => {
    const selectedSet = new Set(selectedPhotoIds);
    return recentPhotos.filter((item) => selectedSet.has(item.id));
  }, [recentPhotos, selectedPhotoIds]);

  const renderSelectedThumb = useCallback(
    ({ item }: { item: LocalPhotoItem }) => (
      <SelectedThumbItem
        item={item}
        locked={locked}
        onToggleSelectPhoto={onToggleSelectPhoto}
      />
    ),
    [locked, onToggleSelectPhoto]
  );

  const handleUploadSplit = useCallback(() => {
    onUploadSelected(true);
  }, [onUploadSelected]);

  return (
    <AppDragSheet
      visible={visible}
      onClose={onClose}
      preventDismiss={locked}
      snapPoints={SELECTION_SNAP_POINTS}
      initialSnapIndex={1}
      contentContainerStyle={SHEET_CONTENT_STYLE}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.centerSelectionCardInner}
      >
            {/* Modal Header */}
            <View style={styles.centerModalHeader}>
              <View style={styles.selectionSummaryRow}>
                <View style={styles.centerModalCountCircle}>
                  <Text style={styles.centerModalCountText}>
                    {selectedPhotoIds.length}
                  </Text>
                </View>

                <View style={styles.selectionTitleCol}>
                  <Text style={styles.centerModalTitle}>
                    Đã chọn {selectedPhotos.length} ảnh
                  </Text>
                  <Text style={styles.centerModalSubtitle} numberOfLines={1}>
                    {isPro
                      ? 'Tách sang mã QR mới hoặc xoá khỏi phiên'
                      : 'Quản lý và xoá ảnh đã chọn khỏi phiên'}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={onClose}
                disabled={locked}
                hitSlop={8}
                accessibilityLabel="Đóng hộp thoại"
                style={({ pressed }) => [
                  styles.quickClearCircleBtn,
                  locked && styles.btnDisabled,
                  pressed && styles.subtlePressed,
                ]}
              >
                <CloseIcon size={14} color={colors.textSecondary} />
              </Pressable>
            </View>

            {/* Horizontal Scrollable Selected Photo Strip */}
            <View style={styles.centerStripSection}>
              <View style={styles.centerStripHeaderRow}>
                <Text style={styles.centerStripLabel}>
                  Danh sách ảnh đã chọn ({selectedPhotos.length}) • Chạm để bỏ chọn:
                </Text>
              </View>

              <FlatList
                data={selectedPhotos}
                keyExtractor={modalPhotoKeyExtractor}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.centerStripList}
                renderItem={renderSelectedThumb}
              />
            </View>

            {/* Quick Filter Chips */}
            <View style={styles.expandedQuickSelectRow}>
              {selectedPhotos.length < recentPhotos.length && (
                <>
                  <Pressable
                    onPress={onSelectAll}
                    disabled={locked}
                    style={({ pressed }) => [
                      styles.expandedChipBtn,
                      locked && styles.btnDisabled,
                      pressed && styles.subtlePressed,
                    ]}
                  >
                    <CheckIcon size={12} color={colors.textPrimary} />
                    <Text style={styles.expandedChipBtnText}>
                      Chọn tất cả ({recentPhotos.length})
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={onClose}
                    disabled={locked}
                    style={({ pressed }) => [
                      styles.expandedChipBtn,
                      locked && styles.btnDisabled,
                      pressed && styles.subtlePressed,
                    ]}
                  >
                    <Text style={styles.expandedChipBtnText}>
                      Chọn thêm ảnh
                    </Text>
                  </Pressable>
                </>
              )}

              <Pressable
                onPress={onClearSelection}
                disabled={locked}
                style={[
                  styles.expandedChipBtn,
                  styles.expandedChipClear,
                  locked && styles.btnDisabled,
                ]}
              >
                <CloseIcon size={12} color={colors.error} />
                <Text style={styles.expandedChipClearText}>Bỏ chọn hết</Text>
              </Pressable>
            </View>

            {/* Primary Actions Stack */}
            <View style={styles.centerModalActionsStack}>
              {isPro && (
                <Pressable
                  onPress={handleUploadSplit}
                  disabled={locked}
                  style={({ pressed }) => [
                    styles.expandedMenuOptionBtn,
                    locked && styles.btnDisabled,
                    pressed && styles.subtlePressed,
                  ]}
                >
                  <View style={styles.expandedOptionIconBox}>
                    <SparklesIcon size={18} color={colors.liveDark} />
                  </View>
                  <View style={styles.expandedOptionTextCol}>
                    <Text style={styles.expandedOptionTitle}>
                      Tạo mã QR mới & Upload riêng {selectedPhotoIds.length} ảnh
                    </Text>
                    <Text style={styles.expandedOptionDesc}>
                      Tách sang một album QR độc lập hoàn toàn (Pro)
                    </Text>
                  </View>
                </Pressable>
              )}

              <Pressable
                onPress={onDeleteSelected}
                disabled={locked}
                style={({ pressed }) => [
                  styles.centerDeleteBtn,
                  locked && styles.btnDisabled,
                  pressed && styles.primaryPressed,
                ]}
              >
                <TrashIcon size={16} color={colors.error} />
                <Text style={styles.menuDeleteBtnText}>
                  Xoá {selectedPhotoIds.length} ảnh đã chọn khỏi danh sách
                </Text>
              </Pressable>
            </View>
      </ScrollView>
    </AppDragSheet>
  );
};
