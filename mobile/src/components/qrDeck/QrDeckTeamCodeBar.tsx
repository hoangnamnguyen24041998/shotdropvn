import React from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  CheckIcon,
  CopyIcon,
  KeyCodeIcon,
  ShareArrowIcon,
} from '../Icons';
import { styles } from '../../styles/appStyles';
import { colors } from '../../theme/tokens';
import type { QrStudioDeckStyles } from './qrStudioDeckStyles';

interface QrDeckTeamCodeBarProps {
  deckLocalStyles: QrStudioDeckStyles;
  teamCode: string;
  isCollaborator: boolean;
  copiedCode: boolean;
  locked: boolean;
  onCopyTeamCodePress: () => void;
  onInviteTeammatePress: () => void;
  onOpenJoinModal?: () => void;
}

export const QrDeckTeamCodeBar: React.FC<QrDeckTeamCodeBarProps> = ({
  deckLocalStyles,
  teamCode,
  isCollaborator,
  copiedCode,
  locked,
  onCopyTeamCodePress,
  onInviteTeammatePress,
  onOpenJoinModal,
}) => (
  <View
    style={[
      deckLocalStyles.teamCodeCard,
      isCollaborator && deckLocalStyles.teamCodeCardCollaborator,
    ]}
  >
    <Pressable
      onPress={onCopyTeamCodePress}
      disabled={locked}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={`Sao chép mã phòng Team ${teamCode}`}
      style={({ pressed }) => [
        deckLocalStyles.teamCodeInfoCol,
        pressed && styles.subtlePressed,
      ]}
    >
      <Text style={deckLocalStyles.teamCodeLabel} numberOfLines={1}>
        {isCollaborator ? 'Mã phòng đang đẩy chung' : 'Mã mời Team / Desktop'}
      </Text>
      <View style={deckLocalStyles.teamCodeValueRow}>
        <Text style={deckLocalStyles.teamCodeValue}>{teamCode}</Text>
        {copiedCode ? (
          <View style={deckLocalStyles.copiedMiniPill}>
            <CheckIcon size={10} color={colors.textInverse} />
            <Text style={deckLocalStyles.copiedMiniText}>Đã chép</Text>
          </View>
        ) : (
          <CopyIcon size={13} color={colors.textSecondary} />
        )}
      </View>
    </Pressable>

    <View style={deckLocalStyles.teamCodeActionsRow}>
      <Pressable
        onPress={onInviteTeammatePress}
        disabled={locked}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel="Chia sẻ mã mời đồng đội chụp chung"
        style={({ pressed }) => [
          deckLocalStyles.teamMiniBtn,
          locked && styles.btnDisabled,
          pressed && styles.subtlePressed,
        ]}
      >
        <ShareArrowIcon size={13} color={colors.textPrimary} />
        <Text style={deckLocalStyles.teamMiniBtnText}>Mời Team</Text>
      </Pressable>

      {onOpenJoinModal && (
        <Pressable
          onPress={onOpenJoinModal}
          disabled={locked}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Nhập mã tham gia phòng chụp khác"
          style={({ pressed }) => [
            deckLocalStyles.teamMiniBtn,
            locked && styles.btnDisabled,
            pressed && styles.subtlePressed,
          ]}
        >
          <KeyCodeIcon size={13} color={colors.textPrimary} />
          <Text style={deckLocalStyles.teamMiniBtnText}>Nhập mã</Text>
        </Pressable>
      )}
    </View>
  </View>
);
