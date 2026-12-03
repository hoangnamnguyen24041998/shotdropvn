import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  Switch,
  Text,
  View,
} from 'react-native';
import { colors } from '../../theme/tokens';
import type { EventFramePreset } from '../../types';
import { OptionChip } from './OptionChip';
import type { SessionBrandingStyles } from './sessionBrandingStyles';

const FRAME_PRESETS: Array<{ id: EventFramePreset; label: string }> = [
  { id: 'wedding-editorial', label: 'Cưới Kem Gold' },
  { id: 'polaroid-classic', label: 'Polaroid' },
  { id: 'party-neon', label: 'Tiệc Đêm' },
];

interface FrameLedTabViewProps {
  modalStyles: SessionBrandingStyles;
  qrCodeHash?: string;
  eventFrameEnabled: boolean;
  eventFramePreset: EventFramePreset;
  liveWallEnabled: boolean;
  liveWallShowWishes: boolean;
  liveWallShowQr: boolean;
  saving: boolean;
  onChangeEventFrameEnabled: (value: boolean) => void;
  onSelectEventFramePreset: (preset: EventFramePreset) => void;
  onChangeLiveWallEnabled: (value: boolean) => void;
  onChangeLiveWallShowWishes: (value: boolean) => void;
  onChangeLiveWallShowQr: (value: boolean) => void;
  onPressSave: () => void;
}

export const FrameLedTabView: React.FC<FrameLedTabViewProps> = ({
  modalStyles,
  qrCodeHash,
  eventFrameEnabled,
  eventFramePreset,
  liveWallEnabled,
  liveWallShowWishes,
  liveWallShowQr,
  saving,
  onChangeEventFrameEnabled,
  onSelectEventFramePreset,
  onChangeLiveWallEnabled,
  onChangeLiveWallShowWishes,
  onChangeLiveWallShowQr,
  onPressSave,
}) => (
  <>
    <View style={modalStyles.cardBox}>
      <View style={modalStyles.switchRow}>
        <View style={modalStyles.switchTextCol}>
          <Text style={modalStyles.cardTitle}>Khung ảnh Sự kiện</Text>
          <Text style={modalStyles.cardSub}>
            Tự lồng khung sự kiện khi khách tải ảnh về máy
          </Text>
        </View>
        <Switch
          value={eventFrameEnabled}
          onValueChange={onChangeEventFrameEnabled}
          trackColor={{ false: colors.borderStrong, true: colors.live }}
          thumbColor="#FFFFFF"
        />
      </View>

      {eventFrameEnabled && (
        <View style={modalStyles.posGrid}>
          {FRAME_PRESETS.map((preset) => (
            <OptionChip
              key={preset.id}
              id={preset.id}
              label={preset.label}
              active={eventFramePreset === preset.id}
              chipStyles={modalStyles}
              onSelect={onSelectEventFramePreset}
            />
          ))}
        </View>
      )}
    </View>

    <View style={modalStyles.cardBox}>
      <View style={modalStyles.switchRow}>
        <View style={modalStyles.switchTextCol}>
          <Text style={modalStyles.cardTitle}>
            Màn hình LED / TV Live Wall
          </Text>
          <Text style={modalStyles.cardSub}>
            Bật chế độ trình chiếu /s/{qrCodeHash}/live
          </Text>
        </View>
        <Switch
          value={liveWallEnabled}
          onValueChange={onChangeLiveWallEnabled}
          trackColor={{ false: colors.borderStrong, true: colors.live }}
          thumbColor="#FFFFFF"
        />
      </View>

      {liveWallEnabled && (
        <>
          <View style={modalStyles.switchRow}>
            <View style={modalStyles.switchTextCol}>
              <Text style={modalStyles.fieldLabel}>
                Hiện lời chúc khách trên LED
              </Text>
            </View>
            <Switch
              value={liveWallShowWishes}
              onValueChange={onChangeLiveWallShowWishes}
              trackColor={{
                false: colors.borderStrong,
                true: colors.live,
              }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={modalStyles.switchRow}>
            <View style={modalStyles.switchTextCol}>
              <Text style={modalStyles.fieldLabel}>
                Hiện mã QR góc màn hình LED
              </Text>
            </View>
            <Switch
              value={liveWallShowQr}
              onValueChange={onChangeLiveWallShowQr}
              trackColor={{
                false: colors.borderStrong,
                true: colors.live,
              }}
              thumbColor="#FFFFFF"
            />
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
          Lưu cài đặt Khung &amp; LED
        </Text>
      )}
    </Pressable>
  </>
);
