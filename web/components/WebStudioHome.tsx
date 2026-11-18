'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useWebAuth } from '@/hooks/useWebAuth';
import { WebAuthModal } from './WebAuthModal';
import {
  AppleBrandIcon,
  FacebookBrandIcon,
  GitHubBrandIcon,
  GoogleBrandIcon,
  MailOutlineIcon,
  PhoneOutlineIcon,
  UserOutlineIcon,
} from './WebBrandIcons';
import { CheckIcon, CopyLinkIcon } from './WebIcons';

export const WebStudioHome: React.FC = () => {
  const router = useRouter();
  const {
    profile,
    entitlements,
    sessions,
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
    createSession,
    endSession,
    signOut,
  } = useWebAuth();

  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [joinHash, setJoinHash] = useState('');
  const [newSessionTitle, setNewSessionTitle] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const isPro = entitlements.plan === 'pro';

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinHash.trim().replace(/^#/, '').toLowerCase();
    if (!cleaned) return;
    router.push(`/s/${encodeURIComponent(cleaned)}`);
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await createSession(newSessionTitle);
    if (created) {
      setNewSessionTitle('');
    }
  };

  const handleCopyLink = async (hash: string) => {
    const url = `${window.location.origin}/s/${hash}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(hash);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#111110]">
      {/* Sticky Top Navigation */}
      <header className="sticky top-0 z-30 bg-[#F7F7F5]/92 backdrop-blur-md border-b border-stone-200/90">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Image
              src="/icon.png"
              alt="ShotDropVN"
              width={32}
              height={32}
              unoptimized
              className="w-8 h-8 rounded-lg shrink-0 shadow-2xs"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm sm:text-base tracking-tight text-stone-900 truncate">
                  ShotDropVN Studio
                </span>
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  QR Live
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                clearMessages();
                setIsAuthOpen(true);
              }}
              className="h-9 pl-2 pr-3 rounded-full bg-white border border-stone-300 hover:bg-stone-100 transition flex items-center gap-2 cursor-pointer"
            >
              <span
                className={`w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center ${
                  profile
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-200 text-stone-800'
                }`}
              >
                {profile ? (
                  profile.displayName.charAt(0).toUpperCase()
                ) : (
                  <UserOutlineIcon className="w-3.5 h-3.5" />
                )}
              </span>
              <span className="text-xs font-bold text-stone-900 max-w-[110px] truncate">
                {profile
                  ? profile.username
                    ? `@${profile.username}`
                    : profile.displayName
                  : 'Đăng nhập'}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                  isPro
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-stone-100 text-stone-600 border border-stone-200'
                }`}
              >
                {isPro ? 'Pro' : 'Free'}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        {/* Top Row: Quick Album Lookup + Account / Studio CTA */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 rounded-2xl bg-white border border-stone-200/90 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-stone-900 leading-tight">
                Giao ảnh sự kiện qua QR
              </h1>
              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-lg">
                Nhập mã phiên để mở album ảnh gốc, hoặc đăng nhập để quản lý phiên trên nhiều thiết bị.
              </p>
            </div>

            <form
              onSubmit={handleJoinSubmit}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                value={joinHash}
                onChange={(e) => setJoinHash(e.target.value)}
                placeholder="Mã phiên QR (vd: ab12cd)"
                className="flex-1 h-11 px-4 rounded-xl bg-stone-50 border border-stone-300 text-sm font-semibold text-stone-900 placeholder:text-stone-500 placeholder:font-normal focus:outline-none focus:border-stone-900"
              />
              <button
                type="submit"
                disabled={!joinHash.trim()}
                className="h-11 px-5 rounded-xl bg-stone-900 hover:bg-black text-white text-sm font-bold disabled:opacity-45 transition cursor-pointer shrink-0"
              >
                Mở Album
              </button>
            </form>
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-white border border-stone-200/90 p-6 flex flex-col justify-between gap-4">
            {!authInitialized ? (
              <div className="h-full flex items-center justify-center text-xs font-semibold text-stone-500">
                Đang kiểm tra phiên đăng nhập...
              </div>
            ) : profile ? (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-extrabold text-stone-900 truncate">
                      {profile.displayName}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                        isPro
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-stone-100 text-stone-700 border border-stone-300'
                      }`}
                    >
                      Gói {isPro ? 'Pro' : 'Free'}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    {[
                      profile.username ? `@${profile.username}` : null,
                      profile.email || profile.phone || null,
                      profile.studioName || null,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </p>
                </div>

                <div className="rounded-xl bg-stone-50 border border-stone-200 px-3.5 py-3 text-xs text-stone-700 flex items-center justify-between tabular-nums">
                  <span>Phiên đang mở</span>
                  <span className="font-extrabold text-stone-900">
                    {sessions.length} / {entitlements.maxActiveSessions}
                  </span>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      clearMessages();
                      setIsAuthOpen(true);
                    }}
                    className="flex-1 h-10 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold transition cursor-pointer"
                  >
                    Hồ sơ &amp; Bảo mật
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="px-4 h-10 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold transition cursor-pointer"
                  >
                    Đăng xuất
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <h2 className="text-base font-extrabold text-stone-900">
                    Đăng nhập Studio
                  </h2>
                  <p className="text-xs text-stone-600">
                    Email, @username, SĐT OTP hoặc OAuth
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void signInOAuth('google')}
                    className="flex-1 min-w-[120px] h-10 px-3 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-300 text-xs font-bold text-stone-900 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <GoogleBrandIcon className="w-4 h-4" />
                    Google
                  </button>
                  <button
                    type="button"
                    onClick={() => void signInOAuth('apple')}
                    className="h-10 px-3 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-300 text-xs font-bold text-stone-900 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <AppleBrandIcon className="w-4 h-4" />
                    Apple
                  </button>
                  <button
                    type="button"
                    onClick={() => void signInOAuth('facebook')}
                    aria-label="Facebook"
                    className="h-10 w-10 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-300 inline-flex items-center justify-center cursor-pointer"
                  >
                    <FacebookBrandIcon className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void signInOAuth('github')}
                    aria-label="GitHub"
                    className="h-10 w-10 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-300 inline-flex items-center justify-center cursor-pointer"
                  >
                    <GitHubBrandIcon className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    clearMessages();
                    setIsAuthOpen(true);
                  }}
                  className="w-full h-10 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <PhoneOutlineIcon className="w-3.5 h-3.5" />
                  <MailOutlineIcon className="w-3.5 h-3.5" />
                  <span>Đăng nhập Email / @username / SĐT</span>
                </button>
              </>
            )}
          </div>
        </section>

        {/* Signed-in Multi-Session Studio Manager */}
        {profile ? (
          <section className="rounded-2xl bg-white border border-stone-200/90 p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-200 pb-4">
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-stone-900">
                  Phiên chụp ({sessions.length}/{entitlements.maxActiveSessions})
                </h2>
                <p className="text-xs text-stone-600 mt-0.5">
                  Mã QR &amp; mã ghép Desktop Tauri
                </p>
              </div>

              <form
                onSubmit={(e) => void handleCreateSession(e)}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={newSessionTitle}
                  onChange={(e) => setNewSessionTitle(e.target.value)}
                  placeholder="Tên sự kiện mới..."
                  className="h-9 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="h-9 px-4 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold disabled:opacity-45 cursor-pointer shrink-0"
                >
                  + Tạo phiên
                </button>
              </form>
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {errorMsg}
              </div>
            )}

            {sessions.length === 0 ? (
              <div className="py-10 text-center text-sm text-stone-600">
                Chưa có phiên chụp nào đang hoạt động. Tạo phiên mới ở góc trên
                hoặc mở app Mobile / Desktop để tự đồng bộ.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {sessions.map((sess) => (
                  <div
                    key={sess.id}
                    className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-stone-900 truncate">
                          {sess.event_name}
                        </div>
                        <div className="text-xs text-stone-600 mt-0.5 tabular-nums">
                          Mã QR: <strong>#{sess.qr_code_hash}</strong>
                          {sess.pairing_code
                            ? ` • Ghép Desktop: ${sess.pairing_code}`
                            : ''}
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                        Live
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        href={`/s/${sess.qr_code_hash}`}
                        className="flex-1 h-9 rounded-lg bg-stone-900 hover:bg-black text-white text-xs font-bold inline-flex items-center justify-center transition"
                      >
                        Mở Album
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleCopyLink(sess.qr_code_hash)}
                        className="h-9 px-3 rounded-lg bg-white border border-stone-300 hover:bg-stone-100 text-xs font-semibold text-stone-800 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedId === sess.qr_code_hash ? (
                          <>
                            <CheckIcon className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <CopyLinkIcon className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void endSession(sess.id)}
                        className="h-9 px-3 rounded-lg bg-red-50 border border-red-200 hover:bg-red-100 text-xs font-semibold text-red-700 cursor-pointer"
                      >
                        Đóng
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : (
          /* Free vs Pro Transparent Tier Breakdown */
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-2xl bg-white border border-stone-200/90 p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-stone-900">
                  Gói Free
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-stone-100 text-stone-700 border border-stone-300">
                  Miễn phí
                </span>
              </div>
              <ul className="space-y-2 text-xs text-stone-700">
                <li className="flex items-center gap-2">
                  <CheckIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                  1 phiên chụp QR hoạt động cùng lúc
                </li>
                <li className="flex items-center gap-2">
                  <CheckIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                  USB OTG &amp; Canon Wi-Fi FTP trên iOS / Android
                </li>
                <li className="flex items-center gap-2">
                  <CheckIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                  Khách quét QR tải ảnh gốc ngay không cần cài app
                </li>
              </ul>
            </div>

            <div className="rounded-2xl bg-white border border-emerald-200 p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-stone-900">
                  Gói Pro
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  Studio Multi-Device
                </span>
              </div>
              <ul className="space-y-2 text-xs text-stone-700">
                <li className="flex items-center gap-2">
                  <CheckIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                  Mở nhiều phiên chụp QR song song (Multi-session)
                </li>
                <li className="flex items-center gap-2">
                  <CheckIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                  App Desktop Tauri Sync 2 chiều (Inbox/Outbox Lightroom)
                </li>
                <li className="flex items-center gap-2">
                  <CheckIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                  Đồng bộ tài khoản qua Email, @username, SĐT &amp; OAuth
                </li>
              </ul>
            </div>
          </section>
        )}
      </main>

      <WebAuthModal
        visible={isAuthOpen}
        profile={profile}
        entitlements={entitlements}
        loading={loading}
        errorMsg={errorMsg}
        statusMsg={statusMsg}
        onSignInIdentifier={signInWithIdentifier}
        onSignUpAccount={signUpAccount}
        onSendPhoneOtp={sendPhoneOtp}
        onVerifyPhoneOtp={verifyPhoneOtp}
        onSendEmailOtp={sendEmailOtp}
        onVerifyEmailOtp={verifyEmailOtp}
        onResetPassword={resetPassword}
        onSignInOAuth={signInOAuth}
        onUpdateProfile={updateProfile}
        onSignOut={signOut}
        onClose={() => setIsAuthOpen(false)}
      />
    </div>
  );
};
