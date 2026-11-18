import React, { useEffect, useState } from 'react';
import { Mail, Phone, User, X } from 'lucide-react';
import {
  AppleIcon,
  FacebookIcon,
  GitHubIcon,
  GoogleIcon,
} from './BrandIcons';
import { normalizePhoneVN } from '../lib/authHelpers';
import type {
  AuthUserProfile,
  OAuthProviderId,
  UserEntitlements,
} from '../types/shotdrop';

type AuthChannel = 'account' | 'phone' | 'email_otp';
type AccountMode = 'signin' | 'signup' | 'reset';

interface AccountModalProps {
  visible: boolean;
  profile: AuthUserProfile | null;
  entitlements: UserEntitlements;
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
  onVerifyPhoneOtp: (phone: string, token: string) => Promise<boolean>;
  onSendEmailOtp: (email: string) => Promise<boolean>;
  onVerifyEmailOtp: (email: string, token: string) => Promise<boolean>;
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

export const AccountModal: React.FC<AccountModalProps> = ({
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

  // Account / Email fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpUsername, setSignUpUsername] = useState('');
  const [signUpName, setSignUpName] = useState('');
  const [signUpStudio, setSignUpStudio] = useState('');

  // Phone OTP
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneOtpSentTo, setPhoneOtpSentTo] = useState<string | null>(null);
  const [phoneOtp, setPhoneOtp] = useState('');
  const [cooldown, setCooldown] = useState(0);

  // Email OTP
  const [otpEmail, setOtpEmail] = useState('');
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtp, setEmailOtp] = useState('');

