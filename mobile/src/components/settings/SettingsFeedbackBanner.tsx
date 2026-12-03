import React, { memo } from 'react';
import { Text, View } from 'react-native';
import { CheckIcon, CloseIcon, SparklesIcon } from '../Icons';
import { colors } from '../../theme/tokens';
import type { AuthFeedback } from '../../types';
import type { SettingsStyles } from './settingsStyles';

interface SettingsFeedbackBannerProps {
  authFeedback: AuthFeedback | null;
  s: SettingsStyles;
}

export const SettingsFeedbackBanner = memo(function SettingsFeedbackBanner({
  authFeedback,
  s,
}: SettingsFeedbackBannerProps) {
  if (!authFeedback) return null;
  const isErr = authFeedback.type === 'error';
  const isSuccess = authFeedback.type === 'success';

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={[
        s.feedbackBanner,
        isErr
          ? s.feedbackError
          : isSuccess
            ? s.feedbackSuccess
            : s.feedbackInfo,
      ]}
    >
      <View
        style={[
          s.feedbackIconCircle,
          isErr
            ? s.feedbackIconError
            : isSuccess
              ? s.feedbackIconSuccess
              : s.feedbackIconInfo,
        ]}
      >
        {isErr ? (
          <CloseIcon size={12} color={colors.textInverse} />
        ) : isSuccess ? (
          <CheckIcon size={12} color={colors.textInverse} />
        ) : (
          <SparklesIcon size={12} color={colors.textInverse} />
        )}
      </View>
      <Text
        style={[
          s.feedbackText,
          isErr
            ? s.feedbackTextError
            : isSuccess
              ? s.feedbackTextSuccess
              : s.feedbackTextInfo,
        ]}
      >
        {authFeedback.message}
      </Text>
    </View>
  );
});
