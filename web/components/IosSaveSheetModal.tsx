'use client';

import React, { useEffect } from 'react';
import { triggerBlobDownload } from '@/lib/iosSaveToAlbum';
import { CloseIcon } from './WebIcons';

export interface IosSaveSheetState {
  imageUrl: string;
  previewSrc: string;
  isBlobPreview: boolean;
  filename: string;
  cachedFiles: File[];
  canShare: boolean;
  isBatch: boolean;
}

interface IosSaveSheetModalProps {
  sheet: IosSaveSheetState;
  onClose: () => void;
  onShareSuccess: () => void;
}

export function IosSaveSheetModal({
  sheet,
  onClose,
  onShareSuccess,
}: IosSaveSheetModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lưu ảnh vào Album iPhone / iPad"
      className="fixed inset-0 z-50 overscroll-contain flex items-end sm:items-center justify-center p-3 sm:p-5 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Đóng hộp thoại lưu ảnh"
        onClick={onClose}
        className="fixed inset-0 w-full h-full bg-black/80 backdrop-blur-xs border-0 p-0 cursor-default"
      />
      <div className="relative z-10 max-w-md w-full rounded-3xl bg-white text-stone-900 p-4 sm:p-5 shadow-2xl space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-stone-900">
              {sheet.isBatch
                ? `Lưu ${sheet.cachedFiles.length} ảnh vào Album Ảnh`
                : 'Lưu vào Album Ảnh (iPhone / iPad)'}
            </h2>
            <p className="text-xs text-stone-600 mt-1 leading-relaxed">
              {sheet.canShare
                ? 'Bấm nút xanh bên dưới và chọn "Lưu ảnh" (Save Image), hoặc chạm giữ trực tiếp vào ảnh → Lưu vào Ảnh.'
                : 'Chạm và giữ trực tiếp vào ảnh bên dưới rồi chọn "Lưu vào Ảnh" (Add to Photos) để lưu vào thư viện ảnh.'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold flex items-center justify-center shrink-0 cursor-pointer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-stone-100 border border-stone-200 overflow-hidden flex items-center justify-center max-h-[46vh]">
          {/* Native <img> preserves iOS Safari long-press "Add to Photos" context menu */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={sheet.previewSrc}
            alt="Xem trước ảnh để lưu vào Album"
            style={{
              WebkitTouchCallout: 'default',
              WebkitUserSelect: 'auto',
              userSelect: 'auto',
            }}
            className="max-h-[45vh] w-auto max-w-full object-contain"
          />
        </div>

        <div className="space-y-2">
          {sheet.canShare && sheet.cachedFiles.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const filesToShare = sheet.cachedFiles;
                void navigator
                  .share({ files: filesToShare })
                  .then(() => {
                    onClose();
                    onShareSuccess();
                  })
                  .catch((err) => {
                    if (err instanceof Error && err.name === 'AbortError') {
                      return;
                    }
                  });
              }}
              className="w-full min-h-[48px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <span>
                {sheet.cachedFiles.length > 1
                  ? `Mở bảng Lưu ${sheet.cachedFiles.length} ảnh vào Album`
                  : 'Mở bảng Lưu vào Album Ảnh'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const cached = sheet.cachedFiles[0];
              if (cached) {
                triggerBlobDownload(cached, sheet.filename);
              } else {
                window.open(sheet.imageUrl, '_blank', 'noopener,noreferrer');
              }
            }}
            className="w-full min-h-[44px] py-2 px-4 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs flex items-center justify-center cursor-pointer transition"
          >
            {sheet.cachedFiles[0]
              ? 'Tải về mục Tệp (Files) / Mở ảnh gốc'
              : 'Mở ảnh gốc ở tab mới để chạm giữ Lưu'}
          </button>
        </div>
      </div>
    </div>
  );
}
