'use client';

import React, { useEffect, useState } from 'react';
import {
  AppleBrandIcon,
  FacebookBrandIcon,
  GitHubBrandIcon,
  GoogleBrandIcon,
  UserOutlineIcon,
} from './WebBrandIcons';
import { CloseIcon } from './WebIcons';
import {
  normalizePhoneVN,
  type OAuthProviderId,
  type WebAuthProfile,
  type WebEntitlements,
} from '@/lib/authHelpers';

type AuthView = 'signin' | 'signup' | 'email_otp' | 'reset';
type SignInMethod = 'account' | 'phone';

interface WebAuthModalProps {
  visible: boolean;
  profile: WebAuthProfile | null;
  entitlements: WebEntitlements;
  loading: boolean;
  errorMsg: string | null;
  statusMsg: string | null;
  onSignInIdentifier: (identifier: string, password: string) => Promise<boolean>;
  onSignUpAccount: (payload: {
    email: string;
    password: string;
    displayName?: string;
    username?: string;
    studioName?: string;
  }) => Promise<boolean>;
  onSendPhoneOtp: (phone: string) => Promise<{ ok: boolean; normalized: string }>;
  onVerifyPhoneOtp: (phone: string, otp: string) => Promise<boolean>;
  onSendEmailOtp: (email: string) => Promise<boolean>;
  onVerifyEmailOtp: (email: string, otp: string) => Promise<boolean>;
  onResetPassword: (identifier: string) => Promise<boolean>;
  onSignInOAuth: (provider: OAuthProviderId) => Promise<boolean>;
  onUpdateProfile: (payload: {
    displayName?: string;
    username?: string;
    studioName?: string;
    phoneOrZalo?: string;
  }) => Promise<boolean>;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}

