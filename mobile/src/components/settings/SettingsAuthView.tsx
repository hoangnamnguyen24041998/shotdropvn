import React, { memo, useCallback } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { GoogleBrandIcon } from '../Icons';
import { colors } from '../../theme/tokens';
import type { useUserMenuController } from '../../hooks/useUserMenuController';
import type { SettingsStyles } from './settingsStyles';
import { SettingsAuthOtpForms } from './SettingsAuthOtpForms';

interface SettingsAuthViewProps {
  s: SettingsStyles;
  authLoading: boolean;
  ctrl: ReturnType<typeof useUserMenuController>;
}

export const SettingsAuthView = memo(function SettingsAuthView({
  s,
  authLoading,
  ctrl,
}: SettingsAuthViewProps) {
  const { authView, signInMethod, normalizedPhone } = ctrl;

  const oauthBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      s.oauthPrimaryBtn,
      authLoading && s.disabled,
      pressed && s.pressed,
    ],
    [authLoading, s]
  );

  const primaryBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      s.primaryBtn,
      authLoading && s.disabled,
      pressed && s.pressed,
    ],
    [authLoading, s]
  );

  const phoneSendBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      ctrl.phoneOtpSentTo ? s.outlineBtn : s.primaryBtn,
      (authLoading || ctrl.phoneCooldown > 0) && s.disabled,
      pressed && s.pressed,
    ],
    [authLoading, ctrl.phoneCooldown, ctrl.phoneOtpSentTo, s]
  );

  const googleLabel =
    authView === 'signup'
      ? 'Đăng ký nhanh với Google'
      : 'Tiếp tục với Google';

  return (
    <View style={s.sectionsContainer}>
      {(authView === 'signin' || authView === 'signup') && (
        <>
          <View style={s.segmentTrack} accessibilityRole="tablist">
            <Pressable
              onPress={ctrl.selectSignInTab}
              accessibilityRole="tab"
              accessibilityState={{ selected: authView === 'signin' }}
              style={[
                s.segmentBtn,
                authView === 'signin' && s.segmentBtnActive,
              ]}
            >
              <Text
                style={[
                  s.segmentText,
                  authView === 'signin' && s.segmentTextActive,
                ]}
              >
                Đăng nhập
              </Text>
            </Pressable>
            <Pressable
              onPress={ctrl.selectSignUpTab}
              accessibilityRole="tab"
              accessibilityState={{ selected: authView === 'signup' }}
              style={[
                s.segmentBtn,
                authView === 'signup' && s.segmentBtnActive,
              ]}
            >
              <Text
                style={[
                  s.segmentText,
                  authView === 'signup' && s.segmentTextActive,
                ]}
              >
                Đăng ký
              </Text>
            </Pressable>
          </View>

          <Pressable
            onPress={ctrl.handleGoogleAuth}
            disabled={authLoading}
            accessibilityRole="button"
            accessibilityLabel={googleLabel}
            style={oauthBtnStyle}
          >
            <GoogleBrandIcon size={18} />
            <Text style={s.oauthPrimaryText}>{googleLabel}</Text>
          </Pressable>

          <View style={s.dividerRow}>
            <View style={s.dividerLine} />
            <Text style={s.dividerText}>
              {authView === 'signup' ? 'hoặc tạo bằng Email' : 'hoặc'}
            </Text>
            <View style={s.dividerLine} />
          </View>
        </>
      )}

      {authView === 'signin' && (
        <View style={s.sectionsContainer}>
          <View style={s.segmentTrack}>
            <Pressable
              onPress={ctrl.selectAccountMethod}
              style={[
                s.segmentBtn,
                signInMethod === 'account' && s.segmentBtnActive,
              ]}
            >
              <Text
                style={[
                  s.segmentText,
                  signInMethod === 'account' && s.segmentTextActive,
                ]}
              >
                Email / Tài khoản
              </Text>
            </Pressable>
            <Pressable
              onPress={ctrl.selectPhoneMethod}
              style={[
                s.segmentBtn,
                signInMethod === 'phone' && s.segmentBtnActive,
              ]}
            >
              <Text
                style={[
                  s.segmentText,
                  signInMethod === 'phone' && s.segmentTextActive,
                ]}
              >
                Số điện thoại
              </Text>
            </Pressable>
          </View>

          {signInMethod === 'account' ? (
            <View style={s.formCard}>
              <View style={s.fieldGroup}>
                <Text style={s.fieldLabel}>Email hoặc @username</Text>
                <TextInput
                  value={ctrl.identifier}
                  onChangeText={ctrl.setIdentifier}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  textContentType="username"
                  autoComplete="username"
                  placeholder="studio@email.com hoặc @ten_ban"
                  placeholderTextColor={colors.textMuted}
                  style={s.input}
                />
              </View>

              <View style={s.fieldGroup}>
                <Text style={s.fieldLabel}>Mật khẩu</Text>
                <TextInput
                  value={ctrl.password}
                  onChangeText={ctrl.setPassword}
                  secureTextEntry
                  textContentType="password"
                  autoComplete="password"
                  placeholder="Nhập mật khẩu"
                  placeholderTextColor={colors.textMuted}
                  style={s.input}
                />
              </View>

              <View style={s.inlineLinksRow}>
                <Pressable onPress={ctrl.selectEmailOtpTab} hitSlop={6}>
                  <Text style={s.inlineLinkText}>Dùng OTP Email</Text>
                </Pressable>
                <Pressable onPress={ctrl.selectResetTab} hitSlop={6}>
                  <Text style={s.inlineLinkText}>Quên mật khẩu?</Text>
                </Pressable>
              </View>

              <Pressable
                onPress={ctrl.handleSignInSubmit}
                disabled={authLoading}
                accessibilityRole="button"
                style={primaryBtnStyle}
              >
                {authLoading ? (
                  <ActivityIndicator size="small" color={colors.textInverse} />
                ) : (
                  <Text style={s.primaryBtnText}>Đăng nhập</Text>
                )}
              </Pressable>
            </View>
          ) : (
            <View style={s.formCard}>
              <View style={s.fieldGroup}>
                <Text style={s.fieldLabel}>Số điện thoại</Text>
                <TextInput
                  value={ctrl.phoneInput}
                  onChangeText={ctrl.setPhoneInput}
                  keyboardType="phone-pad"
                  textContentType="telephoneNumber"
                  autoComplete="tel"
                  placeholder="09xx xxx xxx"
                  placeholderTextColor={colors.textMuted}
                  style={s.input}
                />
                {normalizedPhone.length >= 4 && (
                  <Text style={s.helperNote}>{normalizedPhone}</Text>
                )}
              </View>

              {ctrl.phoneOtpSentTo ? (
                <View style={s.fieldGroup}>
                  <Text style={s.fieldLabel}>Mã OTP 6 số</Text>
                  <TextInput
                    value={ctrl.phoneOtpCode}
                    onChangeText={ctrl.setPhoneOtpCode}
                    keyboardType="number-pad"
                    textContentType="oneTimeCode"
                    maxLength={6}
                    placeholder="000000"
                    placeholderTextColor={colors.textMuted}
                    style={[s.input, s.otpInput]}
                  />
                </View>
              ) : null}

              <View style={s.authBtnRow}>
                <Pressable
                  onPress={ctrl.handleSendPhoneOtp}
                  disabled={authLoading || ctrl.phoneCooldown > 0}
                  style={phoneSendBtnStyle}
                >
                  <Text
                    style={
                      ctrl.phoneOtpSentTo
                        ? s.outlineBtnText
                        : s.primaryBtnText
                    }
                  >
                    {ctrl.phoneCooldown > 0
                      ? `${ctrl.phoneCooldown}s`
                      : ctrl.phoneOtpSentTo
                        ? 'Gửi lại'
                        : 'Gửi mã OTP'}
                  </Text>
                </Pressable>

                {ctrl.phoneOtpSentTo ? (
                  <Pressable
                    onPress={ctrl.handleVerifyPhoneOtp}
                    disabled={authLoading}
                    style={primaryBtnStyle}
                  >
                    <Text style={s.primaryBtnText}>Xác thực</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          )}
        </View>
      )}

      {authView === 'signup' && (
        <View style={s.formCard}>
          <View style={s.fieldGroup}>
            <Text style={s.fieldLabel}>Tên hiển thị / Studio</Text>
            <TextInput
              value={ctrl.signUpName}
              onChangeText={ctrl.setSignUpName}
              placeholder="VD: Minh Anh Studio"
              placeholderTextColor={colors.textMuted}
              style={s.input}
            />
          </View>

          <View style={s.fieldGroup}>
            <Text style={s.fieldLabel}>@username (tuỳ chọn)</Text>
            <TextInput
              value={ctrl.signUpUsername}
              onChangeText={ctrl.setSignUpUsername}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="@minhanh"
              placeholderTextColor={colors.textMuted}
              style={s.input}
            />
          </View>

          <View style={s.fieldGroup}>
            <Text style={s.fieldLabel}>Email *</Text>
            <TextInput
              value={ctrl.signUpEmail}
              onChangeText={ctrl.setSignUpEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              autoComplete="email"
              placeholder="studio@email.com"
              placeholderTextColor={colors.textMuted}
              style={s.input}
            />
          </View>

          <View style={s.fieldGroup}>
            <Text style={s.fieldLabel}>Mật khẩu (tối thiểu 6 ký tự) *</Text>
            <TextInput
              value={ctrl.signUpPassword}
              onChangeText={ctrl.setSignUpPassword}
              secureTextEntry
              textContentType="newPassword"
              autoComplete="new-password"
              placeholder="••••••"
              placeholderTextColor={colors.textMuted}
              style={s.input}
            />
          </View>

          <Pressable
            onPress={ctrl.handleSignUpSubmit}
            disabled={authLoading}
            accessibilityRole="button"
            style={primaryBtnStyle}
          >
            {authLoading ? (
              <ActivityIndicator size="small" color={colors.textInverse} />
            ) : (
              <Text style={s.primaryBtnText}>Tạo tài khoản</Text>
            )}
          </Pressable>
        </View>
      )}

      <SettingsAuthOtpForms
        s={s}
        authView={authView}
        authLoading={authLoading}
        otpEmailInput={ctrl.otpEmailInput}
        emailOtpSent={ctrl.emailOtpSent}
        emailOtpCode={ctrl.emailOtpCode}
        identifier={ctrl.identifier}
        onChangeOtpEmailInput={ctrl.setOtpEmailInput}
        onChangeEmailOtpCode={ctrl.setEmailOtpCode}
        onChangeIdentifier={ctrl.setIdentifier}
        onSendEmailOtp={ctrl.handleSendEmailOtp}
        onVerifyEmailOtp={ctrl.handleVerifyEmailOtp}
        onResetPasswordSubmit={ctrl.handleResetPasswordSubmit}
      />
    </View>
  );
});
