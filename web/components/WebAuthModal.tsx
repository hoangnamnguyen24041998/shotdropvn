'use client';

import React, { useEffect, useId, useState } from 'react';
import { GoogleBrandIcon } from './WebBrandIcons';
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
  onClearMessages: () => void;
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
  onRefreshEntitlements?: () => Promise<void>;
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
  onClearMessages,
  onSignInIdentifier,
  onSignUpAccount,
  onSendPhoneOtp,
  onVerifyPhoneOtp,
  onSendEmailOtp,
  onVerifyEmailOtp,
  onResetPassword,
  onSignInOAuth,
  onUpdateProfile,
  onRefreshEntitlements,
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

  const formId = useId();
  const titleId = `${formId}-title`;

  const [editing, setEditing] = useState(false);
  const [planRefreshing, setPlanRefreshing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editStudio, setEditStudio] = useState('');
  const [editPhone, setEditPhone] = useState('');

  useEffect(() => {
    if (!visible) {
      setAuthView('signin');
      setEditing(false);
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, visible]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  if (!visible) return null;

  const isPro = entitlements.plan === 'pro';
  const normalizedPhone = normalizePhoneVN(phoneInput);

  const panelTitle = profile
    ? editing
      ? 'Sửa hồ sơ Studio'
      : 'Tài khoản'
    : authView === 'signup'
      ? 'Đăng ký tài khoản'
      : authView === 'email_otp'
        ? 'OTP qua Email'
        : authView === 'reset'
          ? 'Khôi phục mật khẩu'
          : 'Đăng nhập';

  const switchAuthView = (next: AuthView) => {
    onClearMessages();
    setAuthView(next);
  };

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
      if (signUpEmail.trim()) {
        setIdentifier(signUpEmail.trim().toLowerCase());
      }
      setAuthView('signin');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex justify-end"
    >
      <div
        className="flex-1"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="w-full max-w-[460px] h-full bg-[#F7F7F5] border-l border-stone-200 shadow-2xl flex flex-col">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-stone-200 bg-[#F7F7F5] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {((!profile && (authView === 'email_otp' || authView === 'reset')) ||
              (profile && editing)) && (
              <button
                type="button"
                onClick={() => {
                  onClearMessages();
                  if (profile) setEditing(false);
                  else setAuthView('signin');
                }}
                className="px-3 py-1.5 rounded-full bg-stone-200/80 hover:bg-stone-300/80 text-xs font-bold text-stone-900 cursor-pointer shrink-0"
              >
                ← Quay lại
              </button>
            )}
            <h2
              id={titleId}
              className="text-lg font-extrabold tracking-tight text-stone-900 truncate"
            >
              {panelTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-9 h-9 rounded-full bg-stone-200/80 hover:bg-stone-300/80 text-stone-800 flex items-center justify-center cursor-pointer transition shrink-0"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-6 space-y-5">
          {errorMsg && (
            <div
              role="alert"
              aria-live="assertive"
              className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-[13px] font-semibold text-red-700 leading-relaxed"
            >
              {errorMsg}
            </div>
          )}

          {statusMsg && !errorMsg && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs sm:text-[13px] font-semibold text-emerald-800 leading-relaxed"
            >
              {statusMsg}
            </div>
          )}

          {/* ==================== SIGNED IN ==================== */}
          {profile ? (
            editing ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void onUpdateProfile({
                    displayName: editName,
                    username: editUsername,
                    studioName: editStudio,
                    phoneOrZalo: editPhone,
                  }).then((ok) => {
                    if (ok) setEditing(false);
                  });
                }}
                className="rounded-2xl bg-white border border-stone-200 p-5 space-y-3.5"
              >
                <div className="space-y-1">
                  <label
                    htmlFor={`${formId}-edit-name`}
                    className="block text-xs font-bold text-stone-600"
                  >
                    Tên hiển thị
                  </label>
                  <input
                    id={`${formId}-edit-name`}
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Tên hiển thị"
                    className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor={`${formId}-edit-username`}
                    className="block text-xs font-bold text-stone-600"
                  >
                    @username
                  </label>
                  <input
                    id={`${formId}-edit-username`}
                    type="text"
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    placeholder="@username"
                    className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor={`${formId}-edit-studio`}
                    className="block text-xs font-bold text-stone-600"
                  >
                    Tên Studio
                  </label>
                  <input
                    id={`${formId}-edit-studio`}
                    type="text"
                    value={editStudio}
                    onChange={(e) => setEditStudio(e.target.value)}
                    placeholder="Tên Studio"
                    className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor={`${formId}-edit-phone`}
                    className="block text-xs font-bold text-stone-600"
                  >
                    SĐT / Zalo
                  </label>
                  <input
                    id={`${formId}-edit-phone`}
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="SĐT / Zalo"
                    className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-xl bg-stone-900 hover:bg-black text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Đang lưu...' : 'Lưu hồ sơ'}
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl bg-white border border-stone-200 p-5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-full bg-stone-900 text-white flex items-center justify-center font-extrabold text-base shrink-0">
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

                <div className="rounded-2xl bg-white border border-stone-200 p-4 space-y-2.5 text-xs text-stone-600">
                  <div className="flex items-center justify-between gap-2 font-semibold text-stone-900">
                    <span>
                      {isPro
                        ? `Gói Pro đang bật (${entitlements.maxActiveSessions} phiên QR)`
                        : 'Gói Free (1 phiên QR)'}
                    </span>
                    {onRefreshEntitlements && (
                      <button
                        type="button"
                        disabled={planRefreshing}
                        onClick={() => {
                          setPlanRefreshing(true);
                          void onRefreshEntitlements().finally(() =>
                            setPlanRefreshing(false)
                          );
                        }}
                        className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {planRefreshing ? 'Đang kiểm tra...' : 'Làm mới gói'}
                      </button>
                    )}
                  </div>
                  <p className="leading-relaxed">
                    {isPro
                      ? 'Bạn đã mở khóa tối đa 20 phiên QR, không giới hạn ảnh/phiên, Sync Desktop 2 chiều và tắt Watermark.'
                      : 'Nâng cấp từ Free lên Pro (100.000đ/tháng) trực tiếp trong ứng dụng Mobile hoặc Desktop.'}
                  </p>
                </div>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClearMessages();
                      setEditName(profile.displayName || '');
                      setEditUsername(profile.username || '');
                      setEditStudio(profile.studioName || '');
                      setEditPhone(profile.phoneOrZalo || profile.phone || '');
                      setEditing(true);
                    }}
                    className="flex-1 h-11 rounded-xl bg-white border border-stone-300 hover:bg-stone-50 text-stone-900 text-sm font-semibold cursor-pointer"
                  >
                    Sửa hồ sơ
                  </button>
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    disabled={loading}
                    className="px-5 h-11 rounded-xl bg-red-50 border border-red-200 hover:bg-red-100 text-red-700 text-sm font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Đăng xuất
                  </button>
                </div>
              </div>
            )
          ) : (
            <div className="space-y-4">
              {(authView === 'signin' || authView === 'signup') && (
                <>
                  {/* Top Switcher: Đăng nhập | Đăng ký */}
                  <div
                    role="tablist"
                    className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-stone-200/75"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authView === 'signin'}
                      onClick={() => switchAuthView('signin')}
                      className={`h-9 rounded-lg text-xs font-bold cursor-pointer transition ${
                        authView === 'signin'
                          ? 'bg-white text-stone-900 shadow-2xs'
                          : 'text-stone-600'
                      }`}
                    >
                      Đăng nhập
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authView === 'signup'}
                      onClick={() => switchAuthView('signup')}
                      className={`h-9 rounded-lg text-xs font-bold cursor-pointer transition ${
                        authView === 'signup'
                          ? 'bg-white text-stone-900 shadow-2xs'
                          : 'text-stone-600'
                      }`}
                    >
                      Đăng ký
                    </button>
                  </div>

                  {/* Google OAuth available equally for BOTH Sign In and Sign Up */}
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void onSignInOAuth('google')}
                    className="w-full h-11 rounded-xl bg-white hover:bg-stone-100 border border-stone-300 text-sm font-bold text-stone-900 flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
                  >
                    <GoogleBrandIcon className="w-4 h-4" />
                    {authView === 'signup'
                      ? 'Đăng ký nhanh với Google'
                      : 'Tiếp tục với Google'}
                  </button>

                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-px bg-stone-200" />
                    <span className="text-xs font-medium text-stone-500">
                      {authView === 'signup'
                        ? 'hoặc tạo bằng Email'
                        : 'hoặc'}
                    </span>
                    <div className="flex-1 h-px bg-stone-200" />
                  </div>
                </>
              )}

              {authView === 'signin' ? (
                <div className="space-y-3">
                  <div
                    role="tablist"
                    aria-label="Phương thức đăng nhập"
                    className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-stone-200/75"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={signInMethod === 'account'}
                      onClick={() => {
                        onClearMessages();
                        setSignInMethod('account');
                      }}
                      className={`h-8 rounded-lg text-xs font-bold cursor-pointer ${
                        signInMethod === 'account'
                          ? 'bg-white text-stone-900 shadow-2xs'
                          : 'text-stone-600'
                      }`}
                    >
                      Email / Tài khoản
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={signInMethod === 'phone'}
                      onClick={() => {
                        onClearMessages();
                        setSignInMethod('phone');
                      }}
                      className={`h-8 rounded-lg text-xs font-bold cursor-pointer ${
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
                      className="rounded-2xl bg-white border border-stone-200 p-5 space-y-3.5"
                    >
                      <div className="space-y-1">
                        <label
                          htmlFor={`${formId}-signin-id`}
                          className="block text-xs font-bold text-stone-600"
                        >
                          Email hoặc @username
                        </label>
                        <input
                          id={`${formId}-signin-id`}
                          type="text"
                          autoComplete="username"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="studio@email.com hoặc @ten_ban"
                          required
                          className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor={`${formId}-signin-pw`}
                          className="block text-xs font-bold text-stone-600"
                        >
                          Mật khẩu
                        </label>
                        <input
                          id={`${formId}-signin-pw`}
                          type="password"
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Mật khẩu"
                          required
                          minLength={6}
                          className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900"
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs font-semibold text-stone-600">
                        <button
                          type="button"
                          onClick={() => switchAuthView('email_otp')}
                          className="hover:text-stone-900 cursor-pointer"
                        >
                          Dùng OTP Email
                        </button>
                        <button
                          type="button"
                          onClick={() => switchAuthView('reset')}
                          className="hover:text-stone-900 cursor-pointer"
                        >
                          Quên mật khẩu?
                        </button>
                      </div>
                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full h-11 rounded-xl bg-stone-900 hover:bg-black text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                      >
                        {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
                      </button>
                    </form>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (phoneOtpSentTo) {
                          void onVerifyPhoneOtp(
                            phoneOtpSentTo || phoneInput,
                            phoneOtp
                          ).then((ok) => {
                            if (ok) onClose();
                          });
                        } else if (cooldown === 0) {
                          void onSendPhoneOtp(phoneInput).then((res) => {
                            if (res.ok) {
                              setPhoneOtpSentTo(res.normalized);
                              setCooldown(60);
                            }
                          });
                        }
                      }}
                      className="rounded-2xl bg-white border border-stone-200 p-5 space-y-3.5"
                    >
                      <div className="space-y-1">
                        <label
                          htmlFor={`${formId}-phone-input`}
                          className="block text-xs font-bold text-stone-600"
                        >
                          Số điện thoại
                        </label>
                        <input
                          id={`${formId}-phone-input`}
                          type="tel"
                          autoComplete="tel"
                          value={phoneInput}
                          onChange={(e) => setPhoneInput(e.target.value)}
                          placeholder="09xx xxx xxx"
                          className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900"
                        />
                        {normalizedPhone.length >= 4 && (
                          <div className="text-xs font-semibold text-emerald-700">
                            {normalizedPhone}
                          </div>
                        )}
                      </div>
                      {phoneOtpSentTo && (
                        <input
                          type="text"
                          aria-label="Mã OTP 6 số"
                          autoComplete="one-time-code"
                          inputMode="numeric"
                          maxLength={6}
                          value={phoneOtp}
                          onChange={(e) => setPhoneOtp(e.target.value)}
                          placeholder="Mã OTP 6 số"
                          className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm font-bold tracking-[0.25em] text-center tabular-nums text-stone-900"
                        />
                      )}
                      <div className="flex gap-2">
                        <button
                          type={phoneOtpSentTo ? 'button' : 'submit'}
                          disabled={loading || cooldown > 0}
                          onClick={
                            phoneOtpSentTo
                              ? () =>
                                  void onSendPhoneOtp(phoneInput).then((res) => {
                                    if (res.ok) {
                                      setPhoneOtpSentTo(res.normalized);
                                      setCooldown(60);
                                    }
                                  })
                              : undefined
                          }
                          className={`flex-1 h-11 rounded-xl text-sm font-bold cursor-pointer disabled:opacity-50 ${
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
                            type="submit"
                            disabled={loading}
                            className="flex-1 h-11 rounded-xl bg-stone-900 hover:bg-black text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                          >
                            Xác thực
                          </button>
                        )}
                      </div>
                    </form>
                  )}
                </div>
              ) : authView === 'signup' ? (
                <form
                  onSubmit={(e) => void handleSignUpSubmit(e)}
                  className="rounded-2xl bg-white border border-stone-200 p-5 space-y-3.5"
                >
                  <div className="space-y-1">
                    <label
                      htmlFor={`${formId}-signup-name`}
                      className="block text-xs font-bold text-stone-600"
                    >
                      Tên hiển thị / Studio
                    </label>
                    <input
                      id={`${formId}-signup-name`}
                      type="text"
                      value={signUpName}
                      onChange={(e) => setSignUpName(e.target.value)}
                      placeholder="VD: Minh Anh Studio"
                      className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor={`${formId}-signup-username`}
                      className="block text-xs font-bold text-stone-600"
                    >
                      @username (tuỳ chọn)
                    </label>
                    <input
                      id={`${formId}-signup-username`}
                      type="text"
                      value={signUpUsername}
                      onChange={(e) => setSignUpUsername(e.target.value)}
                      placeholder="@minhanh"
                      className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor={`${formId}-signup-email`}
                      className="block text-xs font-bold text-stone-600"
                    >
                      Email *
                    </label>
                    <input
                      id={`${formId}-signup-email`}
                      type="email"
                      autoComplete="email"
                      value={signUpEmail}
                      onChange={(e) => setSignUpEmail(e.target.value)}
                      placeholder="studio@email.com"
                      required
                      className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor={`${formId}-signup-pw`}
                      className="block text-xs font-bold text-stone-600"
                    >
                      Mật khẩu (tối thiểu 6 ký tự) *
                    </label>
                    <input
                      id={`${formId}-signup-pw`}
                      type="password"
                      autoComplete="new-password"
                      value={signUpPassword}
                      onChange={(e) => setSignUpPassword(e.target.value)}
                      placeholder="••••••"
                      required
                      minLength={6}
                      className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 rounded-xl bg-stone-900 hover:bg-black text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                  >
                    {loading ? 'Đang tạo...' : 'Tạo tài khoản Free'}
                  </button>
                </form>
              ) : authView === 'email_otp' ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (emailOtpSent) {
                      void onVerifyEmailOtp(otpEmail, emailOtp).then((ok) => {
                        if (ok) onClose();
                      });
                    } else {
                      void onSendEmailOtp(otpEmail).then((ok) => {
                        if (ok) setEmailOtpSent(true);
                      });
                    }
                  }}
                  className="rounded-2xl bg-white border border-stone-200 p-5 space-y-3.5"
                >
                  <div className="space-y-1">
                    <label
                      htmlFor={`${formId}-otp-email`}
                      className="block text-xs font-bold text-stone-600"
                    >
                      Email nhận mã OTP
                    </label>
                    <input
                      id={`${formId}-otp-email`}
                      type="email"
                      autoComplete="email"
                      value={otpEmail}
                      onChange={(e) => setOtpEmail(e.target.value)}
                      placeholder="studio@email.com"
                      className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900"
                    />
                  </div>
                  {emailOtpSent && (
                    <input
                      type="text"
                      aria-label="Mã OTP 6 số"
                      autoComplete="one-time-code"
                      inputMode="numeric"
                      maxLength={6}
                      value={emailOtp}
                      onChange={(e) => setEmailOtp(e.target.value)}
                      placeholder="Mã OTP 6 số"
                      className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm font-bold tracking-[0.25em] text-center tabular-nums text-stone-900"
                    />
                  )}
                  <div className="flex gap-2">
                    <button
                      type={emailOtpSent ? 'button' : 'submit'}
                      disabled={loading}
                      onClick={
                        emailOtpSent
                          ? () =>
                              void onSendEmailOtp(otpEmail).then((ok) => {
                                if (ok) setEmailOtpSent(true);
                              })
                          : undefined
                      }
                      className={`flex-1 h-11 rounded-xl text-sm font-bold cursor-pointer disabled:opacity-50 ${
                        emailOtpSent
                          ? 'bg-stone-200 text-stone-900'
                          : 'bg-stone-900 text-white'
                      }`}
                    >
                      {emailOtpSent ? 'Gửi lại' : 'Gửi OTP Email'}
                    </button>
                    {emailOtpSent && (
                      <button
                        type="submit"
                        disabled={loading}
                        className="flex-1 h-11 rounded-xl bg-stone-900 hover:bg-black text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                      >
                        Xác nhận
                      </button>
                    )}
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void onResetPassword(identifier).then((ok) => {
                      if (ok) setAuthView('signin');
                    });
                  }}
                  className="rounded-2xl bg-white border border-stone-200 p-5 space-y-3.5"
                >
                  <div className="space-y-1">
                    <label
                      htmlFor={`${formId}-reset-id`}
                      className="block text-xs font-bold text-stone-600"
                    >
                      Email hoặc @username
                    </label>
                    <input
                      id={`${formId}-reset-id`}
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="studio@email.com hoặc @ten_ban"
                      className="w-full h-11 px-3.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 rounded-xl bg-stone-900 hover:bg-black text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                  >
                    Gửi email đặt lại mật khẩu
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
