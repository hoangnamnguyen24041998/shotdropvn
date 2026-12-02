'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BarChartIcon,
  CheckIcon,
  CloseIcon,
  FrameIcon,
  LockIcon,
  RefreshIcon,
  SlidersIcon,
  TvScreenIcon,
} from './WebIcons';
import {
  getSessionAnalytics,
  loadSessionWishes,
  moderateGuestWish,
  updateSessionBrandingAndPin,
  updateSessionPhase3Settings,
  uploadSessionFramePng,
  type PhotoWishRecord,
  type SessionAnalyticsData,
  type SessionRecord,
} from '@/services/sessionRepository';
import type { WatermarkPosition } from '@/lib/watermarkRenderer';
import {
  EVENT_FRAME_PRESETS,
  type EventFramePreset,
} from '@/lib/eventFrameRenderer';

interface SessionSettingsModalProps {
  visible: boolean;
  session: SessionRecord | null;
  defaultStudioName?: string | null;
  defaultContact?: string | null;
  onUpdated: (updated: SessionRecord) => void;
  onClose: () => void;
}

type ModalTab = 'branding' | 'frame_led' | 'pin' | 'analytics';

const WATERMARK_POSITIONS: Array<{ id: WatermarkPosition; label: string }> = [
  { id: 'bottom-right', label: 'Góc phải dưới' },
  { id: 'bottom-left', label: 'Góc trái dưới' },
  { id: 'bottom-center', label: 'Giữa dưới' },
  { id: 'tiled', label: 'Lặp chéo mờ' },
];

