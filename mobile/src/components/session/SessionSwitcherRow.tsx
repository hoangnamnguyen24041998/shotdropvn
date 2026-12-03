import React, { memo, useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatAutoEndDateTime } from '../../lib/sessionSchedule';
import type { ActiveSession } from '../../types';
import type { SessionSwitcherStyles } from './sessionSwitcherStyles';

export interface SessionSwitcherRowProps {
  item: ActiveSession;
  isSelected: boolean;
  isCollaborator: boolean;
  busy: boolean;
  isEnding: boolean;
  hasOnEndSession: boolean;
  sheetStyles: SessionSwitcherStyles;
  onSelect: (id: string) => void;
  onEnd: (id: string) => void;
}

export const SessionSwitcherRow = memo(function SessionSwitcherRow({
  item,
  isSelected,
  isCollaborator,
  busy,
  isEnding,
  hasOnEndSession,
  sheetStyles,
  onSelect,
  onEnd,
}: SessionSwitcherRowProps) {
  const handleSelect = useCallback(() => {
    onSelect(item.id);
  }, [item.id, onSelect]);

  const handleEndPress = useCallback(
    (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      onEnd(item.id);
    },
    [item.id, onEnd]
  );

  const rowStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      sheetStyles.sessionItem,
      isSelected && sheetStyles.sessionItemActive,
      busy && sheetStyles.disabled,
      pressed && sheetStyles.pressed,
    ],
    [busy, isSelected, sheetStyles]
  );

  const endBtnStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      sheetStyles.endItemBtn,
      isSelected && sheetStyles.endItemBtnOnDark,
      (busy || isEnding) && sheetStyles.disabled,
      pressed && sheetStyles.pressed,
    ],
    [busy, isEnding, isSelected, sheetStyles]
  );

  return (
    <Pressable
      disabled={busy}
      onPress={handleSelect}
      accessibilityRole="button"
      accessibilityLabel={`Chuyển sang ${item.event_name}`}
      style={rowStyle}
    >
      <View style={sheetStyles.sessionItemInfo}>
        <Text
          style={[
            sheetStyles.sessionItemTitle,
            isSelected && sheetStyles.sessionItemTitleActive,
          ]}
          numberOfLines={1}
        >
          {item.event_name}
        </Text>
        <Text
          style={[
            sheetStyles.sessionItemSub,
            isSelected && sheetStyles.sessionItemSubActive,
          ]}
        >
          #{item.qr_code_hash}
          {isCollaborator ? ' • Chụp chung Team' : ''}
          {item.pairing_code ? ` • Mã: ${item.pairing_code}` : ''}
          {item.auto_end_at
            ? ` • Tự kết thúc ${formatAutoEndDateTime(item.auto_end_at)}`
            : ''}
        </Text>
      </View>
      {isSelected && (
        <View style={sheetStyles.activeTag}>
          <Text style={sheetStyles.activeTagText}>Đang chọn</Text>
        </View>
      )}
      {hasOnEndSession && (
        <Pressable
          onPress={handleEndPress}
          disabled={busy || isEnding}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={
            isCollaborator
              ? `Rời phiên ${item.event_name}`
              : `Kết thúc ${item.event_name}`
          }
          style={endBtnStyle}
        >
          <Text
            style={[
              sheetStyles.endItemBtnText,
              isSelected && sheetStyles.endItemBtnTextOnDark,
            ]}
          >
            {isEnding ? '...' : isCollaborator ? 'Rời' : 'Kết thúc'}
          </Text>
        </Pressable>
      )}
    </Pressable>
  );
});
