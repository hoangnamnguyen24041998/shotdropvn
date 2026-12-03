import React, { useCallback } from 'react';
import { Alert } from 'react-native';
import {
  useAppAuthContext,
  useAppSessionSyncContext,
  useAppUiContext,
} from '../contexts/AppProvider';
import { CameraOtgPickerModal } from './CameraOtgPickerModal';
import { ConnectionGuideModal } from './ConnectionGuideModal';
import { DeletingSpinnerModal } from './DeletingSpinnerModal';
import { FullscreenLoadingModal } from './FullscreenLoadingModal';
import { GoogleBrandIcon } from './Icons';
import { JoinSessionModal } from './JoinSessionModal';
import { SelectionMenuModal } from './SelectionMenuModal';
import { SessionBrandingModal } from './SessionBrandingModal';
import { SessionScheduleModal } from './SessionScheduleModal';
import { SessionSwitcherModal } from './SessionSwitcherModal';
import { ToastBanner } from './ToastBanner';

/**
 * Consolidates all mobile modal sheets, fullscreen loading overlay, and toast banner.
 */
export const AppModalsHost: React.FC = () => {
  const {
    isActionBusy,
    themeVersion,
    androidBottomInset,
    isSelectionMenuExpanded,
    setIsSelectionMenuExpanded,
    isCameraPickerVisible,
    isGuideVisible,
    setIsGuideVisible,
    isJoinModalVisible,
    setIsJoinModalVisible,
    isSessionSwitcherVisible,
    setIsSessionSwitcherVisible,
    isScheduleModalVisible,
    setIsScheduleModalVisible,
    isBrandingModalVisible,
    setIsBrandingModalVisible,
    requireAuth,
    showToast,
    loadingState,
    toast,
  } = {
    ...useAppUiContext(),
    ...useAppSessionSyncContext(),
  };

  const { user: authUser, entitlements, isProAccount } = useAppAuthContext();

  const {
    sessions,
    activeSession,
    recentPhotos,
    selectedPhotoIds,
    uploadedPhotoIds,
    uploading,
    isDeletingPhotos,
    deletingCount,
    toggleSelectPhoto,
    handleSelectAll,
    handleSelectAllUploaded,
    clearSelection,
    executeDeletePhotos,
    uploadPhotosBatch,
    setIsCameraPickerVisible,
    usbCameraStatus,
    cameraCardPhotos,
    cameraCardTotalCount,
    cameraCardUnsyncedCount,
    isLoadingCameraPhotos,
    isSyncingCamera,
    handleImportSelectedCameraHandles,
    syncCameraUnsyncedBatch,
    handlePickFromPhoneGallery,
    connectionMode,
    setConnectionMode,
    wifiFtpStatus,
    joiningSession,
    joinSessionByCode,
    switchSession,
    createNewSession,
    endSessionById,
    updateSessionAutoEnd,
    updateSessionBranding,
    updateSessionPhase3,
  } = useAppSessionSyncContext();

  const closeSelectionMenu = useCallback(
    () => setIsSelectionMenuExpanded(false),
    [setIsSelectionMenuExpanded]
  );
  const closeCameraPicker = useCallback(
    () => setIsCameraPickerVisible(false),
    [setIsCameraPickerVisible]
  );
  const closeGuide = useCallback(
    () => setIsGuideVisible(false),
    [setIsGuideVisible]
  );
  const closeJoinModal = useCallback(
    () => setIsJoinModalVisible(false),
    [setIsJoinModalVisible]
  );
  const closeSessionSwitcher = useCallback(
    () => setIsSessionSwitcherVisible(false),
    [setIsSessionSwitcherVisible]
  );
  const closeScheduleModal = useCallback(
    () => setIsScheduleModalVisible(false),
    [setIsScheduleModalVisible]
  );
  const closeBrandingModal = useCallback(
    () => setIsBrandingModalVisible(false),
    [setIsBrandingModalVisible]
  );

  const handleUploadSelected = useCallback(
    (forceNewSession = false) => {
      if (selectedPhotoIds.length === 0) return;
      if (!requireAuth('Vui lòng đăng nhập tài khoản để upload ảnh.')) return;
      const selectedSet = new Set(selectedPhotoIds);
      const targets = recentPhotos.filter((item) => selectedSet.has(item.id));
      if (targets.length === 0) return;
      setIsSelectionMenuExpanded(false);
      void uploadPhotosBatch(targets, { forceNewSession });
    },
    [
      recentPhotos,
      requireAuth,
      selectedPhotoIds,
      setIsSelectionMenuExpanded,
      uploadPhotosBatch,
    ]
  );

  const handleDeleteSelected = useCallback(() => {
    if (selectedPhotoIds.length === 0) return;
    Alert.alert(
      'Xoá ảnh đã chọn?',
      `Bạn muốn xoá ${selectedPhotoIds.length} ảnh khỏi thiết bị và album?`,
      [
        { text: 'Huỷ', style: 'cancel' },
        {
          text: 'Xoá',
          style: 'destructive',
          onPress: () => {
            setIsSelectionMenuExpanded(false);
            void executeDeletePhotos(selectedPhotoIds);
          },
        },
      ]
    );
  }, [executeDeletePhotos, selectedPhotoIds, setIsSelectionMenuExpanded]);

  const onUploadHandles = useCallback(
    (handles: number[]) => {
      void handleImportSelectedCameraHandles(handles);
    },
    [handleImportSelectedCameraHandles]
  );

  const onSyncUnsynced = useCallback(
    (limit: number) => {
      void syncCameraUnsyncedBatch(limit);
    },
    [syncCameraUnsyncedBatch]
  );

  const onSwitchToPhoneGallery = useCallback(() => {
    void handlePickFromPhoneGallery();
  }, [handlePickFromPhoneGallery]);

  const onJoinCode = useCallback(
    async (code: string) => {
      await joinSessionByCode(code);
    },
    [joinSessionByCode]
  );

  const onSelectSession = useCallback(
    (id: string) => {
      void switchSession(id);
    },
    [switchSession]
  );

  const onCreateSession = useCallback(
    async (name?: string) => {
      await createNewSession(name);
    },
    [createNewSession]
  );

  const onOpenJoinModal = useCallback(() => {
    if (!requireAuth('Vui lòng đăng nhập để tham gia phiên chụp chung Team.')) {
      return;
    }
    setIsJoinModalVisible(true);
  }, [requireAuth, setIsJoinModalVisible]);

  const onEndSession = useCallback(
    async (id: string) => {
      await endSessionById(id);
    },
    [endSessionById]
  );

  return (
    <>
      <SelectionMenuModal
        visible={selectedPhotoIds.length > 0 && isSelectionMenuExpanded}
        isPro={isProAccount}
        selectedPhotoIds={selectedPhotoIds}
        uploadedPhotoIds={uploadedPhotoIds}
        recentPhotos={recentPhotos}
        activeSession={activeSession}
        uploading={uploading}
        busy={isActionBusy}
        onClose={closeSelectionMenu}
        onToggleSelectPhoto={toggleSelectPhoto}
        onSelectAll={handleSelectAll}
        onSelectAllUploaded={handleSelectAllUploaded}
        onClearSelection={clearSelection}
        onUploadSelected={handleUploadSelected}
        onDeleteSelected={handleDeleteSelected}
      />

      <CameraOtgPickerModal
        visible={isCameraPickerVisible}
        cameraName={usbCameraStatus.deviceName}
        activeSession={activeSession}
        photos={cameraCardPhotos}
        totalCount={cameraCardTotalCount}
        unsyncedCount={cameraCardUnsyncedCount}
        loading={isLoadingCameraPhotos}
        syncing={isSyncingCamera}
        themeVersion={themeVersion}
        onClose={closeCameraPicker}
        onUploadHandles={onUploadHandles}
        onSyncUnsynced={onSyncUnsynced}
        onSwitchToPhoneGallery={onSwitchToPhoneGallery}
      />

      <ConnectionGuideModal
        visible={isGuideVisible}
        initialTab={connectionMode}
        wifiFtpStatus={wifiFtpStatus}
        themeVersion={themeVersion}
        onSwitchConnectionMode={setConnectionMode}
        onClose={closeGuide}
      />

      <JoinSessionModal
        visible={isJoinModalVisible}
        joining={joiningSession}
        currentSession={activeSession}
        androidBottomInset={androidBottomInset}
        themeVersion={themeVersion}
        onJoinCode={onJoinCode}
        onClose={closeJoinModal}
      />

      <SessionSwitcherModal
        visible={isSessionSwitcherVisible}
        sessions={sessions}
        activeSessionId={activeSession?.id ?? null}
        currentUserId={authUser?.id ?? null}
        entitlements={entitlements}
        isAuthenticated={Boolean(authUser)}
        busy={isActionBusy}
        androidBottomInset={androidBottomInset}
        themeVersion={themeVersion}
        onSelectSession={onSelectSession}
        onCreateSession={onCreateSession}
        onOpenJoinModal={onOpenJoinModal}
        onEndSession={onEndSession}
        onClose={closeSessionSwitcher}
      />

      <SessionScheduleModal
        visible={isScheduleModalVisible}
        session={activeSession}
        androidBottomInset={androidBottomInset}
        onSaveSchedule={updateSessionAutoEnd}
        onClose={closeScheduleModal}
      />

      <SessionBrandingModal
        visible={isBrandingModalVisible}
        session={activeSession}
        defaultStudioName={authUser?.studioName}
        defaultContact={authUser?.phoneOrZalo}
        androidBottomInset={androidBottomInset}
        themeVersion={themeVersion}
        onSaveBranding={updateSessionBranding}
        onSavePhase3={updateSessionPhase3}
        onShowToast={showToast}
        onClose={closeBrandingModal}
      />

      <DeletingSpinnerModal visible={isDeletingPhotos} count={deletingCount} />

      <FullscreenLoadingModal
        visible={loadingState.visible}
        title={loadingState.title}
        subtitle={loadingState.subtitle}
        icon={
          loadingState.icon === 'google' ? (
            <GoogleBrandIcon size={22} />
          ) : undefined
        }
        themeVersion={themeVersion}
      />

      <ToastBanner toast={toast} />
    </>
  );
};
