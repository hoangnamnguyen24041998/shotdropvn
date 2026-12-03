import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colors } from '../../theme/tokens';
import type { WatermarkPosition } from '../../types';
import { OptionChip } from './OptionChip';
import type { SessionBrandingStyles } from './sessionBrandingStyles';

const WATERMARK_POSITIONS: Array<{ id: WatermarkPosition; label: string }> = [
  { id: 'bottom-right', label: 'Phải dưới' },
  { id: 'bottom-left', label: 'Trái dưới' },
  { id: 'bottom-center', label: 'Giữa dưới' },
  { id: 'tiled', label: 'Lặp chéo' },
];

interface BrandingTabViewProps {
  modalStyles: SessionBrandingStyles;
  brandName: string;
  brandContact: string;
  watermarkEnabled: boolean;
  watermarkText: string;
  watermarkPosition: WatermarkPosition;
  saving: boolean;
  onChangeBrandName: (value: string) => void;
  onChangeBrandContact: (value: string) => void;
  onChangeWatermarkEnabled: (value: boolean) => void;
  onChangeWatermarkText: (value: string) => void;
  onSelectWatermarkPosition: (pos: WatermarkPosition) => void;
  onPressSave: () => void;
}

export const BrandingTabView: React.FC<BrandingTabViewProps> = ({
  modalStyles,
  brandName,
  brandContact,
  watermarkEnabled,
  watermarkText,
  watermarkPosition,
  saving,
  onChangeBrandName,
  onChangeBrandContact,
  onChangeWatermarkEnabled,
  onChangeWatermarkText,
  onSelectWatermarkPosition,
  onPressSave,
}) => (
  <>
    <View style={modalStyles.fieldGroup}>
      <Text style={modalStyles.fieldLabel}>Tên Studio / Nhiếp ảnh gia</Text>
      <TextInput
        value={brandName}
        onChangeText={onChangeBrandName}
        placeholder="Vd: Nam Studio Photography"
        placeholderTextColor={colors.textMuted}
        maxLength={120}
        style={modalStyles.input}
      />
    </View>

    <View style={modalStyles.fieldGroup}>
      <Text style={modalStyles.fieldLabel}>
        Liên hệ đặt lịch (SĐT / Zalo / Link)
      </Text>
      <TextInput
        value={brandContact}
        onChangeText={onChangeBrandContact}
        placeholder="Vd: 0912345678 hoặc zalo.me/..."
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        maxLength={200}
        style={modalStyles.input}
      />
    </View>

    <View style={modalStyles.cardBox}>
      <View style={modalStyles.switchRow}>
        <View style={modalStyles.switchTextCol}>
          <Text style={modalStyles.cardTitle}>Đóng dấu Watermark</Text>
          <Text style={modalStyles.cardSub}>
            Tự chèn chữ ký studio khi khách xem &amp; tải ảnh
          </Text>
        </View>
        <Switch
          value={watermarkEnabled}
          onValueChange={onChangeWatermarkEnabled}
          trackColor={{ false: colors.borderStrong, true: colors.live }}
          thumbColor="#FFFFFF"
        />
      </View>

      {watermarkEnabled && (
        <>
          <View style={modalStyles.fieldGroup}>
            <Text style={modalStyles.fieldLabel}>Nội dung Watermark</Text>
            <TextInput
              value={watermarkText}
              onChangeText={onChangeWatermarkText}
              placeholder="Vd: © Nam Studio • 0912.345.678"
              placeholderTextColor={colors.textMuted}
              maxLength={80}
              style={modalStyles.inputSurface}
            />
          </View>

          <View style={modalStyles.fieldGroup}>
            <Text style={modalStyles.fieldLabel}>Vị trí hiển thị</Text>
            <View style={modalStyles.posGrid}>
              {WATERMARK_POSITIONS.map((pos) => (
                <OptionChip
                  key={pos.id}
                  id={pos.id}
                  label={pos.label}
                  active={watermarkPosition === pos.id}
                  chipStyles={modalStyles}
                  onSelect={onSelectWatermarkPosition}
                />
              ))}
            </View>
          </View>
        </>
      )}
    </View>

    <Pressable
      onPress={onPressSave}
      disabled={saving}
      accessibilityRole="button"
      style={({ pressed }) => [
        modalStyles.primaryBtn,
        saving && modalStyles.disabled,
        pressed && modalStyles.pressed,
      ]}
    >
      {saving ? (
        <ActivityIndicator size="small" color={colors.textInverse} />
      ) : (
        <Text style={modalStyles.primaryBtnText}>
          Lưu thương hiệu &amp; Watermark
        </Text>
      )}
    </Pressable>
  </>
);
