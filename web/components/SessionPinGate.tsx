'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { LockIcon } from './WebIcons';
import { verifySessionPin, type SessionRecord } from '@/services/sessionRepository';

interface SessionPinGateProps {
  session: SessionRecord;
  onUnlocked: () => void;
}

export function SessionPinGate({ session, onUnlocked }: SessionPinGateProps) {
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pin.replace(/[^0-9]/g, '');
    if (cleaned.length < 4) {
      setErrorMsg('Vui lòng nhập đủ mã PIN (4–6 chữ số).');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const ok = await verifySessionPin(session.id, cleaned);
      if (!ok) {
        setErrorMsg('Mã PIN chưa chính xác. Vui lòng hỏi lại nhiếp ảnh gia.');
        setPin('');
        return;
      }
      onUnlocked();
    } catch {
      setErrorMsg('Không kiểm tra được mã PIN. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const displayStudio = (session.brand_name ?? '').trim() || 'ShotDropVN Studio';

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#111110] flex flex-col">
      <header className="sticky top-0 z-30 bg-[#F7F7F5]/92 backdrop-blur-md border-b border-stone-200/90">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 rounded-lg"
          >
            <Image
              src="/icon.png"
              alt="ShotDropVN"
              width={30}
              height={30}
              unoptimized
              className="w-7.5 h-7.5 rounded-lg shrink-0"
            />
            <span className="font-extrabold text-sm sm:text-base text-stone-900 truncate">
              {displayStudio}
            </span>
          </Link>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-stone-100 text-stone-700 border border-stone-200 shrink-0">
            <LockIcon className="w-3.5 h-3.5" />
            Album riêng tư
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-3xl bg-white border border-stone-200/90 shadow-xs p-6 sm:p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-900">
              <LockIcon className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Phiên #{session.qr_code_hash}
              </p>
              <h1 className="text-xl font-extrabold tracking-tight text-stone-900">
                {session.event_name}
              </h1>
              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-xs mx-auto">
                Album này được bảo vệ bằng mã PIN. Nhập mã từ nhiếp ảnh gia để xem và tải ảnh gốc.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="session-pin-input"
                className="block text-xs font-bold text-stone-700"
              >
                Mã PIN truy cập (4–6 chữ số)
              </label>
              <input
                id="session-pin-input"
                type="password"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={6}
                value={pin}
                onChange={(e) => {
                  setErrorMsg(null);
                  setPin(e.target.value.replace(/[^0-9]/g, '').slice(0, 6));
                }}
                placeholder="••••"
                className="w-full h-13 px-4 rounded-xl bg-stone-50 border border-stone-300 text-center text-2xl font-extrabold tracking-[0.45em] text-stone-900 tabular-nums placeholder:tracking-[0.4em] placeholder:text-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:border-emerald-600"
              />
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700 text-center"
              >
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || pin.length < 4}
              className="w-full min-h-[48px] px-5 rounded-xl bg-stone-900 hover:bg-black disabled:opacity-45 text-white text-sm font-extrabold transition cursor-pointer flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-white/35 border-t-white animate-spin" />
                  <span>Đang xác thực...</span>
                </>
              ) : (
                <span>Mở khoá Album</span>
              )}
            </button>
          </form>

          <div className="pt-2 border-t border-stone-200/80 flex items-center justify-between text-xs text-stone-500">
            <span>{displayStudio}</span>
            <Link
              href="/"
              className="font-bold text-stone-700 hover:text-stone-900 underline underline-offset-2"
            >
              Về trang chủ
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
