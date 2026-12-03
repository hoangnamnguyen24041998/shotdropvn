import React, { memo, useCallback } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { colors } from '../../theme/tokens';
import type { AuthView } from '../../hooks/useUserMenuController';
import type { SettingsStyles } from './settingsStyles';

interface SettingsAuthOtpFormsProps {
  s: SettingsStyles;
  authView: AuthView;
  authLoading: boolean;
  otpEmailInput: string;
  emailOtpSent: boolean;
  emailOtpCode: string;
  identifier: string;
  onChangeOtpEmailInput: (value: string) => void;
  onChangeEmailOtpCode: (value: string) => void;
  onChangeIdentifier: (value: string) => void;
  onSendEmailOtp: () => void;
  onVerifyEmailOtp: () => void;
  onResetPasswordSubmit: () => void;
}

export const SettingsAuthOtpForms = memo(function SettingsAuthOtpForms({
  s,
  authView,
  authLoading,
  otpEmailInput,
  emailOtpSent,
  emailOtpCode,
  identifier,
  onChangeOtpEmailInput,
  onChangeEmailOtpCode,
  onChangeIdentifier,
  onSendEmailOtp,
  onVerifyEmailOtp,
  onResetPasswordSubmit,
}: SettingsAuthOtpFormsProps) {
  const primaryBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      s.primaryBtn,
      authLoading && s.disabled,
      pressed && s.pressed,
    ],
    [authLoading, s]
  );

  const sendOtpBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      emailOtpSent ? s.outlineBtn : s.primaryBtn,
      authLoading && s.disabled,
      pressed && s.pressed,
    ],
    [authLoading, emailOtpSent, s]
  );

  if (authView === 'email_otp') {
    return (
      <View style={s.formCard}>
        <View style={s.fieldGroup}>
          <Text style={s.fieldLabel}>Email nhận mã OTP</Text>
          <TextInput
            value={otpEmailInput}
            onChangeText={onChangeOtpEmailInput}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
            placeholder="studio@email.com"
            placeholderTextColor={colors.textMuted}
            style={s.input}
          />
        </View>
        {emailOtpSent && (
          <View style={s.fieldGroup}>
            <Text style={s.fieldLabel}>Mã OTP 6 số</Text>
            <TextInput
              value={emailOtpCode}
              onChangeText={onChangeEmailOtpCode}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              maxLength={6}
              placeholder="000000"
              placeholderTextColor={colors.textMuted}
              style={[s.input, s.otpInput]}
            />
          </View>
        )}
        <View style={s.authBtnRow}>
          <Pressable
            onPress={onSendEmailOtp}
            disabled={authLoading}
            style={sendOtpBtnStyle}
          >
            <Text style={emailOtpSent ? s.outlineBtnText : s.primaryBtnText}>
              {emailOtpSent ? 'Gửi lại' : 'Gửi OTP Email'}
            </Text>
          </Pressable>
          {emailOtpSent && (
            <Pressable
              onPress={onVerifyEmailOtp}
              disabled={authLoading}
              style={primaryBtnStyle}
            >
              <Text style={s.primaryBtnText}>Xác nhận</Text>
            </Pressable>
          )}
        </View>
      </View>
    );
  }

  if (authView === 'reset') {
    return (
      <View style={s.formCard}>
        <View style={s.fieldGroup}>
          <Text style={s.fieldLabel}>Email hoặc @username</Text>
          <TextInput
            value={identifier}
            onChangeText={onChangeIdentifier}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder="Nhập email hoặc @username"
            placeholderTextColor={colors.textMuted}
            style={s.input}
          />
        </View>
        <Pressable
          onPress={onResetPasswordSubmit}
          disabled={authLoading}
          style={primaryBtnStyle}
        >
          <Text style={s.primaryBtnText}>Gửi email đặt lại mật khẩu</Text>
        </Pressable>
      </View>
    );
  }

  return null;
});
