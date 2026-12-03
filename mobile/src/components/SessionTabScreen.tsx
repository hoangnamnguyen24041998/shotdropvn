import React, { useCallback, useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  useAppAuthContext,
  useAppSessionSyncContext,
  useAppUiContext,
} from '../contexts/AppProvider';
import { styles } from '../styles/appStyles';
import { colors } from '../theme/tokens';
import type { LocalPhotoItem } from '../types';
import { EmptyPhotoView } from './EmptyPhotoView';
import { PhotoGridHeader } from './PhotoGridHeader';
import { PhotoTile } from './PhotoTile';
import { QrStudioDeck } from './QrStudioDeck';

const photoKeyExtractor = (item: LocalPhotoItem) => item.id;

const localStyles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  offlineTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  offlineSubtitle: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  offlineBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  offlineBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

export const SessionTabScreen: React.FC = () => {
  const {
    sessionListRef,
    themeVersion,
    photoTileWidth,
    listContentContainerStyle,
    pulseAnim,
    showToast,
    navigateToSettings,
    isActionBusy,
    requireAuth,
    setIsSessionSwitcherVisible,
    setIsJoinModalVisible,
    setIsScheduleModalVisible,
    setIsBrandingModalVisible,
  } = useAppUiContext();

  const { user: authUser, entitlements, isProAccount } = useAppAuthContext();

  const {
    sessions,
    activeSession,
    endingSession,
    leavingSession,
    teamMemberCount,
    webOrigin,
    handleEndSession,
    leaveTeamSession,
    connectionMode,
    isOtgConnected,
    isWifiFtpEnabled,
    wifiFtpStatus,
    recentPhotos,
    selectedPhotoIds,
    uploadedPhotoIds,
    longPressedPhotoId,
    setLongPressedPhotoId,
    uploading,
    isDeletingPhotos,
    offlineQueueCount,
    statusMessage,
    handlePickUploadPhotos,
    handleRetryOfflineQueue,
    toggleSelectPhoto,
    handleLongPressPhoto,
    executeDeletePhotos,
    handleSelectAll,
    handleSelectAllUploaded,
    clearSelection,
    isPhotoUploaded,
  } = useAppSessionSyncContext();

  const selectedPhotoIdSet = useMemo(
    () => new Set(selectedPhotoIds),
    [selectedPhotoIds]
  );

  const handlePressPhotoTile = useCallback(
    (id: string) => {
      if (longPressedPhotoId === id) {
        setLongPressedPhotoId(null);
        return;
      }
      if (longPressedPhotoId) setLongPressedPhotoId(null);
      toggleSelectPhoto(id);
    },
    [longPressedPhotoId, setLongPressedPhotoId, toggleSelectPhoto]
  );

  const handleCloseTileOverlay = useCallback(
    () => setLongPressedPhotoId(null),
    [setLongPressedPhotoId]
  );

  const handleDeleteSinglePhoto = useCallback(
    (id: string) => {
      const target = recentPhotos.find((p) => p.id === id);
      if (!target) return;
      void executeDeletePhotos([target.id]);
    },
    [executeDeletePhotos, recentPhotos]
  );

  const renderPhotoTile = useCallback(
    ({ item }: { item: LocalPhotoItem }) => (
      <PhotoTile
        item={item}
        tileWidth={photoTileWidth}
        themeVersion={themeVersion}
        isSelected={selectedPhotoIdSet.has(item.id)}
        isUploaded={isPhotoUploaded(item)}
        isLongPressed={longPressedPhotoId === item.id}
        uploading={uploading}
        isDeletingPhotos={isDeletingPhotos}
        busy={isActionBusy}
        onPress={handlePressPhotoTile}
        onLongPress={handleLongPressPhoto}
        onCloseOverlay={handleCloseTileOverlay}
        onDeleteSingle={handleDeleteSinglePhoto}
      />
    ),
    [
      handleCloseTileOverlay,
      handleDeleteSinglePhoto,
      handleLongPressPhoto,
      handlePressPhotoTile,
      isActionBusy,
      isDeletingPhotos,
      isPhotoUploaded,
      longPressedPhotoId,
      photoTileWidth,
      selectedPhotoIdSet,
      themeVersion,
      uploading,
    ]
  );

  const handlePickPhotosFromDeck = useCallback(() => {
    if (
      !requireAuth(
        'Vui lòng đăng nhập tài khoản để chọn ảnh và tạo mã QR.'
      )
    ) {
      return;
    }
    handlePickUploadPhotos();
  }, [handlePickUploadPhotos, requireAuth]);

  const handleOpenJoinTeamModal = useCallback(() => {
    if (!requireAuth('Vui lòng đăng nhập để tham gia phiên chụp chung Team.')) {
      return;
    }
    setIsJoinModalVisible(true);
  }, [requireAuth, setIsJoinModalVisible]);

  const handleOpenSessionSwitcher = useCallback(() => {
    if (!requireAuth('Vui lòng đăng nhập để quản lý các phiên chụp.')) {
      return;
    }
    if (!isProAccount) {
      showToast(
        'info',
        'Tính năng quản lý & tính phiên chỉ có trên gói Pro.',
        2200
      );
      navigateToSettings('pro_upgrade');
      return;
    }
    setIsSessionSwitcherVisible(true);
  }, [
    isProAccount,
    navigateToSettings,
    requireAuth,
    setIsSessionSwitcherVisible,
    showToast,
  ]);

  const handleOpenSessionSchedule = useCallback(() => {
    if (!requireAuth('Vui lòng đăng nhập để hẹn giờ tự kết thúc phiên.')) {
      return;
    }
    if (!activeSession) return;
    if (!isProAccount) {
      showToast(
        'info',
        'Tính năng hẹn giờ tự kết thúc phiên chỉ có trên gói Pro.',
        2200
      );
      navigateToSettings('pro_upgrade');
      return;
    }
    setIsScheduleModalVisible(true);
  }, [
    activeSession,
    isProAccount,
    navigateToSettings,
    requireAuth,
    setIsScheduleModalVisible,
    showToast,
  ]);

  const handleOpenBranding = useCallback(() => {
    if (
      !requireAuth('Vui lòng đăng nhập để cài đặt thương hiệu & mã PIN.')
    ) {
      return;
    }
    if (!activeSession) return;
    setIsBrandingModalVisible(true);
  }, [activeSession, requireAuth, setIsBrandingModalVisible]);

  const handleEndActiveSession = useCallback(() => {
    if (!requireAuth('Vui lòng đăng nhập để kết thúc phiên chụp.')) return;
    void handleEndSession();
  }, [handleEndSession, requireAuth]);

  const handleLeaveTeamSessionPress = useCallback(() => {
    if (!requireAuth('Vui lòng đăng nhập tài khoản.')) return;
    void leaveTeamSession();
  }, [leaveTeamSession, requireAuth]);

  const handleCopyQrSuccess = useCallback(
    (msg: string) => showToast('success', msg, 1800),
    [showToast]
  );

  const handleRetryOfflineQueuePress = useCallback(() => {
    void handleRetryOfflineQueue();
  }, [handleRetryOfflineQueue]);

  const offlineBannerStyle = useMemo(
    () => [
      localStyles.offlineBanner,
      {
        backgroundColor: colors.warningSoft,
        borderColor: colors.warningBorder,
      },
    ],
    [themeVersion]
  );

  const offlineTitleStyle = useMemo(
    () => [localStyles.offlineTitle, { color: colors.warningDark }],
    [themeVersion]
  );

  const offlineSubtitleStyle = useMemo(
    () => [localStyles.offlineSubtitle, { color: colors.textSecondary }],
    [themeVersion]
  );

  const offlineBadgeStyle = useMemo(
    () => [localStyles.offlineBadge, { backgroundColor: colors.warningDark }],
    [themeVersion]
  );

  const listHeader = useMemo(
    () => (
      <View style={styles.headerStack}>
        <QrStudioDeck
          activeSession={activeSession}
          currentUserId={authUser?.id ?? null}
          teamMemberCount={teamMemberCount}
          sessionsCount={sessions.length}
          maxActiveSessions={entitlements.maxActiveSessions}
          isAuthenticated={Boolean(authUser)}
          isPro={isProAccount}
          webOrigin={webOrigin}
          pulseAnim={pulseAnim}
          uploading={uploading}
          endingSession={endingSession}
          leavingSession={leavingSession}
          busy={isActionBusy}
          isOtgConnected={isOtgConnected}
          statusMessage={statusMessage}
          onPickPhotos={handlePickPhotosFromDeck}
          onOpenJoinModal={handleOpenJoinTeamModal}
          onOpenSessionSwitcher={handleOpenSessionSwitcher}
          onOpenSchedule={handleOpenSessionSchedule}
          onOpenBranding={handleOpenBranding}
          onEndSession={handleEndActiveSession}
          onLeaveTeamSession={handleLeaveTeamSessionPress}
          onCopySuccess={handleCopyQrSuccess}
        />

        {offlineQueueCount > 0 && (
          <Pressable
            onPress={handleRetryOfflineQueuePress}
            disabled={isActionBusy}
            accessibilityRole="button"
            accessibilityLabel={`Đẩy bù ${offlineQueueCount} ảnh đang chờ mạng`}
            style={offlineBannerStyle}
          >
            <View style={localStyles.flex1}>
              <Text style={offlineTitleStyle} numberOfLines={1}>
                {`Chờ mạng • ${offlineQueueCount} ảnh chưa lên QR`}
              </Text>
              <Text style={offlineSubtitleStyle} numberOfLines={1}>
                Tự động đẩy bù khi có sóng hoặc chạm để thử ngay
              </Text>
            </View>
            <View style={offlineBadgeStyle}>
              <Text style={localStyles.offlineBadgeText}>Đẩy lại</Text>
            </View>
          </Pressable>
        )}

        <PhotoGridHeader
          totalCount={recentPhotos.length}
          uploadedCount={uploadedPhotoIds.length}
          selectedCount={selectedPhotoIds.length}
          maxPhotosPerSession={entitlements.maxPhotosPerSession}
          uploading={uploading}
          statusMessage={statusMessage}
          disabled={isActionBusy}
          onSelectAllUploaded={handleSelectAllUploaded}
          onSelectAll={handleSelectAll}
          onClearSelection={clearSelection}
        />
      </View>
    ),
    [
      activeSession,
      authUser,
      clearSelection,
      endingSession,
      entitlements.maxActiveSessions,
      entitlements.maxPhotosPerSession,
      handleCopyQrSuccess,
      handleEndActiveSession,
      handleLeaveTeamSessionPress,
      handleOpenBranding,
      handleOpenJoinTeamModal,
      handleOpenSessionSchedule,
      handleOpenSessionSwitcher,
      handlePickPhotosFromDeck,
      handleRetryOfflineQueuePress,
      handleSelectAll,
      handleSelectAllUploaded,
      isActionBusy,
      isOtgConnected,
      isProAccount,
      leavingSession,
      offlineBadgeStyle,
      offlineBannerStyle,
      offlineQueueCount,
      offlineSubtitleStyle,
      offlineTitleStyle,
      pulseAnim,
      recentPhotos.length,
      selectedPhotoIds.length,
      sessions.length,
      statusMessage,
      teamMemberCount,
      uploadedPhotoIds.length,
      uploading,
      webOrigin,
    ]
  );

  const emptyComponent = useMemo(
    () => (
      <EmptyPhotoView
        connectionMode={connectionMode}
        isOtgConnected={isOtgConnected}
        isWifiReady={
          isWifiFtpEnabled &&
          wifiFtpStatus.running &&
          Boolean(wifiFtpStatus.primaryIp)
        }
      />
    ),
    [connectionMode, isOtgConnected, isWifiFtpEnabled, wifiFtpStatus.primaryIp, wifiFtpStatus.running]
  );

  return (
    <FlatList
      ref={sessionListRef}
      data={recentPhotos}
      keyExtractor={photoKeyExtractor}
      numColumns={3}
      columnWrapperStyle={styles.gridRow}
      contentContainerStyle={listContentContainerStyle}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={listHeader}
      renderItem={renderPhotoTile}
      ListEmptyComponent={emptyComponent}
    />
  );
};
