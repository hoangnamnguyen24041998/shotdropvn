'use client';

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { webBackendConfig } from '@/config/backendConfig';
import {
  getCachedDecodedMedia,
  prefetchDecodedMedia,
  resolveDecodedMedia,
} from '@/lib/mediaCodec';
import {
  loadInitialSessionSnapshot,
  loadSessionPhotosById,
  pollActiveSessionState,
  reactToPhoto,
  subscribeToSessionRealtime,
  trackPhotoDownload,
  trackSessionView,
  type PhotoRecord,
  type SessionRecord,
  type SessionSnapshot,
} from '@/services/sessionRepository';
import {
  canShareImageFiles,
  detectAppleTouchDevice,
  triggerBlobDownload,
} from '@/lib/iosSaveToAlbum';
import {
  getCachedFilteredMedia,
  renderFilteredMediaAsset,
  type PhotoFilterId,
} from '@/lib/photoFilters';
import {
  applyWatermarkToBlob,
  resolveEffectiveWatermarkText,
  resolveStudioContactAction,
  type WatermarkConfig,
} from '@/lib/watermarkRenderer';
import {
  applyEventFrameToBlob,
  type EventFrameConfig,
} from '@/lib/eventFrameRenderer';
import { buildZipBlob } from '@/lib/zipExporter';
import type { FaceMatchSensitivity } from '@/lib/faceSearch';
import { DecodedPhotoImg } from '@/components/DecodedPhotoImg';
import {
  ArchiveZipIcon,
  ChatWishIcon,
  CheckIcon,
  CloseIcon,
  DownloadIcon,
  ExternalArrowIcon,
  FaceScanIcon,
  GridLayoutIcon,
  HeartIcon,
  RefreshIcon,
  StripCollageIcon,
  TvScreenIcon,
} from '@/components/WebIcons';
import { GalleryStatusCard } from '@/components/GalleryStatusCard';
import { WebEmptySessionView } from '@/components/WebEmptySessionView';
import { ShareLinkButton } from '@/components/ShareLinkButton';
import { SessionPinGate } from '@/components/SessionPinGate';
import type { IosSaveSheetState } from '@/components/IosSaveSheetModal';

const PhotoLightboxModal = dynamic(
  () =>
    import('@/components/PhotoLightboxModal').then(
      (m) => m.PhotoLightboxModal
    ),
  { ssr: false }
);

const IosSaveSheetModal = dynamic(
  () =>
    import('@/components/IosSaveSheetModal').then((m) => m.IosSaveSheetModal),
  { ssr: false }
);

const SelfieFaceSearchModal = dynamic(
  () =>
    import('@/components/SelfieFaceSearchModal').then(
      (m) => m.SelfieFaceSearchModal
    ),
  { ssr: false }
);

const PhotostripModal = dynamic(
  () =>
    import('@/components/PhotostripModal').then((m) => m.PhotostripModal),
  { ssr: false }
);

const GuestWishModal = dynamic(
  () => import('@/components/GuestWishModal').then((m) => m.GuestWishModal),
  { ssr: false }
);

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const current = nextIndex++;
      results[current] = await worker(items[current], current);
    }
  }

  const workerCount = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workerCount }, runWorker));
  return results;
}

type Session = SessionRecord;
type Photo = PhotoRecord;

interface PhotoGridCardProps {
  photo: Photo;
  index: number;
  displayNumber: number;
  isNew: boolean;
  isDownloading: boolean;
  isImageLoaded: boolean;
  isSelected: boolean;
  selectionMode: boolean;
  isAppleMobile: boolean;
  isHearted: boolean;
  watermarkText?: string | null;
  onImageLoaded: (photoId: string) => void;
  onCardPress: (photoId: string) => void;
  onHeart: (photoId: string) => void;
  onDownload: (imageUrl: string, filename: string, photoId: string) => void;
}

