import React, { useCallback } from 'react';
import {
  ConnectionGuideModal,
  type ConnectionMode,
} from './ConnectionGuideModal';
import { SelectionMenuModal } from './SelectionMenuModal';
import { CameraOtgPickerModal } from './CameraOtgPickerModal';
import { DeletingSpinnerModal } from './DeletingSpinnerModal';
import { JoinSessionModal } from './JoinSessionModal';
import { SessionSwitcherModal } from './SessionSwitcherModal';
import { SessionScheduleModal } from './SessionScheduleModal';
import { SessionBrandingModal } from './SessionBrandingModal';
import { FullscreenLoadingModal } from './FullscreenLoadingModal';
import { ToastBanner } from './ToastBanner';
import { GoogleBrandIcon } from './Icons';
import type { LoadingOverlayState } from '../hooks/useLoadingOverlay';
import type { CameraCardPhotoItem } from '../lib/usbOtg';
import type {
  ActiveSession,
  AuthUserSummary,
  LocalPhotoItem,
  ToastMessage,
  UpdateSessionBrandingInput,
  UpdateSessionPhase3Input,
  UserEntitlements,
  WifiFtpStatus,
} from '../types';

export interface AppModalsHostProps {
  isProAccount: boolean;
  isActionBusy: boolean;
  themeVersion: number;
  androidBottomInset: number;
  authUser: AuthUserSummary | null;
  entitlements: UserEntitlements;
  sessions: ActiveSession[];
  activeSession: ActiveSession | null;
  recentPhotos: LocalPhotoItem[];
  selectedPhotoIds: string[];
  uploadedPhotoIds: string[];
  isSelectionMenuExpanded: boolean;
  setIsSelectionMenuExpanded: (next: boolean) => void;
  uploading: boolean;
  isDeletingPhotos: boolean;
  deletingCount: number;
  toggleSelectPhoto: (id: string) => void;
  handleSelectAll: () => void;
  handleSelectAllUploaded: () => void;
  clearSelection: () => void;
  handleUploadSelected: (forceNewSession?: boolean) => void;
  handleDeleteSelected: () => void;
  isCameraPickerVisible: boolean;
  setIsCameraPickerVisible: (next: boolean) => void;
  cameraName: string | null;
  cameraCardPhotos: CameraCardPhotoItem[];
  cameraCardTotalCount: number;
  cameraCardUnsyncedCount: number;
  isLoadingCameraPhotos: boolean;
  isSyncingCamera: boolean;
  onUploadHandles: (handles: number[]) => void;
  onSyncUnsynced: (limit: number) => void;
  onSwitchToPhoneGallery: () => void;
  isGuideVisible: boolean;
  setIsGuideVisible: (next: boolean) => void;
  connectionMode: ConnectionMode;
  setConnectionMode: (mode: ConnectionMode) => void;
  wifiFtpStatus: WifiFtpStatus;
  isJoinModalVisible: boolean;
  setIsJoinModalVisible: (next: boolean) => void;
  joiningSession: boolean;
  onJoinCode: (code: string) => Promise<void>;
  isSessionSwitcherVisible: boolean;
  setIsSessionSwitcherVisible: (next: boolean) => void;
  onSelectSession: (id: string) => void;
  onCreateSession: (eventName?: string) => Promise<void>;
  onOpenJoinModal: () => void;
  onEndSession: (id: string) => Promise<void>;
  isScheduleModalVisible: boolean;
  setIsScheduleModalVisible: (next: boolean) => void;
  onSaveSchedule: (sessionId: string, autoEndAt: string | null) => Promise<boolean>;
  isBrandingModalVisible: boolean;
  setIsBrandingModalVisible: (next: boolean) => void;
  onSaveBranding: (input: UpdateSessionBrandingInput) => Promise<boolean>;
  onSavePhase3: (input: UpdateSessionPhase3Input) => Promise<boolean>;
  showToast: (
    type: 'success' | 'error' | 'info',
    message: string,
    durationMs?: number
  ) => void;
  loadingState: LoadingOverlayState;
  toast: ToastMessage | null;
}

/**
 * Consolidates all mobile modal sheets, fullscreen loading overlay, and toast banner.
 */
export const AppModalsHost: React.FC<AppModalsHostProps> = ({
  isProAccount,
  isActionBusy,
  themeVersion,
  androidBottomInset,
  authUser,
  entitlements,
  sessions,
  activeSession,
  recentPhotos,
  selectedPhotoIds,
  uploadedPhotoIds,
  isSelectionMenuExpanded,
  setIsSelectionMenuExpanded,
  uploading,
  isDeletingPhotos,
  deletingCount,
  toggleSelectPhoto,
  handleSelectAll,
  handleSelectAllUploaded,
  clearSelection,
  handleUploadSelected,
  handleDeleteSelected,
  isCameraPickerVisible,
  setIsCameraPickerVisible,
  cameraName,
  cameraCardPhotos,
  cameraCardTotalCount,
  cameraCardUnsyncedCount,
  isLoadingCameraPhotos,
  isSyncingCamera,
  onUploadHandles,
  onSyncUnsynced,
  onSwitchToPhoneGallery,
  isGuideVisible,
  setIsGuideVisible,
  connectionMode,
  setConnectionMode,
  wifiFtpStatus,
  isJoinModalVisible,
  setIsJoinModalVisible,
  joiningSession,
  onJoinCode,
  isSessionSwitcherVisible,
  setIsSessionSwitcherVisible,
  onSelectSession,
  onCreateSession,
  onOpenJoinModal,
  onEndSession,
  isScheduleModalVisible,
  setIsScheduleModalVisible,
  onSaveSchedule,
  isBrandingModalVisible,
  setIsBrandingModalVisible,
  onSaveBranding,
  onSavePhase3,
  showToast,
  loadingState,
  toast,
}) => {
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
      cameraName={cameraName}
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
      onSaveSchedule={onSaveSchedule}
      onClose={closeScheduleModal}
    />

    <SessionBrandingModal
      visible={isBrandingModalVisible}
      session={activeSession}
      defaultStudioName={authUser?.studioName}
      defaultContact={authUser?.phoneOrZalo}
      androidBottomInset={androidBottomInset}
      themeVersion={themeVersion}
      onSaveBranding={onSaveBranding}
      onSavePhase3={onSavePhase3}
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
