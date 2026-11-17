import React from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  DownloadIcon,
} from './WebIcons';
import { DecodedPhotoImg } from './DecodedPhotoImg';

interface PhotoLightboxModalProps {
  imageUrl: string;
  photoId: string;
  currentIndex: number;
  totalCount: number;
  isAppleMobile: boolean;
  isDownloading: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onDownload: (imageUrl: string, filename: string) => void;
}

export function PhotoLightboxModal({
  imageUrl,
  photoId,
  currentIndex,
  totalCount,
  isAppleMobile,
  isDownloading,
  onClose,
  onPrev,
  onNext,
  onDownload,
}: PhotoLightboxModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xem ảnh kích thước gốc"
      className="fixed inset-0 z-50 bg-black/94 backdrop-blur-xs flex flex-col justify-between px-3 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      onClick={onClose}
    >
      <div
        className="flex items-center justify-between max-w-5xl w-full mx-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/12 text-white text-xs font-bold tabular-nums">
          <span>
            Ảnh {currentIndex + 1} / {totalCount}
          </span>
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

      <div
        className="relative flex-1 flex items-center justify-center my-auto max-h-[78vh] max-w-5xl w-full mx-auto"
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

        <DecodedPhotoImg
          src={imageUrl}
          alt="Ảnh sự kiện kích thước gốc"
          filenameHint={`shotdrop_${photoId}.jpg`}
          loading="eager"
          style={{
            WebkitTouchCallout: 'default',
            WebkitUserSelect: 'auto',
            userSelect: 'auto',
          }}
          className="max-h-[76vh] w-auto max-w-full object-contain rounded-xl shadow-2xl"
        />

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

      <div
        className="max-w-sm w-full mx-auto pb-2 space-y-2"
        onClick={(e) => e.stopPropagation()}
      >
        {isAppleMobile && (
          <p className="text-[11px] text-white/80 text-center font-medium">
            Bấm nút dưới rồi chọn{' '}
            <strong className="text-white">Lưu ảnh (Save Image)</strong> — hoặc
            chạm giữ ảnh trên để lưu thẳng vào Album Ảnh
          </p>
        )}
        <button
          type="button"
          onClick={() => onDownload(imageUrl, `shotdrop_${photoId}.jpg`)}
          disabled={isDownloading}
          className="w-full min-h-[48px] py-3 px-5 rounded-xl bg-white hover:bg-stone-100 text-stone-900 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition active:scale-98 disabled:opacity-60 cursor-pointer"
        >
          <DownloadIcon />
          <span>
            {isDownloading
              ? isAppleMobile
                ? 'Đang chuẩn bị ảnh...'
                : 'Đang tải ảnh gốc về máy...'
              : isAppleMobile
                ? 'Lưu vào Album Ảnh'
                : 'Tải ảnh gốc về máy'}
          </span>
        </button>
      </div>
    </div>
  );
}
