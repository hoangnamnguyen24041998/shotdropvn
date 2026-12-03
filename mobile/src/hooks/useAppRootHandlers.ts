import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Alert, FlatList, Platform, StyleSheet } from 'react-native';
import type { UnifiedSubHeaderState } from '../components/AppHeader';
import { PhotoTile } from '../components/PhotoTile';
import {
  startBackgroundSyncService,
  stopBackgroundSyncService,
} from '../lib/usbOtg';
import type { AppTabRoute, SettingsSubRoute } from '../navigation/routes';
import { styles } from '../styles/appStyles';
import { colors } from '../theme/tokens';
import type { ActiveSession, AuthUserSummary, LocalPhotoItem } from '../types';

const handlerStyles = StyleSheet.create({
  tabletRowReverse: {
    flexDirection: 'row-reverse',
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
});

export interface UseAppRootHandlersParams {
  authUser: AuthUserSummary | null;
  isProAccount: boolean;
  activeTab: AppTabRoute;
  setActiveTab: (tab: AppTabRoute) => void;
  setSettingsSubHeader: (sub: UnifiedSubHeaderState | null) => void;
  navigateToSettings: (screen?: SettingsSubRoute) => void;
  sessionListRef: React.RefObject<FlatList<LocalPhotoItem> | null>;
  showToast: (
    type: 'success' | 'error' | 'info',
    message: string,
    duration?: number
  ) => void;
  activeSession: ActiveSession | null;
  recentPhotos: LocalPhotoItem[];
  selectedPhotoIds: string[];
  longPressedPhotoId: string | null;
  setLongPressedPhotoId: (id: string | null) => void;
  uploading: boolean;
  isDeletingPhotos: boolean;
  isActionBusy: boolean;
  isOtgConnected: boolean;
  isWifiFtpEnabled: boolean;
  wifiFtpRunning: boolean;
  offlineQueueCount: number;
  photoTileWidth: number;
  themeVersion: number;
  topSafeInset: number;
  isTabletWide: boolean;
  bottomBarInset: number;
  isPhotoUploaded: (item: LocalPhotoItem) => boolean;
  toggleSelectPhoto: (id: string) => void;
  handleLongPressPhoto: (id: string) => void;
  executeDeletePhotos: (ids: string[]) => Promise<void>;
  uploadPhotosBatch: (
    items: LocalPhotoItem[],
    options?: { forceNewSession?: boolean }
  ) => Promise<void>;
  handlePickUploadPhotos: () => void;
  handlePickFromPhoneGallery: () => Promise<void>;
  handleSyncCameraPhotos: () => Promise<void>;
  syncCameraUnsyncedBatch: (limit: number) => Promise<void>;
  handleImportSelectedCameraHandles: (handles: number[]) => Promise<void>;
  handleRetryFailedWifiPhotos: () => Promise<void>;
  handleRetryOfflineQueue: () => Promise<void>;
  setIsOtgLiveEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  handleConnectUsbOtgCamera: () => Promise<void>;
  handleSelectOtgFolder: () => Promise<void>;
  toggleWifiFtpEnabled: () => void;
  refreshWifiFtpStatus: () => Promise<void>;
  handleEndSession: () => Promise<void>;
  leaveTeamSession: () => Promise<void>;
  joinSessionByCode: (code: string) => Promise<unknown>;
  switchSession: (id: string) => Promise<unknown>;
  createNewSession: (name?: string) => Promise<unknown>;
  endSessionById: (id: string) => Promise<unknown>;
  checkForOtaUpdate: (manual?: boolean) => Promise<void>;
  applyOtaUpdate: () => Promise<void>;
  checkStoreUpdate: () => Promise<void>;
  completeStoreUpdate: () => Promise<void>;
  setIsSelectionMenuExpanded: (v: boolean) => void;
  setIsGuideVisible: (v: boolean) => void;
  setIsSessionSwitcherVisible: (v: boolean) => void;
  setIsJoinModalVisible: (v: boolean) => void;
  setIsScheduleModalVisible: (v: boolean) => void;
  setIsBrandingModalVisible: (v: boolean) => void;
}

export function useAppRootHandlers(params: UseAppRootHandlersParams) {
  const {
    authUser,
    isProAccount,
    activeTab,
    setActiveTab,
    setSettingsSubHeader,
    navigateToSettings,
    sessionListRef,
    showToast,
    activeSession,
    recentPhotos,
    selectedPhotoIds,
    longPressedPhotoId,
    setLongPressedPhotoId,
    uploading,
    isDeletingPhotos,
    isActionBusy,
    isOtgConnected,
    isWifiFtpEnabled,
    wifiFtpRunning,
    offlineQueueCount,
    photoTileWidth,
    themeVersion,
    topSafeInset,
    isTabletWide,
    bottomBarInset,
    isPhotoUploaded,
    toggleSelectPhoto,
    handleLongPressPhoto,
    executeDeletePhotos,
    uploadPhotosBatch,
    handlePickUploadPhotos,
    handlePickFromPhoneGallery,
    handleSyncCameraPhotos,
    syncCameraUnsyncedBatch,
    handleImportSelectedCameraHandles,
    handleRetryFailedWifiPhotos,
    handleRetryOfflineQueue,
    setIsOtgLiveEnabled,
    handleConnectUsbOtgCamera,
    handleSelectOtgFolder,
    toggleWifiFtpEnabled,
    refreshWifiFtpStatus,
    handleEndSession,
    leaveTeamSession,
    joinSessionByCode,
    switchSession,
    createNewSession,
    endSessionById,
    checkForOtaUpdate,
    applyOtaUpdate,
    checkStoreUpdate,
    completeStoreUpdate,
    setIsSelectionMenuExpanded,
    setIsGuideVisible,
    setIsSessionSwitcherVisible,
    setIsJoinModalVisible,
    setIsScheduleModalVisible,
    setIsBrandingModalVisible,
  } = params;

  // Global JS fatal error fallback handler
  useEffect(() => {
    const globalWithErrorUtils = globalThis as unknown as {
      ErrorUtils?: {
        getGlobalHandler?: () =>
          | ((err: unknown, isFatal?: boolean) => void)
          | undefined;
        setGlobalHandler?: (
          fn: (err: unknown, isFatal?: boolean) => void
        ) => void;
      };
    };
    const errorUtils = globalWithErrorUtils.ErrorUtils;
    if (!errorUtils?.setGlobalHandler) return;
    const prev = errorUtils.getGlobalHandler?.();
    errorUtils.setGlobalHandler((err, isFatal) => {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[ShotDropVN] Global JS error:', msg, { isFatal });
      if (isFatal) {
        Alert.alert('Lỗi xử lý', msg || 'Đã xảy ra lỗi ngoài ý muốn.');
        return;
      }
      prev?.(err, isFatal);
    });
    return () => {
      if (prev) errorUtils.setGlobalHandler?.(prev);
    };
  }, []);

  const requireAuth = useCallback(
    (
      message = 'Vui lòng đăng nhập tài khoản để thực hiện chức năng này.'
    ): boolean => {
      if (authUser) return true;
      showToast('info', message, 1500);
      navigateToSettings('auth');
      return false;
    },
    [authUser, navigateToSettings, showToast]
  );

  const selectedPhotoIdSet = useMemo(
    () => new Set(selectedPhotoIds),
    [selectedPhotoIds]
  );

  const longPressedPhotoIdRef = useRef(longPressedPhotoId);
  longPressedPhotoIdRef.current = longPressedPhotoId;

  const handlePressPhotoTile = useCallback(
    (id: string) => {
      if (!requireAuth('Vui lòng đăng nhập để chọn và quản lý ảnh.')) return;
      if (longPressedPhotoIdRef.current === id) {
        setLongPressedPhotoId(null);
        return;
      }
      toggleSelectPhoto(id);
    },
    [requireAuth, setLongPressedPhotoId, toggleSelectPhoto]
  );

  const handleCloseTileOverlay = useCallback(() => {
    setLongPressedPhotoId(null);
  }, [setLongPressedPhotoId]);

  const handleDeleteSinglePhoto = useCallback(
    (id: string) => {
      if (!requireAuth('Vui lòng đăng nhập để xoá ảnh.')) return;
      void executeDeletePhotos([id]);
    },
    [executeDeletePhotos, requireAuth]
  );

  const handleUploadSelected = useCallback(
    async (forceNewSession = false) => {
      if (!requireAuth('Vui lòng đăng nhập để tải ảnh lên phiên chụp.')) return;
      if (forceNewSession && !isProAccount) {
        showToast(
          'info',
          'Tính năng tách & tính nhiều phiên QR song song chỉ dành cho gói Pro.',
          2400
        );
        navigateToSettings('pro_upgrade');
        return;
      }
      const selectedItems = recentPhotos.filter((a) =>
        selectedPhotoIdSet.has(a.id)
      );
      if (selectedItems.length === 0) {
        handlePickUploadPhotos();
        return;
      }
      setIsSelectionMenuExpanded(false);
      await uploadPhotosBatch(selectedItems, { forceNewSession });
    },
    [
      handlePickUploadPhotos,
      isProAccount,
      navigateToSettings,
      recentPhotos,
      requireAuth,
      selectedPhotoIdSet,
      setIsSelectionMenuExpanded,
      showToast,
      uploadPhotosBatch,
    ]
  );

  const handleDeleteSelected = useCallback(() => {
    if (!requireAuth('Vui lòng đăng nhập để xoá ảnh.')) return;
    if (selectedPhotoIds.length === 0) return;
    setIsSelectionMenuExpanded(false);
    void executeDeletePhotos(selectedPhotoIds);
  }, [
    executeDeletePhotos,
    requireAuth,
    selectedPhotoIds,
    setIsSelectionMenuExpanded,
  ]);

  const handleOpenSessionSchedule = useCallback(() => {
    if (!requireAuth('Vui lòng đăng nhập để cài đặt lịch kết thúc phiên.'))
      return;
    if (!activeSession) return;
    if (!isProAccount) {
      showToast(
        'info',
        'Tính năng hẹn giờ tự kết thúc phiên chỉ dành cho gói Pro.',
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

  const handleOpenJoinTeamModal = useCallback(() => {
    if (
      !requireAuth(
        'Vui lòng đăng nhập tài khoản để tham gia chụp chung cùng Team.'
      )
    ) {
      return;
    }
    setIsJoinModalVisible(true);
  }, [requireAuth, setIsJoinModalVisible]);

  const isBackgroundSyncNeeded =
    Platform.OS === 'android' &&
    Boolean(authUser) &&
    (isOtgConnected ||
      (isWifiFtpEnabled && wifiFtpRunning) ||
      offlineQueueCount > 0);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    if (isBackgroundSyncNeeded) {
      const modeLabel = isOtgConnected
        ? 'USB OTG'
        : isWifiFtpEnabled && wifiFtpRunning
          ? 'Wi-Fi FTP'
          : 'Hàng đợi ảnh';
      const title = activeSession
        ? `ShotDropVN • Đang đồng bộ #${activeSession.qr_code_hash}`
        : `ShotDropVN • Đang kết nối ${modeLabel}`;
      const subtitle =
        offlineQueueCount > 0
          ? `Còn ${offlineQueueCount} ảnh chờ mạng — tự đẩy bù khi có sóng`
          : `Giữ ${modeLabel} ổn định khi khóa màn hình`;
      void startBackgroundSyncService(title, subtitle);
    } else {
      void stopBackgroundSyncService();
    }
  }, [
    activeSession,
    isBackgroundSyncNeeded,
    isOtgConnected,
    isWifiFtpEnabled,
    offlineQueueCount,
    wifiFtpRunning,
  ]);

  const renderPhotoTile = useCallback(
    ({ item }: { item: LocalPhotoItem }) =>
      React.createElement(PhotoTile, {
        item,
        tileWidth: photoTileWidth,
        themeVersion,
        isSelected: selectedPhotoIdSet.has(item.id),
        isUploaded: isPhotoUploaded(item),
        isLongPressed: longPressedPhotoId === item.id,
        uploading,
        isDeletingPhotos,
        busy: isActionBusy,
        onPress: handlePressPhotoTile,
        onLongPress: handleLongPressPhoto,
        onCloseOverlay: handleCloseTileOverlay,
        onDeleteSingle: handleDeleteSinglePhoto,
      }),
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

  const rootContainerStyle = useMemo(
    () => [
      styles.safeArea,
      { paddingTop: topSafeInset },
      isTabletWide && handlerStyles.tabletRowReverse,
    ],
    [topSafeInset, isTabletWide]
  );

  const offlineBannerStyle = useMemo(
    () => [
      handlerStyles.offlineBanner,
      {
        backgroundColor: colors.warningSoft,
        borderColor: colors.warningBorder,
      },
    ],
    [themeVersion]
  );

  const offlineTitleStyle = useMemo(
    () => [handlerStyles.offlineTitle, { color: colors.warningDark }],
    [themeVersion]
  );

  const offlineSubtitleStyle = useMemo(
    () => [handlerStyles.offlineSubtitle, { color: colors.textSecondary }],
    [themeVersion]
  );

  const offlineBadgeStyle = useMemo(
    () => [handlerStyles.offlineBadge, { backgroundColor: colors.warningDark }],
    [themeVersion]
  );

  const bottomBarInsets = useMemo(
    () => ({ top: 0, right: 0, bottom: bottomBarInset, left: 0 }),
    [bottomBarInset]
  );

  const bottomBarStyle = useMemo(
    () => ({
      container: {
        zIndex: 120,
        elevation: 14,
      },
      bar: {
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 28,
        elevation: 10,
      },
      label: {
        fontSize: 10.5,
        fontWeight: '600' as const,
        letterSpacing: 0.1,
      },
      activeLabel: {
        fontWeight: '700' as const,
      },
    }),
    [themeVersion]
  );

  const handleOpenSettingsMenu = useCallback(
    () => navigateToSettings('menu'),
    [navigateToSettings]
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
    if (!requireAuth('Vui lòng đăng nhập để kết thúc phiên chụp.')) {
      return;
    }
    void handleEndSession();
  }, [handleEndSession, requireAuth]);

  const handleLeaveTeamSessionPress = useCallback(() => {
    if (!requireAuth('Vui lòng đăng nhập tài khoản.')) {
      return;
    }
    void leaveTeamSession();
  }, [leaveTeamSession, requireAuth]);

  const handleCopyQrSuccess = useCallback(
    (msg: string) => showToast('success', msg, 1800),
    [showToast]
  );

  const handleRetryOfflineQueuePress = useCallback(() => {
    void handleRetryOfflineQueue();
  }, [handleRetryOfflineQueue]);

  const handleToggleOtgLivePress = useCallback(() => {
    if (
      !requireAuth(
        'Vui lòng đăng nhập tài khoản để bật tự động đẩy ảnh USB OTG.'
      )
    ) {
      return;
    }
    setIsOtgLiveEnabled((prev) => !prev);
  }, [requireAuth, setIsOtgLiveEnabled]);

  const handleConnectOtgPress = useCallback(async () => {
    if (
      !requireAuth(
        'Vui lòng đăng nhập tài khoản để kết nối máy ảnh USB OTG.'
      )
    ) {
      return;
    }
    await handleConnectUsbOtgCamera();
  }, [handleConnectUsbOtgCamera, requireAuth]);

  const handleSelectOtgFolderPress = useCallback(async () => {
    if (
      !requireAuth('Vui lòng đăng nhập tài khoản để chọn thư mục USB OTG.')
    ) {
      return;
    }
    await handleSelectOtgFolder();
  }, [handleSelectOtgFolder, requireAuth]);

  const handleSyncCameraPhotosPress = useCallback(() => {
    if (
      !requireAuth(
        'Vui lòng đăng nhập tài khoản để đồng bộ ảnh từ máy ảnh.'
      )
    ) {
      return;
    }
    void handleSyncCameraPhotos();
  }, [handleSyncCameraPhotos, requireAuth]);

  const handleToggleWifiFtpPress = useCallback(() => {
    if (
      !requireAuth('Vui lòng đăng nhập tài khoản để bật máy chủ Wi-Fi FTP.')
    ) {
      return;
    }
    toggleWifiFtpEnabled();
  }, [requireAuth, toggleWifiFtpEnabled]);

  const handleRefreshWifiStatusPress = useCallback(() => {
    if (
      !requireAuth(
        'Vui lòng đăng nhập tài khoản để kiểm tra kết nối Wi-Fi FTP.'
      )
    ) {
      return;
    }
    void refreshWifiFtpStatus();
  }, [refreshWifiFtpStatus, requireAuth]);

  const handleRetryFailedWifiPress = useCallback(() => {
    if (
      !requireAuth('Vui lòng đăng nhập tài khoản để đẩy lại ảnh Wi-Fi FTP.')
    ) {
      return;
    }
    void handleRetryFailedWifiPhotos();
  }, [handleRetryFailedWifiPhotos, requireAuth]);

  const handleOpenGuideModal = useCallback(
    () => setIsGuideVisible(true),
    [setIsGuideVisible]
  );
  const handleJumpToSessionTab = useCallback(
    () => setActiveTab('session'),
    [setActiveTab]
  );
  const handleOpenSessionsModal = useCallback(
    () => setIsSessionSwitcherVisible(true),
    [setIsSessionSwitcherVisible]
  );
  const handleCheckOtaUpdatePress = useCallback(() => {
    void checkForOtaUpdate(true);
  }, [checkForOtaUpdate]);
  const handleApplyOtaUpdatePress = useCallback(() => {
    void applyOtaUpdate();
  }, [applyOtaUpdate]);
  const handleCheckStoreUpdatePress = useCallback(() => {
    void checkStoreUpdate();
  }, [checkStoreUpdate]);
  const handleCompleteStoreUpdatePress = useCallback(() => {
    void completeStoreUpdate();
  }, [completeStoreUpdate]);
  const handleExpandSelectionMenu = useCallback(
    () => setIsSelectionMenuExpanded(true),
    [setIsSelectionMenuExpanded]
  );

  const handleBottomBarChange = useCallback(
    (key: string) => {
      const next = key as AppTabRoute;
      if (next === 'settings' && activeTab === 'settings') {
        navigateToSettings('menu');
        return;
      }
      if (next !== 'settings') {
        setSettingsSubHeader(null);
      }
      setActiveTab(next);
    },
    [activeTab, navigateToSettings, setActiveTab, setSettingsSubHeader]
  );

  const handleBottomBarScrollToTop = useCallback(
    (key: string) => {
      if (key === 'session') {
        sessionListRef.current?.scrollToOffset({
          offset: 0,
          animated: true,
        });
      } else if (key === 'settings') {
        navigateToSettings('menu');
      }
    },
    [navigateToSettings, sessionListRef]
  );

  const handleUploadHandles = useCallback(
    (handles: number[]) => {
      void handleImportSelectedCameraHandles(handles);
    },
    [handleImportSelectedCameraHandles]
  );

  const handleSyncUnsynced = useCallback(
    (limit: number) => {
      void syncCameraUnsyncedBatch(limit);
    },
    [syncCameraUnsyncedBatch]
  );

  const handleSwitchToPhoneGallery = useCallback(() => {
    void handlePickFromPhoneGallery();
  }, [handlePickFromPhoneGallery]);

  const handleJoinCode = useCallback(
    async (code: string) => {
      await joinSessionByCode(code);
    },
    [joinSessionByCode]
  );

  const handleSelectSession = useCallback(
    (id: string) => {
      void switchSession(id);
    },
    [switchSession]
  );

  const handleCreateSession = useCallback(
    async (name?: string) => {
      await createNewSession(name);
    },
    [createNewSession]
  );

  const handleEndSessionModal = useCallback(
    async (id: string) => {
      await endSessionById(id);
    },
    [endSessionById]
  );

  return {
    renderPhotoTile,
    rootContainerStyle,
    offlineBannerStyle,
    offlineTitleStyle,
    offlineSubtitleStyle,
    offlineBadgeStyle,
    bottomBarInsets,
    bottomBarStyle,
    handleUploadSelected,
    handleDeleteSelected,
    handleOpenSessionSchedule,
    handleOpenJoinTeamModal,
    handleOpenSettingsMenu,
    handlePickPhotosFromDeck,
    handleOpenSessionSwitcher,
    handleOpenBranding,
    handleEndActiveSession,
    handleLeaveTeamSessionPress,
    handleCopyQrSuccess,
    handleRetryOfflineQueuePress,
    handleToggleOtgLivePress,
    handleConnectOtgPress,
    handleSelectOtgFolderPress,
    handleSyncCameraPhotosPress,
    handleToggleWifiFtpPress,
    handleRefreshWifiStatusPress,
    handleRetryFailedWifiPress,
    handleOpenGuideModal,
    handleJumpToSessionTab,
    handleOpenSessionsModal,
    handleCheckOtaUpdatePress,
    handleApplyOtaUpdatePress,
    handleCheckStoreUpdatePress,
    handleCompleteStoreUpdatePress,
    handleExpandSelectionMenu,
    handleBottomBarChange,
    handleBottomBarScrollToTop,
    handleUploadHandles,
    handleSyncUnsynced,
    handleSwitchToPhoneGallery,
    handleJoinCode,
    handleSelectSession,
    handleCreateSession,
    handleEndSessionModal,
  };
}
