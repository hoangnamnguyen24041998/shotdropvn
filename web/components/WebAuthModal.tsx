'use client';

import React, { useEffect, useState } from 'react';
import {
  AppleBrandIcon,
  FacebookBrandIcon,
  GitHubBrandIcon,
  GoogleBrandIcon,
  MailOutlineIcon,
  PhoneOutlineIcon,
  UserOutlineIcon,
} from './WebBrandIcons';
import { CloseIcon } from './WebIcons';
import {
  normalizePhoneVN,
  type OAuthProviderId,
  type WebAuthProfile,
  type WebEntitlements,
} from '@/lib/authHelpers';

type AuthChannel = 'account' | 'phone' | 'email_otp';
type AccountMode = 'signin' | 'signup' | 'reset';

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
  const [channel, setChannel] = useState<AuthChannel>('account');
  const [accountMode, setAccountMode] = useState<AccountMode>('signin');

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpUsername, setSignUpUsername] = useState('');
  const [signUpName, setSignUpName] = useState('');
  const [signUpStudio, setSignUpStudio] = useState('');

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

  const handleAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (accountMode === 'signin') {
      const ok = await onSignInIdentifier(identifier, password);
      if (ok) setPassword('');
      return;
    }
    if (accountMode === 'signup') {
      const ok = await onSignUpAccount({
        email: signUpEmail,
        password,
        displayName: signUpName,
        username: signUpUsername,
        studioName: signUpStudio,
      });
      if (ok) setPassword('');
      return;
    }
    await onResetPassword(identifier);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tài khoản và xác thực ShotDropVN"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-[460px] max-h-[90vh] overflow-y-auto rounded-2xl bg-[#F7F7F5] border border-stone-200 shadow-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-extrabold tracking-tight text-stone-900">
              Tài khoản
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-9 h-9 rounded-full bg-stone-200/80 hover:bg-stone-300/80 text-stone-800 flex items-center justify-center cursor-pointer transition"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Identity Card */}
        <div className="rounded-xl bg-white border border-stone-200/90 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center font-extrabold text-sm shrink-0 ${
                profile ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-800'
              }`}
            >
              {profile ? (
                profile.displayName.charAt(0).toUpperCase()
              ) : (
                <UserOutlineIcon className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-stone-900 truncate">
                {profile ? profile.displayName : 'Chưa đăng nhập Studio'}
              </div>
              <div className="text-xs text-stone-600 truncate mt-0.5">
                {profile
                  ? [
                      profile.username ? `@${profile.username}` : null,
                      profile.email || profile.phone || null,
                      profile.studioName || null,
                    ]
                      .filter(Boolean)
                      .join(' • ')
                  : 'Đăng nhập để đồng bộ phiên'}
              </div>
            </div>
          </div>

          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase shrink-0 ${
              isPro
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-stone-100 text-stone-700 border border-stone-300'
            }`}
          >
            {isPro ? 'Pro' : 'Free'}
          </span>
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

        {profile ? (
          <div className="space-y-3">
            {editing ? (
              <div className="rounded-xl bg-white border border-stone-200/90 p-4 space-y-2.5">
                <div className="text-xs font-bold text-stone-900">
                  Cập nhật hồ sơ Studio
                </div>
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
                  placeholder="@username (dùng để đăng nhập)"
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
                  placeholder="Số điện thoại / Zalo"
                  className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
                />
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="flex-1 h-9 rounded-xl bg-stone-200/80 hover:bg-stone-300/80 text-stone-900 text-xs font-semibold cursor-pointer"
                  >
                    Huỷ
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      void onUpdateProfile({
                        displayName: editName,
                        username: editUsername,
                        studioName: editStudio,
                        phoneOrZalo: editPhone,
                      }).then((ok) => {
                        if (ok) setEditing(false);
                      });
                    }}
                    className="flex-1 h-9 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {loading ? 'Đang lưu...' : 'Lưu hồ sơ'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="flex-1 h-10 rounded-xl bg-white border border-stone-300 hover:bg-stone-50 text-stone-900 text-xs font-semibold cursor-pointer"
                >
                  Chỉnh sửa hồ sơ
                </button>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  disabled={loading}
                  className="px-4 h-10 rounded-xl bg-red-50 border border-red-200 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Đang thoát...' : 'Đăng xuất'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl bg-white border border-stone-200/90 p-4 space-y-3">
            {/* Method Tabs */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-stone-100">
              <button
                type="button"
                onClick={() => setChannel('account')}
                className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  channel === 'account'
                    ? 'bg-white text-stone-900 shadow-2xs'
                    : 'text-stone-600'
                }`}
              >
                <UserOutlineIcon className="w-3.5 h-3.5" />
                Tài khoản
              </button>
              <button
                type="button"
                onClick={() => setChannel('phone')}
                className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  channel === 'phone'
                    ? 'bg-white text-stone-900 shadow-2xs'
                    : 'text-stone-600'
                }`}
              >
                <PhoneOutlineIcon className="w-3.5 h-3.5" />
                SĐT OTP
              </button>
              <button
                type="button"
                onClick={() => setChannel('email_otp')}
                className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  channel === 'email_otp'
                    ? 'bg-white text-stone-900 shadow-2xs'
                    : 'text-stone-600'
                }`}
              >
                <MailOutlineIcon className="w-3.5 h-3.5" />
                OTP Email
              </button>
            </div>

            {channel === 'account' && (
              <form
                onSubmit={(e) => void handleAccountSubmit(e)}
                className="space-y-2.5"
              >
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'signin', label: 'Đăng nhập' },
                      { id: 'signup', label: 'Đăng ký' },
                      { id: 'reset', label: 'Quên MK' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setAccountMode(item.id)}
                      className={`h-7 rounded-lg text-[11.5px] font-semibold border cursor-pointer ${
                        accountMode === item.id
                          ? 'bg-stone-900 border-stone-900 text-white'
                          : 'bg-stone-50 border-stone-200 text-stone-600'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {accountMode === 'signup' ? (
                  <>
                    <input
                      type="text"
                      value={signUpName}
                      onChange={(e) => setSignUpName(e.target.value)}
                      placeholder="Họ tên / Tên nhiếp ảnh gia"
                      className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={signUpUsername}
                        onChange={(e) => setSignUpUsername(e.target.value)}
                        placeholder="@username"
                        className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
                      />
                      <input
                        type="text"
                        value={signUpStudio}
                        onChange={(e) => setSignUpStudio(e.target.value)}
                        placeholder="Tên Studio"
                        className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
                      />
                    </div>
                    <input
                      type="email"
                      value={signUpEmail}
                      onChange={(e) => setSignUpEmail(e.target.value)}
                      placeholder="Email đăng ký *"
                      required
                      className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
                    />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mật khẩu (>= 6 ký tự) *"
                      required
                      minLength={6}
                      className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
                    />
                  </>
                ) : (
                  <>
                    <input
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={
                        accountMode === 'reset'
                          ? 'Email hoặc @username cần khôi phục'
                          : 'Email, @username hoặc SĐT'
                      }
                      required
                      className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
                    />
                    {accountMode === 'signin' && (
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mật khẩu"
                        required
                        minLength={6}
                        className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
                      />
                    )}
                  </>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-10 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {loading
                    ? 'Đang xử lý...'
                    : accountMode === 'signin'
                      ? 'Đăng nhập tài khoản'
                      : accountMode === 'signup'
                        ? 'Tạo tài khoản Free'
                        : 'Gửi email đặt lại mật khẩu'}
                </button>
              </form>
            )}

            {channel === 'phone' && (
              <div className="space-y-2.5">
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="Số điện thoại VN (vd: 0912 345 678)"
                  className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
                />
                {normalizedPhone.length >= 4 && (
                  <div className="text-[11px] font-semibold text-emerald-700">
                    Chuẩn quốc tế: {normalizedPhone}
                  </div>
                )}
                {phoneOtpSentTo && (
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={phoneOtp}
                    onChange={(e) => setPhoneOtp(e.target.value)}
                    placeholder="Nhập mã OTP 6 chữ số"
                    className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-sm font-bold tracking-[0.25em] text-center tabular-nums text-stone-900"
                  />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={loading || cooldown > 0}
                    onClick={() => {
                      void onSendPhoneOtp(phoneInput).then((res) => {
                        if (res.ok) {
                          setPhoneOtpSentTo(res.normalized);
                          setCooldown(60);
                        }
                      });
                    }}
                    className={`flex-1 h-10 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 ${
                      phoneOtpSentTo
                        ? 'bg-stone-200 text-stone-900'
                        : 'bg-stone-900 text-white'
                    }`}
                  >
                    {cooldown > 0
                      ? `Gửi lại (${cooldown}s)`
                      : phoneOtpSentTo
                        ? 'Gửi lại OTP'
                        : 'Gửi mã OTP SMS'}
                  </button>
                  {phoneOtpSentTo && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() =>
                        void onVerifyPhoneOtp(
                          phoneOtpSentTo || phoneInput,
                          phoneOtp
                        )
                      }
                      className="flex-1 h-10 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Xác thực SĐT
                    </button>
                  )}
                </div>
              </div>
            )}

            {channel === 'email_otp' && (
              <div className="space-y-2.5">
                <input
                  type="email"
                  value={otpEmail}
                  onChange={(e) => setOtpEmail(e.target.value)}
                  placeholder="Email nhận mã OTP 6 số"
                  className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-xs text-stone-900"
                />
                {emailOtpSent && (
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={emailOtp}
                    onChange={(e) => setEmailOtp(e.target.value)}
                    placeholder="Nhập mã OTP từ hộp thư"
                    className="w-full h-10 px-3 rounded-xl bg-stone-50 border border-stone-300 text-sm font-bold tracking-[0.25em] text-center tabular-nums text-stone-900"
                  />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      void onSendEmailOtp(otpEmail).then((ok) => {
                        if (ok) setEmailOtpSent(true);
                      });
                    }}
                    className={`flex-1 h-10 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 ${
                      emailOtpSent
                        ? 'bg-stone-200 text-stone-900'
                        : 'bg-stone-900 text-white'
                    }`}
                  >
                    {emailOtpSent ? 'Gửi lại OTP' : 'Gửi OTP Email'}
                  </button>
                  {emailOtpSent && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void onVerifyEmailOtp(otpEmail, emailOtp)}
                      className="flex-1 h-10 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Xác nhận OTP
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* OAuth Providers */}
            <div className="flex items-center gap-2 pt-1">
              <div className="flex-1 h-px bg-stone-200" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                Hoặc tiếp tục với
              </span>
              <div className="flex-1 h-px bg-stone-200" />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => void onSignInOAuth('google')}
                className="h-10 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-300 text-xs font-semibold text-stone-900 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <GoogleBrandIcon className="w-4 h-4" />
                Google
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void onSignInOAuth('apple')}
                className="h-10 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-300 text-xs font-semibold text-stone-900 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <AppleBrandIcon className="w-4 h-4" />
                Apple
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void onSignInOAuth('facebook')}
                className="h-10 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-300 text-xs font-semibold text-stone-900 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <FacebookBrandIcon className="w-4 h-4" />
                Facebook
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void onSignInOAuth('github')}
                className="h-10 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-300 text-xs font-semibold text-stone-900 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <GitHubBrandIcon className="w-4 h-4" />
                GitHub
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
