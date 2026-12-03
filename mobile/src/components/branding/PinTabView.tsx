import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LockClosedIcon } from '../Icons';
import { colors } from '../../theme/tokens';
import type { SessionBrandingStyles } from './sessionBrandingStyles';

interface PinTabViewProps {
  modalStyles: SessionBrandingStyles;
  pinRequired: boolean;
  pinInput: string;
  saving: boolean;
  onChangePinInput: (txt: string) => void;
  onPressSavePin: () => void;
  onPressClearPin: () => void;
}

export const PinTabView: React.FC<PinTabViewProps> = ({
  modalStyles,
  pinRequired,
  pinInput,
  saving,
  onChangePinInput,
  onPressSavePin,
  onPressClearPin,
}) => (
  <>
    <View
      style={[
        modalStyles.statusCard,
        pinRequired && modalStyles.statusCardActive,
      ]}
    >
      <View style={modalStyles.switchTextCol}>
        <Text style={modalStyles.cardTitle}>
          {pinRequired
            ? 'Album đang khoá bằng mã PIN'
            : 'Album đang mở công khai'}
        </Text>
        <Text style={modalStyles.cardSub}>
          {pinRequired
            ? 'Khách quét QR cần nhập đúng PIN để xem và tải ảnh.'
            : 'Bất kỳ ai quét QR đều có thể xem ảnh ngay.'}
        </Text>
      </View>
      <LockClosedIcon
        size={20}
        color={pinRequired ? colors.liveDark : colors.textSecondary}
      />
    </View>

    <View style={modalStyles.fieldGroup}>
      <Text style={modalStyles.fieldLabel}>
        {pinRequired
          ? 'Đổi mã PIN mới (4–6 chữ số)'
          : 'Tạo mã PIN bảo vệ (4–6 chữ số)'}
      </Text>
      <TextInput
        value={pinInput}
        onChangeText={onChangePinInput}
        placeholder="Vd: 2026"
        placeholderTextColor={colors.textMuted}
        keyboardType="number-pad"
        maxLength={6}
        style={modalStyles.pinInput}
      />
    </View>

    <Pressable
      onPress={onPressSavePin}
      disabled={saving || pinInput.length < 4}
      accessibilityRole="button"
      style={({ pressed }) => [
        modalStyles.primaryBtn,
        (saving || pinInput.length < 4) && modalStyles.disabled,
        pressed && modalStyles.pressed,
      ]}
    >
      {saving ? (
        <ActivityIndicator size="small" color={colors.textInverse} />
      ) : (
        <Text style={modalStyles.primaryBtnText}>
          {pinRequired ? 'Cập nhật mã PIN' : 'Bật khoá mã PIN'}
        </Text>
      )}
    </Pressable>

    {pinRequired && (
      <Pressable
        onPress={onPressClearPin}
        disabled={saving}
        accessibilityRole="button"
        style={({ pressed }) => [
          modalStyles.dangerBtn,
          saving && modalStyles.disabled,
          pressed && modalStyles.pressed,
        ]}
      >
        <Text style={modalStyles.dangerBtnText}>
          Gỡ mã PIN (Mở công khai)
        </Text>
      </Pressable>
    )}
  </>
);
