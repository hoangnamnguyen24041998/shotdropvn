import React, { memo, useCallback } from 'react';
import { Image, Pressable, Text, TextInput, View } from 'react-native';
import { colors } from '../../theme/tokens';
import type { AuthUserSummary } from '../../types';
import type { SettingsStyles } from './settingsStyles';

interface SettingsProfileViewProps {
  s: SettingsStyles;
  user: AuthUserSummary | null;
  authLoading: boolean;
  editAvatarUri: string | null;
  editName: string;
  editUsername: string;
  editStudio: string;
  editPhoneOrZalo: string;
  onChangeName: (value: string) => void;
  onChangeUsername: (value: string) => void;
  onChangeStudio: (value: string) => void;
  onChangePhoneOrZalo: (value: string) => void;
  onPickAvatar: () => void;
  onSaveProfile: () => void;
}

export const SettingsProfileView = memo(function SettingsProfileView({
  s,
  user,
  authLoading,
  editAvatarUri,
  editName,
  editUsername,
  editStudio,
  editPhoneOrZalo,
  onChangeName,
  onChangeUsername,
  onChangeStudio,
  onChangePhoneOrZalo,
  onPickAvatar,
  onSaveProfile,
}: SettingsProfileViewProps) {
  const hasAvatar = Boolean(editAvatarUri || user?.avatarUrl);

  const avatarCircleStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      s.avatarEditCircle,
      hasAvatar && s.avatarEditCircleTransparent,
      pressed && s.pressed,
    ],
    [hasAvatar, s]
  );

  const pickBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      s.avatarPickBtn,
      authLoading && s.disabled,
      pressed && s.pressed,
    ],
    [authLoading, s]
  );

  const saveBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      s.primaryBtn,
      authLoading && s.disabled,
      pressed && s.pressed,
    ],
    [authLoading, s]
  );

  return (
    <View style={s.formCard}>
      <View style={s.avatarEditRow}>
        <Pressable
          onPress={onPickAvatar}
          accessibilityRole="button"
          accessibilityLabel="Chọn ảnh đại diện mới"
          style={avatarCircleStyle}
        >
          {editAvatarUri || user?.avatarUrl ? (
            <Image
              source={{ uri: (editAvatarUri || user?.avatarUrl) as string }}
              style={s.avatarEditImage}
            />
          ) : (
            <Text style={s.avatarEditInitial}>
              {(user?.displayName || 'N').charAt(0).toUpperCase()}
            </Text>
          )}
        </Pressable>
        <View style={s.avatarEditCol}>
          <Text style={s.rowTitle}>Ảnh đại diện</Text>
          <Pressable
            onPress={onPickAvatar}
            disabled={authLoading}
            accessibilityRole="button"
            style={pickBtnStyle}
          >
            <Text style={s.avatarPickBtnText}>
              {editAvatarUri ? 'Chọn ảnh khác' : 'Đổi ảnh đại diện'}
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={s.fieldGroup}>
        <Text style={s.fieldLabel}>Tên hiển thị</Text>
        <TextInput
          value={editName}
          onChangeText={onChangeName}
          placeholder="Tên của bạn"
          placeholderTextColor={colors.textMuted}
          style={s.input}
        />
      </View>
      <View style={s.fieldGroup}>
        <Text style={s.fieldLabel}>@username</Text>
        <TextInput
          value={editUsername}
          onChangeText={onChangeUsername}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="@ten_studio"
          placeholderTextColor={colors.textMuted}
          style={s.input}
        />
      </View>
      <View style={s.fieldGroup}>
        <Text style={s.fieldLabel}>Tên Studio</Text>
        <TextInput
          value={editStudio}
          onChangeText={onChangeStudio}
          placeholder="Tên Studio"
          placeholderTextColor={colors.textMuted}
          style={s.input}
        />
      </View>
      <View style={s.fieldGroup}>
        <Text style={s.fieldLabel}>SĐT / Zalo</Text>
        <TextInput
          value={editPhoneOrZalo}
          onChangeText={onChangePhoneOrZalo}
          keyboardType="phone-pad"
          placeholder="09xx xxx xxx"
          placeholderTextColor={colors.textMuted}
          style={s.input}
        />
      </View>
      <Pressable
        onPress={onSaveProfile}
        disabled={authLoading}
        style={saveBtnStyle}
      >
        <Text style={s.primaryBtnText}>
          {authLoading ? 'Đang lưu...' : 'Lưu hồ sơ'}
        </Text>
      </Pressable>
    </View>
  );
});
