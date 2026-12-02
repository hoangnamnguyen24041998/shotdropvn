'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckIcon,
  CloseIcon,
  DownloadIcon,
  StripCollageIcon,
} from './WebIcons';
import {
  PHOTOSTRIP_LAYOUTS,
  PHOTOSTRIP_THEMES,
  generatePhotostripImage,
  type PhotostripLayout,
  type PhotostripTheme,
} from '@/lib/photostripBuilder';
import { canShareImageFiles, triggerBlobDownload } from '@/lib/iosSaveToAlbum';
import type { PhotoRecord, SessionRecord } from '@/services/sessionRepository';

interface PhotostripModalProps {
  visible: boolean;
  session: SessionRecord | null;
  photos: PhotoRecord[];
  initialSelectedIds?: string[];
  isAppleMobile: boolean;
  onClose: () => void;
  onSaved?: (msg: string) => void;
}

export function PhotostripModal({
  visible,
  session,
  photos,
  initialSelectedIds,
  isAppleMobile,
  onClose,
  onSaved,
}: PhotostripModalProps) {
  const [layout, setLayout] = useState<PhotostripLayout>('story-3');
  const [theme, setTheme] = useState<PhotostripTheme>('cream');
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [generatedFile, setGeneratedFile] = useState<File | null>(null);
  const [generatedBlob, setGeneratedBlob] = useState<Blob | null>(null);
  const [rendering, setRendering] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const layoutMeta =
    PHOTOSTRIP_LAYOUTS.find((l) => l.id === layout) ?? PHOTOSTRIP_LAYOUTS[0];

  useEffect(() => {
    if (!visible) return;
    const baseIds =
      initialSelectedIds && initialSelectedIds.length > 0
        ? initialSelectedIds
        : photos.slice(0, 4).map((p) => p.id);
    setPickedIds(baseIds.slice(0, 4));
    if (baseIds.length === 2) setLayout('story-2');
    else if (baseIds.length >= 4) setLayout('story-4');
    else setLayout('story-3');
  }, [initialSelectedIds, photos, visible]);

  useEffect(() => {
    return () => {
      if (previewUrl) window.URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!visible) return;
    const activeUrls = pickedIds
      .slice(0, layoutMeta.slots)
      .map((id) => photos.find((p) => p.id === id)?.image_url)
      .filter((u): u is string => Boolean(u));

    if (activeUrls.length === 0) return;

    let cancelled = false;
    setRendering(true);
    setErrorMsg(null);

    const timer = window.setTimeout(() => {
      void generatePhotostripImage(activeUrls, {
        layout,
        theme,
        eventName: session?.event_name || 'ShotDropVN Live',
        brandName: session?.brand_name,
        qrHash: session?.qr_code_hash,
      })
        .then((res) => {
          if (cancelled) {
            window.URL.revokeObjectURL(res.previewUrl);
            return;
          }
          setPreviewUrl((prev) => {
            if (prev) window.URL.revokeObjectURL(prev);
            return res.previewUrl;
          });
          setGeneratedBlob(res.blob);
          setGeneratedFile(res.file);
        })
        .catch((err) => {
          if (!cancelled) {
            setErrorMsg(
              err instanceof Error
                ? err.message
                : 'Không ghép được ảnh Photostrip.'
            );
          }
        })
        .finally(() => {
          if (!cancelled) setRendering(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    layout,
    layoutMeta.slots,
    photos,
    pickedIds,
    session?.brand_name,
    session?.event_name,
    session?.qr_code_hash,
    theme,
    visible,
  ]);

  if (!visible) return null;

  const togglePickPhoto = (id: string) => {
    setPickedIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= layoutMeta.slots) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const handleSave = async () => {
    if (!generatedBlob || !generatedFile) return;
    if (isAppleMobile && canShareImageFiles([generatedFile])) {
      try {
        await navigator.share({ files: [generatedFile] });
        onSaved?.('Đã lưu Photostrip vào Album Ảnh!');
        onClose();
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    triggerBlobDownload(generatedBlob, generatedFile.name);
    onSaved?.('Đã tải ảnh Photostrip Story!');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ghép ảnh Photostrip Story"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Đóng tạo Photostrip"
        onClick={onClose}
        className="fixed inset-0 w-full h-full bg-black/70 backdrop-blur-xs border-0 p-0 cursor-default"
      />
      <div className="relative z-10 w-full sm:max-w-2xl max-h-[94dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white border border-stone-200/90 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 pt-5 pb-3.5 border-b border-stone-200/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-stone-900 text-white flex items-center justify-center shrink-0">
              <StripCollageIcon className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-stone-900 truncate">
                Tạo Photostrip Story
              </h2>
              <p className="text-xs text-stone-600 truncate">
                Chọn {layoutMeta.slots} ảnh để ghép dải ảnh đăng Story / Zalo ngay
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tạo Photostrip"
            className="w-10 h-10 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center cursor-pointer transition shrink-0"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-12 gap-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {/* Left: Live Photostrip Preview */}
          <div className="md:col-span-5 flex flex-col items-center justify-center rounded-2xl bg-stone-100 border border-stone-200 p-4 min-h-[280px]">
            {rendering && !previewUrl ? (
              <div className="text-xs font-bold text-stone-600">
                Đang ghép Photostrip...
              </div>
            ) : previewUrl ? (
              <div className="relative flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Xem trước Photostrip"
                  className="max-h-[340px] w-auto rounded-xl shadow-lg border border-stone-200"
                />
                {rendering && (
                  <span className="absolute top-2 right-2 px-2.5 py-1 rounded-full bg-black/75 text-white text-[10px] font-bold">
                    Đang cập nhật...
                  </span>
                )}
              </div>
            ) : null}
            {errorMsg && (
              <p className="text-xs font-semibold text-red-600 mt-2 text-center">
                {errorMsg}
              </p>
            )}
          </div>

          {/* Right: Controls */}
          <div className="md:col-span-7 space-y-4">
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-stone-700">
                1. Kiểu khung ghép
              </div>
              <div className="grid grid-cols-2 gap-2">
                {PHOTOSTRIP_LAYOUTS.map((l) => {
                  const active = layout === l.id;
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => setLayout(l.id)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition cursor-pointer ${
                        active
                          ? 'bg-stone-900 border-stone-900 text-white'
                          : 'bg-stone-50 border-stone-200 text-stone-800 hover:bg-stone-100'
                      }`}
                    >
                      <div className="text-xs font-extrabold">{l.label}</div>
                      <div
                        className={`text-[10px] ${
                          active ? 'text-white/75' : 'text-stone-500'
                        }`}
                      >
                        Tỉ lệ {l.aspectLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-stone-700">
                2. Màu nền viền
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PHOTOSTRIP_THEMES.map((t) => {
                  const active = theme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTheme(t.id)}
                      className={`min-h-[42px] px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                        active
                          ? 'border-emerald-600 ring-2 ring-emerald-500/30 bg-emerald-50 text-stone-900'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-stone-300 shrink-0"
                        style={{ backgroundColor: t.bg }}
                      />
                      <span className="truncate">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-stone-700 tabular-nums">
                3. Chọn ảnh ({Math.min(pickedIds.length, layoutMeta.slots)}/{layoutMeta.slots})
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5 max-h-40 overflow-y-auto p-1 rounded-xl bg-stone-50 border border-stone-200">
                {photos.slice(0, 30).map((p) => {
                  const slotIdx = pickedIds.slice(0, layoutMeta.slots).indexOf(p.id);
                  const active = slotIdx >= 0;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePickPhoto(p.id)}
                      className={`relative aspect-square rounded-lg overflow-hidden border-2 cursor-pointer transition ${
                        active ? 'border-emerald-600' : 'border-transparent opacity-80 hover:opacity-100'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.thumb_url || p.image_url}
                        alt="Ảnh chọn ghép"
                        className="w-full h-full object-cover"
                      />
                      {active && (
                        <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold flex items-center justify-center shadow-xs">
                          {slotIdx + 1}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={rendering || !generatedFile}
              onClick={() => void handleSave()}
              className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition"
            >
              {isAppleMobile ? (
                <CheckIcon className="w-4 h-4" />
              ) : (
                <DownloadIcon className="w-4 h-4" />
              )}
              <span>
                {rendering
                  ? 'Đang ghép ảnh...'
                  : isAppleMobile
                    ? 'Lưu Photostrip vào Album'
                    : 'Tải Photostrip Story (.jpg)'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
