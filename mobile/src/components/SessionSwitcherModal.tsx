import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppDragSheet } from './AppDragSheet';
import { CloseIcon, TeamUsersIcon } from './Icons';
import { colors, spacing } from '../theme/tokens';
import { isTeamCollaboratorSession } from '../lib/teamCodeHelpers';
import type { ActiveSession, UserEntitlements } from '../types';
import { SessionSwitcherRow } from './session/SessionSwitcherRow';
import { createSessionSwitcherStyles } from './session/sessionSwitcherStyles';

const SESSION_SNAP_POINTS = [0.72, 0.88];
const sessionKeyExtractor = (item: ActiveSession) => item.id;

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
  const sheetStyles = useMemo(() => createSessionSwitcherStyles(), [themeVersion]);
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
