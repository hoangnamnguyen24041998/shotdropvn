import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import { GoogleIcon } from './BrandIcons';
import { normalizePhoneVN } from '../lib/authHelpers';
import type {
  AuthUserProfile,
  OAuthProviderId,
  UserEntitlements,
} from '../types/shotdrop';

type AuthView = 'signin' | 'signup' | 'email_otp' | 'reset';
type SignInMethod = 'account' | 'phone';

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
  const [planRefreshing, setPlanRefreshing] = useState(false);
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
    if (profile && !editing) {
      setEditName(profile.displayName || '');
      setEditUsername(profile.username || '');
      setEditStudio(profile.studioName || '');
      setEditPhone(profile.phoneOrZalo || profile.phone || '');
    } else if (!profile) {
      setEditing(false);
      setAuthView('signin');
    }
  }, [editing, profile]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  if (!visible) return null;

  const isPro = entitlements.plan === 'pro';
  const normalizedPhone = normalizePhoneVN(phoneInput);

  const pageTitle = profile
    ? editing
      ? 'Sửa hồ sơ Studio'
      : 'Tài khoản & Gói dịch vụ'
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

  const handleBack = () => {
    onClearMessages();
    if (profile && editing) {
      setEditing(false);
      return;
    }
    if (!profile && (authView === 'email_otp' || authView === 'reset')) {
      setAuthView('signin');
      return;
    }
    onClose();
  };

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
      <header className="px-7 py-4 border-b border-[#E4E4E0] bg-[#F7F7F5]/95 backdrop-blur-xs sticky top-0 z-10 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            className="h-9 px-3.5 rounded-full bg-[#EFEFEC] hover:bg-[#E4E4DF] text-[12.5px] font-bold text-[#111110] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2.2} />
            {profile && editing
              ? 'Quay lại hồ sơ'
              : !profile && (authView === 'email_otp' || authView === 'reset')
                ? 'Quay lại đăng nhập'
                : 'Quay lại Sync'}
          </button>
          <h1 className="text-[19px] font-extrabold tracking-tight text-[#111110]">
            {pageTitle}
          </h1>
        </div>

        {profile && (
          <span
            className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase ${
              isPro
                ? 'bg-[#DCFCE7] text-[#166534] border border-[#86EFAC]'
                : 'bg-[#EFEFEC] text-[#4A4945] border border-[#CFCEC8]'
            }`}
          >
            Gói {isPro ? 'Pro' : 'Free'}
          </span>
        )}
      </header>

      {/* Spacious Single-Column Studio Panel */}
      <div className="flex-1 px-7 py-8 flex justify-center items-start">
        <div className="w-full max-w-[460px] space-y-5">
          {/* In-View Feedback Banner (Always visible right above form/card) */}
          {errorMsg && (
            <div
              role="alert"
              aria-live="assertive"
              className="rounded-2xl bg-[#FEE2E2] border border-[#FECACA] px-4 py-3 text-[13px] text-[#DC2626] font-semibold flex items-start gap-2.5 leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2.2} />
              <span>{errorMsg}</span>
            </div>
          )}

          {statusMsg && !errorMsg && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-2xl bg-[#DCFCE7] border border-[#86EFAC] px-4 py-3 text-[13px] text-[#166534] font-semibold flex items-start gap-2.5 leading-relaxed"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2.2} />
              <span>{statusMsg}</span>
            </div>
          )}

          {profile ? (
            editing ? (
              <div className="rounded-2xl bg-white border border-[#E4E4E0] p-6 space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-[12px] font-bold text-[#4A4945]">
                    Tên hiển thị
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Tên hiển thị"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[12px] font-bold text-[#4A4945]">
                    @username
                  </label>
                  <input
                    type="text"
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    placeholder="@username"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[12px] font-bold text-[#4A4945]">
                    Tên Studio
                  </label>
                  <input
                    type="text"
                    value={editStudio}
                    onChange={(e) => setEditStudio(e.target.value)}
                    placeholder="Tên Studio"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[12px] font-bold text-[#4A4945]">
                    SĐT / Zalo
                  </label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="SĐT / Zalo"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                  />
                </div>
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
                  className="w-full h-11 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[13.5px] font-bold cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Đang lưu...' : 'Lưu hồ sơ'}
                </button>
              </div>
            ) : (
              <div key="desktop-profile-view" className="space-y-4">
                <div className="rounded-2xl bg-white border border-[#E4E4E0] p-5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-full bg-[#111110] text-white flex items-center justify-center font-extrabold text-[17px] shrink-0">
                      {profile.displayName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[15px] font-extrabold text-[#111110] truncate">
                        {profile.displayName}
                      </div>
                      <div className="text-[12.5px] text-[#4A4945] truncate mt-0.5">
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

                <div className="rounded-2xl bg-white border border-[#E4E4E0] p-4 space-y-3 text-[13px] text-[#4A4945]">
                  <div className="flex items-center justify-between gap-2">
                    <span>Gói dịch vụ</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                        isPro
                          ? 'bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0]'
                          : 'bg-[#EFEFEC] text-[#4A4945] border border-[#D4D3CD]'
                      }`}
                    >
                      {isPro ? 'PRO' : 'FREE'} • Tối đa {entitlements.maxActiveSessions} phiên
                    </span>
                  </div>
                  <div className="text-[12px] text-[#7A7872]">
                    {isPro
                      ? 'Đã mở khóa 20 phiên QR, không giới hạn ảnh và Sync Desktop 2 chiều.'
                      : 'Nâng cấp từ Free lên Pro để mở tới 20 phiên QR, không giới hạn ảnh & tắt Watermark.'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {!isPro && (
                      <a
                        href="https://web-six-alpha-35.vercel.app"
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 h-9 px-3 rounded-lg bg-[#111110] hover:bg-[#262624] text-white text-[12.5px] font-bold inline-flex items-center justify-center no-underline"
                      >
                        Đăng ký gói Pro
                      </a>
                    )}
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
                        className="h-9 px-3 rounded-lg bg-[#FAFAF8] border border-[#CFCEC8] hover:bg-[#EFEFEC] text-[#111110] text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {planRefreshing ? 'Đang kiểm tra...' : 'Làm mới gói'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClearMessages();
                      setEditing(true);
                    }}
                    className="flex-1 h-11 rounded-xl bg-white border border-[#CFCEC8] hover:bg-[#FAFAF8] text-[#111110] text-[13.5px] font-bold cursor-pointer"
                  >
                    Sửa hồ sơ
                  </button>
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    disabled={loading || signingOut}
                    className="px-5 h-11 rounded-xl bg-[#FEE2E2] border border-[#FECACA] hover:bg-[#FECACA] text-[#DC2626] text-[13.5px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    Đăng xuất
                  </button>
                </div>
              </div>
            )
          ) : (
            <div key="desktop-auth-view" className="space-y-4">
              {(authView === 'signin' || authView === 'signup') && (
                <>
                  {/* Top-Level Mode Switcher: Đăng nhập | Đăng ký */}
                  <div
                    role="tablist"
                    className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EFEFEC]"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authView === 'signin'}
                      onClick={() => switchAuthView('signin')}
                      className={`h-9 rounded-lg text-[13px] font-bold cursor-pointer transition-all ${
                        authView === 'signin'
                          ? 'bg-white text-[#111110] shadow-2xs'
                          : 'text-[#4A4945] hover:text-[#111110]'
                      }`}
                    >
                      Đăng nhập
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authView === 'signup'}
                      onClick={() => switchAuthView('signup')}
                      className={`h-9 rounded-lg text-[13px] font-bold cursor-pointer transition-all ${
                        authView === 'signup'
                          ? 'bg-white text-[#111110] shadow-2xs'
                          : 'text-[#4A4945] hover:text-[#111110]'
                      }`}
                    >
                      Đăng ký
                    </button>
                  </div>

                  {/* Third-party Google OAuth equally available for BOTH Sign In and Sign Up */}
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void onSignInOAuth('google')}
                    className="w-full h-11 rounded-xl bg-white hover:bg-[#EFEFEC] border border-[#CFCEC8] text-[13.5px] font-bold text-[#111110] flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <GoogleIcon className="w-4 h-4" />
                    {authView === 'signup'
                      ? 'Đăng ký nhanh với Google'
                      : 'Tiếp tục với Google'}
                  </button>

                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-px bg-[#E4E4E0]" />
                    <span className="text-[11.5px] font-semibold text-[#686761]">
                      {authView === 'signup'
                        ? 'hoặc tạo bằng Email'
                        : 'hoặc'}
                    </span>
                    <div className="flex-1 h-px bg-[#E4E4E0]" />
                  </div>
                </>
              )}

              {authView === 'signin' ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EFEFEC]">
                    <button
                      type="button"
                      onClick={() => {
                        onClearMessages();
                        setSignInMethod('account');
                      }}
                      className={`h-8 rounded-lg text-[12px] font-bold cursor-pointer ${
                        signInMethod === 'account'
                          ? 'bg-white text-[#111110] shadow-2xs'
                          : 'text-[#4A4945]'
                      }`}
                    >
                      Email / Tài khoản
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClearMessages();
                        setSignInMethod('phone');
                      }}
                      className={`h-8 rounded-lg text-[12px] font-bold cursor-pointer ${
                        signInMethod === 'phone'
                          ? 'bg-white text-[#111110] shadow-2xs'
                          : 'text-[#4A4945]'
                      }`}
                    >
                      Số điện thoại
                    </button>
                  </div>

                  {signInMethod === 'account' ? (
                    <form
                      onSubmit={(e) => void handleSignInSubmit(e)}
                      className="rounded-2xl bg-white border border-[#E4E4E0] p-5 space-y-3.5"
                    >
                      <div className="space-y-1.5">
                        <label className="block text-[12px] font-bold text-[#4A4945]">
                          Email hoặc @username
                        </label>
                        <input
                          type="text"
                          autoComplete="username"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="studio@email.com hoặc @ten_ban"
                          required
                          className="w-full h-11 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="block text-[12px] font-bold text-[#4A4945]">
                          Mật khẩu
                        </label>
                        <input
                          type="password"
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Mật khẩu"
                          required
                          minLength={6}
                          className="w-full h-11 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                        />
                      </div>
                      <div className="flex items-center justify-between text-[12px] font-semibold text-[#4A4945] px-0.5">
                        <button
                          type="button"
                          onClick={() => switchAuthView('email_otp')}
                          className="hover:text-[#111110] cursor-pointer"
                        >
                          Dùng OTP Email
                        </button>
                        <button
                          type="button"
                          onClick={() => switchAuthView('reset')}
                          className="hover:text-[#111110] cursor-pointer"
                        >
                          Quên mật khẩu?
                        </button>
                      </div>
                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full h-11 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[13.5px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
                      </button>
                    </form>
                  ) : (
                    <div className="rounded-2xl bg-white border border-[#E4E4E0] p-5 space-y-3.5">
                      <div className="space-y-1.5">
                        <label className="block text-[12px] font-bold text-[#4A4945]">
                          Số điện thoại
                        </label>
                        <input
                          type="tel"
                          autoComplete="tel"
                          value={phoneInput}
                          onChange={(e) => setPhoneInput(e.target.value)}
                          placeholder="09xx xxx xxx"
                          className="w-full h-11 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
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
                          inputMode="numeric"
                          maxLength={6}
                          value={phoneOtp}
                          onChange={(e) => setPhoneOtp(e.target.value)}
                          placeholder="Mã OTP 6 số"
                          className="w-full h-11 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[15px] font-bold tracking-[0.25em] text-center tabular-nums text-[#111110]"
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
                          className={`flex-1 h-11 rounded-xl text-[13.5px] font-bold cursor-pointer disabled:opacity-50 ${
                            phoneOtpSentTo
                              ? 'bg-[#EFEFEC] text-[#111110]'
                              : 'bg-[#111110] text-white'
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
                              )
                            }
                            className="flex-1 h-11 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[13.5px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            Xác thực
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : authView === 'signup' ? (
                <form
                  onSubmit={(e) => void handleSignUpSubmit(e)}
                  className="rounded-2xl bg-white border border-[#E4E4E0] p-5 space-y-3.5"
                >
                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-bold text-[#4A4945]">
                      Tên hiển thị / Studio
                    </label>
                    <input
                      type="text"
                      value={signUpName}
                      onChange={(e) => setSignUpName(e.target.value)}
                      placeholder="VD: Minh Anh Studio"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-bold text-[#4A4945]">
                      @username (tuỳ chọn)
                    </label>
                    <input
                      type="text"
                      value={signUpUsername}
                      onChange={(e) => setSignUpUsername(e.target.value)}
                      placeholder="@minhanh"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-bold text-[#4A4945]">
                      Email *
                    </label>
                    <input
                      type="email"
                      autoComplete="email"
                      value={signUpEmail}
                      onChange={(e) => setSignUpEmail(e.target.value)}
                      placeholder="studio@email.com"
                      required
                      className="w-full h-11 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-bold text-[#4A4945]">
                      Mật khẩu (tối thiểu 6 ký tự) *
                    </label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={signUpPassword}
                      onChange={(e) => setSignUpPassword(e.target.value)}
                      placeholder="••••••"
                      required
                      minLength={6}
                      className="w-full h-11 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[13.5px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    {loading ? 'Đang tạo tài khoản...' : 'Tạo tài khoản Free'}
                  </button>
                </form>
              ) : authView === 'email_otp' ? (
                <div className="rounded-2xl bg-white border border-[#E4E4E0] p-5 space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-bold text-[#4A4945]">
                      Email nhận mã OTP
                    </label>
                    <input
                      type="email"
                      autoComplete="email"
                      value={otpEmail}
                      onChange={(e) => setOtpEmail(e.target.value)}
                      placeholder="studio@email.com"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                    />
                  </div>
                  {emailOtpSent && (
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={emailOtp}
                      onChange={(e) => setEmailOtp(e.target.value)}
                      placeholder="Mã OTP 6 số"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[15px] font-bold tracking-[0.25em] text-center tabular-nums text-[#111110]"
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
                      className={`flex-1 h-11 rounded-xl text-[13.5px] font-bold cursor-pointer disabled:opacity-50 ${
                        emailOtpSent
                          ? 'bg-[#EFEFEC] text-[#111110]'
                          : 'bg-[#111110] text-white'
                      }`}
                    >
                      {emailOtpSent ? 'Gửi lại' : 'Gửi OTP Email'}
                    </button>
                    {emailOtpSent && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => void onVerifyEmailOtp(otpEmail, emailOtp)}
                        className="flex-1 h-11 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[13.5px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        Xác nhận
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-white border border-[#E4E4E0] p-5 space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-bold text-[#4A4945]">
                      Email hoặc @username
                    </label>
                    <input
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="studio@email.com hoặc @ten_ban"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#FAFAF8] border border-[#CFCEC8] text-[13.5px] text-[#111110]"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      void onResetPassword(identifier).then((ok) => {
                        if (ok) setAuthView('signin');
                      })
                    }
                    className="w-full h-11 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[13.5px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    Gửi email đặt lại mật khẩu
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
};
