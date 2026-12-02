'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ChatWishIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  DownloadIcon,
  HeartIcon,
  SparkleWandIcon,
} from './WebIcons';
import { DecodedPhotoImg } from './DecodedPhotoImg';
import { FilterStrip } from './FilterStrip';
import { getCachedDecodedMedia } from '@/lib/mediaCodec';
import {
  detectPersonInPhoto,
  getCachedPersonDetection,
} from '@/lib/personDetector';
import {
  buildCssFilterString,
  type PhotoFilterId,
} from '@/lib/photoFilters';
import type { WatermarkConfig } from '@/lib/watermarkRenderer';
import type { EventFrameConfig } from '@/lib/eventFrameRenderer';

interface PhotoLightboxModalProps {
  imageUrl: string;
  thumbUrl?: string | null;
  photoId: string;
  currentIndex: number;
  totalCount: number;
  heartCount?: number;
  isHearted?: boolean;
  retouchRequested?: boolean;
  retouchStatus?: 'none' | 'requested' | 'retouched';
  isAppleMobile: boolean;
  isDownloading: boolean;
  activeFilter: PhotoFilterId;
  filterIntensity: number;
  watermarkConfig?: WatermarkConfig;
  eventFrameConfig?: EventFrameConfig;
  onSelectFilter: (filterId: PhotoFilterId) => void;
  onChangeFilterIntensity: (value: number) => void;
  onHeartPhoto?: (photoId: string) => void;
  onRequestRetouch?: (photoId: string) => void;
  onOpenWishForPhoto?: (photoId: string) => void;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onDownload: (
    imageUrl: string,
    filename: string,
    filterId: PhotoFilterId,
    intensity: number,
    photoId: string
  ) => void;
}

