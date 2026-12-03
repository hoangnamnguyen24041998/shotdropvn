import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  CheckIcon,
  CloseIcon,
  KeyCodeIcon,
  TeamUsersIcon,
} from './Icons';
import { colors, radii, spacing } from '../theme/tokens';
import {
  isValidJoinCodeCandidate,
  parseJoinCodeInput,
} from '../lib/teamCodeHelpers';
import type { ActiveSession } from '../types';

interface JoinSessionModalProps {
  visible: boolean;
  joining?: boolean;
  currentSession?: ActiveSession | null;
  androidBottomInset?: number;
  themeVersion?: number;
  onJoinCode: (rawCode: string) => Promise<void>;
  onClose: () => void;
}

export const JoinSessionModal: React.FC<JoinSessionModalProps> = ({
  visible,
  joining = false,
  currentSession = null,
  androidBottomInset = 0,
  themeVersion = 0,
  onJoinCode,
  onClose,
}) => {
  const modalStyles = useMemo(() => createJoinModalStyles(), [themeVersion]);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [rawCode, setRawCode] = useState<string>('');
  const [focused, setFocused] = useState<boolean>(false);
  const [touched, setTouched] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setRawCode('');
      setTouched(false);
      setErrorMessage(null);
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 180);
      return () => clearTimeout(timer);
    }
  }, [visible]);

  const parsed = useMemo(() => parseJoinCodeInput(rawCode), [rawCode]);
  const isCandidateValid = useMemo(
    () => isValidJoinCodeCandidate(rawCode),
    [rawCode]
  );

  const handleChangeCode = (next: string) => {
    setRawCode(next);
    if (errorMessage) {
      setErrorMessage(null);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    if (rawCode.trim().length > 0) {
      setTouched(true);
      if (!isValidJoinCodeCandidate(rawCode)) {
        setErrorMessage(
          'Mã tham gia cần ít nhất 4 ký tự (VD: K7M9P2, #8f3k2a hoặc dán link QR).'
        );
      }
    }
  };

  const handleSubmit = useCallback(async () => {
    if (joining) return;
    setTouched(true);
    if (!isValidJoinCodeCandidate(rawCode)) {
      setErrorMessage(
        'Vui lòng nhập mã phòng Team 6 ký tự (VD: K7M9P2) hoặc dán link QR sự kiện.'
      );
      inputRef.current?.focus();
      return;
    }

    setErrorMessage(null);
    try {
      await onJoinCode(rawCode);
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Không kết nối được phiên chụp. Vui lòng kiểm tra lại mã.';
      setErrorMessage(msg);
    }
  }, [joining, onClose, onJoinCode, rawCode]);

  const handleCloseGuard = useCallback(() => {
    if (!joining) onClose();
  }, [joining, onClose]);

  const handleCardPress = useCallback(
    (e: { stopPropagation: () => void }) => e.stopPropagation(),
    []
  );

  const handleInputFocus = useCallback(() => setFocused(true), []);

  const handleSubmitEditing = useCallback(() => {
    void handleSubmit();
  }, [handleSubmit]);

  const handleClearRawCode = useCallback(() => {
    setRawCode('');
    setErrorMessage(null);
    inputRef.current?.focus();
  }, []);

  const sheetCardStyle = useMemo(
    () => [
      modalStyles.sheetCard,
      Platform.OS === 'android'
        ? { paddingBottom: Math.max(24, androidBottomInset + 16) }
        : undefined,
    ],
    [androidBottomInset]
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleCloseGuard}
    >
      <KeyboardAvoidingView
        style={modalStyles.keyboardAvoid}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable
          style={modalStyles.backdrop}
          onPress={handleCloseGuard}
          accessibilityRole="button"
          accessibilityLabel="Đóng hộp thoại tham gia phiên Team"
        >
          <Pressable style={sheetCardStyle} onPress={handleCardPress}>
            <View style={modalStyles.handleBar} />

            {/* Header */}
            <View style={modalStyles.headerRow}>
              <View style={modalStyles.headerIconBadge}>
                <TeamUsersIcon size={20} color={colors.liveDark} />
              </View>
              <View style={modalStyles.headerTextCol}>
                <Text style={modalStyles.title}>Tham gia chụp chung Team</Text>
                <Text style={modalStyles.subtitle}>
                  Nhập mã từ máy chính để đẩy ảnh thẳng vào cùng 1 mã QR đang mở
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                disabled={joining}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Đóng hộp thoại"
                style={({ pressed }) => [
                  modalStyles.closeBtn,
                  joining && modalStyles.disabled,
                  pressed && modalStyles.pressed,
                ]}
              >
                <CloseIcon size={16} color={colors.textPrimary} />
              </Pressable>
            </View>

            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={modalStyles.scrollBody}
            >
              {currentSession && (
                <View style={modalStyles.switchContextBanner}>
                  <Text style={modalStyles.switchContextText}>
                    Máy đang mở phiên{' '}
                    <Text style={modalStyles.switchContextStrong}>
                      #{currentSession.qr_code_hash}
                    </Text>
                    . Sau khi ghép mã, ảnh chọn hoặc chụp từ OTG / Wi-Fi sẽ chuyển
                    sang đẩy vào QR chung của đồng đội.
                  </Text>
                </View>
              )}

              {/* Input Group with Visible Label */}
              <View style={modalStyles.fieldGroup}>
                <Text style={modalStyles.fieldLabel}>
                  Mã mời Team hoặc Link QR đang mở
                </Text>

                <View
                  style={[
                    modalStyles.inputWrap,
                    focused && modalStyles.inputWrapFocused,
                    Boolean(errorMessage) && modalStyles.inputWrapError,
                  ]}
                >
                  <View
                    style={modalStyles.inputLeadingIcon}
                    importantForAccessibility="no-hide-descendants"
                    accessibilityElementsHidden
                  >
                    <KeyCodeIcon
                      size={18}
                      color={
                        errorMessage
                          ? colors.error
                          : focused
                            ? colors.accent
                            : colors.textSecondary
                      }
                    />
                  </View>

                  <TextInput
                    ref={inputRef}
                    value={rawCode}
                    onChangeText={handleChangeCode}
                    onFocus={handleInputFocus}
                    onBlur={handleBlur}
                    onSubmitEditing={handleSubmitEditing}
                    editable={!joining}
                    placeholder="VD: K7M9P2 hoặc dán link /s/..."
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    autoComplete="off"
                    returnKeyType="go"
                    accessibilityLabel="Nhập mã phòng Team hoặc dán đường dẫn QR"
                    accessibilityHint="Nhập mã 6 ký tự trên màn hình máy chủ phòng hoặc dán link khách quét"
                    style={modalStyles.textInput}
                  />

                  {rawCode.length > 0 && !joining && (
                    <Pressable
                      onPress={handleClearRawCode}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel="Xoá mã vừa nhập"
                      style={({ pressed }) => [
                        modalStyles.clearInputBtn,
                        pressed && modalStyles.pressed,
                      ]}
                    >
                      <CloseIcon size={13} color={colors.textSecondary} />
                    </Pressable>
                  )}
                </View>

                {/* Live Recognition Chip or Helper Text */}
                {errorMessage ? (
                  <View
                    style={modalStyles.errorBox}
                    accessibilityRole="alert"
                    accessibilityLiveRegion="polite"
                  >
                    <Text style={modalStyles.errorText}>{errorMessage}</Text>
                  </View>
                ) : isCandidateValid ? (
                  <View style={modalStyles.recognizedPill}>
                    <View style={modalStyles.recognizedCheckCircle}>
                      <CheckIcon size={10} color={colors.textInverse} />
                    </View>
                    <Text style={modalStyles.recognizedText} numberOfLines={1}>
                      {parsed.kind === 'url'
                        ? `Đã nhận diện mã phiên từ Link: ${parsed.displayLabel}`
                        : parsed.kind === 'hash'
                          ? `Sẵn sàng ghép theo mã QR: ${parsed.displayLabel}`
                          : `Sẵn sàng ghép mã phòng: ${parsed.displayLabel}`}
                    </Text>
                  </View>
                ) : (
                  <Text style={modalStyles.helperText}>
                    Xem mục &quot;Mã mời Team&quot; ngay trên khung QR của người
                    tạo phiên (hỗ trợ cả dán link khách nhận ảnh).
                  </Text>
                )}
              </View>

              {/* Compact Team Workflow Notes */}
              <View style={modalStyles.tipsCard}>
                <View style={modalStyles.tipRow}>
                  <View style={modalStyles.tipDot} />
                  <Text style={modalStyles.tipText}>
                    Nhiều máy chụp (2, 3+ nhiếp ảnh gia) cùng đẩy ảnh thẳng vào 1
                    link QR duy nhất cho khách quét.
                  </Text>
                </View>
                <View style={modalStyles.tipRow}>
                  <View style={modalStyles.tipDot} />
                  <Text style={modalStyles.tipText}>
                    Hỗ trợ đầy đủ chọn ảnh điện thoại, tự động đẩy cáp USB OTG và
                    Wi-Fi Canon FTP.
                  </Text>
                </View>
                <View style={modalStyles.tipRow}>
                  <View style={modalStyles.tipDot} />
                  <Text style={modalStyles.tipText}>
                    Khi xong việc, bạn bấm &quot;Rời phiên Team&quot; mà không làm
                    mất mã QR hay ảnh của chủ phòng.
                  </Text>
                </View>
              </View>
            </ScrollView>

            {/* Footer Actions */}
            <View style={modalStyles.footerRow}>
              <Pressable
                onPress={onClose}
                disabled={joining}
                accessibilityRole="button"
                accessibilityLabel="Huỷ tham gia"
                style={({ pressed }) => [
                  modalStyles.cancelBtn,
                  joining && modalStyles.disabled,
                  pressed && modalStyles.pressed,
                ]}
              >
                <Text style={modalStyles.cancelBtnText}>Đóng</Text>
              </Pressable>

              <Pressable
                onPress={handleSubmitEditing}
                disabled={joining || (!isCandidateValid && touched && !rawCode.trim())}
                accessibilityRole="button"
                accessibilityLabel="Tham gia phiên chụp chung và đẩy ảnh vào QR"
                accessibilityState={{
                  disabled: joining,
                  busy: joining,
                }}
                style={({ pressed }) => [
                  modalStyles.submitBtn,
                  !isCandidateValid && rawCode.trim().length === 0
                    ? modalStyles.submitBtnIdle
                    : undefined,
                  joining && modalStyles.disabled,
                  pressed && modalStyles.submitPressed,
                ]}
              >
                {joining ? (
                  <View style={modalStyles.submitLoadingRow}>
                    <ActivityIndicator size="small" color={colors.textInverse} />
                    <Text style={modalStyles.submitBtnText}>
                      Đang ghép phiên...
                    </Text>
                  </View>
                ) : (
                  <Text style={modalStyles.submitBtnText}>
                    Tham gia & Đẩy chung
                  </Text>
                )}
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
};

