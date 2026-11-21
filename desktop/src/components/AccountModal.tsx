import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  LogOut,
  Pencil,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { GoogleIcon } from './BrandIcons';
import { ProSePayCheckout } from './ProSePayCheckout';
import { normalizePhoneVN } from '../lib/authHelpers';
import type {
  AuthUserProfile,
  OAuthProviderId,
  UserEntitlements,
} from '../types/shotdrop';

type AuthView = 'signin' | 'signup' | 'phone_otp' | 'email_otp' | 'reset';

interface AccountModalProps {
  visible: boolean;
  profile: AuthUserProfile | null;
  entitlements: UserEntitlements;
  loading: boolean;
  signingOut?: boolean;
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
  onRefreshEntitlements?: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  visible,
  profile,
  entitlements,
  loading,
  signingOut = false,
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
  const [planRefreshing, setPlanRefreshing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editStudio, setEditStudio] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const idPrefix = useId();
  const handleBackRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!visible) {
      setAuthView('signin');
      setEditing(false);
    }
  }, [visible]);

  useEffect(() => {
    if (!profile) {
      setEditing(false);
      setAuthView('signin');
    }
  }, [profile]);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleBackRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  if (!visible) return null;

  const isPro = entitlements.plan === 'pro';
  const normalizedPhone = normalizePhoneVN(phoneInput);
  const isSubAuthView =
    !profile &&
    (authView === 'phone_otp' || authView === 'email_otp' || authView === 'reset');

  const pageTitle = profile
    ? editing
      ? 'Sửa hồ sơ Studio'
      : 'Tài khoản & Gói dịch vụ'
    : authView === 'signup'
      ? 'Đăng ký tài khoản'
      : authView === 'phone_otp'
        ? 'Đăng nhập bằng SĐT'
        : authView === 'email_otp'
          ? 'Đăng nhập bằng OTP Email'
          : authView === 'reset'
            ? 'Khôi phục mật khẩu'
            : 'Đăng nhập';

  const switchAuthView = (next: AuthView) => {
    onClearMessages();
    setAuthView(next);
  };

  const handleBack = () => {
    onClearMessages();
    if (profile && editing) {
      setEditing(false);
      return;
    }
    if (isSubAuthView) {
      setAuthView('signin');
      return;
    }
    onClose();
  };
  handleBackRef.current = handleBack;

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onSignInIdentifier(identifier, password);
    if (ok) setPassword('');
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
    <main
      aria-label="Tài khoản ShotDropVN Desktop"
      className="flex-1 min-w-0 h-full overflow-y-auto bg-[#F7F7F5] flex flex-col"
    >
      {/* Top Workspace Bar */}
      <header className="h-14 px-6 border-b border-[#E4E4E0] bg-white sticky top-0 z-10 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleBack}
            className="h-8 px-3 rounded-lg bg-[#EFEFEC] hover:bg-[#E4E4DF] text-[12px] font-semibold text-[#111110] inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2.2} />
            {profile && editing
              ? 'Hồ sơ'
              : isSubAuthView
                ? 'Đăng nhập'
                : 'Quay lại Sync'}
          </button>
          <h1 className="text-[15.5px] font-bold tracking-tight text-[#111110] truncate">
            {pageTitle}
          </h1>
        </div>

        {profile && (
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase shrink-0 ${
              isPro
                ? 'bg-[#DCFCE7] text-[#166534] border border-[#86EFAC]'
                : 'bg-[#EFEFEC] text-[#4A4945] border border-[#CFCEC8]'
            }`}
          >
            Gói {isPro ? 'Pro' : 'Free'}
          </span>
        )}
      </header>

      {/* Single-Column Studio Panel */}
      <div className="flex-1 px-6 py-8 flex justify-center items-start">
        <div className="w-full max-w-[440px] space-y-4">
          {errorMsg && (
            <div
              role="alert"
              aria-live="assertive"
              className="rounded-xl bg-[#FEE2E2] border border-[#FECACA] px-4 py-3 text-[13px] text-[#DC2626] font-semibold flex items-start gap-2.5 leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2.2} />
              <span>{errorMsg}</span>
            </div>
          )}

          {statusMsg && !errorMsg && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl bg-[#DCFCE7] border border-[#86EFAC] px-4 py-3 text-[13px] text-[#166534] font-semibold flex items-start gap-2.5 leading-relaxed"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2.2} />
              <span>{statusMsg}</span>
            </div>
          )}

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
                className="studio-card rounded-2xl p-6 space-y-4"
              >
                <div className="space-y-1.5">
                  <label
                    htmlFor={`${idPrefix}-edit-name`}
                    className="block text-[12px] font-semibold text-[#4A4945]"
                  >
                    Tên hiển thị
                  </label>
                  <input
                    id={`${idPrefix}-edit-name`}
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Tên hiển thị"
                    className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor={`${idPrefix}-edit-username`}
                    className="block text-[12px] font-semibold text-[#4A4945]"
                  >
                    @username
                  </label>
                  <input
                    id={`${idPrefix}-edit-username`}
                    type="text"
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    placeholder="@username"
                    className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor={`${idPrefix}-edit-studio`}
                    className="block text-[12px] font-semibold text-[#4A4945]"
                  >
                    Tên Studio
                  </label>
                  <input
                    id={`${idPrefix}-edit-studio`}
                    type="text"
                    value={editStudio}
                    onChange={(e) => setEditStudio(e.target.value)}
                    placeholder="Tên Studio"
                    className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor={`${idPrefix}-edit-phone`}
                    className="block text-[12px] font-semibold text-[#4A4945]"
                  >
                    SĐT / Zalo
                  </label>
                  <input
                    id={`${idPrefix}-edit-phone`}
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="SĐT / Zalo"
                    className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-10 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[13.5px] font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {loading ? 'Đang lưu...' : 'Lưu hồ sơ'}
                </button>
              </form>
            ) : (
              <div key="desktop-profile-view" className="space-y-4">
                <div className="studio-card rounded-2xl p-5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {profile.avatarUrl ? (
                      <img
                        src={profile.avatarUrl}
                        alt={profile.displayName}
                        className="w-12 h-12 rounded-full object-cover border border-[#E4E4E0] shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-[#111110] text-white flex items-center justify-center font-extrabold text-[17px] shrink-0">
                        {profile.displayName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-[15.5px] font-bold text-[#111110] truncate">
                        {profile.displayName}
                      </div>
                      <div className="text-[12.5px] text-[#686761] truncate mt-0.5">
                        {[
                          profile.username ? `@${profile.username}` : null,
                          profile.email || profile.phone || null,
                          profile.studioName || null,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="studio-card rounded-2xl p-5 space-y-3.5 text-[13px] text-[#4A4945]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#111110] flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#16A34A]" strokeWidth={2} />
                      Gói dịch vụ hiện tại
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                        isPro
                          ? 'bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0]'
                          : 'bg-[#EFEFEC] text-[#4A4945] border border-[#D4D3CD]'
                      }`}
                    >
                      {isPro ? `PRO • ${entitlements.maxActiveSessions} phiên` : 'FREE'}
                    </span>
                  </div>

                  <ul className="space-y-1.5 text-[12.5px] text-[#4A4945]">
                    {[
                      isPro
                        ? `Quản lý & tính tới ${entitlements.maxActiveSessions} phiên QR song song${
                            entitlements.expiresAt
                              ? ` • Hết hạn ${new Date(
                                  entitlements.expiresAt
                                ).toLocaleDateString('vi-VN')}`
                              : ''
                          }`
                        : 'Gói Free: tải ảnh & chia sẻ mã QR trực tiếp (không tính phiên)',
                      isPro
                        ? 'Không giới hạn ảnh, hẹn giờ tự kết thúc & Sync Desktop 2 chiều'
                        : 'Gói Pro (100.000đ/tháng): mở quản lý & tính 20 phiên QR, hẹn giờ tự kết thúc & không giới hạn ảnh',
                    ].map((line) => (
                      <li key={line} className="flex items-start gap-2">
                        <Check
                          className="w-3.5 h-3.5 text-[#16A34A] shrink-0 mt-0.5"
                          strokeWidth={2.4}
                        />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>

                  {onRefreshEntitlements && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={planRefreshing}
                        onClick={() => {
                          setPlanRefreshing(true);
                          void onRefreshEntitlements().finally(() =>
                            setPlanRefreshing(false)
                          );
                        }}
                        className="h-9 px-3 rounded-lg bg-[#FAFAF8] border border-[#CFCEC8] hover:bg-[#EFEFEC] text-[#111110] text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${planRefreshing ? 'animate-spin' : ''}`}
                          strokeWidth={2}
                        />
                        {planRefreshing ? 'Đang kiểm tra...' : 'Làm mới gói'}
                      </button>
                    </div>
                  )}
                </div>

                <ProSePayCheckout
                  userId={profile.id}
                  isPro={isPro}
                  onUpgraded={onRefreshEntitlements}
                />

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
                    className="flex-1 h-10 rounded-xl bg-white border border-[#CFCEC8] hover:bg-[#FAFAF8] text-[#111110] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" strokeWidth={2} />
                    Sửa hồ sơ
                  </button>
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    disabled={loading || signingOut}
                    className="px-4 h-10 rounded-xl bg-[#FEE2E2] border border-[#FECACA] hover:bg-[#FECACA] text-[#DC2626] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" strokeWidth={2} />
                    Đăng xuất
                  </button>
                </div>
              </div>
            )
          ) : (
            <div key="desktop-auth-view" className="space-y-4">
              {(authView === 'signin' || authView === 'signup') && (
                <>
                  {/* Single Top-Level Mode Switcher */}
                  <div
                    role="tablist"
                    className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EFEFEC]"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authView === 'signin'}
                      onClick={() => switchAuthView('signin')}
                      className={`h-9 rounded-lg text-[13px] font-semibold cursor-pointer transition-all duration-150 ${
                        authView === 'signin'
                          ? 'bg-white text-[#111110] shadow-xs'
                          : 'text-[#686761] hover:text-[#111110]'
                      }`}
                    >
                      Đăng nhập
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authView === 'signup'}
                      onClick={() => switchAuthView('signup')}
                      className={`h-9 rounded-lg text-[13px] font-semibold cursor-pointer transition-all duration-150 ${
                        authView === 'signup'
                          ? 'bg-white text-[#111110] shadow-xs'
                          : 'text-[#686761] hover:text-[#111110]'
                      }`}
                    >
                      Đăng ký
                    </button>
                  </div>

                  {/* Google OAuth */}
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void onSignInOAuth('google')}
                    className="studio-card w-full h-11 rounded-xl hover:bg-[#FAFAF8] text-[13.5px] font-semibold text-[#111110] flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <GoogleIcon className="w-4 h-4" />
                    {authView === 'signup'
                      ? 'Đăng ký nhanh với Google'
                      : 'Tiếp tục với Google'}
                  </button>

                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-px bg-[#E4E4E0]" />
                    <span className="text-[11.5px] font-medium text-[#686761]">
                      {authView === 'signup' ? 'hoặc tạo bằng Email' : 'hoặc bằng tài khoản'}
                    </span>
                    <div className="flex-1 h-px bg-[#E4E4E0]" />
                  </div>
                </>
              )}

              {authView === 'signin' ? (
                <form
                  onSubmit={(e) => void handleSignInSubmit(e)}
                  className="studio-card rounded-2xl p-5 space-y-3.5"
                >
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${idPrefix}-signin-id`}
                      className="block text-[12px] font-semibold text-[#4A4945]"
                    >
                      Email hoặc @username
                    </label>
                    <input
                      id={`${idPrefix}-signin-id`}
                      type="text"
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="studio@email.com hoặc @ten_ban"
                      required
                      className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${idPrefix}-signin-pw`}
                      className="block text-[12px] font-semibold text-[#4A4945]"
                    >
                      Mật khẩu
                    </label>
                    <input
                      id={`${idPrefix}-signin-pw`}
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Nhập mật khẩu"
                      required
                      minLength={6}
                      className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-10 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[13.5px] font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
                  </button>

                  <div className="pt-2 border-t border-[#EFEFEC] flex items-center justify-between text-[12px] font-medium text-[#686761]">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => switchAuthView('phone_otp')}
                        className="hover:text-[#111110] cursor-pointer"
                      >
                        OTP SĐT
                      </button>
                      <button
                        type="button"
                        onClick={() => switchAuthView('email_otp')}
                        className="hover:text-[#111110] cursor-pointer"
                      >
                        OTP Email
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => switchAuthView('reset')}
                      className="hover:text-[#111110] cursor-pointer"
                    >
                      Quên mật khẩu?
                    </button>
                  </div>
                </form>
              ) : authView === 'signup' ? (
                <form
                  onSubmit={(e) => void handleSignUpSubmit(e)}
                  className="studio-card rounded-2xl p-5 space-y-3.5"
                >
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${idPrefix}-signup-name`}
                      className="block text-[12px] font-semibold text-[#4A4945]"
                    >
                      Tên hiển thị / Studio
                    </label>
                    <input
                      id={`${idPrefix}-signup-name`}
                      type="text"
                      value={signUpName}
                      onChange={(e) => setSignUpName(e.target.value)}
                      placeholder="VD: Minh Anh Studio"
                      className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${idPrefix}-signup-username`}
                      className="block text-[12px] font-semibold text-[#4A4945]"
                    >
                      @username (tuỳ chọn)
                    </label>
                    <input
                      id={`${idPrefix}-signup-username`}
                      type="text"
                      value={signUpUsername}
                      onChange={(e) => setSignUpUsername(e.target.value)}
                      placeholder="@minhanh"
                      className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${idPrefix}-signup-email`}
                      className="block text-[12px] font-semibold text-[#4A4945]"
                    >
                      Email *
                    </label>
                    <input
                      id={`${idPrefix}-signup-email`}
                      type="email"
                      autoComplete="email"
                      value={signUpEmail}
                      onChange={(e) => setSignUpEmail(e.target.value)}
                      placeholder="studio@email.com"
                      required
                      className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${idPrefix}-signup-pw`}
                      className="block text-[12px] font-semibold text-[#4A4945]"
                    >
                      Mật khẩu (tối thiểu 6 ký tự) *
                    </label>
                    <input
                      id={`${idPrefix}-signup-pw`}
                      type="password"
                      autoComplete="new-password"
                      value={signUpPassword}
                      onChange={(e) => setSignUpPassword(e.target.value)}
                      placeholder="••••••"
                      required
                      minLength={6}
                      className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-10 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[13.5px] font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    {loading ? 'Đang tạo tài khoản...' : 'Tạo tài khoản Free'}
                  </button>
                </form>
              ) : authView === 'phone_otp' ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (phoneOtpSentTo) {
                      void onVerifyPhoneOtp(phoneOtpSentTo || phoneInput, phoneOtp);
                    } else if (cooldown === 0) {
                      void onSendPhoneOtp(phoneInput).then((res) => {
                        if (res.ok) {
                          setPhoneOtpSentTo(res.normalized);
                          setCooldown(60);
                        }
                      });
                    }
                  }}
                  className="studio-card rounded-2xl p-5 space-y-3.5"
                >
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${idPrefix}-phone-input`}
                      className="block text-[12px] font-semibold text-[#4A4945]"
                    >
                      Số điện thoại
                    </label>
                    <input
                      id={`${idPrefix}-phone-input`}
                      type="tel"
                      autoComplete="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="09xx xxx xxx"
                      className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                    />
                    {normalizedPhone.length >= 4 && (
                      <div className="text-[11.5px] font-semibold text-[#166534]">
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
                      className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[15px] font-bold tracking-[0.25em] text-center tabular-nums text-[#111110]"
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
                      className={`flex-1 h-10 rounded-xl text-[13px] font-semibold cursor-pointer disabled:opacity-50 transition-colors ${
                        phoneOtpSentTo
                          ? 'bg-[#EFEFEC] hover:bg-[#E4E4DF] text-[#111110]'
                          : 'bg-[#111110] hover:bg-[#262624] text-white'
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
                        className="flex-1 h-10 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        Xác thực
                      </button>
                    )}
                  </div>
                </form>
              ) : authView === 'email_otp' ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (emailOtpSent) {
                      void onVerifyEmailOtp(otpEmail, emailOtp);
                    } else {
                      void onSendEmailOtp(otpEmail).then((ok) => {
                        if (ok) setEmailOtpSent(true);
                      });
                    }
                  }}
                  className="studio-card rounded-2xl p-5 space-y-3.5"
                >
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${idPrefix}-otp-email`}
                      className="block text-[12px] font-semibold text-[#4A4945]"
                    >
                      Email nhận mã OTP
                    </label>
                    <input
                      id={`${idPrefix}-otp-email`}
                      type="email"
                      autoComplete="email"
                      value={otpEmail}
                      onChange={(e) => setOtpEmail(e.target.value)}
                      placeholder="studio@email.com"
                      className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                    />
                  </div>
                  {emailOtpSent && (
                    <input
                      type="text"
                      aria-label="Mã OTP Email 6 số"
                      autoComplete="one-time-code"
                      inputMode="numeric"
                      maxLength={6}
                      value={emailOtp}
                      onChange={(e) => setEmailOtp(e.target.value)}
                      placeholder="Mã OTP 6 số"
                      className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[15px] font-bold tracking-[0.25em] text-center tabular-nums text-[#111110]"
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
                      className={`flex-1 h-10 rounded-xl text-[13px] font-semibold cursor-pointer disabled:opacity-50 transition-colors ${
                        emailOtpSent
                          ? 'bg-[#EFEFEC] hover:bg-[#E4E4DF] text-[#111110]'
                          : 'bg-[#111110] hover:bg-[#262624] text-white'
                      }`}
                    >
                      {emailOtpSent ? 'Gửi lại' : 'Gửi OTP Email'}
                    </button>
                    {emailOtpSent && (
                      <button
                        type="submit"
                        disabled={loading}
                        className="flex-1 h-10 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50 transition-colors"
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
                  className="studio-card rounded-2xl p-5 space-y-3.5"
                >
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${idPrefix}-reset-id`}
                      className="block text-[12px] font-semibold text-[#4A4945]"
                    >
                      Email hoặc @username
                    </label>
                    <input
                      id={`${idPrefix}-reset-id`}
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="studio@email.com hoặc @ten_ban"
                      className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-10 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    Gửi email đặt lại mật khẩu
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
};
