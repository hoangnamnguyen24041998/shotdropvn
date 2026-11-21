import React, { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Camera,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { buildGuestUrl } from '../lib/supabase';
import type { SessionRecord, UserEntitlements } from '../types/shotdrop';

interface SidebarRailProps {
  userDisplayName: string | null;
  userAvatarUrl?: string | null;
  entitlements: UserEntitlements;
  sessions: SessionRecord[];
  activeSession: SessionRecord | null;
  creatingSession: boolean;
  isAccountOpen?: boolean;
  onSelectSession: (session: SessionRecord) => void;
  onCreateSession: (title?: string) => Promise<void>;
  onPairByCode: (code: string) => Promise<void>;
  onEndSession: (session: SessionRecord) => Promise<void>;
  onOpenAccount: () => void;
  onOpenUrl: (url: string) => void;
}

export const SidebarRail: React.FC<SidebarRailProps> = ({
  userDisplayName,
  userAvatarUrl,
  entitlements,
  sessions,
  activeSession,
  creatingSession,
  isAccountOpen = false,
  onSelectSession,
  onCreateSession,
  onPairByCode,
  onEndSession,
  onOpenAccount,
  onOpenUrl,
}) => {
  const [activeAction, setActiveAction] = useState<'none' | 'create' | 'pair'>('none');
  const [pairCode, setPairCode] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [confirmEndId, setConfirmEndId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const guestUrl = activeSession ? buildGuestUrl(activeSession.qr_code_hash) : '';
  const isPro = entitlements.plan === 'pro';

  useEffect(() => {
    if (activeAction === 'none') return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [activeAction]);

  useEffect(() => {
    if (!confirmEndId) return;
    const timer = window.setTimeout(() => setConfirmEndId(null), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmEndId]);

  const handleCopy = async () => {
    if (!guestUrl) return;
    try {
      await navigator.clipboard.writeText(guestUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handlePairSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pairCode.trim().toUpperCase();
    if (!cleaned) return;
    await onPairByCode(cleaned);
    setPairCode('');
    setActiveAction('none');
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onCreateSession(newTitle.trim() || undefined);
    setNewTitle('');
    setActiveAction('none');
  };

  return (
    <aside className="w-[272px] shrink-0 h-full bg-[#EFEFEC] border-r border-[#E4E4E0] flex flex-col justify-between select-none">
      {/* Top: Brand + Single Account Pill + Sessions */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="h-14 px-3.5 border-b border-[#E4E4E0] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#111110] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Camera className="w-4 h-4" strokeWidth={1.9} />
            </div>
            <div className="min-w-0">
              <div className="text-[14px] font-bold tracking-tight text-[#111110] truncate leading-tight">
                ShotDropVN
              </div>
              <div className="text-[10.5px] font-medium text-[#686761] leading-tight">
                Desktop Studio
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenAccount}
            aria-label={userDisplayName ? 'Tài khoản và gói dịch vụ' : 'Đăng nhập hoặc đăng ký'}
            aria-pressed={isAccountOpen}
            className={`h-8 pl-1.5 pr-2.5 rounded-full border transition-colors duration-150 flex items-center gap-1.5 cursor-pointer shrink-0 max-w-[136px] ${
              isAccountOpen
                ? 'bg-[#111110] border-[#111110] text-white'
                : 'bg-white border-[#CFCEC8] hover:bg-[#FAFAF8] text-[#111110] shadow-2xs'
            }`}
          >
            {userDisplayName ? (
              userAvatarUrl ? (
                <img
                  src={userAvatarUrl}
                  alt={userDisplayName}
                  className="w-5 h-5 rounded-full object-cover shrink-0 border border-black/10"
                />
              ) : (
                <span
                  className={`w-5 h-5 rounded-full text-[10px] font-extrabold flex items-center justify-center shrink-0 ${
                    isAccountOpen
                      ? 'bg-white text-[#111110]'
                      : 'bg-[#111110] text-white'
                  }`}
                >
                  {userDisplayName.charAt(0).toUpperCase()}
                </span>
              )
            ) : (
              <User
                className={`w-3.5 h-3.5 shrink-0 ${
                  isAccountOpen ? 'text-white' : 'text-[#111110]'
                }`}
                strokeWidth={2}
              />
            )}
            <span className="text-[11.5px] font-semibold truncate">
              {userDisplayName || 'Đăng nhập'}
            </span>
            {userDisplayName && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase shrink-0 leading-none ${
                  isAccountOpen
                    ? 'bg-white/15 text-white'
                    : isPro
                      ? 'bg-[#DCFCE7] text-[#166534]'
                      : 'bg-[#EFEFEC] text-[#4A4945]'
                }`}
              >
                {isPro ? 'Pro' : 'Free'}
              </span>
            )}
          </button>
        </div>

        {/* Primary Session Actions */}
        <div className="px-3.5 pt-3 pb-2 space-y-2 border-b border-[#E4E4E0]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#686761] tabular-nums">
              {isPro
                ? `Phiên chụp (${sessions.length}/${entitlements.maxActiveSessions})`
                : 'Phiên chụp'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (!userDisplayName) {
                  void onCreateSession();
                  return;
                }
                setActiveAction((prev) => (prev === 'create' ? 'none' : 'create'));
              }}
              disabled={creatingSession}
              className={`h-8 px-2.5 rounded-lg text-[12px] font-semibold transition-colors duration-150 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                activeAction === 'create'
                  ? 'bg-[#262624] text-white'
                  : 'bg-[#111110] hover:bg-[#262624] text-white'
              }`}
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
              Tạo phiên
            </button>

            <button
              type="button"
              onClick={() => {
                if (!userDisplayName) {
                  void onPairByCode('');
                  return;
                }
                setActiveAction((prev) => (prev === 'pair' ? 'none' : 'pair'));
              }}
              className={`h-8 px-2.5 rounded-lg border text-[12px] font-semibold transition-colors duration-150 flex items-center justify-center gap-1.5 cursor-pointer ${
                activeAction === 'pair'
                  ? 'bg-[#111110] border-[#111110] text-white'
                  : 'bg-white border-[#CFCEC8] hover:bg-[#FAFAF8] text-[#111110]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" strokeWidth={2} />
              Ghép mã
            </button>
          </div>

          {/* Contextual Inline Form */}
          {activeAction === 'create' && (
            <form
              onSubmit={(e) => void handleCreateSubmit(e)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setActiveAction('none');
              }}
              className="flex items-center gap-1.5 pt-0.5"
            >
              <input
                ref={inputRef}
                type="text"
                aria-label="Tên phiên chụp mới"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Tên phiên (để trống tạo nhanh)..."
                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-white border border-[#CFCEC8] text-[12px] text-[#111110] placeholder:text-[#686761]"
              />
              <button
                type="submit"
                disabled={creatingSession}
                className="h-8 px-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-[11.5px] font-bold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                {creatingSession ? '...' : 'OK'}
              </button>
              <button
                type="button"
                onClick={() => setActiveAction('none')}
                aria-label="Đóng"
                className="h-8 w-8 rounded-lg hover:bg-[#E4E4DF] text-[#686761] hover:text-[#111110] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" strokeWidth={2} />
              </button>
            </form>
          )}

          {activeAction === 'pair' && (
            <form
              onSubmit={(e) => void handlePairSubmit(e)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setActiveAction('none');
              }}
              className="flex items-center gap-1.5 pt-0.5"
            >
              <input
                ref={inputRef}
                type="text"
                aria-label="Mã ghép 6 ký tự từ Mobile"
                value={pairCode}
                onChange={(e) => setPairCode(e.target.value.toUpperCase())}
                maxLength={8}
                placeholder="Mã ghép 6 ký tự từ Mobile..."
                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-white border border-[#CFCEC8] text-[12px] font-semibold tracking-wider text-[#111110] placeholder:text-[#686761] placeholder:font-normal placeholder:tracking-normal uppercase tabular-nums"
              />
              <button
                type="submit"
                disabled={!pairCode.trim()}
                className="h-8 px-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-[11.5px] font-bold transition-colors cursor-pointer shrink-0 disabled:opacity-40"
              >
                Ghép
              </button>
              <button
                type="button"
                onClick={() => setActiveAction('none')}
                aria-label="Đóng"
                className="h-8 w-8 rounded-lg hover:bg-[#E4E4DF] text-[#686761] hover:text-[#111110] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" strokeWidth={2} />
              </button>
            </form>
          )}
        </div>

        {/* Session List */}
        <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-1">
          {sessions.length === 0 ? (
            <div className="px-3 py-8 text-center space-y-1.5">
              <div className="text-[12.5px] font-semibold text-[#4A4945]">
                Chưa có phiên chụp nào
              </div>
              <p className="text-[11.5px] text-[#686761] leading-relaxed">
                Nhấn <strong className="text-[#111110]">Tạo phiên</strong> hoặc{' '}
                <strong className="text-[#111110]">Ghép mã</strong> từ điện thoại.
              </p>
            </div>
          ) : (
            sessions.map((item) => {
              const selected = item.id === activeSession?.id;
              return (
                <div
                  key={item.id}
                  className={`group rounded-xl border transition-colors duration-150 flex items-center justify-between gap-2 px-3 py-2.5 ${
                    selected
                      ? 'bg-[#111110] border-[#111110] text-white shadow-xs'
                      : 'bg-white/80 border-transparent hover:bg-white hover:border-[#E4E4E0] text-[#111110]'
                  }`}
                >
                  <button
                    type="button"
                    aria-current={selected ? 'true' : undefined}
                    onClick={() => {
                      setConfirmEndId(null);
                      onSelectSession(item);
                    }}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5">
                      {selected && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] shrink-0" />
                      )}
                      <span className="text-[12.5px] font-semibold truncate">
                        {item.event_name}
                      </span>
                    </div>
                    <div
                      className={`mt-0.5 flex items-center gap-1.5 text-[11px] tabular-nums truncate ${
                        selected ? 'text-[#D6D6D1]' : 'text-[#686761]'
                      }`}
                    >
                      <span>#{item.qr_code_hash}</span>
                      {item.pairing_code && (
                        <>
                          <span>•</span>
                          <span>{item.pairing_code}</span>
                        </>
                      )}
                      {item.auto_end_at && (
                        <Clock
                          className={`w-3 h-3 shrink-0 ${
                            selected ? 'text-[#86EFAC]' : 'text-[#16A34A]'
                          }`}
                          strokeWidth={2}
                        />
                      )}
                    </div>
                  </button>
                  {confirmEndId === item.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmEndId(null);
                        void onEndSession(item);
                      }}
                      aria-label={`Xác nhận xoá ${item.event_name}`}
                      className="px-2 h-7 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[10.5px] font-bold cursor-pointer shrink-0 transition-colors"
                    >
                      Xoá?
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmEndId(item.id)}
                      aria-label={`Kết thúc ${item.event_name}`}
                      title="Kết thúc phiên"
                      className={`p-1.5 rounded-lg opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer shrink-0 ${
                        selected
                          ? 'hover:bg-white/15 text-[#D6D6D1] hover:text-white'
                          : 'hover:bg-[#FEE2E2] text-[#686761] hover:text-[#DC2626]'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.85} />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom: Active QR Card */}
      {activeSession && (
        <div className="p-3 border-t border-[#E4E4E0] bg-[#FAFAF8]">
          <div className="studio-card rounded-xl p-3 flex flex-col items-center gap-2.5">
            <div className="w-full flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#166534]">
                <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
                QR Đang Mở
              </span>
              <span className="font-bold text-[#111110] tabular-nums">
                #{activeSession.qr_code_hash}
              </span>
            </div>

            <div className="p-2 rounded-lg bg-white border border-[#E4E4E0]">
              <QRCodeSVG
                value={guestUrl}
                size={132}
                fgColor="#111110"
                bgColor="#FFFFFF"
              />
            </div>

            <div className="w-full flex gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="flex-1 h-8 rounded-lg bg-[#EFEFEC] hover:bg-[#E4E4DF] text-[#111110] text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
              >
                {copiedUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#16A34A]" strokeWidth={2.2} />
                    Đã sao chép
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" strokeWidth={1.9} />
                    Sao chép link
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onOpenUrl(guestUrl)}
                aria-label="Mở gallery khách trên trình duyệt"
                title="Mở trang nhận ảnh"
                className="h-8 w-8 rounded-lg bg-[#EFEFEC] hover:bg-[#E4E4DF] text-[#111110] flex items-center justify-center transition-colors duration-150 cursor-pointer shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.9} />
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
