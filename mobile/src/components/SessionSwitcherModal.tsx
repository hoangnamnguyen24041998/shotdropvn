import React, { memo, useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppDragSheet } from './AppDragSheet';
import { CloseIcon, TeamUsersIcon } from './Icons';
import { colors, radii, spacing } from '../theme/tokens';
import { formatAutoEndDateTime } from '../lib/sessionSchedule';
import { isTeamCollaboratorSession } from '../lib/teamCodeHelpers';
import type { ActiveSession, UserEntitlements } from '../types';

const SESSION_SNAP_POINTS = [0.72, 0.88];
const sessionKeyExtractor = (item: ActiveSession) => item.id;

interface SessionSwitcherRowProps {
  item: ActiveSession;
  isSelected: boolean;
  isCollaborator: boolean;
  busy: boolean;
  isEnding: boolean;
  hasOnEndSession: boolean;
  sheetStyles: ReturnType<typeof createSheetStyles>;
  onSelect: (id: string) => void;
  onEnd: (id: string) => void;
}

const SessionSwitcherRow = memo(function SessionSwitcherRow({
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

interface SessionSwitcherModalProps {
  visible: boolean;
  sessions: ActiveSession[];
  activeSessionId: string | null;
  currentUserId?: string | null;
  entitlements: UserEntitlements;
  isAuthenticated?: boolean;
  busy?: boolean;
  androidBottomInset?: number;
  themeVersion?: number;
  onSelectSession: (sessionId: string) => void;
  onCreateSession: (eventName?: string) => Promise<void>;
  onOpenJoinModal?: () => void;
  onEndSession?: (sessionId: string) => Promise<void>;
  onClose: () => void;
}

export const SessionSwitcherModal: React.FC<SessionSwitcherModalProps> = ({
  visible,
  sessions,
  activeSessionId,
  currentUserId = null,
  entitlements,
  isAuthenticated = false,
  busy = false,
  androidBottomInset = 0,
  themeVersion = 0,
  onSelectSession,
  onCreateSession,
  onOpenJoinModal,
  onEndSession,
  onClose,
}) => {
  const sheetStyles = useMemo(() => createSheetStyles(), [themeVersion]);
  const [newName, setNewName] = useState<string>('');
  const [creating, setCreating] = useState<boolean>(false);
  const [endingId, setEndingId] = useState<string | null>(null);

  const isPro = isAuthenticated && entitlements.plan === 'pro';

  const handleCreate = async () => {
    if (creating) return;
    setCreating(true);
    try {
      await onCreateSession(newName.trim() || undefined);
      setNewName('');
    } finally {
      setCreating(false);
    }
  };

  const handleEndItem = useCallback(
    async (sessionId: string) => {
      if (!onEndSession || endingId) return;
      setEndingId(sessionId);
      try {
        await onEndSession(sessionId);
      } finally {
        setEndingId(null);
      }
    },
    [endingId, onEndSession]
  );

  const handleEndItemSync = useCallback(
    (sessionId: string) => {
      void handleEndItem(sessionId);
    },
    [handleEndItem]
  );

  const handleSelectAndClose = useCallback(
    (sessionId: string) => {
      onSelectSession(sessionId);
      onClose();
    },
    [onClose, onSelectSession]
  );

  const handleCreatePress = useCallback(() => {
    void handleCreate();
  }, [handleCreate]);

  const handleJoinTeamPress = useCallback(() => {
    if (!onOpenJoinModal) return;
    onClose();
    setTimeout(() => onOpenJoinModal(), 120);
  }, [onClose, onOpenJoinModal]);

  const sheetContentStyle = useMemo(
    () => [
      sheetStyles.sheet,
      {
        paddingBottom:
          Platform.OS === 'android'
            ? Math.max(24, androidBottomInset + 12)
            : spacing.xl,
      },
    ],
    [androidBottomInset, sheetStyles.sheet]
  );

  const emptyComponent = useMemo(
    () => (
      <Text style={sheetStyles.emptyText}>
        Chưa có phiên nào đang mở. Tạo phiên mới hoặc chọn ảnh để bắt đầu.
      </Text>
    ),
    [sheetStyles.emptyText]
  );

  const renderSessionItem = useCallback(
    ({ item }: { item: ActiveSession }) => (
      <SessionSwitcherRow
        item={item}
        isSelected={item.id === activeSessionId}
        isCollaborator={isTeamCollaboratorSession(item, currentUserId)}
        busy={busy}
        isEnding={endingId === item.id}
        hasOnEndSession={Boolean(onEndSession)}
        sheetStyles={sheetStyles}
        onSelect={handleSelectAndClose}
        onEnd={handleEndItemSync}
      />
    ),
    [
      activeSessionId,
      busy,
      currentUserId,
      endingId,
      handleEndItemSync,
      handleSelectAndClose,
      onEndSession,
      sheetStyles,
    ]
  );

  return (
    <AppDragSheet
      visible={visible}
      onClose={onClose}
      snapPoints={SESSION_SNAP_POINTS}
      initialSnapIndex={1}
      contentContainerStyle={sheetContentStyle}
    >
          <View style={sheetStyles.headerRow}>
            <View style={sheetStyles.headerTitleCol}>
              <Text style={sheetStyles.title}>Phiên chụp</Text>
              <Text style={sheetStyles.subtitle}>
                {isAuthenticated
                  ? `${isPro ? 'Pro' : 'Free'} • Đang có ${sessions.length}/${entitlements.maxActiveSessions} phiên`
                  : `Đang có ${sessions.length} phiên QR`}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Đóng danh sách phiên"
              style={({ pressed }) => [
                sheetStyles.closeBtn,
                pressed && sheetStyles.pressed,
              ]}
            >
              <CloseIcon size={18} color={colors.textPrimary} />
            </Pressable>
          </View>

          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={sheetStyles.keyboardAvoid}
          >
          <View style={sheetStyles.createRow}>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="Tên sự kiện mới (VD: Tiệc Tối)"
              placeholderTextColor={colors.textMuted}
              style={sheetStyles.input}
            />
            <Pressable
              onPress={handleCreatePress}
              disabled={busy || creating}
              accessibilityRole="button"
              accessibilityLabel="Tạo phiên chụp mới"
              style={({ pressed }) => [
                sheetStyles.createBtn,
                (busy || creating) && sheetStyles.disabled,
                pressed && sheetStyles.pressed,
              ]}
            >
              <Text style={sheetStyles.createBtnText}>
                {creating ? 'Đang tạo...' : '+ Tạo mới'}
              </Text>
            </Pressable>
          </View>

          {onOpenJoinModal && (
            <Pressable
              onPress={handleJoinTeamPress}
              disabled={busy || creating}
              accessibilityRole="button"
              accessibilityLabel="Nhập mã tham gia phiên chụp chung của đồng đội"
              style={({ pressed }) => [
                sheetStyles.joinTeamBannerBtn,
                (busy || creating) && sheetStyles.disabled,
                pressed && sheetStyles.pressed,
              ]}
            >
              <TeamUsersIcon size={16} color={colors.liveDark} />
              <Text style={sheetStyles.joinTeamBannerText}>
                Tham gia phiên của đồng đội bằng mã Team
              </Text>
            </Pressable>
          )}

          <FlatList
            data={sessions}
            keyExtractor={sessionKeyExtractor}
            style={sheetStyles.listScroll}
            contentContainerStyle={sheetStyles.listContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={emptyComponent}
            renderItem={renderSessionItem}
          />
          </KeyboardAvoidingView>
    </AppDragSheet>
  );
};

function createSheetStyles() {
  return StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  sheet: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: 4,
    gap: 12,
  },
  keyboardAvoid: {
    flex: 1,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
    marginBottom: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  headerTitleCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12.5,
    color: colors.textSecondary,
    lineHeight: 17,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  input: {
    flex: 1,
    height: 42,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    fontSize: 13.5,
    color: colors.textPrimary,
  },
  createBtn: {
    height: 42,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    backgroundColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textInverse,
  },
  joinTeamBannerBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radii.md,
    backgroundColor: colors.liveSoft,
    borderWidth: 1,
    borderColor: colors.liveBorder,
  },
  joinTeamBannerText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.liveDark,
  },
  listScroll: {
    maxHeight: 280,
  },
  listContent: {
    gap: 8,
    paddingBottom: 6,
  },
  emptyText: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: 20,
  },
  sessionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 13,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sessionItemActive: {
    backgroundColor: colors.textPrimary,
    borderColor: colors.textPrimary,
  },
  sessionItemInfo: {
    flex: 1,
    gap: 2,
  },
  sessionItemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  sessionItemTitleActive: {
    color: colors.textInverse,
  },
  sessionItemSub: {
    fontSize: 12,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  sessionItemSubActive: {
    color: colors.textInverseMuted,
  },
  activeTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  activeTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textInverse,
  },
  endItemBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.errorSoft,
    borderWidth: 1,
    borderColor: colors.errorBorder,
  },
  endItemBtnOnDark: {
    backgroundColor: 'rgba(220, 38, 38, 0.24)',
    borderColor: 'rgba(248, 113, 113, 0.5)',
  },
  endItemBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.error,
  },
  endItemBtnTextOnDark: {
    color: '#FECACA',
  },
  disabled: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.78,
  },
  });
}
