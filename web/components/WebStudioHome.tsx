'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useWebAuth } from '@/hooks/useWebAuth';
import { GoogleBrandIcon, UserOutlineIcon } from './WebBrandIcons';
import {
  BarChartIcon,
  CheckIcon,
  CopyLinkIcon,
  LockIcon,
  SlidersIcon,
} from './WebIcons';
import type { SessionRecord } from '@/services/sessionRepository';

const WebAuthModal = dynamic(
  () => import('./WebAuthModal').then((m) => m.WebAuthModal),
  { ssr: false }
);

const SessionSettingsModal = dynamic(
  () => import('./SessionSettingsModal').then((m) => m.SessionSettingsModal),
  { ssr: false }
);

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
    refreshEntitlements,
    updateSessionInState,
    createSession,
    endSession,
    signOut,
  } = useWebAuth();

  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [settingsSession, setSettingsSession] = useState<SessionRecord | null>(
    null
  );
  const [joinHash, setJoinHash] = useState('');
  const [newSessionTitle, setNewSessionTitle] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmEndId, setConfirmEndId] = useState<string | null>(null);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) {
        clearTimeout(confirmTimerRef.current);
      }
    };
  }, []);

  const handleRequestEndSession = (sessionId: string) => {
    if (confirmEndId === sessionId) {
      if (confirmTimerRef.current) {
        clearTimeout(confirmTimerRef.current);
        confirmTimerRef.current = null;
      }
      setConfirmEndId(null);
      void endSession(sessionId);
      return;
    }
    setConfirmEndId(sessionId);
    if (confirmTimerRef.current) {
      clearTimeout(confirmTimerRef.current);
    }
    confirmTimerRef.current = setTimeout(() => {
      setConfirmEndId((curr) => (curr === sessionId ? null : curr));
      confirmTimerRef.current = null;
    }, 4000);
  };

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
    <div className="min-h-screen bg-[#F7F7F5] text-[#111110] overflow-x-clip">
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
              aria-label={profile ? 'Tài khoản' : 'Đăng nhập'}
              className="h-9 px-2 rounded-full bg-white border border-stone-300 hover:bg-stone-100 transition flex items-center gap-2 cursor-pointer"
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
              {profile && (
                <>
                  <span className="text-xs font-bold text-stone-900 max-w-[100px] truncate">
                    {profile.username
                      ? `@${profile.username}`
                      : profile.displayName}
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
                </>
              )}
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
                aria-label="Mã phiên QR"
                value={joinHash}
                onChange={(e) => setJoinHash(e.target.value)}
                placeholder="Mã phiên QR (vd: ab12cd)"
                className="flex-1 h-11 px-4 rounded-xl bg-stone-50 border border-stone-300 text-sm font-semibold text-stone-900 placeholder:text-stone-500 placeholder:font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:border-emerald-600"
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

                {isPro ? (
                  <div className="rounded-xl bg-stone-50 border border-stone-200 px-3.5 py-3 text-xs text-stone-700 flex items-center justify-between tabular-nums">
                    <span>Phiên đang mở</span>
                    <span className="font-extrabold text-stone-900">
                      {sessions.length} / {entitlements.maxActiveSessions}
                    </span>
                  </div>
                ) : (
                  <div className="rounded-xl bg-stone-50 border border-stone-200 px-3.5 py-3 text-xs text-stone-700 flex items-center justify-between">
                    <span>Trạng thái gói dịch vụ</span>
                    <span className="font-extrabold text-stone-900">
                      Free • Đang hoạt động
                    </span>
                  </div>
                )}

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
                    Tài khoản Studio
                  </h2>
                  <p className="text-xs text-stone-600">
                    Quản lý phiên QR &amp; đồng bộ thiết bị
                  </p>
                </div>

                {errorMsg && !isAuthOpen && (
                  <div
                    role="alert"
                    className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-medium text-red-700"
                  >
                    {errorMsg}
                  </div>
                )}

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => void signInOAuth('google')}
                    className="w-full h-10 px-3 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-300 text-xs font-bold text-stone-900 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <GoogleBrandIcon className="w-4 h-4" />
                    Tiếp tục với Google
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      clearMessages();
                      setIsAuthOpen(true);
                    }}
                    className="w-full h-10 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold inline-flex items-center justify-center transition cursor-pointer"
                  >
                    Email / SĐT / Phương thức khác
                  </button>
                </div>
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
                  {isPro
                    ? `Phiên chụp (${sessions.length}/${entitlements.maxActiveSessions})`
                    : 'Phiên chụp'}
                </h2>
                <p className="text-xs text-stone-600 mt-0.5">
                  Mã QR &amp; mã ghép Desktop Tauri
                </p>
              </div>

              <form
                onSubmit={(e) => void handleCreateSession(e)}
                className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto"
              >
                <input
                  type="text"
                  aria-label="Tên sự kiện mới"
                  value={newSessionTitle}
                  onChange={(e) => setNewSessionTitle(e.target.value)}
                  placeholder="Tên sự kiện mới..."
                  className="min-w-0 flex-1 sm:w-52 min-h-[44px] sm:min-h-[38px] px-3 rounded-xl bg-stone-50 border border-stone-300 text-sm sm:text-xs text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:border-emerald-600"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[44px] sm:min-h-[38px] px-4 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold disabled:opacity-45 cursor-pointer shrink-0"
                >
                  + Tạo phiên
                </button>
              </form>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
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
                        <div className="flex items-center gap-1.5 min-w-0">
                          <div className="text-sm font-bold text-stone-900 truncate">
                            {sess.event_name}
                          </div>
                          {sess.pin_required && (
                            <span
                              title="Bảo vệ bằng mã PIN"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-stone-200/80 text-stone-700 text-[10px] font-bold shrink-0"
                            >
                              <LockIcon className="w-2.5 h-2.5" />
                              PIN
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-stone-600 mt-0.5 tabular-nums">
                          Mã QR: <strong>#{sess.qr_code_hash}</strong>
                          {sess.pairing_code
                            ? ` • Ghép Desktop: ${sess.pairing_code}`
                            : ''}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[11px] font-semibold text-stone-500 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <BarChartIcon className="w-3 h-3 text-stone-400" />
                            {sess.view_count ?? 0} xem • {sess.download_count ?? 0} tải
                          </span>
                          {sess.watermark_enabled && (
                            <span className="text-emerald-700">• Watermark</span>
                          )}
                          {sess.brand_name && (
                            <span className="truncate max-w-[160px]">
                              • {sess.brand_name}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                        Live
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/s/${sess.qr_code_hash}`}
                        className="flex-1 min-w-[100px] min-h-[44px] sm:min-h-[38px] px-3 rounded-lg bg-stone-900 hover:bg-black text-white text-xs font-bold inline-flex items-center justify-center transition"
                      >
                        Mở Album
                      </Link>
                      <button
                        type="button"
                        onClick={() => setSettingsSession(sess)}
                        className="min-h-[44px] sm:min-h-[38px] px-3 rounded-lg bg-white border border-stone-300 hover:bg-stone-100 text-xs font-semibold text-stone-800 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <SlidersIcon className="w-3.5 h-3.5" />
                        <span>Cài đặt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyLink(sess.qr_code_hash)}
                        className="min-h-[44px] sm:min-h-[38px] px-3 rounded-lg bg-white border border-stone-300 hover:bg-stone-100 text-xs font-semibold text-stone-800 inline-flex items-center gap-1.5 cursor-pointer"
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
                        onClick={() => handleRequestEndSession(sess.id)}
                        className={`min-h-[44px] sm:min-h-[38px] px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                          confirmEndId === sess.id
                            ? 'bg-red-600 border-red-700 hover:bg-red-700 text-white'
                            : 'bg-red-50 border-red-200 hover:bg-red-100 text-red-700'
                        }`}
                      >
                        {confirmEndId === sess.id ? 'Xác nhận đóng?' : 'Đóng'}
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
                  Tạo mã QR chia sẻ ảnh trực tiếp (không tính phiên)
                </li>
                <li className="flex items-center gap-2">
                  <CheckIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                  USB OTG &amp; Canon Wi-Fi FTP trên iOS / Android (yêu cầu đăng nhập)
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
                  100.000đ / tháng
                </span>
              </div>
              <ul className="space-y-2 text-xs text-stone-700">
                <li className="flex items-center gap-2">
                  <CheckIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                  Mở quản lý &amp; tính phiên chuyên nghiệp (tối đa 20 phiên QR song song)
                </li>
                <li className="flex items-center gap-2">
                  <CheckIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                  App Desktop Tauri Sync 2 chiều (Inbox/Outbox Lightroom)
                </li>
                <li className="flex items-center gap-2">
                  <CheckIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                  Nâng cấp trực tiếp trên app Mobile hoặc Desktop
                </li>
              </ul>
            </div>
          </section>
        )}
      </main>

      {settingsSession && (
        <SessionSettingsModal
          visible={Boolean(settingsSession)}
          session={
            sessions.find((s) => s.id === settingsSession.id) ?? settingsSession
          }
          defaultStudioName={profile?.studioName}
          defaultContact={profile?.phoneOrZalo}
          onUpdated={(updated) => {
            updateSessionInState(updated);
            setSettingsSession(updated);
          }}
          onClose={() => setSettingsSession(null)}
        />
      )}

      {isAuthOpen && (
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
      )}
    </div>
  );
};
