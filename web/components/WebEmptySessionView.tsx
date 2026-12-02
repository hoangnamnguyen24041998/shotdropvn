'use client';

import Image from 'next/image';
import { RefreshIcon } from './WebIcons';

/**
 * Clean editorial empty state shown on Web when no photography session is currently live.
 */
export function WebEmptySessionView() {
  return (
    <main className="min-h-screen bg-[#F7F7F5] text-[#111110] flex items-center justify-center px-4 py-10">
      <section
        aria-label="Trạng thái phiên chụp"
        className="w-full max-w-md rounded-3xl bg-white border border-stone-200/90 shadow-xs px-6 py-10 sm:px-8 sm:py-12 text-center flex flex-col items-center"
      >
        <div className="w-16 h-16 rounded-2xl bg-stone-100 border border-stone-200/80 flex items-center justify-center mb-5">
          <Image
            src="/icon.png"
            alt="ShotDropVN"
            width={40}
            height={40}
            unoptimized
            className="w-10 h-10 rounded-xl"
          />
        </div>

        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-stone-900">
          Chưa có phiên chụp nào đang mở
        </h1>

        <p className="mt-2.5 text-sm text-stone-600 leading-relaxed max-w-sm">
          Khi nhiếp ảnh gia bắt đầu phiên chụp hoặc bạn quét mã QR sự kiện, danh sách ảnh gốc sẽ hiển thị ngay tại đây.
        </p>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 min-h-[44px] px-5 py-2.5 rounded-full bg-stone-900 hover:bg-black text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:ring-offset-2"
        >
          <RefreshIcon className="w-4 h-4" />
          <span>Kiểm tra lại</span>
        </button>
      </section>
    </main>
  );
}