  // Signed-in Profile editor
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
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-[460px] max-h-[90vh] overflow-y-auto rounded-2xl bg-[#F7F7F5] border border-[#E4E4E0] shadow-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-bold tracking-tight text-[#111110]">
              Tài khoản
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-9 h-9 rounded-full bg-[#EFEFEC] hover:bg-[#E4E4DF] flex items-center justify-center text-[#111110] cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>

        {/* Summary Card */}
        <div className="rounded-xl bg-white border border-[#E4E4E0] p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center font-extrabold text-[15px] shrink-0 ${
                profile
                  ? 'bg-[#111110] text-white'
                  : 'bg-[#EFEFEC] text-[#111110]'
              }`}
            >
              {profile ? (
                profile.displayName.charAt(0).toUpperCase()
              ) : (
                <User className="w-4 h-4" strokeWidth={2} />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[13.5px] font-bold text-[#111110] truncate">
                {profile ? profile.displayName : 'Chế độ ghép mã QR (Guest)'}
              </div>
              <div className="text-[12px] text-[#4A4945] truncate mt-0.5">
                {profile
                  ? [
                      profile.username ? `@${profile.username}` : null,
                      profile.email || profile.phone || null,
                      profile.studioName || null,
                    ]
                      .filter(Boolean)
                      .join(' • ')
                  : isPro
                    ? `Pro • Tối đa ${entitlements.maxActiveSessions} phiên`
                    : 'Free: 1 phiên • Đăng nhập để mở đa thiết bị'}
              </div>
            </div>
          </div>

          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase shrink-0 ${
              isPro
                ? 'bg-[#DCFCE7] text-[#166534] border border-[#86EFAC]'
                : 'bg-[#EFEFEC] text-[#4A4945] border border-[#CFCEC8]'
            }`}
          >
            {isPro ? 'Pro' : 'Free'}
          </span>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-[#FEE2E2] border border-[#FECACA] px-3.5 py-2.5 text-[12px] text-[#DC2626] font-medium">
            {errorMsg}
          </div>
        )}

        {statusMsg && !errorMsg && (
          <div className="rounded-xl bg-[#DCFCE7] border border-[#86EFAC] px-3.5 py-2.5 text-[12px] text-[#166534] font-medium">
            {statusMsg}
          </div>
        )}

        {profile ? (
          <div className="space-y-3">
            {editing ? (
              <div className="rounded-xl bg-white border border-[#E4E4E0] p-4 space-y-2.5">
                <div className="text-[13px] font-bold text-[#111110]">
                  Chỉnh sửa hồ sơ Studio
                </div>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Tên hiển thị"
                  className="w-full h-10 px-3 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13px] text-[#111110]"
                />
                <input
                  type="text"
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  placeholder="@username (dùng để đăng nhập)"
                  className="w-full h-10 px-3 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13px] text-[#111110]"
                />
                <input
                  type="text"
                  value={editStudio}
                  onChange={(e) => setEditStudio(e.target.value)}
                  placeholder="Tên Studio"
                  className="w-full h-10 px-3 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13px] text-[#111110]"
                />
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="Số điện thoại / Zalo"
                  className="w-full h-10 px-3 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13px] text-[#111110]"
                />
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="flex-1 h-9 rounded-xl bg-[#EFEFEC] hover:bg-[#E4E4DF] text-[#111110] text-[12.5px] font-semibold cursor-pointer"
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
                    className="flex-1 h-9 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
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
                  className="flex-1 h-10 rounded-xl bg-white border border-[#CFCEC8] hover:bg-[#FAFAF8] text-[#111110] text-[13px] font-semibold cursor-pointer"
                >
                  Chỉnh sửa hồ sơ
                </button>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  disabled={loading}
                  className="px-4 h-10 rounded-xl bg-[#FEE2E2] border border-[#FECACA] hover:bg-[#FECACA] text-[#DC2626] text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Đang thoát...' : 'Đăng xuất'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl bg-white border border-[#E4E4E0] p-4 space-y-3">
            {/* Channel Tabs */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#EFEFEC]">
              <button
                type="button"
                onClick={() => setChannel('account')}
                className={`h-8 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  channel === 'account'
                    ? 'bg-white text-[#111110] shadow-2xs'
                    : 'text-[#4A4945]'
                }`}
              >
                <User className="w-3.5 h-3.5" strokeWidth={2} />
                Tài khoản
              </button>
              <button
                type="button"
                onClick={() => setChannel('phone')}
                className={`h-8 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  channel === 'phone'
                    ? 'bg-white text-[#111110] shadow-2xs'
                    : 'text-[#4A4945]'
                }`}
              >
                <Phone className="w-3.5 h-3.5" strokeWidth={2} />
                SĐT OTP
              </button>
              <button
                type="button"
                onClick={() => setChannel('email_otp')}
                className={`h-8 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  channel === 'email_otp'
                    ? 'bg-white text-[#111110] shadow-2xs'
                    : 'text-[#4A4945]'
                }`}
              >
                <Mail className="w-3.5 h-3.5" strokeWidth={2} />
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
                          ? 'bg-[#111110] border-[#111110] text-white'
                          : 'bg-[#FAFAF8] border-[#E4E4E0] text-[#4A4945]'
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
                      className="w-full h-10 px-3 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13px] text-[#111110]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={signUpUsername}
                        onChange={(e) => setSignUpUsername(e.target.value)}
                        placeholder="@username"
                        className="w-full h-10 px-3 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13px] text-[#111110]"
                      />
                      <input
                        type="text"
                        value={signUpStudio}
                        onChange={(e) => setSignUpStudio(e.target.value)}
                        placeholder="Tên Studio"
                        className="w-full h-10 px-3 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13px] text-[#111110]"
                      />
                    </div>
                    <input
                      type="email"
                      value={signUpEmail}
                      onChange={(e) => setSignUpEmail(e.target.value)}
                      placeholder="Email đăng ký *"
                      required
                      className="w-full h-10 px-3 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13px] text-[#111110]"
                    />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mật khẩu (>= 6 ký tự) *"
                      required
                      minLength={6}
                      className="w-full h-10 px-3 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13px] text-[#111110]"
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
                      className="w-full h-10 px-3 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13px] text-[#111110]"
                    />
                    {accountMode === 'signin' && (
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mật khẩu"
                        required
                        minLength={6}
                        className="w-full h-10 px-3 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13px] text-[#111110]"
                      />
                    )}
                  </>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-10 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50"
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
                  className="w-full h-10 px-3 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13px] text-[#111110]"
                />
                {normalizedPhone.length >= 4 && (
                  <div className="text-[11.5px] font-semibold text-[#166534]">
                    Chuẩn E.164: {normalizedPhone}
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
                    className="w-full h-10 px-3 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[14px] font-bold tracking-[0.25em] text-center tabular-nums text-[#111110]"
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
                    className={`flex-1 h-10 rounded-xl text-[13px] font-semibold cursor-pointer disabled:opacity-50 ${
                      phoneOtpSentTo
                        ? 'bg-[#EFEFEC] text-[#111110]'
                        : 'bg-[#111110] text-white'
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
                      className="flex-1 h-10 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50"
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
                  placeholder="Email nhận mã OTP 6 chữ số"
                  className="w-full h-10 px-3 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13px] text-[#111110]"
                />
                {emailOtpSent && (
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={emailOtp}
                    onChange={(e) => setEmailOtp(e.target.value)}
                    placeholder="Nhập mã OTP từ hộp thư"
                    className="w-full h-10 px-3 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[14px] font-bold tracking-[0.25em] text-center tabular-nums text-[#111110]"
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
                    className={`flex-1 h-10 rounded-xl text-[13px] font-semibold cursor-pointer disabled:opacity-50 ${
                      emailOtpSent
                        ? 'bg-[#EFEFEC] text-[#111110]'
                        : 'bg-[#111110] text-white'
                    }`}
                  >
                    {emailOtpSent ? 'Gửi lại OTP' : 'Gửi OTP Email'}
                  </button>
                  {emailOtpSent && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void onVerifyEmailOtp(otpEmail, emailOtp)}
                      className="flex-1 h-10 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Xác nhận OTP
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* OAuth Providers Grid */}
            <div className="flex items-center gap-2 pt-1">
              <div className="flex-1 h-px bg-[#E4E4E0]" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#686761]">
                Hoặc tiếp tục với
              </span>
              <div className="flex-1 h-px bg-[#E4E4E0]" />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => void onSignInOAuth('google')}
                className="h-10 rounded-xl bg-[#FAFAF8] hover:bg-[#EFEFEC] border border-[#CFCEC8] text-[13px] font-semibold text-[#111110] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <GoogleIcon className="w-4 h-4" />
                Google
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void onSignInOAuth('apple')}
                className="h-10 rounded-xl bg-[#FAFAF8] hover:bg-[#EFEFEC] border border-[#CFCEC8] text-[13px] font-semibold text-[#111110] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <AppleIcon className="w-4 h-4" />
                Apple
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void onSignInOAuth('facebook')}
                className="h-10 rounded-xl bg-[#FAFAF8] hover:bg-[#EFEFEC] border border-[#CFCEC8] text-[13px] font-semibold text-[#111110] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <FacebookIcon className="w-4 h-4" />
                Facebook
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void onSignInOAuth('github')}
                className="h-10 rounded-xl bg-[#FAFAF8] hover:bg-[#EFEFEC] border border-[#CFCEC8] text-[13px] font-semibold text-[#111110] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <GitHubIcon className="w-4 h-4" />
                GitHub
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
