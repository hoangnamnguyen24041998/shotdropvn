'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useWebAuth } from '@/hooks/useWebAuth';
import { ProCheckoutCard } from '@/components/ProCheckoutCard';
import { WebAuthModal } from '@/components/WebAuthModal';
import { CheckIcon } from '@/components/WebIcons';
import { PRO_MONTHLY_PRICE_VND, formatVnd } from '@/lib/authHelpers';

const PRO_FEATURES = [
  'Mở tối đa 20 phiên QR hoạt động song song',
  'Không giới hạn số lượng ảnh tải lên mỗi phiên chụp',
  'Hẹn giờ tự động kết thúc phiên (Pro) trên Mobile & Desktop',
  'Ứng dụng ShotDropVN Desktop đồng bộ 2 chiều Inbox/Outbox Lightroom',
  'Tắt watermark trên ảnh giao cho khách',
];

export default function ProBillingPage() {
  const {
    profile,
    entitlements,
    loading,
    authInitialized,
    errorMsg,
    statusMsg,
    clearMessages,
    signInWithIdentifier,
    signUpAccount,
    sendPhoneOtp,
    verifyPhoneOtp,
    sendEmailOtp,
    verifyEmailOtp,
    resetPassword,
    signInOAuth,
    updateProfile,
    refreshEntitlements,
    signOut,
  } = useWebAuth();

  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const isPro = entitlements.plan === 'pro';

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#111110]">
      <header className="sticky top-0 z-30 bg-[#F7F7F5]/95 backdrop-blur-md border-b border-stone-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 no-underline text-stone-900"
          >
            <Image
              src="/icon.png"
              alt="ShotDropVN"
              width={30}
              height={30}
              unoptimized
              className="w-7 h-7 rounded-lg"
            />
            <span className="font-extrabold text-sm tracking-tight">
              ShotDropVN Studio
            </span>
          </Link>

          <Link
            href="/"
            className="h-8 px-3 rounded-lg bg-stone-200/80 hover:bg-stone-300/80 text-xs font-bold text-stone-900 inline-flex items-center no-underline transition"
          >
            ← Quay lại Studio
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="rounded-2xl bg-white border border-stone-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-stone-900">
                ShotDropVN Pro
              </h1>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                  isPro
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-stone-100 text-stone-700 border border-stone-300'
                }`}
              >
                {isPro ? 'Đang kích hoạt PRO' : `${formatVnd(PRO_MONTHLY_PRICE_VND)} / tháng`}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-stone-600">
              Dành cho studio và nhiếp ảnh gia sự kiện cần chạy nhiều phiên QR cùng lúc và đồng bộ Desktop 2 chiều.
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-stone-200 p-6 space-y-3">
          <h2 className="text-sm font-extrabold text-stone-900">
            Quyền lợi gói Pro
          </h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs sm:text-[13px] text-stone-700">
            {PRO_FEATURES.map((feat) => (
              <li key={feat} className="flex items-start gap-2">
                <CheckIcon className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
        </div>

        {!authInitialized ? (
          <div className="rounded-2xl bg-white border border-stone-200 p-8 text-center text-xs font-semibold text-stone-500">
            Đang kiểm tra tài khoản...
          </div>
        ) : !profile ? (
          <div className="rounded-2xl bg-white border border-stone-200 p-6 text-center space-y-3">
            <div className="text-base font-extrabold text-stone-900">
              Đăng nhập để thanh toán nâng cấp gói Pro
            </div>
            <p className="text-xs text-stone-600 max-w-md mx-auto">
              Sau khi đăng nhập, bạn có thể tạo mã VietQR và tài khoản của bạn sẽ tự động nâng cấp lên Pro ngay khi chuyển khoản hoàn tất.
            </p>
            <button
              type="button"
              onClick={() => {
                clearMessages();
                setIsAuthOpen(true);
              }}
              className="h-10 px-5 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold cursor-pointer"
            >
              Đăng nhập / Đăng ký
            </button>
          </div>
        ) : (
          <ProCheckoutCard
            userId={profile.id}
            entitlements={entitlements}
            onUpgraded={refreshEntitlements}
          />
        )}
      </main>

      <WebAuthModal
        visible={isAuthOpen}
        profile={profile}
        entitlements={entitlements}
        loading={loading}
        errorMsg={errorMsg}
        statusMsg={statusMsg}
        onClearMessages={clearMessages}
        onSignInIdentifier={signInWithIdentifier}
        onSignUpAccount={signUpAccount}
        onSendPhoneOtp={sendPhoneOtp}
        onVerifyPhoneOtp={verifyPhoneOtp}
        onSendEmailOtp={sendEmailOtp}
        onVerifyEmailOtp={verifyEmailOtp}
        onResetPassword={resetPassword}
        onSignInOAuth={signInOAuth}
        onUpdateProfile={updateProfile}
        onRefreshEntitlements={refreshEntitlements}
        onSignOut={signOut}
        onClose={() => setIsAuthOpen(false)}
      />
    </div>
  );
}