function createJoinModalStyles() {
  return StyleSheet.create({
    keyboardAvoid: {
      flex: 1,
    },
    backdrop: {
      flex: 1,
      backgroundColor: colors.scrimStrong,
      justifyContent: 'flex-end',
    },
    sheetCard: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radii.xl,
      borderTopRightRadius: radii.xl,
      borderTopWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      paddingBottom: spacing.xl,
      maxHeight: '88%',
      gap: spacing.md,
    },
    handleBar: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.borderStrong,
      marginBottom: 4,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    headerIconBadge: {
      width: 44,
      height: 44,
      borderRadius: radii.md,
      backgroundColor: colors.liveSoft,
      borderWidth: 1,
      borderColor: colors.liveBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTextCol: {
      flex: 1,
      gap: 2,
    },
    title: {
      fontSize: 17.5,
      fontWeight: '800',
      color: colors.textPrimary,
      letterSpacing: -0.3,
    },
    subtitle: {
      fontSize: 12.5,
      lineHeight: 17,
      color: colors.textSecondary,
    },
    closeBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.subtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scrollBody: {
      gap: spacing.md,
      paddingVertical: 2,
    },
    switchContextBanner: {
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: radii.md,
      backgroundColor: colors.warningSoft,
      borderWidth: 1,
      borderColor: colors.warningBorder,
    },
    switchContextText: {
      fontSize: 12.5,
      lineHeight: 18,
      color: colors.warningDark,
    },
    switchContextStrong: {
      fontWeight: '800',
    },
    fieldGroup: {
      gap: 8,
    },
    fieldLabel: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    inputWrap: {
      minHeight: 54,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: radii.lg,
      borderWidth: 1.5,
      borderColor: colors.borderStrong,
      backgroundColor: colors.canvas,
      paddingHorizontal: 12,
      gap: 10,
    },
    inputWrapFocused: {
      borderColor: colors.accent,
      backgroundColor: colors.surface,
    },
    inputWrapError: {
      borderColor: colors.error,
      backgroundColor: colors.errorSoft,
    },
    inputLeadingIcon: {
      width: 24,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textInput: {
      flex: 1,
      minHeight: 48,
      fontSize: 16.5,
      fontWeight: '800',
      color: colors.textPrimary,
      letterSpacing: 0.6,
      fontVariant: ['tabular-nums'],
      paddingVertical: 8,
    },
    clearInputBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.subtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    helperText: {
      fontSize: 12,
      lineHeight: 17,
      color: colors.textSecondary,
    },
    recognizedPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 11,
      paddingVertical: 8,
      borderRadius: radii.md,
      backgroundColor: colors.liveSoft,
      borderWidth: 1,
      borderColor: colors.liveBorder,
    },
    recognizedCheckCircle: {
      width: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: colors.live,
      alignItems: 'center',
      justifyContent: 'center',
    },
    recognizedText: {
      flex: 1,
      fontSize: 12.5,
      fontWeight: '700',
      color: colors.liveDark,
      fontVariant: ['tabular-nums'],
    },
    errorBox: {
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: radii.md,
      backgroundColor: colors.errorSoft,
      borderWidth: 1,
      borderColor: colors.errorBorder,
    },
    errorText: {
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '600',
      color: colors.error,
    },
    tipsCard: {
      padding: 12,
      borderRadius: radii.lg,
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 8,
    },
    tipRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
    },
    tipDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.live,
      marginTop: 6,
    },
    tipText: {
      flex: 1,
      fontSize: 12.5,
      lineHeight: 18,
      color: colors.textSecondary,
    },
    footerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingTop: 4,
    },
    cancelBtn: {
      minHeight: 48,
      paddingHorizontal: 18,
      borderRadius: radii.md,
      backgroundColor: colors.subtle,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    submitBtn: {
      flex: 1,
      minHeight: 48,
      paddingHorizontal: 16,
      borderRadius: radii.md,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    submitBtnIdle: {
      opacity: 0.92,
    },
    submitLoadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    submitBtnText: {
      fontSize: 14.5,
      fontWeight: '800',
      color: colors.textInverse,
    },
    disabled: {
      opacity: 0.5,
    },
    pressed: {
      opacity: 0.75,
    },
    submitPressed: {
      opacity: 0.86,
    },
  });
}
