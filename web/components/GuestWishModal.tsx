'use client';

import React, { useEffect, useState } from 'react';
import { ChatWishIcon, CheckIcon, CloseIcon } from './WebIcons';
import {
  submitGuestWish,
  type PhotoWishRecord,
} from '@/services/sessionRepository';

interface GuestWishModalProps {
  visible: boolean;
  sessionId: string;
  eventName: string;
  targetPhoto?: { id: string; thumbUrl?: string | null; imageUrl: string } | null;
  onSubmitted: (wish: PhotoWishRecord) => void;
  onClose: () => void;
}

const GUEST_NAME_STORAGE_KEY = 'shotdrop_guest_wish_name';

export function GuestWishModal({
  visible,
  sessionId,
  eventName,
  targetPhoto,
  onSubmitted,
  onClose,
}: GuestWishModalProps) {
  const [guestName, setGuestName] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setErrorMsg(null);
    try {
      const saved = window.localStorage.getItem(GUEST_NAME_STORAGE_KEY);
      if (saved && !guestName) setGuestName(saved);
    } catch {
      // Ignore storage error
    }
  }, [guestName, visible]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, submitting, visible]);

  if (!visible) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = guestName.trim();
    const cleanMsg = message.trim();
    if (!cleanName || !cleanMsg) {
      setErrorMsg('Vui lòng nhập tên của bạn và lời chúc.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const created = await submitGuestWish(
        sessionId,
        cleanName,
        cleanMsg,
        targetPhoto?.id ?? null
      );
      try {
        window.localStorage.setItem(GUEST_NAME_STORAGE_KEY, cleanName);
      } catch {
        // Ignore storage error
      }
      setMessage('');
      onSubmitted(created);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không gửi được lời chúc.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Gửi lời chúc lên màn hình LED"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Đóng gửi lời chúc"
        onClick={() => {
          if (!submitting) onClose();
        }}
        className="fixed inset-0 w-full h-full bg-black/65 backdrop-blur-xs border-0 p-0 cursor-default"
      />
      <div className="relative z-10 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-stone-200/90 shadow-2xl overflow-hidden pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="px-5 pt-5 pb-3.5 border-b border-stone-200/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
              <ChatWishIcon className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-stone-900 truncate">
                Gửi lời chúc lên màn hình LED
              </h2>
              <p className="text-xs text-stone-600 truncate">{eventName}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Đóng gửi lời chúc"
            className="w-10 h-10 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center cursor-pointer transition shrink-0"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          {targetPhoto && (
            <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-stone-50 border border-stone-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={targetPhoto.thumbUrl || targetPhoto.imageUrl}
                alt="Ảnh đính kèm lời chúc"
                className="w-12 h-12 rounded-xl object-cover shrink-0"
              />
              <div className="text-xs text-stone-600">
                <strong className="text-stone-900 block">
                  Đính kèm khoảnh khắc này
                </strong>
                Lời chúc sẽ hiện trực tiếp trên màn hình trình chiếu sự kiện.
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="wish-guest-name"
              className="block text-xs font-bold text-stone-700"
            >
              Tên của bạn
            </label>
            <input
              id="wish-guest-name"
              type="text"
              maxLength={60}
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Vd: Minh Anh (Bàn 05)"
              className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="wish-message-input"
                className="block text-xs font-bold text-stone-700"
              >
                Lời chúc / Cảm nghĩ
              </label>
              <span className="text-[11px] font-semibold text-stone-500 tabular-nums">
                {message.length}/180
              </span>
            </div>
            <textarea
              id="wish-message-input"
              rows={3}
              maxLength={180}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Chúc hai bạn trăm năm hạnh phúc! Ảnh đẹp xuất sắc!"
              className="w-full p-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900 resize-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700"
            >
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !guestName.trim() || !message.trim()}
            className="w-full min-h-[48px] px-4 rounded-xl bg-stone-900 hover:bg-black disabled:opacity-45 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition"
          >
            {submitting ? (
              <span>Đang gửi lên màn hình LED...</span>
            ) : (
              <>
                <CheckIcon className="w-4 h-4" />
                <span>Gửi lời chúc ngay</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