export function SessionSettingsModal({
  visible,
  session,
  defaultStudioName,
  defaultContact,
  onUpdated,
  onClose,
}: SessionSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('branding');
  const [brandName, setBrandName] = useState('');
  const [brandContact, setBrandContact] = useState('');
  const [watermarkEnabled, setWatermarkEnabled] = useState(false);
  const [watermarkText, setWatermarkText] = useState('');
  const [watermarkPosition, setWatermarkPosition] =
    useState<WatermarkPosition>('bottom-right');
  const [pinInput, setPinInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [analytics, setAnalytics] = useState<SessionAnalyticsData | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Phase 3: Event Frame & LED Live Wall
  const frameUploadRef = useRef<HTMLInputElement | null>(null);
  const [eventFrameEnabled, setEventFrameEnabled] = useState(false);
  const [eventFramePreset, setEventFramePreset] =
    useState<EventFramePreset>('wedding-editorial');
  const [eventFrameUrl, setEventFrameUrl] = useState('');
  const [uploadingFrame, setUploadingFrame] = useState(false);
  const [liveWallEnabled, setLiveWallEnabled] = useState(true);
  const [liveWallShowWishes, setLiveWallShowWishes] = useState(true);
  const [liveWallShowQr, setLiveWallShowQr] = useState(true);
  const [wishes, setWishes] = useState<PhotoWishRecord[]>([]);

  const sessionId = session?.id ?? null;

  useEffect(() => {
    if (!visible || !session) return;
    setActiveTab('branding');
    setBrandName(session.brand_name ?? defaultStudioName ?? '');
    setBrandContact(session.brand_contact ?? defaultContact ?? '');
    setWatermarkEnabled(Boolean(session.watermark_enabled));
    setWatermarkText(
      session.watermark_text ?? session.brand_name ?? defaultStudioName ?? ''
    );
    setWatermarkPosition(session.watermark_position ?? 'bottom-right');
    setEventFrameEnabled(Boolean(session.event_frame_enabled));
    setEventFramePreset(
      session.event_frame_preset && session.event_frame_preset !== 'none'
        ? session.event_frame_preset
        : 'wedding-editorial'
    );
    setEventFrameUrl(session.event_frame_url ?? '');
    setLiveWallEnabled(session.live_wall_enabled !== false);
    setLiveWallShowWishes(session.live_wall_show_wishes !== false);
    setLiveWallShowQr(session.live_wall_show_qr !== false);
    setPinInput('');
    setFeedback(null);
  }, [defaultContact, defaultStudioName, session, visible]);

  useEffect(() => {
    if (!visible || activeTab !== 'frame_led' || !sessionId) return;
    void loadSessionWishes(sessionId, 20).then(setWishes);
  }, [activeTab, sessionId, visible]);

  const fetchAnalytics = useCallback(async () => {
    if (!sessionId) return;
    setLoadingAnalytics(true);
    try {
      const data = await getSessionAnalytics(sessionId);
      setAnalytics(data);
    } finally {
      setLoadingAnalytics(false);
    }
  }, [sessionId]);

  useEffect(() => {
    if (!visible || activeTab !== 'analytics' || !sessionId) return;
    void fetchAnalytics();
  }, [activeTab, fetchAnalytics, sessionId, visible]);

  useEffect(() => {
    if (!visible) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, saving, visible]);

  if (!visible || !session) return null;

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await updateSessionBrandingAndPin({
        sessionId: session.id,
        brandName: brandName.trim(),
        brandContact: brandContact.trim(),
        watermarkEnabled,
        watermarkText: watermarkText.trim(),
        watermarkPosition,
      });
      onUpdated(updated);
      setFeedback({
        type: 'success',
        message: 'Đã lưu thương hiệu & watermark cho album QR!',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Không lưu được cài đặt thương hiệu.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleUploadFramePng = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !session) return;
    setUploadingFrame(true);
    setFeedback(null);
    try {
      const publicUrl = await uploadSessionFramePng(session.id, file);
      setEventFrameUrl(publicUrl);
      setEventFramePreset('custom');
      setEventFrameEnabled(true);
      setFeedback({
        type: 'success',
        message: 'Đã tải lên khung PNG sự kiện! Nhấn Lưu để áp dụng.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Không tải lên được khung PNG.',
      });
    } finally {
      setUploadingFrame(false);
    }
  };

  const handleSaveFrameAndLed = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await updateSessionPhase3Settings({
        sessionId: session.id,
        eventFrameEnabled,
        eventFramePreset: eventFrameEnabled ? eventFramePreset : 'none',
        eventFrameUrl: eventFrameUrl.trim(),
        liveWallEnabled,
        liveWallShowWishes,
        liveWallShowQr,
      });
      onUpdated(updated);
      setFeedback({
        type: 'success',
        message: 'Đã lưu cấu hình Khung sự kiện & Màn hình LED!',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Không lưu được cấu hình Khung & LED.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleWishVisibility = async (wish: PhotoWishRecord) => {
    const nextStatus = wish.status === 'approved' ? 'hidden' : 'approved';
    try {
      await moderateGuestWish(wish.id, nextStatus);
      setWishes((prev) =>
        prev.map((w) => (w.id === wish.id ? { ...w, status: nextStatus } : w))
      );
    } catch {
      // Ignore error
    }
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.replace(/[^0-9]/g, '');
    if (cleaned.length < 4 || cleaned.length > 6) {
      setFeedback({
        type: 'error',
        message: 'Mã PIN phải gồm từ 4 đến 6 chữ số.',
      });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await updateSessionBrandingAndPin({
        sessionId: session.id,
        newPin: cleaned,
      });
      onUpdated(updated);
      setPinInput('');
      setFeedback({
        type: 'success',
        message: 'Đã bật mã PIN bảo vệ album!',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Không cập nhật được mã PIN.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleClearPin = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await updateSessionBrandingAndPin({
        sessionId: session.id,
        clearPin: true,
      });
      onUpdated(updated);
      setPinInput('');
      setFeedback({
        type: 'success',
        message: 'Đã gỡ mã PIN — khách quét QR có thể mở album ngay.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không gỡ được mã PIN.',
      });
    } finally {
      setSaving(false);
    }
  };

  const previewWatermarkLabel =
    watermarkText.trim() || brandName.trim() || 'ShotDropVN';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Cài đặt phiên ${session.event_name}`}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Đóng cài đặt phiên"
        onClick={() => {
          if (!saving) onClose();
        }}
        className="fixed inset-0 w-full h-full bg-black/60 backdrop-blur-xs border-0 p-0 cursor-default"
      />
      <div className="relative z-10 w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white border border-stone-200/90 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 pt-5 pb-3.5 border-b border-stone-200/80 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-stone-900 truncate">
              {session.event_name}
            </h2>
            <p className="text-xs text-stone-500 tabular-nums">
              Mã QR #{session.qr_code_hash}
              {session.pin_required ? ' • Có mã PIN' : ' • Công khai'}
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Đóng cài đặt phiên"
            className="w-10 h-10 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center cursor-pointer transition shrink-0"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="px-5 pt-3 pb-1 shrink-0">
          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-stone-100 border border-stone-200/80">
            <button
              type="button"
              onClick={() => {
                setActiveTab('branding');
                setFeedback(null);
              }}
              className={`min-h-[38px] px-1.5 rounded-lg text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 transition cursor-pointer ${
                activeTab === 'branding'
                  ? 'bg-white text-stone-900 shadow-2xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <SlidersIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Thương hiệu</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('frame_led');
                setFeedback(null);
              }}
              className={`min-h-[38px] px-1.5 rounded-lg text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 transition cursor-pointer ${
                activeTab === 'frame_led'
                  ? 'bg-white text-stone-900 shadow-2xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <FrameIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Khung &amp; LED</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('pin');
                setFeedback(null);
              }}
              className={`min-h-[38px] px-1.5 rounded-lg text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 transition cursor-pointer ${
                activeTab === 'pin'
                  ? 'bg-white text-stone-900 shadow-2xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <LockIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Mã PIN</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('analytics');
                setFeedback(null);
              }}
              className={`min-h-[38px] px-1.5 rounded-lg text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 transition cursor-pointer ${
                activeTab === 'analytics'
                  ? 'bg-white text-stone-900 shadow-2xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <BarChartIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Thống kê</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {feedback && (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold border flex items-center gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {feedback.type === 'success' && (
                <CheckIcon className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {activeTab === 'branding' && (
            <form onSubmit={(e) => void handleSaveBranding(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="studio-brand-name"
                  className="block text-xs font-bold text-stone-700"
                >
                  Tên Studio / Nhiếp ảnh gia
                </label>
                <input
                  id="studio-brand-name"
                  type="text"
                  maxLength={120}
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="Vd: Nam Studio Photography"
                  className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="studio-brand-contact"
                  className="block text-xs font-bold text-stone-700"
                >
                  Liên hệ đặt lịch (SĐT / Zalo / Facebook / @instagram)
                </label>
                <input
                  id="studio-brand-contact"
                  type="text"
                  maxLength={200}
                  value={brandContact}
                  onChange={(e) => setBrandContact(e.target.value)}
                  placeholder="Vd: 0912345678 hoặc https://zalo.me/..."
                  className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                />
              </div>

              <div className="rounded-2xl bg-stone-50 border border-stone-200 p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-stone-900">
                      Đóng dấu Watermark lên ảnh tải về
                    </div>
                    <p className="text-xs text-stone-600">
                      Tự động chèn chữ ký studio khi khách xem &amp; tải ảnh
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={watermarkEnabled}
                    onClick={() => setWatermarkEnabled((v) => !v)}
                    className={`w-12 h-7 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                      watermarkEnabled ? 'bg-emerald-600' : 'bg-stone-300'
                    }`}
                  >
                    <span
                      className={`block w-6 h-6 rounded-full bg-white shadow-xs transition-transform ${
                        watermarkEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {watermarkEnabled && (
                  <>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="studio-watermark-text"
                        className="block text-xs font-bold text-stone-700"
                      >
                        Nội dung chữ ký Watermark
                      </label>
                      <input
                        id="studio-watermark-text"
                        type="text"
                        maxLength={80}
                        value={watermarkText}
                        onChange={(e) => setWatermarkText(e.target.value)}
                        placeholder="Vd: © Nam Studio • 0912.345.678"
                        className="w-full h-10 px-3 rounded-xl bg-white border border-stone-300 text-sm text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-xs font-bold text-stone-700">
                        Vị trí hiển thị
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {WATERMARK_POSITIONS.map((pos) => {
                          const active = watermarkPosition === pos.id;
                          return (
                            <button
                              key={pos.id}
                              type="button"
                              onClick={() => setWatermarkPosition(pos.id)}
                              className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                                active
                                  ? 'bg-stone-900 border-stone-900 text-white'
                                  : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-100'
                              }`}
                            >
                              {pos.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Live Mini Watermark Frame Preview */}
                    <div className="relative h-24 rounded-xl bg-stone-800 overflow-hidden border border-stone-700 select-none">
                      <div className="absolute inset-0 bg-linear-to-br from-stone-700 via-stone-800 to-stone-900" />
                      {watermarkPosition === 'tiled' ? (
                        <div className="absolute inset-0 flex flex-wrap items-center justify-center gap-6 -rotate-18 opacity-35 text-white text-[11px] font-bold tracking-wide">
                          <span>{previewWatermarkLabel}</span>
                          <span>{previewWatermarkLabel}</span>
                          <span>{previewWatermarkLabel}</span>
                          <span>{previewWatermarkLabel}</span>
                        </div>
                      ) : (
                        <span
                          className={`absolute bottom-2.5 text-white/90 text-xs font-bold drop-shadow-xs ${
                            watermarkPosition === 'bottom-left'
                              ? 'left-3'
                              : watermarkPosition === 'bottom-center'
                                ? 'left-1/2 -translate-x-1/2'
                                : 'right-3'
                          }`}
                        >
                          {previewWatermarkLabel}
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[46px] rounded-xl bg-stone-900 hover:bg-black disabled:opacity-50 text-white text-sm font-extrabold cursor-pointer transition"
              >
                {saving ? 'Đang lưu...' : 'Lưu cài đặt thương hiệu'}
              </button>
            </form>
          )}

          {activeTab === 'frame_led' && (
            <form
              onSubmit={(e) => void handleSaveFrameAndLed(e)}
              className="space-y-4"
            >
              <input
                ref={frameUploadRef}
                type="file"
                accept="image/png"
                onChange={(e) => void handleUploadFramePng(e)}
                className="hidden"
              />

              {/* Event Frame Box */}
              <div className="rounded-2xl bg-stone-50 border border-stone-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-stone-900">
                      Khung ảnh Sự kiện (Event Frame)
                    </div>
                    <p className="text-xs text-stone-600">
                      Tự động lồng khung sự kiện khi khách tải ảnh về
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={eventFrameEnabled}
                    onClick={() => setEventFrameEnabled((v) => !v)}
                    className={`w-12 h-7 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                      eventFrameEnabled ? 'bg-emerald-600' : 'bg-stone-300'
                    }`}
                  >
                    <span
                      className={`block w-6 h-6 rounded-full bg-white shadow-xs transition-transform ${
                        eventFrameEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {eventFrameEnabled && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      {EVENT_FRAME_PRESETS.map((preset) => {
                        const active = eventFramePreset === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setEventFramePreset(preset.id)}
                            className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition cursor-pointer ${
                              active
                                ? 'bg-stone-900 border-stone-900 text-white'
                                : 'bg-white border-stone-300 text-stone-800 hover:bg-stone-100'
                            }`}
                          >
                            <div className="text-xs font-extrabold">
                              {preset.label}
                            </div>
                            <div
                              className={`text-[10px] ${
                                active ? 'text-white/75' : 'text-stone-500'
                              }`}
                            >
                              {preset.hint}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {eventFramePreset === 'custom' && (
                      <div className="space-y-2 pt-1">
                        <button
                          type="button"
                          disabled={uploadingFrame}
                          onClick={() => frameUploadRef.current?.click()}
                          className="w-full min-h-[42px] px-3 rounded-xl bg-white hover:bg-stone-100 border border-stone-300 text-xs font-bold text-stone-900 cursor-pointer transition"
                        >
                          {uploadingFrame
                            ? 'Đang tải khung PNG...'
                            : eventFrameUrl
                              ? 'Đổi file khung PNG khác'
                              : 'Chọn file khung PNG trong suốt'}
                        </button>
                        {eventFrameUrl && (
                          <p className="text-[11px] font-semibold text-emerald-700 truncate">
                            Đã gắn khung PNG riêng
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Interactive LED Live Wall Box */}
              <div className="rounded-2xl bg-stone-50 border border-stone-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-stone-900">
                      Màn hình LED / TV Tương tác
                    </div>
                    <p className="text-xs text-stone-600">
                      Chiếu ảnh Live kèm lời chúc &amp; QR quét tại sân khấu
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={liveWallEnabled}
                    onClick={() => setLiveWallEnabled((v) => !v)}
                    className={`w-12 h-7 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                      liveWallEnabled ? 'bg-emerald-600' : 'bg-stone-300'
                    }`}
                  >
                    <span
                      className={`block w-6 h-6 rounded-full bg-white shadow-xs transition-transform ${
                        liveWallEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {liveWallEnabled && (
                  <div className="space-y-2.5 pt-1">
                    <label className="flex items-center justify-between gap-2 text-xs font-semibold text-stone-800 cursor-pointer">
                      <span>Hiển thị lời chúc khách mời lên LED</span>
                      <input
                        type="checkbox"
                        checked={liveWallShowWishes}
                        onChange={(e) => setLiveWallShowWishes(e.target.checked)}
                        className="w-4 h-4 accent-emerald-600"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-xs font-semibold text-stone-800 cursor-pointer">
                      <span>Hiển thị mã QR góc màn hình LED</span>
                      <input
                        type="checkbox"
                        checked={liveWallShowQr}
                        onChange={(e) => setLiveWallShowQr(e.target.checked)}
                        className="w-4 h-4 accent-emerald-600"
                      />
                    </label>
                    <Link
                      href={`/s/${session.qr_code_hash}/live`}
                      target="_blank"
                      className="w-full min-h-[42px] px-3 rounded-xl bg-white hover:bg-stone-100 border border-stone-300 text-xs font-extrabold text-stone-900 flex items-center justify-center gap-2 transition"
                    >
                      <TvScreenIcon className="w-4 h-4 text-emerald-700" />
                      <span>Mở Màn hình LED (/s/{session.qr_code_hash}/live)</span>
                    </Link>
                  </div>
                )}
              </div>

              {/* Quick Wish Moderation */}
              {wishes.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-stone-700">
                    Kiểm duyệt lời chúc ({wishes.length})
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {wishes.map((w) => (
                      <div
                        key={w.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-stone-50 border border-stone-200 text-xs"
                      >
                        <div className="min-w-0">
                          <strong className="text-stone-900">
                            {w.guest_name}:
                          </strong>{' '}
                          <span
                            className={
                              w.status === 'hidden'
                                ? 'line-through text-stone-400'
                                : 'text-stone-700'
                            }
                          >
                            {w.message}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleToggleWishVisibility(w)}
                          className="px-2.5 py-1 rounded-lg bg-white border border-stone-300 text-[11px] font-bold text-stone-800 shrink-0 cursor-pointer"
                        >
                          {w.status === 'approved' ? 'Ẩn' : 'Hiện'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={saving || uploadingFrame}
                className="w-full min-h-[46px] rounded-xl bg-stone-900 hover:bg-black disabled:opacity-50 text-white text-sm font-extrabold cursor-pointer transition"
              >
                {saving ? 'Đang lưu...' : 'Lưu cài đặt Khung & LED'}
              </button>
            </form>
          )}

          {activeTab === 'pin' && (
            <div className="space-y-4">
              <div
                className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${
                  session.pin_required
                    ? 'bg-emerald-50 border-emerald-200'
                    : 'bg-stone-50 border-stone-200'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="text-sm font-extrabold text-stone-900">
                    {session.pin_required
                      ? 'Album đang được bảo vệ bằng mã PIN'
                      : 'Album đang mở công khai'}
                  </div>
                  <p className="text-xs text-stone-600">
                    {session.pin_required
                      ? 'Khách phải nhập đúng mã PIN trước khi xem hoặc tải ảnh.'
                      : 'Bất kỳ ai quét mã QR đều xem được ảnh ngay lập tức.'}
                  </p>
                </div>
                <LockIcon
                  className={`w-5 h-5 shrink-0 ${
                    session.pin_required ? 'text-emerald-700' : 'text-stone-400'
                  }`}
                />
              </div>

              <form onSubmit={(e) => void handleSetPin(e)} className="space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="set-session-pin-input"
                    className="block text-xs font-bold text-stone-700"
                  >
                    {session.pin_required
                      ? 'Đặt mã PIN mới (4–6 chữ số)'
                      : 'Tạo mã PIN bảo vệ (4–6 chữ số)'}
                  </label>
                  <input
                    id="set-session-pin-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) =>
                      setPinInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))
                    }
                    placeholder="Vd: 2026"
                    className="w-full h-12 px-4 rounded-xl bg-stone-50 border border-stone-300 text-lg font-extrabold tracking-[0.35em] text-stone-900 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  />
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="submit"
                    disabled={saving || pinInput.length < 4}
                    className="flex-1 min-h-[46px] px-4 rounded-xl bg-stone-900 hover:bg-black disabled:opacity-45 text-white text-sm font-extrabold cursor-pointer transition"
                  >
                    {saving
                      ? 'Đang lưu...'
                      : session.pin_required
                        ? 'Cập nhật mã PIN'
                        : 'Bật khoá mã PIN'}
                  </button>

                  {session.pin_required && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleClearPin()}
                      className="min-h-[46px] px-4 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-bold cursor-pointer transition"
                    >
                      Gỡ mã PIN
                    </button>
                  )}
                </div>
              </form>
            </div>
          )}

          {activeTab === 'analytics' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-stone-600 uppercase tracking-wider">
                  Số liệu thực tế
                </span>
                <button
                  type="button"
                  disabled={loadingAnalytics}
                  onClick={() => void fetchAnalytics()}
                  className="min-h-[34px] px-3 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <RefreshIcon
                    className={`w-3.5 h-3.5 ${loadingAnalytics ? 'animate-spin' : ''}`}
                  />
                  <span>Làm mới</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl bg-stone-50 border border-stone-200 p-3.5 text-center">
                  <div className="text-xl font-extrabold text-stone-900 tabular-nums">
                    {analytics?.view_count ?? session.view_count ?? 0}
                  </div>
                  <div className="text-[11px] font-semibold text-stone-600 mt-0.5">
                    Lượt xem
                  </div>
                </div>
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 text-center">
                  <div className="text-xl font-extrabold text-emerald-800 tabular-nums">
                    {analytics?.download_count ?? session.download_count ?? 0}
                  </div>
                  <div className="text-[11px] font-semibold text-emerald-800/80 mt-0.5">
                    Lượt tải ảnh
                  </div>
                </div>
                <div className="rounded-2xl bg-stone-50 border border-stone-200 p-3.5 text-center">
                  <div className="text-xl font-extrabold text-stone-900 tabular-nums">
                    {analytics?.photo_count ?? '—'}
                  </div>
                  <div className="text-[11px] font-semibold text-stone-600 mt-0.5">
                    Ảnh trong phiên
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold text-stone-700">
                  Ảnh được khách tải nhiều nhất
                </div>
                {loadingAnalytics && !analytics ? (
                  <div className="py-6 text-center text-xs text-stone-500">
                    Đang tải thống kê...
                  </div>
                ) : analytics && analytics.top_photos.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2">
                    {analytics.top_photos.map((item) => (
                      <div
                        key={item.id}
                        className="relative aspect-square rounded-xl overflow-hidden bg-stone-200 border border-stone-200"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.thumb_url || item.image_url}
                          alt="Ảnh nổi bật"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/75 text-white text-[10px] font-extrabold tabular-nums">
                          {item.download_count} tải
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl bg-stone-50 border border-stone-200 px-4 py-5 text-center text-xs text-stone-500">
                    Chưa có lượt tải ảnh nào được ghi nhận trong phiên này.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