const PhotoGridCard = memo(function PhotoGridCard({
  photo,
  index,
  displayNumber,
  isNew,
  isDownloading,
  isImageLoaded,
  isSelected,
  selectionMode,
  isAppleMobile,
  isHearted,
  watermarkText,
  onImageLoaded,
  onCardPress,
  onHeart,
  onDownload,
}: PhotoGridCardProps) {
  const isAboveFold = index < 4;
  const handleDecoded = useCallback(() => {
    onImageLoaded(photo.id);
  }, [onImageLoaded, photo.id]);

  return (
    <article
      className={`group relative break-inside-avoid rounded-2xl overflow-hidden bg-stone-200/80 border transition-[border-color,box-shadow] duration-300 animate-slide-up-fade ${
        selectionMode && isSelected
          ? 'border-emerald-600 ring-3 ring-emerald-500/35 shadow-md'
          : isNew
            ? 'border-emerald-500 ring-3 ring-emerald-500/25 shadow-lg'
            : 'border-stone-200/90 hover:border-stone-300 shadow-2xs'
      }`}
      style={{
        animationDelay: `${Math.min(index * 30, 260)}ms`,
        contentVisibility: 'auto',
        containIntrinsicSize: '260px 320px',
      }}
    >
      <button
        type="button"
        aria-label={
          selectionMode
            ? `${isSelected ? 'Bỏ chọn' : 'Chọn'} ảnh số ${displayNumber}`
            : `Xem phóng to ảnh số ${displayNumber}`
        }
        aria-pressed={selectionMode ? isSelected : undefined}
        onClick={() => onCardPress(photo.id)}
        className="w-full block text-left cursor-pointer relative min-h-[180px] overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-inset"
      >
        {!isImageLoaded && (
          <div className="absolute inset-0 z-10 bg-stone-200/85 flex items-center justify-center overflow-hidden">
            <div className="absolute inset-0 bg-linear-to-r from-transparent via-white/50 to-transparent animate-shimmer" />
            <ShotDropLogoSpinner size="sm" label="Loading" />
          </div>
        )}

        {isNew && (
          <span className="absolute top-2.5 left-2.5 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-600 text-white shadow-sm">
            MỚI VỪA CHỤP
          </span>
        )}

        {selectionMode && (
          <span
            className={`absolute top-2.5 right-2.5 z-20 w-7 h-7 rounded-full border-2 flex items-center justify-center shadow-sm transition-colors ${
              isSelected
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-black/45 border-white/85 text-transparent'
            }`}
          >
            <CheckIcon className="w-4 h-4" />
          </span>
        )}

        <DecodedPhotoImg
          src={photo.thumb_url || photo.image_url}
          alt={`Ảnh sự kiện ${displayNumber}`}
          filenameHint={`shotdrop_${photo.id}.jpg`}
          loading={isAboveFold || isNew ? 'eager' : 'lazy'}
          priority={isAboveFold || isNew ? 'high' : 'normal'}
          variant="grid"
          onDecoded={handleDecoded}
          className={`w-full h-auto object-cover block transition-[opacity,transform] duration-300 group-hover:scale-[1.015] ${
            isImageLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-black/60 via-black/20 to-transparent"
        />

        {!selectionMode && watermarkText && isImageLoaded && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 right-2.5 z-10 max-w-[65%] truncate px-2 py-0.5 rounded-full bg-black/35 text-white/85 text-[10px] font-bold backdrop-blur-2xs"
          >
            {watermarkText}
          </span>
        )}
      </button>

      <span className="pointer-events-none absolute bottom-3 left-3 z-20 text-[11px] font-bold text-white/90 tabular-nums drop-shadow-xs">
        #{String(displayNumber).padStart(2, '0')}
      </span>

      {!selectionMode && (
        <div className="absolute bottom-2.5 right-2.5 z-20 flex items-center gap-1.5">
          <button
            type="button"
            aria-label={`Thả tim ảnh số ${displayNumber}`}
            onClick={(e) => {
              e.stopPropagation();
              onHeart(photo.id);
            }}
            className={`min-h-[40px] px-2.5 py-2 rounded-full backdrop-blur-xs flex items-center gap-1 text-xs font-extrabold shadow-sm transition active:scale-95 cursor-pointer tabular-nums ${
              isHearted
                ? 'bg-rose-500 text-white'
                : 'bg-stone-950/75 hover:bg-black text-white/90'
            }`}
          >
            <HeartIcon filled={isHearted} className="w-3.5 h-3.5" />
            {(photo.heart_count ?? 0) > 0 && (
              <span>{photo.heart_count}</span>
            )}
          </button>

          <button
            type="button"
            aria-label={
              isAppleMobile
                ? `Lưu ảnh số ${displayNumber} vào Album`
                : `Tải ảnh số ${displayNumber} về máy`
            }
            onClick={(e) => {
              e.stopPropagation();
              onDownload(photo.image_url, `shotdrop_${photo.id}.jpg`, photo.id);
            }}
            disabled={isDownloading}
            className="min-h-[40px] bg-stone-950/85 hover:bg-black text-white text-xs font-bold px-3.5 py-2 rounded-full backdrop-blur-xs flex items-center gap-1.5 shadow-sm transition-[background-color,transform,opacity] active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {isDownloading ? (
              <>
                <span className="w-3.5 h-3.5 rounded-full border-2 border-white/35 border-t-white animate-spin" />
                <span>Đang tải</span>
              </>
            ) : (
              <>
                <DownloadIcon className="w-3.5 h-3.5" />
                <span>{isAppleMobile ? 'Lưu ảnh' : 'Tải ảnh'}</span>
              </>
            )}
          </button>
        </div>
      )}
    </article>
  );
});

/**
 * Branded ShotDropVN Logo Spinner ("Loading...")
 * Uses the synchronized /icon.png inside an orbital spinning ring.
 */
function ShotDropLogoSpinner({
  label = 'Loading',
  sublabel,
  size = 'md',
}: {
  label?: string;
  sublabel?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const boxClass =
    size === 'lg'
      ? 'w-18 h-18'
      : size === 'sm'
        ? 'w-11 h-11'
        : 'w-14 h-14';
  const imgSize = size === 'lg' ? 44 : size === 'sm' ? 26 : 34;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center gap-2.5 select-none"
    >
      <div className={`relative flex items-center justify-center ${boxClass}`}>
        {/* Outer static subtle track */}
        <div className="absolute inset-0 rounded-full border-2 border-stone-200/90" />
        {/* Spinning dual-tone ring (Ink #111110 + Live Emerald #16A34A) */}
        <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-[#16A34A] border-r-[#111110] animate-spin motion-reduce:animate-none" />
        {/* Center ShotDropVN Logo */}
        <Image
          src="/icon.png"
          alt="ShotDropVN Logo"
          width={imgSize}
          height={imgSize}
          loading="eager"
          unoptimized
          className="rounded-xl shadow-xs animate-logo-pulse relative z-10"
        />
      </div>

      {label && (
        <div className="flex flex-col items-center gap-0.5">
          <div className="inline-flex items-center gap-1 text-xs sm:text-sm font-extrabold tracking-tight text-stone-900">
            <span>{label}</span>
            <span className="inline-flex gap-0.5 ml-0.5" aria-hidden="true">
              <span
                className="w-1 h-1 rounded-full bg-emerald-600 animate-pulse"
                style={{ animationDelay: '0ms' }}
              />
              <span
                className="w-1 h-1 rounded-full bg-emerald-600 animate-pulse"
                style={{ animationDelay: '150ms' }}
              />
              <span
                className="w-1 h-1 rounded-full bg-emerald-600 animate-pulse"
                style={{ animationDelay: '300ms' }}
              />
            </span>
          </div>
          {sublabel && (
            <p className="text-xs font-medium text-stone-600 text-center max-w-xs leading-relaxed">
              {sublabel}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Full-page Branded Skeleton with Logo Spinner + Shimmering Masonry Cards
 */
function ShotDropLoadingSkeleton({ hash }: { hash?: string }) {
  const heights = [
    'h-60',
    'h-76',
    'h-52',
    'h-72',
    'h-64',
    'h-56',
    'h-68',
    'h-60',
  ];

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#111110]">
      {/* Sticky Top Header Skeleton */}
      <header className="sticky top-0 z-30 bg-[#F7F7F5]/90 backdrop-blur-md border-b border-stone-200/80">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Image
              src="/icon.png"
              alt="ShotDropVN"
              width={30}
              height={30}
              loading="eager"
              unoptimized
              className="w-7.5 h-7.5 rounded-lg shrink-0"
            />
            <span className="font-extrabold text-sm sm:text-base text-stone-900 tracking-tight">
              {hash ? `Phiên chụp #${hash}` : 'ShotDropVN Live'}
            </span>
          </div>
          <div className="h-6 w-20 rounded-full bg-stone-200/90 animate-pulse" />
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-3 sm:px-6 py-6">
        {/* Prominent Center Logo Spinner Banner */}
        <div className="mb-6 py-6 px-4 rounded-2xl bg-white border border-stone-200/90 shadow-2xs flex flex-col items-center justify-center">
          <ShotDropLogoSpinner
            size="md"
            label="Loading"
            sublabel="Đang kết nối phiên chụp và tải danh sách ảnh chất lượng gốc..."
          />
        </div>

        {/* Masonry Shimmer Skeleton Grid with Watermark Logo */}
        <div className="columns-2 sm:columns-3 md:columns-4 gap-3 sm:gap-4 space-y-3 sm:space-y-4">
          {heights.map((hClass, idx) => (
            <div
              key={idx}
              className={`${hClass} w-full rounded-2xl bg-stone-200/75 border border-stone-200/90 overflow-hidden relative break-inside-avoid flex items-center justify-center`}
            >
              {/* Shimmer wave */}
              <div className="absolute inset-0 bg-linear-to-r from-transparent via-white/55 to-transparent animate-shimmer" />
              {/* Subtle centered logo watermark */}
              <div className="flex flex-col items-center gap-1.5 opacity-40">
                <Image
                  src="/icon.png"
                  alt="Loading placeholder"
                  width={28}
                  height={28}
                  loading="eager"
                  unoptimized
                  className="rounded-lg grayscale"
                />
                <span className="text-[10px] font-bold tracking-wider uppercase text-stone-700">
                  Loading...
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SessionGalleryClient({
  hash,
  initialSnapshot = null,
}: {
  hash?: string;
  initialSnapshot?: SessionSnapshot | null;
}) {
  const [session, setSession] = useState<Session | null>(
    () => initialSnapshot?.session ?? null
  );
  const [photos, setPhotos] = useState<Photo[]>(
    () => initialSnapshot?.photos ?? []
  );
  const [loading, setLoading] = useState<boolean>(
    () => initialSnapshot === null
  );
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [newlyAddedId, setNewlyAddedId] = useState<string | null>(null);
  const [loadedMap, setLoadedMap] = useState<Record<string, boolean>>({});
  const [isLargeGrid, setIsLargeGrid] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [sessionJustEndedNotice, setSessionJustEndedNotice] = useState<boolean>(false);
  const [activeFilter, setActiveFilter] = useState<PhotoFilterId>('original');
  const [filterIntensity, setFilterIntensity] = useState<number>(85);
  const [pinUnlockedIds, setPinUnlockedIds] = useState<Record<string, boolean>>(
    {}
  );
  const [isFaceSearchOpen, setIsFaceSearchOpen] = useState<boolean>(false);
  const [faceMatchedIds, setFaceMatchedIds] = useState<string[] | null>(null);
  const [faceSensitivity, setFaceSensitivity] =
    useState<FaceMatchSensitivity>('balanced');
  const [zipExporting, setZipExporting] = useState<boolean>(false);
  const [isPhotostripOpen, setIsPhotostripOpen] = useState<boolean>(false);
  const [wishTargetPhotoId, setWishTargetPhotoId] = useState<string | null>(null);
  const [isWishModalOpen, setIsWishModalOpen] = useState<boolean>(false);
  const [heartedMap, setHeartedMap] = useState<Record<string, boolean>>({});

  const selectLightboxPhoto = useCallback((photoId: string | null) => {
    setActivePhotoId(photoId);
    setActiveFilter('original');
  }, []);

  // iPhone / iPad Photo Library save support (hydration-safe via useSyncExternalStore)
  const emptySubscribe = useCallback(() => () => {}, []);
  const isAppleMobile = useSyncExternalStore(
    emptySubscribe,
    detectAppleTouchDevice,
    () => false
  );
  const [iosSaveSheet, setIosSaveSheet] = useState<IosSaveSheetState | null>(
    null
  );
  const [selectionMode, setSelectionMode] = useState<boolean>(false);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const [batchSaving, setBatchSaving] = useState<boolean>(false);
  const [saveToast, setSaveToast] = useState<{
    status: 'saving' | 'saved' | 'error';
    message: string;
  } | null>(null);
  const saveToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyLinkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const newlyAddedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const knownPhotoIdsRef = useRef<Set<string>>(
    new Set((initialSnapshot?.photos ?? []).map((p) => p.id))
  );
  const hydratedHashRef = useRef<string | undefined>(
    initialSnapshot !== null ? hash : undefined
  );
  const isRealtimeLiveRef = useRef<boolean>(false);
  const fileCacheRef = useRef<Map<string, File>>(new Map());

  const dismissSaveToast = useCallback(() => {
    if (saveToastTimerRef.current) {
      clearTimeout(saveToastTimerRef.current);
      saveToastTimerRef.current = null;
    }
    setSaveToast(null);
  }, []);

  const showSaveToast = useCallback(
    (
      status: 'saving' | 'saved' | 'error',
      message: string,
      autoHideMs?: number
    ) => {
      if (saveToastTimerRef.current) {
        clearTimeout(saveToastTimerRef.current);
        saveToastTimerRef.current = null;
      }
      setSaveToast({ status, message });
      if (autoHideMs && autoHideMs > 0) {
        saveToastTimerRef.current = setTimeout(() => {
          setSaveToast(null);
          saveToastTimerRef.current = null;
        }, autoHideMs);
      }
    },
    []
  );

  const flashNewlyAddedPhoto = useCallback((photoId: string) => {
    if (newlyAddedTimerRef.current) {
      clearTimeout(newlyAddedTimerRef.current);
    }
    setNewlyAddedId(photoId);
    newlyAddedTimerRef.current = setTimeout(() => {
      setNewlyAddedId((curr) => (curr === photoId ? null : curr));
      newlyAddedTimerRef.current = null;
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (saveToastTimerRef.current) {
        clearTimeout(saveToastTimerRef.current);
      }
      if (copyLinkTimerRef.current) {
        clearTimeout(copyLinkTimerRef.current);
      }
      if (newlyAddedTimerRef.current) {
        clearTimeout(newlyAddedTimerRef.current);
      }
    };
  }, []);

  const handleCopyLink = useCallback(async () => {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      if (copyLinkTimerRef.current) {
        clearTimeout(copyLinkTimerRef.current);
      }
      copyLinkTimerRef.current = setTimeout(() => {
        setCopiedLink(false);
        copyLinkTimerRef.current = null;
      }, 2400);
    } catch {
      showSaveToast('error', 'Không sao chép được link album.', 2400);
    }
  }, [showSaveToast]);

  const sessionEndedAtValue = session?.ended_at ?? null;
  const formattedEndTime = useMemo(() => {
    if (!sessionEndedAtValue) return null;
    try {
      const d = new Date(sessionEndedAtValue);
      return d.toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
      });
    } catch {
      return null;
    }
  }, [sessionEndedAtValue]);

  const markImageLoaded = useCallback((photoId: string) => {
    setLoadedMap((prev) =>
      prev[photoId] ? prev : { ...prev, [photoId]: true }
    );
  }, []);

  // Derive active PIN gate state (per browser tab sessionStorage + in-memory state)
  const currentSessionId = session?.id ?? null;
  const isPinRequired = Boolean(session?.pin_required);
  const isPinUnlocked = useMemo(() => {
    if (!currentSessionId || !isPinRequired) return true;
    if (pinUnlockedIds[currentSessionId]) return true;
    return false;
  }, [currentSessionId, isPinRequired, pinUnlockedIds]);

  // Restore tab-scoped PIN unlock from sessionStorage on client mount
  useEffect(() => {
    if (!currentSessionId || !isPinRequired || pinUnlockedIds[currentSessionId]) {
      return;
    }
    try {
      if (
        typeof window !== 'undefined' &&
        window.sessionStorage.getItem(`shotdrop_pin_ok_${currentSessionId}`) ===
          '1'
      ) {
        setPinUnlockedIds((prev) => ({ ...prev, [currentSessionId]: true }));
        void loadSessionPhotosById(currentSessionId).then((loaded) => {
          knownPhotoIdsRef.current = new Set(loaded.map((p) => p.id));
          setPhotos(loaded);
          for (const p of loaded.slice(0, 4)) {
            prefetchDecodedMedia(
              p.thumb_url || p.image_url,
              `shotdrop_${p.id}.jpg`,
              'high'
            );
          }
        });
      }
    } catch {
      // Ignore storage access restriction
    }
  }, [currentSessionId, isPinRequired, pinUnlockedIds]);

  const handlePinUnlocked = useCallback(() => {
    if (!currentSessionId) return;
    try {
      window.sessionStorage.setItem(`shotdrop_pin_ok_${currentSessionId}`, '1');
    } catch {
      // Ignore storage restriction
    }
    setPinUnlockedIds((prev) => ({ ...prev, [currentSessionId]: true }));
    void loadSessionPhotosById(currentSessionId).then((loaded) => {
      knownPhotoIdsRef.current = new Set(loaded.map((p) => p.id));
      setPhotos(loaded);
      for (const p of loaded.slice(0, 4)) {
        prefetchDecodedMedia(
          p.thumb_url || p.image_url,
          `shotdrop_${p.id}.jpg`,
          'high'
        );
      }
    });
  }, [currentSessionId]);

  // Track unique session view once per browser tab when album is visible
  useEffect(() => {
    if (!currentSessionId || !isPinUnlocked) return;
    if (session?.is_active === false || Boolean(session?.ended_at)) return;
    const key = `shotdrop_viewed_${currentSessionId}`;
    try {
      if (window.sessionStorage.getItem(key) === '1') return;
      window.sessionStorage.setItem(key, '1');
    } catch {
      // Proceed even if sessionStorage is unavailable
    }
    void trackSessionView(currentSessionId);
  }, [currentSessionId, isPinUnlocked, session?.ended_at, session?.is_active]);

  const watermarkConfig = useMemo<WatermarkConfig>(
    () => ({
      enabled: Boolean(session?.watermark_enabled),
      text: resolveEffectiveWatermarkText(session ?? {}),
      position: session?.watermark_position ?? 'bottom-right',
    }),
    [session]
  );

  const watermarkCacheKey = watermarkConfig.enabled
    ? `wm:${watermarkConfig.position}:${watermarkConfig.text}`
    : 'wm:off';

  const eventFrameConfig = useMemo<EventFrameConfig>(
    () => ({
      enabled:
        Boolean(session?.event_frame_enabled) &&
        (session?.event_frame_preset ?? 'none') !== 'none',
      preset: session?.event_frame_preset ?? 'none',
      customFrameUrl: session?.event_frame_url,
      eventName: session?.event_name,
      brandName: session?.brand_name,
      qrHash: session?.qr_code_hash,
    }),
    [session]
  );

  const eventFrameCacheKey = eventFrameConfig.enabled
    ? `ef:${eventFrameConfig.preset}:${eventFrameConfig.customFrameUrl ?? ''}`
    : 'ef:off';

  const handleHeartPhoto = useCallback(
    async (photoId: string) => {
      if (!session?.id || heartedMap[photoId]) return;
      setHeartedMap((prev) => ({ ...prev, [photoId]: true }));
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === photoId
            ? { ...p, heart_count: (p.heart_count ?? 0) + 1 }
            : p
        )
      );
      const res = await reactToPhoto(session.id, photoId, false);
      if (res) {
        setPhotos((prev) =>
          prev.map((p) =>
            p.id === photoId
              ? {
                  ...p,
                  heart_count: res.heart_count,
                  retouch_requested: res.retouch_requested,
                  retouch_status: res.retouch_status,
                }
              : p
          )
        );
      }
    },
    [heartedMap, session?.id]
  );

  const handleRequestRetouch = useCallback(
    async (photoId: string) => {
      if (!session?.id) return;
      setHeartedMap((prev) => ({ ...prev, [photoId]: true }));
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === photoId
            ? {
                ...p,
                retouch_requested: true,
                retouch_status:
                  p.retouch_status === 'retouched' ? 'retouched' : 'requested',
              }
            : p
        )
      );
      const res = await reactToPhoto(session.id, photoId, true);
      if (res) {
        setPhotos((prev) =>
          prev.map((p) =>
            p.id === photoId
              ? {
                  ...p,
                  heart_count: res.heart_count,
                  retouch_requested: res.retouch_requested,
                  retouch_status: res.retouch_status,
                }
              : p
          )
        );
      }
      showSaveToast('saved', 'Đã gửi yêu cầu ưu tiên Retouch tới Studio!', 2600);
    },
    [session?.id, showSaveToast]
  );

  const studioContactAction = useMemo(
    () => resolveStudioContactAction(session?.brand_contact),
    [session?.brand_contact]
  );

  const visiblePhotos = useMemo(() => {
    if (faceMatchedIds === null) return photos;
    const rank = new Map<string, number>();
    faceMatchedIds.forEach((id, idx) => rank.set(id, idx));
    return photos
      .filter((p) => rank.has(p.id))
      .sort((a, b) => (rank.get(a.id) ?? 9999) - (rank.get(b.id) ?? 9999));
  }, [faceMatchedIds, photos]);

  const activePhotoIndex = useMemo(
    () =>
      activePhotoId
        ? visiblePhotos.findIndex((p) => p.id === activePhotoId)
        : -1,
    [activePhotoId, visiblePhotos]
  );

  const activePhoto =
    activePhotoIndex >= 0 ? visiblePhotos[activePhotoIndex] : null;

  const getCachedOrFetchFile = useCallback(
    async (
      imageUrl: string,
      preferredName?: string,
      filterId: PhotoFilterId = 'original',
      intensity: number = 85
    ): Promise<File> => {
      const cacheKey = `${imageUrl}::${filterId}::${intensity}::${watermarkCacheKey}::${eventFrameCacheKey}`;
      const existing = fileCacheRef.current.get(cacheKey);
      if (existing) return existing;

      const decoded = await resolveDecodedMedia(imageUrl, preferredName, {
        priority: 'high',
      });
      const rendered = await renderFilteredMediaAsset(
        decoded,
        filterId,
        intensity
      );
      const framedAsset = eventFrameConfig.enabled
        ? await applyEventFrameToBlob(
            rendered.blob,
            rendered.file.name,
            eventFrameConfig
          )
        : rendered;
      const finalAsset = watermarkConfig.enabled
        ? await applyWatermarkToBlob(
            framedAsset.blob,
            framedAsset.file.name,
            watermarkConfig
          )
        : framedAsset;

      if (fileCacheRef.current.size >= 24) {
        const oldestKey = fileCacheRef.current.keys().next().value;
        if (oldestKey) fileCacheRef.current.delete(oldestKey);
      }
      fileCacheRef.current.set(cacheKey, finalAsset.file);
      return finalAsset.file;
    },
    [eventFrameCacheKey, eventFrameConfig, watermarkCacheKey, watermarkConfig]
  );

  const activePhotoUrl = activePhoto?.image_url ?? null;
  const isLightboxOpen = Boolean(activePhoto);

  // Pre-warm currently opened Lightbox image on iPhone/iPad (debounced on filter slider changes)
  // so tapping Save fires navigator.share() synchronously within user gesture
  useEffect(() => {
    if (!isAppleMobile || !activePhotoId || !activePhotoUrl) return;
    const cacheKey = `${activePhotoUrl}::${activeFilter}::${filterIntensity}::${watermarkCacheKey}`;
    if (fileCacheRef.current.has(cacheKey)) return;

    const delayMs = activeFilter === 'original' ? 0 : 280;
    const timer = window.setTimeout(() => {
      void getCachedOrFetchFile(
        activePhotoUrl,
        `shotdrop_${activePhotoId}.jpg`,
        activeFilter,
        filterIntensity
      ).catch(() => undefined);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [
    activeFilter,
    activePhotoId,
    activePhotoUrl,
    filterIntensity,
    getCachedOrFetchFile,
    isAppleMobile,
    watermarkCacheKey,
  ]);

  const closeIosSaveSheet = useCallback(() => {
    setIosSaveSheet((prev) => {
      if (prev?.isBlobPreview) {
        window.URL.revokeObjectURL(prev.previewSrc);
      }
      return null;
    });
  }, []);

  const handlePrevPhoto = useCallback(() => {
    if (visiblePhotos.length <= 1 || activePhotoIndex < 0) return;
    const prevIdx =
      (activePhotoIndex - 1 + visiblePhotos.length) % visiblePhotos.length;
    selectLightboxPhoto(visiblePhotos[prevIdx].id);
  }, [activePhotoIndex, selectLightboxPhoto, visiblePhotos]);

  const handleNextPhoto = useCallback(() => {
    if (visiblePhotos.length <= 1 || activePhotoIndex < 0) return;
    const nextIdx = (activePhotoIndex + 1) % visiblePhotos.length;
    selectLightboxPhoto(visiblePhotos[nextIdx].id);
  }, [activePhotoIndex, selectLightboxPhoto, visiblePhotos]);

  // Keyboard navigation for Lightbox Modal (Escape, ArrowLeft, ArrowRight)
  useEffect(() => {
    if (!activePhotoId) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        selectLightboxPhoto(null);
      } else if (e.key === 'ArrowLeft') {
        handlePrevPhoto();
      } else if (e.key === 'ArrowRight') {
        handleNextPhoto();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePhotoId, handleNextPhoto, handlePrevPhoto, selectLightboxPhoto]);

  // Lock background page scroll while Lightbox is open so mobile gestures scroll the modal smoothly
  useEffect(() => {
    if (!isLightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isLightboxOpen]);

  // Preload adjacent Lightbox photos (prev & next) at low priority so swiping is instant
  useEffect(() => {
    if (activePhotoIndex < 0 || visiblePhotos.length <= 1) return;
    const nextPhoto = visiblePhotos[(activePhotoIndex + 1) % visiblePhotos.length];
    const prevPhoto =
      visiblePhotos[
        (activePhotoIndex - 1 + visiblePhotos.length) % visiblePhotos.length
      ];
    if (nextPhoto) {
      prefetchDecodedMedia(
        nextPhoto.image_url,
        `shotdrop_${nextPhoto.id}.jpg`,
        'low'
      );
    }
    if (prevPhoto && prevPhoto.id !== nextPhoto?.id) {
      prefetchDecodedMedia(
        prevPhoto.image_url,
        `shotdrop_${prevPhoto.id}.jpg`,
        'low'
      );
    }
  }, [activePhotoIndex, visiblePhotos]);

  // 1. Initial Fetch through configured Storage/DB Repository (skipped when SSR prefetched)
  useEffect(() => {
    if (hydratedHashRef.current === hash && initialSnapshot !== null) {
      hydratedHashRef.current = undefined;
      // Immediately warm the first 4 above-the-fold grid thumbnails at high priority
      for (const p of (initialSnapshot.photos ?? []).slice(0, 4)) {
        prefetchDecodedMedia(
          p.thumb_url || p.image_url,
          `shotdrop_${p.id}.jpg`,
          'high'
        );
      }
      return;
    }

    let isMounted = true;

    async function loadInitial() {
      try {
        setLoading(true);
        const snapshot = await loadInitialSessionSnapshot(hash);
        if (!isMounted) return;
        knownPhotoIdsRef.current = new Set(snapshot.photos.map((p) => p.id));
        setSession(snapshot.session);
        setPhotos(snapshot.photos);
        for (const p of snapshot.photos.slice(0, 4)) {
          prefetchDecodedMedia(
            p.thumb_url || p.image_url,
            `shotdrop_${p.id}.jpg`,
            'high'
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    void loadInitial();

    return () => {
      isMounted = false;
    };
  }, [hash, initialSnapshot]);

  const sessionId = session?.id;
  const sessionIsActive = session?.is_active;
  const sessionEndedAt = session?.ended_at;

  // 2. Realtime Subscription + Polling Fallback (configurable via webBackendConfig)
  useEffect(() => {
    let isMounted = true;

    const mergeSessionIfChanged = (next: Session) => {
      setSession((prev) => {
        if (
          prev &&
          prev.id === next.id &&
          prev.event_name === next.event_name &&
          prev.qr_code_hash === next.qr_code_hash &&
          prev.is_active === next.is_active &&
          prev.ended_at === next.ended_at &&
          prev.pin_required === next.pin_required &&
          prev.brand_name === next.brand_name &&
          prev.brand_contact === next.brand_contact &&
          prev.watermark_enabled === next.watermark_enabled &&
          prev.watermark_text === next.watermark_text &&
          prev.watermark_position === next.watermark_position
        ) {
          return prev;
        }
        return prev ? { ...prev, ...next } : next;
      });
    };

    const applyFreshPhotos = (freshPhotos: Photo[]) => {
      const prevIds = knownPhotoIdsRef.current;
      const remoteIds = new Set(freshPhotos.map((p) => p.id));
      const incoming = freshPhotos.filter((p) => !prevIds.has(p.id));
      let wasRemoved = false;
      for (const id of prevIds) {
        if (!remoteIds.has(id)) {
          wasRemoved = true;
          break;
        }
      }
      if (incoming.length === 0 && !wasRemoved) return;

      knownPhotoIdsRef.current = remoteIds;
      setPhotos(freshPhotos);
      if (incoming.length > 0) {
        flashNewlyAddedPhoto(incoming[0].id);
      }
    };

    const resetSessionView = () => {
      knownPhotoIdsRef.current = new Set();
      setSession(null);
      setPhotos([]);
      setActivePhotoId(null);
      setSessionJustEndedNotice(false);
    };

    let lastPollAt = Date.now();
    const pollInterval = setInterval(async () => {
      // When Supabase Realtime WebSocket is healthy, relax fallback poll to every 15s
      // to avoid hammering the database while still guaranteeing eventual consistency.
      const now = Date.now();
      const minGap = isRealtimeLiveRef.current
        ? 15000
        : webBackendConfig.customRest.pollIntervalMs;
      if (now - lastPollAt < minGap - 100) return;
      lastPollAt = now;

      try {
        const update = await pollActiveSessionState(sessionId, hash, {
          skipPhotos: !isPinUnlocked,
        });
        if (!isMounted || !update) return;

        if (update.sessionEnded) {
          resetSessionView();
          return;
        }

        if (update.session) {
          mergeSessionIfChanged(update.session);
        }
        if (update.photos && isPinUnlocked) {
          applyFreshPhotos(update.photos);
        }
      } catch {
        // Ignore transient network glitch
      }
    }, Math.min(webBackendConfig.customRest.pollIntervalMs, 2500));

    const unsubscribeRealtime = sessionId
      ? subscribeToSessionRealtime(
          {
            id: sessionId,
            is_active: sessionIsActive,
            ended_at: sessionEndedAt,
          },
          {
            onPhotoInsert: (newPhoto) => {
              if (!isPinUnlocked) return;
              if (knownPhotoIdsRef.current.has(newPhoto.id)) return;
              knownPhotoIdsRef.current.add(newPhoto.id);
              // Start downloading & decoding the newly captured camera shot thumbnail immediately
              prefetchDecodedMedia(
                newPhoto.thumb_url || newPhoto.image_url,
                `shotdrop_${newPhoto.id}.jpg`,
                'high'
              );
              setPhotos((prev) => {
                if (prev.some((p) => p.id === newPhoto.id)) return prev;
                return [newPhoto, ...prev];
              });
              flashNewlyAddedPhoto(newPhoto.id);
            },
            onPhotoDelete: (photoId) => {
              knownPhotoIdsRef.current.delete(photoId);
              setPhotos((prev) => prev.filter((p) => p.id !== photoId));
            },
            onSessionEnded: resetSessionView,
            onSessionUpdated: (updated) => {
              mergeSessionIfChanged(updated);
            },
            onLiveStateChange: (live) => {
              isRealtimeLiveRef.current = live;
            },
          },
          { subscribePhotos: isPinUnlocked }
        )
      : () => {};

    return () => {
      isMounted = false;
      clearInterval(pollInterval);
      unsubscribeRealtime();
    };
  }, [
    flashNewlyAddedPhoto,
    hash,
    isPinUnlocked,
    sessionEndedAt,
    sessionId,
    sessionIsActive,
  ]);

  // 3. Smart Download:
  //    - iPhone / iPad: opens native Share Sheet ("Lưu ảnh / Save Image" directly into Photos Album)
  //      with instant synchronous fallback modal if gesture window expired or in-app browser blocks Share files.
  //    - Desktop / Android: direct Blob download.
  const openIosFallbackModal = useCallback(
    (
      imageUrl: string,
      filename: string,
      files: File[],
      isBatch = false
    ) => {
      const firstFile = files[0] ?? null;
      const isBlobPreview = Boolean(firstFile);
      const previewSrc = firstFile
        ? window.URL.createObjectURL(firstFile)
        : imageUrl;
      setIosSaveSheet((prev) => {
        if (prev?.isBlobPreview) {
          window.URL.revokeObjectURL(prev.previewSrc);
        }
        return {
          imageUrl,
          previewSrc,
          isBlobPreview,
          filename,
          cachedFiles: files,
          canShare: files.length > 0 && canShareImageFiles(files),
          isBatch,
        };
      });
    },
    []
  );

  const handleForceDownload = useCallback(
    async (
      imageUrl: string,
      filename?: string,
      filterId: PhotoFilterId = 'original',
      intensity: number = 85,
      photoId?: string
    ) => {
      const fallbackName =
        filename || `shotdrop_${session?.qr_code_hash || 'photo'}.jpg`;

      const recordDownload = () => {
        if (session?.id) {
          void trackPhotoDownload(session.id, photoId ?? null);
        }
      };

      // Invoke Web Share synchronously when the matching filtered/watermarked/decoded File is already cached
      // so iOS Safari preserves the user-gesture window and opens Photos Save directly.
      const cacheKey = `${imageUrl}::${filterId}::${intensity}::${watermarkCacheKey}`;
      const syncCached =
        fileCacheRef.current.get(cacheKey) ??
        (!watermarkConfig.enabled
          ? filterId === 'original'
            ? getCachedDecodedMedia(imageUrl)?.file
            : getCachedFilteredMedia(imageUrl, filterId, intensity)?.file
          : undefined);

      if (isAppleMobile && syncCached) {
        if (canShareImageFiles([syncCached])) {
          showSaveToast('saving', 'Đang lưu ảnh vào Album...');
          try {
            await navigator.share({ files: [syncCached] });
            recordDownload();
            showSaveToast('saved', 'Đã lưu ảnh!', 2600);
            return;
          } catch (shareErr) {
            if (
              shareErr instanceof Error &&
              shareErr.name === 'AbortError'
            ) {
              dismissSaveToast();
              return;
            }
            dismissSaveToast();
            openIosFallbackModal(imageUrl, syncCached.name, [syncCached], false);
            return;
          }
        }
        openIosFallbackModal(imageUrl, syncCached.name, [syncCached], false);
        return;
      }

      try {
        setDownloadingId(imageUrl);
        showSaveToast(
          'saving',
          filterId === 'original' && !watermarkConfig.enabled
            ? 'Đang lưu ảnh...'
            : 'Đang xử lý & lưu ảnh...'
        );

        if (isAppleMobile) {
          try {
            const file = await getCachedOrFetchFile(
              imageUrl,
              fallbackName,
              filterId,
              intensity
            );
            if (canShareImageFiles([file])) {
              try {
                await navigator.share({ files: [file] });
                recordDownload();
                showSaveToast('saved', 'Đã lưu ảnh!', 2600);
                return;
              } catch (shareErr) {
                if (
                  shareErr instanceof Error &&
                  shareErr.name === 'AbortError'
                ) {
                  dismissSaveToast();
                  return;
                }
                dismissSaveToast();
                openIosFallbackModal(imageUrl, file.name, [file], false);
                return;
              }
            }
            dismissSaveToast();
            openIosFallbackModal(imageUrl, file.name, [file], false);
            return;
          } catch {
            dismissSaveToast();
            openIosFallbackModal(imageUrl, fallbackName, [], false);
            return;
          }
        }

        const decodedAsset = await resolveDecodedMedia(imageUrl, fallbackName, {
          priority: 'high',
        });
        const filteredAsset =
          filterId === 'original'
            ? decodedAsset
            : await renderFilteredMediaAsset(decodedAsset, filterId, intensity);
        const framedAsset = eventFrameConfig.enabled
          ? await applyEventFrameToBlob(
              filteredAsset.blob,
              filteredAsset.file.name,
              eventFrameConfig
            )
          : filteredAsset;
        const finalAsset = watermarkConfig.enabled
          ? await applyWatermarkToBlob(
              framedAsset.blob,
              framedAsset.file.name,
              watermarkConfig
            )
          : framedAsset;

        triggerBlobDownload(finalAsset.blob, finalAsset.file.name);
        recordDownload();
        showSaveToast('saved', 'Đã lưu ảnh!', 2600);
      } catch {
        showSaveToast('error', 'Không tải trực tiếp được, đang mở ảnh gốc...', 3000);
        window.open(imageUrl, '_blank', 'noopener,noreferrer');
      } finally {
        setDownloadingId(null);
      }
    },
    [
      dismissSaveToast,
      getCachedOrFetchFile,
      isAppleMobile,
      openIosFallbackModal,
      session?.id,
      session?.qr_code_hash,
      showSaveToast,
      watermarkCacheKey,
      watermarkConfig,
    ]
  );

  const selectedPhotoIdSet = useMemo(
    () => new Set(selectedPhotoIds),
    [selectedPhotoIds]
  );

  const toggleSelectPhoto = useCallback((photoId: string) => {
    setSelectedPhotoIds((prev) =>
      prev.includes(photoId)
        ? prev.filter((id) => id !== photoId)
        : [...prev, photoId]
    );
  }, []);

  const handleCardPress = useCallback(
    (photoId: string) => {
      if (selectionMode) {
        toggleSelectPhoto(photoId);
      } else {
        selectLightboxPhoto(photoId);
      }
    },
    [selectLightboxPhoto, selectionMode, toggleSelectPhoto]
  );

  const handleCardDownload = useCallback(
    (imageUrl: string, filename: string, photoId: string) => {
      void handleForceDownload(imageUrl, filename, 'original', 85, photoId);
    },
    [handleForceDownload]
  );

  const handleCloseLightbox = useCallback(() => {
    selectLightboxPhoto(null);
  }, [selectLightboxPhoto]);

  const handleIosShareSuccess = useCallback(() => {
    if (session?.id) {
      void trackPhotoDownload(session.id, null);
    }
    setSelectionMode(false);
    setSelectedPhotoIds([]);
    showSaveToast('saved', 'Đã lưu ảnh vào Album!', 2600);
  }, [session?.id, showSaveToast]);

  const handleToggleSelectionMode = useCallback(() => {
    setSelectionMode((prev) => {
      if (prev) setSelectedPhotoIds([]);
      return !prev;
    });
  }, []);

  const handleSelectAllPhotos = useCallback(() => {
    setSelectedPhotoIds(visiblePhotos.map((p) => p.id));
  }, [visiblePhotos]);

  const handleDownloadAsZip = useCallback(
    async (targets: Photo[]) => {
      if (targets.length === 0 || zipExporting || batchSaving) return;
      setZipExporting(true);
      let completed = 0;
      const total = targets.length;
      showSaveToast('saving', `Đang chuẩn bị file ZIP (0/${total})...`);

      try {
        const entries = await runWithConcurrency(targets, 4, async (p, idx) => {
          try {
            const decoded = await resolveDecodedMedia(
              p.image_url,
              `shotdrop_${String(idx + 1).padStart(3, '0')}_${p.id.slice(0, 6)}.jpg`,
              { priority: 'normal', generatePreview: false }
            );
            const framed = eventFrameConfig.enabled
              ? await applyEventFrameToBlob(
                  decoded.blob,
                  decoded.file.name,
                  eventFrameConfig
                )
              : decoded;
            const finalAsset = watermarkConfig.enabled
              ? await applyWatermarkToBlob(
                  framed.blob,
                  framed.file.name,
                  watermarkConfig
                )
              : framed;
            const buf = await finalAsset.blob.arrayBuffer();
            completed += 1;
            showSaveToast(
              'saving',
              `Đang đóng gói ZIP (${completed}/${total} ảnh)...`
            );
            return {
              photoId: p.id,
              filename: finalAsset.file.name,
              bytes: new Uint8Array(buf),
            };
          } catch {
            return null;
          }
        });

        const validEntries = entries.filter(
          (e): e is NonNullable<typeof e> => e !== null
        );
        if (validEntries.length === 0) {
          showSaveToast('error', 'Không tải được ảnh để tạo file ZIP.', 3000);
          return;
        }

        const zipBlob = buildZipBlob(
          validEntries.map(({ filename, bytes }) => ({ filename, bytes }))
        );
        const safeHash = (session?.qr_code_hash || 'album').replace(
          /[^a-zA-Z0-9_-]/g,
          ''
        );
        triggerBlobDownload(
          zipBlob,
          `shotdrop_${safeHash}_${validEntries.length}anh.zip`
        );

        if (session?.id) {
          for (const item of validEntries) {
            void trackPhotoDownload(session.id, item.photoId);
          }
        }

        setSelectionMode(false);
        setSelectedPhotoIds([]);
        showSaveToast(
          'saved',
          `Đã tải file ZIP gồm ${validEntries.length} ảnh gốc!`,
          3200
        );
      } catch {
        showSaveToast('error', 'Không tạo được file ZIP. Vui lòng thử lại.', 3000);
      } finally {
        setZipExporting(false);
      }
    },
    [
      batchSaving,
      session?.id,
      session?.qr_code_hash,
      showSaveToast,
      watermarkConfig,
      zipExporting,
    ]
  );

  const handleBatchSaveSelected = useCallback(async () => {
    const selected = visiblePhotos.filter((p) => selectedPhotoIdSet.has(p.id));
    if (selected.length === 0 || batchSaving || zipExporting) return;

    // On Desktop / Android, package multiple selected photos cleanly into one single .ZIP file
    if (!isAppleMobile && selected.length >= 2) {
      await handleDownloadAsZip(selected);
      return;
    }

    if (isAppleMobile) {
      const batchSlice = selected.slice(0, 15);
      const syncFiles = batchSlice
        .map((p) => {
          const cacheKey = `${p.image_url}::original::85::${watermarkCacheKey}`;
          return (
            fileCacheRef.current.get(cacheKey) ??
            (!watermarkConfig.enabled
              ? getCachedDecodedMedia(p.image_url)?.file
              : undefined)
          );
        })
        .filter((f): f is File => Boolean(f));

      if (
        syncFiles.length === batchSlice.length &&
        canShareImageFiles(syncFiles)
      ) {
        showSaveToast('saving', `Đang lưu ${syncFiles.length} ảnh...`);
        try {
          await navigator.share({ files: syncFiles });
          if (session?.id) {
            for (const p of batchSlice) {
              void trackPhotoDownload(session.id, p.id);
            }
          }
          setSelectionMode(false);
          setSelectedPhotoIds([]);
          showSaveToast('saved', `Đã lưu ${syncFiles.length} ảnh!`, 2800);
          return;
        } catch (shareErr) {
          if (shareErr instanceof Error && shareErr.name === 'AbortError') {
            dismissSaveToast();
            return;
          }
          dismissSaveToast();
          openIosFallbackModal(
            batchSlice[0].image_url,
            syncFiles[0].name,
            syncFiles,
            syncFiles.length > 1
          );
          return;
        }
      }
    }

    setBatchSaving(true);
    showSaveToast('saving', `Đang lưu ${selected.length} ảnh...`);
    try {
      if (isAppleMobile) {
        const batchTargets = selected.slice(0, 15);
        const maybeFiles = await runWithConcurrency(batchTargets, 4, async (p) => {
          try {
            return await getCachedOrFetchFile(
              p.image_url,
              `shotdrop_${p.id}.jpg`
            );
          } catch {
            return null;
          }
        });
        const fetchedFiles = maybeFiles.filter((f): f is File => Boolean(f));

        if (fetchedFiles.length === 0) {
          dismissSaveToast();
          const first = selected[0];
          openIosFallbackModal(
            first.image_url,
            `shotdrop_${first.id}.jpg`,
            [],
            false
          );
          return;
        }

        if (canShareImageFiles(fetchedFiles)) {
          try {
            await navigator.share({ files: fetchedFiles });
            if (session?.id) {
              for (const p of batchTargets) {
                void trackPhotoDownload(session.id, p.id);
              }
            }
            setSelectionMode(false);
            setSelectedPhotoIds([]);
            showSaveToast('saved', `Đã lưu ${fetchedFiles.length} ảnh!`, 2800);
            return;
          } catch (shareErr) {
            if (shareErr instanceof Error && shareErr.name === 'AbortError') {
              dismissSaveToast();
              return;
            }
            dismissSaveToast();
            openIosFallbackModal(
              selected[0].image_url,
              fetchedFiles[0].name,
              fetchedFiles,
              fetchedFiles.length > 1
            );
            return;
          }
        }

        dismissSaveToast();
        openIosFallbackModal(
          selected[0].image_url,
          fetchedFiles[0].name,
          fetchedFiles,
          fetchedFiles.length > 1
        );
        return;
      }

      const outcomes = await runWithConcurrency(selected, 4, async (p) => {
        try {
          const decodedAsset = await resolveDecodedMedia(
            p.image_url,
            `shotdrop_${p.id}.jpg`
          );
          const finalAsset = watermarkConfig.enabled
            ? await applyWatermarkToBlob(
                decodedAsset.blob,
                decodedAsset.file.name,
                watermarkConfig
              )
            : decodedAsset;
          triggerBlobDownload(finalAsset.blob, finalAsset.file.name);
          if (session?.id) {
            void trackPhotoDownload(session.id, p.id);
          }
          return true;
        } catch {
          return false;
        }
      });
      const savedCount = outcomes.filter(Boolean).length;
      setSelectionMode(false);
      setSelectedPhotoIds([]);
      if (savedCount > 0) {
        showSaveToast('saved', `Đã lưu ${savedCount} ảnh!`, 2800);
      } else {
        showSaveToast('error', 'Không lưu được ảnh đã chọn.', 3000);
      }
    } finally {
      setBatchSaving(false);
    }
  }, [
    batchSaving,
    dismissSaveToast,
    getCachedOrFetchFile,
    handleDownloadAsZip,
    isAppleMobile,
    openIosFallbackModal,
    selectedPhotoIdSet,
    session?.id,
    showSaveToast,
    visiblePhotos,
    watermarkCacheKey,
    watermarkConfig,
    zipExporting,
  ]);

  if (loading) {
    return <ShotDropLoadingSkeleton hash={hash} />;
  }

  // Album PIN Gate when protected and not yet unlocked in this browser tab
  if (session && isPinRequired && !isPinUnlocked) {
    return (
      <SessionPinGate session={session} onUnlocked={handlePinUnlocked} />
    );
  }

  const isStandby = !hash && !session;
  if (isStandby) {
    return <WebEmptySessionView />;
  }

  const isSessionEnded =
    Boolean(sessionJustEndedNotice) ||
    session?.is_active === false ||
    Boolean(session?.ended_at) ||
    (Boolean(hash) && !session);
  const activeHash = session?.qr_code_hash || hash;

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#111110] overflow-x-clip">
      {/* Sticky Editorial Glass Header */}
      <header className="sticky top-0 z-30 bg-[#F7F7F5]/92 backdrop-blur-md border-b border-stone-200/90">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-15 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/"
              aria-label="Về trang chủ ShotDropVN Studio"
              className="shrink-0 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
            >
              <Image
                src="/icon.png"
                alt="ShotDropVN"
                width={32}
                height={32}
                loading="eager"
                className="w-8 h-8 rounded-lg shadow-2xs"
                unoptimized
              />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-extrabold text-sm sm:text-base text-stone-900 truncate tracking-tight">
                  {isStandby
                    ? 'ShotDropVN Studio'
                    : (session?.event_name || '')
                        .replace(/Canon\s*6D\s*Live\s*•?\s*/gi, '')
                        .trim() ||
                      (activeHash
                        ? `Phiên chụp #${activeHash}`
                        : 'ShotDropVN Live')}
                </h1>
                {isStandby ? (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-stone-100 text-stone-600 border border-stone-200 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-stone-400" />
                    Đang chờ phiên
                  </span>
                ) : isSessionEnded ? (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-stone-100 text-stone-600 border border-stone-200 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-stone-400" />
                    Đã kết thúc
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 ring-3 ring-emerald-500/20" />
                    Live
                  </span>
                )}
              </div>
              {isStandby ? (
                <p className="text-[11px] font-medium text-stone-600 truncate">
                  Sẵn sàng nhận ảnh từ máy ảnh
                </p>
              ) : activeHash ? (
                <p className="text-[11px] font-medium text-stone-600 truncate">
                  {isSessionEnded
                    ? `#${activeHash} • Đã kết thúc`
                    : `#${activeHash} • Ảnh gốc tự cập nhật`}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {photos.length > 1 && (
              <button
                type="button"
                onClick={handleToggleSelectionMode}
                aria-pressed={selectionMode}
                className={`min-h-[44px] sm:min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  selectionMode
                    ? 'bg-stone-900 border-stone-900 text-white shadow-xs'
                    : 'bg-white border-stone-200/90 hover:bg-stone-100 text-stone-800'
                }`}
              >
                <CheckIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{selectionMode ? 'Xong' : isAppleMobile ? 'Lưu nhiều' : 'Chọn'}</span>
              </button>
            )}

            {photos.length > 0 && (
              <button
                type="button"
                onClick={() => setIsLargeGrid((prev) => !prev)}
                aria-label={
                  isLargeGrid
                    ? 'Chuyển sang lưới thu gọn'
                    : 'Chuyển sang lưới ảnh lớn'
                }
                className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-0 px-2.5 sm:px-3 py-1.5 rounded-full bg-white border border-stone-200/90 hover:bg-stone-100 text-xs font-bold text-stone-800 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <GridLayoutIcon largeMode={isLargeGrid} className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-stone-700" />
                <span className="hidden md:inline">
                  {isLargeGrid ? 'Lưới nhiều cột' : 'Xem ảnh lớn'}
                </span>
              </button>
            )}

            <span className="inline-flex items-center justify-center min-h-[32px] px-2.5 sm:px-3 py-1 rounded-full bg-stone-200/80 text-[11px] sm:text-xs font-extrabold text-stone-800 tabular-nums">
              {photos.length} ảnh
            </span>
          </div>
        </div>
      </header>

      {/* Realtime Session Just Ended Notice Banner */}
      {sessionJustEndedNotice && photos.length > 0 && (
        <div className="bg-amber-50 border-b border-amber-200/90 text-amber-900 px-3 sm:px-6 py-2.5 text-xs font-medium flex items-center justify-between gap-3 animate-slide-down">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
            <span>
              <strong>Thông báo:</strong> Nhiếp ảnh gia vừa kết thúc phiên chụp này. Toàn bộ ảnh đã được lưu trữ an toàn và sẵn sàng để bạn tải về bên dưới.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSessionJustEndedNotice(false)}
            aria-label="Đóng thông báo"
            className="w-7 h-7 rounded-full text-amber-800 hover:text-amber-950 hover:bg-amber-100 inline-flex items-center justify-center cursor-pointer transition shrink-0"
          >
            <CloseIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Direct Photo List (Masonry Grid — Mobile-First -> Tablet -> Desktop) */}
      <main className="max-w-7xl mx-auto px-3 sm:px-6 py-4 pb-28 sm:pb-24">
        {/* Studio Branding Attribution Bar (when configured by photographer) */}
        {(session?.brand_name || studioContactAction) && (
          <section
            aria-label="Thông tin Studio chụp ảnh"
            className="mb-4 px-4 py-3 rounded-2xl bg-white border border-stone-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Thực hiện bởi
              </div>
              <div className="text-sm font-extrabold text-stone-900 truncate">
                {session?.brand_name || 'ShotDropVN Studio'}
              </div>
            </div>
            {studioContactAction && (
              <a
                href={studioContactAction.href}
                target={studioContactAction.external ? '_blank' : undefined}
                rel={
                  studioContactAction.external
                    ? 'noopener noreferrer'
                    : undefined
                }
                className="min-h-[40px] px-4 py-2 rounded-full bg-stone-900 hover:bg-black text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition shrink-0"
              >
                <span>{studioContactAction.label}</span>
                {studioContactAction.external && (
                  <ExternalArrowIcon className="w-3.5 h-3.5" />
                )}
              </a>
            )}
          </section>
        )}

        {/* Guest Action Bar: AI Face Search + Photostrip + Wish + Live Wall + Batch ZIP */}
        {!isSessionEnded && photos.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsFaceSearchOpen(true)}
                className={`min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-full border text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  faceMatchedIds !== null
                    ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                    : 'bg-white border-stone-300 hover:bg-stone-100 text-stone-900'
                }`}
              >
                <FaceScanIcon className="w-4 h-4 shrink-0" />
                <span>
                  {faceMatchedIds !== null
                    ? `Ảnh của bạn (${visiblePhotos.length})`
                    : 'Tìm ảnh của tôi'}
                </span>
              </button>

              {visiblePhotos.length >= 2 && (
                <button
                  type="button"
                  onClick={() => setIsPhotostripOpen(true)}
                  className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-full bg-white border border-stone-300 hover:bg-stone-100 text-stone-800 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <StripCollageIcon className="w-4 h-4 shrink-0" />
                  <span>Ghép Photostrip</span>
                </button>
              )}

              {session?.live_wall_enabled !== false && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setWishTargetPhotoId(null);
                      setIsWishModalOpen(true);
                    }}
                    className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-full bg-white border border-stone-300 hover:bg-stone-100 text-stone-800 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <ChatWishIcon className="w-4 h-4 shrink-0 text-rose-500" />
                    <span>Gửi lời chúc LED</span>
                  </button>

                  {activeHash && (
                    <Link
                      href={`/s/${activeHash}/live`}
                      className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-full bg-stone-900 hover:bg-black text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                    >
                      <TvScreenIcon className="w-4 h-4 shrink-0 text-emerald-400" />
                      <span className="hidden sm:inline">Màn hình LED</span>
                      <span className="sm:hidden">LED</span>
                    </Link>
                  )}
                </>
              )}

              {!isAppleMobile && visiblePhotos.length >= 2 && (
                <button
                  type="button"
                  disabled={zipExporting || batchSaving}
                  onClick={() => void handleDownloadAsZip(visiblePhotos)}
                  className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-full bg-white border border-stone-300 hover:bg-stone-100 disabled:opacity-50 text-stone-800 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <ArchiveZipIcon className="w-4 h-4 shrink-0" />
                  <span>
                    {zipExporting
                      ? 'Đang đóng gói ZIP...'
                      : `Tải ZIP (${visiblePhotos.length})`}
                  </span>
                </button>
              )}
            </div>

            <ShareLinkButton
              copied={copiedLink}
              onCopy={handleCopyLink}
              label="Sao chép link album"
              copiedLabel="Đã chép link album"
            />
          </div>
        )}

        {/* Active AI Face Match Filter Banner */}
        {faceMatchedIds !== null && (
          <div className="mb-4 px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2.5">
            <div className="text-xs font-bold text-emerald-900 tabular-nums">
              Đang hiển thị {visiblePhotos.length} / {photos.length} ảnh khớp khuôn mặt bạn
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsFaceSearchOpen(true)}
                className="min-h-[36px] px-3 rounded-full bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-900 text-xs font-bold cursor-pointer transition"
              >
                Chỉnh độ nhạy
              </button>
              <button
                type="button"
                onClick={() => setFaceMatchedIds(null)}
                className="min-h-[36px] px-3 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer transition"
              >
                Xem tất cả
              </button>
            </div>
          </div>
        )}
        {/* Editorial Session Archive Banner when Session Ended and has photos */}
        {isSessionEnded && photos.length > 0 && (
          <section
            aria-label="Thông tin lưu trữ phiên chụp"
            className="mb-5 p-4 sm:p-5 rounded-2xl bg-white border border-stone-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-stone-100 text-stone-700 border border-stone-200">
                  <CheckIcon className="w-3.5 h-3.5 text-stone-600" />
                  Phiên chụp hoàn thành
                </span>
                {formattedEndTime && (
                  <span className="text-xs text-stone-500 font-medium">
                    Đã đóng lúc {formattedEndTime}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-stone-600 max-w-xl">
                Toàn bộ <strong className="text-stone-900">{photos.length} ảnh sự kiện</strong> đã được lưu trữ an toàn. Nhấn vào bất kỳ ảnh nào để xem phóng to chi tiết hoặc tải ảnh gốc chất lượng cao về máy.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <ShareLinkButton
                copied={copiedLink}
                onCopy={handleCopyLink}
                label="Chia sẻ link album"
                copiedLabel="Đã chép link!"
              />
            </div>
          </section>
        )}

        {photos.length === 0 ? (
          isStandby ? (
            <GalleryStatusCard
              icon={
                <Image
                  src="/icon.png"
                  alt="ShotDropVN Logo"
                  width={36}
                  height={36}
                  loading="eager"
                  unoptimized
                  className="rounded-xl shadow-xs"
                />
              }
              badgeLabel="ShotDropVN"
              title="Chưa có phiên chụp nào"
              description="Quét mã QR hoặc mở app để bắt đầu phiên mới."
              actions={
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="min-h-[40px] px-5 py-2 rounded-full bg-stone-900 hover:bg-black text-white text-xs font-bold inline-flex items-center gap-2 transition active:scale-95 cursor-pointer shadow-xs"
                >
                  <RefreshIcon className="w-3.5 h-3.5" />
                  <span>Tải lại trang</span>
                </button>
              }
            />
          ) : isSessionEnded ? (
            <GalleryStatusCard
              icon={<CheckIcon className="w-7 h-7 text-stone-600" />}
              badgeLabel="Hoàn tất"
              title={`Phiên ${activeHash ? `#${activeHash}` : ''} đã kết thúc`}
              description="Nhiếp ảnh gia đã đóng phiên chụp này."
              actions={
                <>
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="min-h-[40px] px-4 py-2 rounded-full bg-stone-900 hover:bg-black text-white text-xs font-bold inline-flex items-center gap-2 transition active:scale-95 cursor-pointer shadow-xs"
                  >
                    <RefreshIcon className="w-3.5 h-3.5" />
                    <span>Kiểm tra lại</span>
                  </button>
                  <ShareLinkButton
                    copied={copiedLink}
                    onCopy={handleCopyLink}
                    label="Sao chép link"
                    copiedLabel="Đã sao chép link"
                  />
                  <Link
                    href="/"
                    className="min-h-[40px] px-4 py-2 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold border border-stone-200/90 inline-flex items-center gap-2 transition active:scale-95 cursor-pointer"
                  >
                    <span>Về trang chủ</span>
                  </Link>
                </>
              }
            />
          ) : (
            <div className="py-14 sm:py-20 px-5 rounded-3xl bg-white border border-stone-200/90 shadow-2xs text-center flex flex-col items-center justify-center gap-4 mt-2 max-w-lg mx-auto">
              <ShotDropLogoSpinner
                size="lg"
                label="Đang chờ ảnh"
                sublabel="Ảnh mới từ máy ảnh sẽ tự hiện tại đây."
              />
            </div>
          )
        ) : visiblePhotos.length === 0 ? (
          <div className="py-12 px-5 rounded-3xl bg-white border border-stone-200/90 shadow-2xs text-center flex flex-col items-center justify-center gap-3 mt-2 max-w-lg mx-auto">
            <FaceScanIcon className="w-8 h-8 text-stone-400" />
            <div className="space-y-1">
              <p className="text-sm font-extrabold text-stone-900">
                Chưa tìm thấy ảnh khớp ở độ nhạy này
              </p>
              <p className="text-xs text-stone-600">
                Thử chuyển độ nhạy sang Mở rộng hoặc chụp lại selfie đủ sáng.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsFaceSearchOpen(true)}
                className="min-h-[44px] px-4 rounded-full bg-stone-900 hover:bg-black text-white text-xs font-bold cursor-pointer transition"
              >
                Thử độ nhạy khác
              </button>
              <button
                type="button"
                onClick={() => setFaceMatchedIds(null)}
                className="min-h-[44px] px-4 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold cursor-pointer transition"
              >
                Xem toàn bộ {photos.length} ảnh
              </button>
            </div>
          </div>
        ) : (
          <div
            className={
              isLargeGrid
                ? 'columns-1 sm:columns-2 lg:columns-3 gap-3.5 sm:gap-4 space-y-3.5 sm:space-y-4'
                : 'columns-2 sm:columns-3 lg:columns-4 gap-2.5 sm:gap-3.5 lg:gap-4 space-y-2.5 sm:space-y-3.5 lg:space-y-4'
            }
          >
            {visiblePhotos.map((photo, index) => (
              <PhotoGridCard
                key={photo.id}
                photo={photo}
                index={index}
                displayNumber={visiblePhotos.length - index}
                isNew={photo.id === newlyAddedId}
                isDownloading={downloadingId === photo.image_url}
                isImageLoaded={Boolean(loadedMap[photo.id])}
                isSelected={selectedPhotoIdSet.has(photo.id)}
                selectionMode={selectionMode}
                isAppleMobile={isAppleMobile}
                isHearted={Boolean(heartedMap[photo.id])}
                watermarkText={
                  watermarkConfig.enabled ? watermarkConfig.text : null
                }
                onImageLoaded={markImageLoaded}
                onCardPress={handleCardPress}
                onHeart={(pid) => void handleHeartPhoto(pid)}
                onDownload={handleCardDownload}
              />
            ))}
          </div>
        )}
      </main>

      {/* Cinema Lightbox Modal with Prev/Next Navigation */}
      {activePhoto && (
        <PhotoLightboxModal
          imageUrl={activePhoto.image_url}
          thumbUrl={activePhoto.thumb_url}
          photoId={activePhoto.id}
          currentIndex={activePhotoIndex}
          totalCount={visiblePhotos.length}
          heartCount={activePhoto.heart_count ?? 0}
          isHearted={Boolean(heartedMap[activePhoto.id])}
          retouchRequested={Boolean(activePhoto.retouch_requested)}
          retouchStatus={activePhoto.retouch_status ?? 'none'}
          isAppleMobile={isAppleMobile}
          isDownloading={downloadingId === activePhoto.image_url}
          activeFilter={activeFilter}
          filterIntensity={filterIntensity}
          watermarkConfig={watermarkConfig}
          eventFrameConfig={eventFrameConfig}
          onSelectFilter={setActiveFilter}
          onChangeFilterIntensity={setFilterIntensity}
          onHeartPhoto={(pid) => void handleHeartPhoto(pid)}
          onRequestRetouch={(pid) => void handleRequestRetouch(pid)}
          onOpenWishForPhoto={(pid) => {
            setWishTargetPhotoId(pid);
            setIsWishModalOpen(true);
          }}
          onClose={handleCloseLightbox}
          onPrev={handlePrevPhoto}
          onNext={handleNextPhoto}
          onDownload={(imageUrl, filename, filterId, intensity, photoId) =>
            void handleForceDownload(
              imageUrl,
              filename,
              filterId,
              intensity,
              photoId
            )
          }
        />
      )}

      {/* Photostrip Story Builder Modal */}
      {isPhotostripOpen && (
        <PhotostripModal
          visible={isPhotostripOpen}
          session={session}
          photos={visiblePhotos}
          initialSelectedIds={
            selectedPhotoIds.length > 0 ? selectedPhotoIds : undefined
          }
          isAppleMobile={isAppleMobile}
          onClose={() => setIsPhotostripOpen(false)}
          onSaved={(msg) => showSaveToast('saved', msg, 2800)}
        />
      )}

      {/* Guest Live Wish Modal */}
      {isWishModalOpen && session?.id && (
        <GuestWishModal
          visible={isWishModalOpen}
          sessionId={session.id}
          eventName={session.event_name}
          targetPhoto={
            wishTargetPhotoId
              ? (() => {
                  const found = photos.find((p) => p.id === wishTargetPhotoId);
                  return found
                    ? {
                        id: found.id,
                        thumbUrl: found.thumb_url,
                        imageUrl: found.image_url,
                      }
                    : null;
                })()
              : null
          }
          onSubmitted={() =>
            showSaveToast(
              'saved',
              'Đã gửi lời chúc lên màn hình LED sự kiện!',
              2800
            )
          }
          onClose={() => setIsWishModalOpen(false)}
        />
      )}

      {/* Client-side AI Selfie Face Search Modal */}
      {isFaceSearchOpen && (
        <SelfieFaceSearchModal
          visible={isFaceSearchOpen}
          photos={photos}
          initialSensitivity={faceSensitivity}
          onApplyResults={(ids, nextSensitivity) => {
            setFaceSensitivity(nextSensitivity);
            setFaceMatchedIds(ids);
          }}
          onClose={() => setIsFaceSearchOpen(false)}
        />
      )}

      {/* Floating Multi-Select Batch Save Bar */}
      {selectionMode && (
        <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-3 z-40 flex justify-center pointer-events-none">
          <div className="pointer-events-auto max-w-lg w-full rounded-2xl bg-stone-900/95 backdrop-blur-md text-white px-3.5 py-2.5 shadow-2xl border border-white/15 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="tabular-nums">Đã chọn {selectedPhotoIds.length}</span>
              <button
                type="button"
                onClick={handleSelectAllPhotos}
                className="min-h-[36px] px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer transition"
              >
                Chọn tất cả
              </button>
              {selectedPhotoIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedPhotoIds([])}
                  className="min-h-[36px] px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white/85 cursor-pointer transition"
                >
                  Bỏ chọn
                </button>
              )}
            </div>

            {selectedPhotoIds.length >= 2 && (
              <button
                type="button"
                onClick={() => setIsPhotostripOpen(true)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <StripCollageIcon className="w-3.5 h-3.5" />
                <span>Ghép Story</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleBatchSaveSelected()}
              disabled={selectedPhotoIds.length === 0 || batchSaving || zipExporting}
              className="min-h-[38px] px-4 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              {batchSaving || zipExporting ? (
                <>
                  <span className="w-3.5 h-3.5 rounded-full border-2 border-white/35 border-t-white animate-spin" />
                  <span>{zipExporting ? 'Đang tạo ZIP...' : 'Đang xử lý...'}</span>
                </>
              ) : (
                <span>
                  {isAppleMobile
                    ? `Lưu ${selectedPhotoIds.length} ảnh vào Album`
                    : selectedPhotoIds.length >= 2
                      ? `Tải ZIP (${selectedPhotoIds.length} ảnh)`
                      : `Tải ${selectedPhotoIds.length} ảnh`}
                </span>
              )}
            </button>
          </div>
        </div>
      )}

      {/* iPhone / iPad Photo Library Save Sheet */}
      {iosSaveSheet && (
        <IosSaveSheetModal
          sheet={iosSaveSheet}
          onClose={closeIosSaveSheet}
          onShareSuccess={handleIosShareSuccess}
        />
      )}

      {/* Save Status Toast (visible above Gallery and Lightbox) */}
      {saveToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-[max(0.85rem,env(safe-area-inset-top))] inset-x-3 z-[60] flex justify-center pointer-events-none"
        >
          <div
            className={`px-4 py-2.5 rounded-full shadow-xl border text-xs font-extrabold inline-flex items-center gap-2 backdrop-blur-md transition-colors ${
              saveToast.status === 'saved'
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : saveToast.status === 'error'
                  ? 'bg-rose-600 border-rose-500 text-white'
                  : 'bg-stone-900/95 border-white/15 text-white'
            }`}
          >
            {saveToast.status === 'saving' ? (
              <span className="w-3.5 h-3.5 rounded-full border-2 border-white/35 border-t-white animate-spin shrink-0" />
            ) : saveToast.status === 'saved' ? (
              <CheckIcon className="w-4 h-4 shrink-0" />
            ) : null}
            <span>{saveToast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}