export function PhotoLightboxModal({
  imageUrl,
  thumbUrl,
  photoId,
  currentIndex,
  totalCount,
  heartCount = 0,
  isHearted = false,
  retouchRequested = false,
  retouchStatus = 'none',
  isAppleMobile,
  isDownloading,
  activeFilter,
  filterIntensity,
  watermarkConfig,
  eventFrameConfig,
  onSelectFilter,
  onChangeFilterIntensity,
  onHeartPhoto,
  onRequestRetouch,
  onOpenWishForPhoto,
  onClose,
  onPrev,
  onNext,
  onDownload,
}: PhotoLightboxModalProps) {
  const [comparingOriginal, setComparingOriginal] = useState(false);
  const [decodedUrl, setDecodedUrl] = useState<string | null>(null);
  const [detectedResult, setDetectedResult] = useState<{
    url: string;
    hasPerson: boolean;
  } | null>(null);

  const handleDecoded = useCallback(() => {
    setDecodedUrl(imageUrl);
  }, [imageUrl]);

  const cachedFull = getCachedDecodedMedia(imageUrl);
  const cachedThumb = thumbUrl ? getCachedDecodedMedia(thumbUrl) : undefined;
  const isFullReady = Boolean(cachedFull) || decodedUrl === imageUrl;
  const instantPlaceholderUrl =
    cachedThumb?.previewUrl ?? cachedThumb?.objectUrl ?? thumbUrl ?? undefined;
  const previewThumb = cachedFull?.objectUrl ?? instantPlaceholderUrl;
  const cachedPerson = getCachedPersonDetection(imageUrl);

  const hasPerson =
    cachedPerson !== undefined
      ? cachedPerson
      : detectedResult?.url === imageUrl
        ? detectedResult.hasPerson
        : false;

  useEffect(() => {
    let active = true;
    if (getCachedPersonDetection(imageUrl) !== undefined) {
      return () => {
        active = false;
      };
    }

    const decodedObj =
      getCachedDecodedMedia(imageUrl)?.objectUrl ??
      (thumbUrl ? getCachedDecodedMedia(thumbUrl)?.objectUrl : undefined);
    void detectPersonInPhoto(imageUrl, decodedObj).then((foundPerson) => {
      if (!active) return;
      setDetectedResult({ url: imageUrl, hasPerson: foundPerson });
    });

    return () => {
      active = false;
    };
  }, [decodedUrl, imageUrl, thumbUrl]);

  const effectiveFilter: PhotoFilterId = hasPerson ? activeFilter : 'original';
  const cssFilter = comparingOriginal
    ? 'none'
    : buildCssFilterString(effectiveFilter, filterIntensity);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xem ảnh kích thước gốc"
      className="fixed inset-0 z-50 bg-black/94 backdrop-blur-xs overflow-y-auto overscroll-contain touch-pan-y"
      onClick={onClose}
    >
      <div className="min-h-dvh w-full flex flex-col justify-between gap-3 px-3 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {/* Top Bar */}
        <div
          className="shrink-0 flex items-center justify-between gap-2 max-w-5xl w-full mx-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/12 text-white text-xs font-bold tabular-nums">
              <span>
                Ảnh {currentIndex + 1} / {totalCount}
              </span>
            </div>

            {hasPerson && effectiveFilter !== 'original' && (
              <button
                type="button"
                onPointerDown={() => setComparingOriginal(true)}
                onPointerUp={() => setComparingOriginal(false)}
                onPointerLeave={() => setComparingOriginal(false)}
                onPointerCancel={() => setComparingOriginal(false)}
                className="min-h-[34px] px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-bold select-none cursor-pointer transition"
              >
                {comparingOriginal ? 'Đang xem gốc' : 'Giữ xem gốc'}
              </button>
            )}
          </div>

          <button
            type="button"
            aria-label="Đóng xem ảnh"
            onClick={onClose}
            className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Center Image Stage + Prev/Next */}
        <div
          className="relative shrink-0 my-auto flex items-center justify-center max-w-5xl w-full mx-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {totalCount > 1 && (
            <button
              type="button"
              aria-label="Ảnh trước"
              onClick={onPrev}
              className="absolute left-1 sm:left-3 z-20 w-11 h-11 rounded-full bg-black/65 hover:bg-black/85 border border-white/20 text-white flex items-center justify-center transition cursor-pointer"
            >
              <ChevronLeftIcon />
            </button>
          )}

          <div className="relative flex items-center justify-center w-full min-h-[42dvh]">
            {!isFullReady && instantPlaceholderUrl && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={instantPlaceholderUrl}
                  alt="Ảnh xem trước"
                  style={{ filter: cssFilter }}
                  className="max-h-[58dvh] sm:max-h-[66dvh] lg:max-h-[72dvh] w-auto max-w-full object-contain rounded-xl shadow-2xl"
                />
                <span className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 px-3 py-1 rounded-full bg-black/70 text-white/90 text-[11px] font-bold backdrop-blur-xs inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  Đang tải ảnh gốc...
                </span>
              </>
            )}

            <DecodedPhotoImg
              src={imageUrl}
              alt="Ảnh sự kiện kích thước gốc"
              filenameHint={`shotdrop_${photoId}.jpg`}
              loading="eager"
              priority="high"
              variant="full"
              onDecoded={handleDecoded}
              style={{
                WebkitTouchCallout: 'default',
                WebkitUserSelect: 'auto',
                userSelect: 'auto',
                filter: cssFilter,
              }}
              className={`max-h-[58dvh] sm:max-h-[66dvh] lg:max-h-[72dvh] w-auto max-w-full object-contain rounded-xl shadow-2xl transition-[filter,opacity] duration-150 ${
                !isFullReady && instantPlaceholderUrl
                  ? 'absolute inset-0 m-auto opacity-0 pointer-events-none'
                  : 'opacity-100'
              }`}
            />

            {watermarkConfig?.enabled && watermarkConfig.text.trim() && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl flex items-end justify-center select-none"
              >
                {watermarkConfig.position === 'tiled' ? (
                  <div className="absolute inset-0 flex flex-wrap items-center justify-center gap-12 -rotate-24 opacity-28 text-white text-sm sm:text-base font-bold drop-shadow-md">
                    <span>{watermarkConfig.text}</span>
                    <span>{watermarkConfig.text}</span>
                    <span>{watermarkConfig.text}</span>
                    <span>{watermarkConfig.text}</span>
                    <span>{watermarkConfig.text}</span>
                    <span>{watermarkConfig.text}</span>
                  </div>
                ) : (
                  <span
                    className={`absolute bottom-3.5 text-white/85 text-xs sm:text-sm font-bold drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] ${
                      watermarkConfig.position === 'bottom-left'
                        ? 'left-4'
                        : watermarkConfig.position === 'bottom-center'
                          ? 'left-1/2 -translate-x-1/2'
                          : 'right-4'
                    }`}
                  >
                    {watermarkConfig.text}
                  </span>
                )}
              </div>
            )}

            {eventFrameConfig?.enabled && eventFrameConfig.preset !== 'none' && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/65 text-white/90 text-[10px] font-bold backdrop-blur-xs"
              >
                Sẽ ghép khung sự kiện khi tải
              </span>
            )}
          </div>

          {totalCount > 1 && (
            <button
              type="button"
              aria-label="Ảnh tiếp theo"
              onClick={onNext}
              className="absolute right-1 sm:right-3 z-20 w-11 h-11 rounded-full bg-black/65 hover:bg-black/85 border border-white/20 text-white flex items-center justify-center transition cursor-pointer"
            >
              <ChevronRightIcon />
            </button>
          )}
        </div>

        {/* Bottom Controls: Filters (portrait/person photos only) + Download CTA */}
        <div
          className="shrink-0 max-w-xl w-full mx-auto pb-1 space-y-2.5"
          onClick={(e) => e.stopPropagation()}
        >
          {hasPerson && (
            <FilterStrip
              selectedFilter={effectiveFilter}
              intensity={filterIntensity}
              previewImageUrl={previewThumb}
              onSelectFilter={onSelectFilter}
              onChangeIntensity={onChangeFilterIntensity}
              variant="dark"
              compact
            />
          )}

          <div className="max-w-sm w-full mx-auto space-y-2">
            {/* Interactive Guest Reactions Row: Heart + Priority Retouch + Wish */}
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {onHeartPhoto && (
                <button
                  type="button"
                  onClick={() => onHeartPhoto(photoId)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full border text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer tabular-nums ${
                    isHearted
                      ? 'bg-rose-500 border-rose-400 text-white shadow-sm'
                      : 'bg-white/12 hover:bg-white/22 border-white/20 text-white'
                  }`}
                >
                  <HeartIcon filled={isHearted} className="w-3.5 h-3.5" />
                  <span>{heartCount > 0 ? heartCount : 'Thả tim'}</span>
                </button>
              )}

              {onRequestRetouch && (
                <button
                  type="button"
                  disabled={retouchRequested || retouchStatus !== 'none'}
                  onClick={() => onRequestRetouch(photoId)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    retouchStatus === 'retouched'
                      ? 'bg-emerald-600/90 border-emerald-400 text-white'
                      : retouchRequested || retouchStatus === 'requested'
                        ? 'bg-amber-500/90 border-amber-400 text-white'
                        : 'bg-white/12 hover:bg-white/22 border-white/20 text-white'
                  }`}
                >
                  <SparkleWandIcon className="w-3.5 h-3.5" />
                  <span>
                    {retouchStatus === 'retouched'
                      ? 'Đã Retouch'
                      : retouchRequested || retouchStatus === 'requested'
                        ? 'Đã báo Retouch'
                        : 'Ưu tiên Retouch'}
                  </span>
                </button>
              )}

              {onOpenWishForPhoto && (
                <button
                  type="button"
                  onClick={() => onOpenWishForPhoto(photoId)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-white/12 hover:bg-white/22 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <ChatWishIcon className="w-3.5 h-3.5" />
                  <span>Gửi lời chúc</span>
                </button>
              )}
            </div>

            {isAppleMobile && (
              <p className="text-[11px] text-white/80 text-center font-medium">
                Bấm nút dưới rồi chọn{' '}
                <strong className="text-white">Lưu ảnh (Save Image)</strong> — hoặc
                chạm giữ ảnh trên để lưu thẳng vào Album Ảnh
              </p>
            )}
            <button
              type="button"
              onClick={() =>
                onDownload(
                  imageUrl,
                  `shotdrop_${photoId}.jpg`,
                  effectiveFilter,
                  filterIntensity,
                  photoId
                )
              }
              disabled={isDownloading}
              className="w-full min-h-[48px] py-3 px-5 rounded-xl bg-white hover:bg-stone-100 text-stone-900 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition active:scale-98 disabled:opacity-60 cursor-pointer"
            >
              <DownloadIcon />
              <span>
                {isDownloading
                  ? isAppleMobile
                    ? 'Đang chuẩn bị ảnh...'
                    : 'Đang xử lý tải về...'
                  : isAppleMobile
                    ? 'Lưu vào Album Ảnh'
                    : effectiveFilter === 'original'
                      ? 'Tải ảnh gốc về máy'
                      : 'Tải ảnh đã lọc màu'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