export const WebAuthModal: React.FC<WebAuthModalProps> = ({
  visible,
  profile,
  entitlements,
  loading,
  errorMsg,
  statusMsg,
  onSignInIdentifier,
  onSignUpAccount,
  onSendPhoneOtp,
  onVerifyPhoneOtp,
  onSendEmailOtp,
  onVerifyEmailOtp,
  onResetPassword,
  onSignInOAuth,
  onUpdateProfile,
  onSignOut,
  onClose,
}) => {
  const [authView, setAuthView] = useState<AuthView>('signin');
  const [signInMethod, setSignInMethod] = useState<SignInMethod>('account');

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [signUpName, setSignUpName] = useState('');
  const [signUpUsername, setSignUpUsername] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');

  const [phoneInput, setPhoneInput] = useState('');
  const [phoneOtpSentTo, setPhoneOtpSentTo] = useState<string | null>(null);
  const [phoneOtp, setPhoneOtp] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const [otpEmail, setOtpEmail] = useState('');
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtp, setEmailOtp] = useState('');

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editStudio, setEditStudio] = useState('');
  const [editPhone, setEditPhone] = useState('');

  useEffect(() => {
    if (!visible) {
      setAuthView('signin');
      setEditing(false);
    }
  }, [visible]);

  useEffect(() => {
    if (profile) {
      setEditName(profile.displayName || '');
      setEditUsername(profile.username || '');
      setEditStudio(profile.studioName || '');
      setEditPhone(profile.phoneOrZalo || profile.phone || '');
    }
  }, [profile]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  if (!visible) return null;

  const isPro = entitlements.plan === 'pro';
  const normalizedPhone = normalizePhoneVN(phoneInput);

  const modalTitle = profile
    ? editing
      ? 'Sửa hồ sơ'
      : 'Tài khoản'
    : authView === 'signup'
      ? 'Tạo tài khoản'
      : authView === 'email_otp'
        ? 'OTP qua Email'
        : authView === 'reset'
          ? 'Khôi phục mật khẩu'
          : 'Đăng nhập';

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onSignInIdentifier(identifier, password);
    if (ok) {
      setPassword('');
      onClose();
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onSignUpAccount({
      email: signUpEmail,
      password: signUpPassword,
      displayName: signUpName,
      username: signUpUsername,
    });
    if (ok) {
      setSignUpPassword('');
      setAuthView('signin');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tài khoản ShotDropVN"
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-[410px] max-h-[90vh] overflow-y-auto rounded-2xl bg-[#F7F7F5] border border-stone-200 shadow-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {((!profile && authView !== 'signin') || (profile && editing)) && (
              <button
                type="button"
                onClick={() => {
                  if (profile) setEditing(false);
                  else setAuthView('signin');
                }}
                className="px-2.5 py-1 rounded-full bg-stone-200/80 hover:bg-stone-300/80 text-xs font-bold text-stone-900 cursor-pointer"
              >
                ← Quay lại
              </button>
            )}
            <h2 className="text-[17px] font-extrabold tracking-tight text-stone-900">
              {modalTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-full bg-stone-200/80 hover:bg-stone-300/80 text-stone-800 flex items-center justify-center cursor-pointer transition"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        {statusMsg && !errorMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
            {statusMsg}
          </div>
        )}

        {/* ==================== SIGNED IN ==================== */}
        {profile ? (
          editing ? (
            <div className="rounded-xl bg-white border border-stone-200 p-4 space-y-2.5">
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Tên hiển thị"
                className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
              />
              <input
                type="text"
                value={editUsername}
                onChange={(e) => setEditUsername(e.target.value)}
                placeholder="@username"
                className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
              />
              <input
                type="text"
                value={editStudio}
                onChange={(e) => setEditStudio(e.target.value)}
                placeholder="Tên Studio"
                className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
              />
              <input
                type="tel"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="SĐT / Zalo"
                className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
              />
              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  void onUpdateProfile({
                    displayName: editName,
                    username: editUsername,
                    studioName: editStudio,
                    phoneOrZalo: editPhone,
                  }).then((ok) => {
                    if (ok) setEditing(false);
                  })
                }
                className="w-full h-10 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {loading ? 'Đang lưu...' : 'Lưu hồ sơ'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl bg-white border border-stone-200 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-stone-900 text-white flex items-center justify-center font-extrabold text-sm shrink-0">
                    {profile.displayName.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-stone-900 truncate">
                      {profile.displayName}
                    </div>
                    <div className="text-xs text-stone-600 truncate">
                      {[
                        profile.username ? `@${profile.username}` : null,
                        profile.email || profile.phone || null,
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </div>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase shrink-0 ${
                    isPro
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-stone-100 text-stone-700 border border-stone-300'
                  }`}
                >
                  {isPro ? 'Pro' : 'Free'}
                </span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="flex-1 h-10 rounded-xl bg-white border border-stone-300 hover:bg-stone-50 text-stone-900 text-xs font-semibold cursor-pointer"
                >
                  Sửa hồ sơ
                </button>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  disabled={loading}
                  className="px-4 h-10 rounded-xl bg-red-50 border border-red-200 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Đăng xuất
                </button>
              </div>
            </div>
          )
        ) : authView === 'signin' ? (
          /* ==================== CLEAN SIGN IN ==================== */
          <div className="space-y-3">
            {/* Primary Google OAuth */}
            <button
              type="button"
              disabled={loading}
              onClick={() => void onSignInOAuth('google')}
              className="w-full h-11 rounded-xl bg-white hover:bg-stone-100 border border-stone-300 text-xs font-bold text-stone-900 flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
            >
              <GoogleBrandIcon className="w-4 h-4" />
              Tiếp tục với Google
            </button>

            {/* Compact OAuth strip */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => void onSignInOAuth('apple')}
                className="h-10 rounded-xl bg-white hover:bg-stone-100 border border-stone-200 text-xs font-semibold text-stone-900 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <AppleBrandIcon className="w-4 h-4" />
                Apple
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void onSignInOAuth('facebook')}
                className="h-10 rounded-xl bg-white hover:bg-stone-100 border border-stone-200 text-xs font-semibold text-stone-900 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <FacebookBrandIcon className="w-4 h-4" />
                Facebook
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void onSignInOAuth('github')}
                className="h-10 rounded-xl bg-white hover:bg-stone-100 border border-stone-200 text-xs font-semibold text-stone-900 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <GitHubBrandIcon className="w-4 h-4" />
                GitHub
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="flex-1 h-px bg-stone-200" />
              <span className="text-[11px] font-medium text-stone-500">hoặc</span>
              <div className="flex-1 h-px bg-stone-200" />
            </div>

            {/* Single switcher: Email / Tài khoản vs Số điện thoại */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-stone-200/70">
              <button
                type="button"
                onClick={() => setSignInMethod('account')}
                className={`h-8 rounded-lg text-xs font-bold cursor-pointer transition ${
                  signInMethod === 'account'
                    ? 'bg-white text-stone-900 shadow-2xs'
                    : 'text-stone-600'
                }`}
              >
                Email / Tài khoản
              </button>
              <button
                type="button"
                onClick={() => setSignInMethod('phone')}
                className={`h-8 rounded-lg text-xs font-bold cursor-pointer transition ${
                  signInMethod === 'phone'
                    ? 'bg-white text-stone-900 shadow-2xs'
                    : 'text-stone-600'
                }`}
              >
                Số điện thoại
              </button>
            </div>

            {signInMethod === 'account' ? (
              <form
                onSubmit={(e) => void handleSignInSubmit(e)}
                className="rounded-xl bg-white border border-stone-200 p-4 space-y-2.5"
              >
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Email hoặc @username"
                  required
                  className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mật khẩu"
                  required
                  minLength={6}
                  className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
                />

                <div className="flex items-center justify-between text-[11.5px] font-semibold text-stone-600 px-0.5">
                  <button
                    type="button"
                    onClick={() => setAuthView('email_otp')}
                    className="hover:text-stone-900 cursor-pointer"
                  >
                    Dùng OTP Email
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthView('reset')}
                    className="hover:text-stone-900 cursor-pointer"
                  >
                    Quên mật khẩu?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-10 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
                </button>
              </form>
            ) : (
              <div className="rounded-xl bg-white border border-stone-200 p-4 space-y-2.5">
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="Số điện thoại (09xx...)"
                  className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
                />
                {normalizedPhone.length >= 4 && (
                  <div className="text-[11px] font-semibold text-emerald-700">
                    {normalizedPhone}
                  </div>
                )}
                {phoneOtpSentTo && (
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={phoneOtp}
                    onChange={(e) => setPhoneOtp(e.target.value)}
                    placeholder="Mã OTP 6 số"
                    className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-sm font-bold tracking-[0.25em] text-center tabular-nums text-stone-900"
                  />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={loading || cooldown > 0}
                    onClick={() =>
                      void onSendPhoneOtp(phoneInput).then((res) => {
                        if (res.ok) {
                          setPhoneOtpSentTo(res.normalized);
                          setCooldown(60);
                        }
                      })
                    }
                    className={`flex-1 h-10 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 ${
                      phoneOtpSentTo
                        ? 'bg-stone-200 text-stone-900'
                        : 'bg-stone-900 text-white'
                    }`}
                  >
                    {cooldown > 0
                      ? `${cooldown}s`
                      : phoneOtpSentTo
                        ? 'Gửi lại'
                        : 'Gửi mã OTP'}
                  </button>
                  {phoneOtpSentTo && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() =>
                        void onVerifyPhoneOtp(
                          phoneOtpSentTo || phoneInput,
                          phoneOtp
                        ).then((ok) => {
                          if (ok) {
                            setPhoneOtp('');
                            setPhoneOtpSentTo(null);
                            onClose();
                          }
                        })
                      }
                      className="flex-1 h-10 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Xác thực
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="text-center pt-0.5">
              <button
                type="button"
                onClick={() => setAuthView('signup')}
                className="text-xs text-stone-600 cursor-pointer"
              >
                Chưa có tài khoản?{' '}
                <strong className="text-stone-900 hover:underline">
                  Đăng ký ngay
                </strong>
              </button>
            </div>
          </div>
        ) : authView === 'signup' ? (
          <form
            onSubmit={(e) => void handleSignUpSubmit(e)}
            className="rounded-xl bg-white border border-stone-200 p-4 space-y-2.5"
          >
            <input
              type="text"
              value={signUpName}
              onChange={(e) => setSignUpName(e.target.value)}
              placeholder="Tên hiển thị / Studio"
              className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
            />
            <input
              type="text"
              value={signUpUsername}
              onChange={(e) => setSignUpUsername(e.target.value)}
              placeholder="@username (tuỳ chọn)"
              className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
            />
            <input
              type="email"
              value={signUpEmail}
              onChange={(e) => setSignUpEmail(e.target.value)}
              placeholder="Email *"
              required
              className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
            />
            <input
              type="password"
              value={signUpPassword}
              onChange={(e) => setSignUpPassword(e.target.value)}
              placeholder="Mật khẩu (>= 6 ký tự) *"
              required
              minLength={6}
              className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full h-10 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Đang tạo...' : 'Tạo tài khoản Free'}
            </button>
          </form>
        ) : authView === 'email_otp' ? (
          <div className="rounded-xl bg-white border border-stone-200 p-4 space-y-2.5">
            <input
              type="email"
              value={otpEmail}
              onChange={(e) => setOtpEmail(e.target.value)}
              placeholder="Email nhận mã OTP"
              className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
            />
            {emailOtpSent && (
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={emailOtp}
                onChange={(e) => setEmailOtp(e.target.value)}
                placeholder="Mã OTP 6 số"
                className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-sm font-bold tracking-[0.25em] text-center tabular-nums text-stone-900"
              />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  void onSendEmailOtp(otpEmail).then((ok) => {
                    if (ok) setEmailOtpSent(true);
                  })
                }
                className={`flex-1 h-10 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 ${
                  emailOtpSent
                    ? 'bg-stone-200 text-stone-900'
                    : 'bg-stone-900 text-white'
                }`}
              >
                {emailOtpSent ? 'Gửi lại' : 'Gửi OTP Email'}
              </button>
              {emailOtpSent && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    void onVerifyEmailOtp(otpEmail, emailOtp).then((ok) => {
                      if (ok) {
                        setEmailOtp('');
                        setEmailOtpSent(false);
                        onClose();
                      }
                    })
                  }
                  className="flex-1 h-10 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Xác nhận
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-white border border-stone-200 p-4 space-y-2.5">
            <input
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Email hoặc @username"
              className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
            />
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                void onResetPassword(identifier).then((ok) => {
                  if (ok) setAuthView('signin');
                })
              }
              className="w-full h-10 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Gửi email đặt lại mật khẩu
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
