import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Camera,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Plus,
  Trash2,
  User,
} from 'lucide-react';
import { buildGuestUrl } from '../lib/supabase';
import type { SessionRecord, UserEntitlements } from '../types/shotdrop';

interface SidebarRailProps {
  userDisplayName: string | null;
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
  const [pairCode, setPairCode] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const guestUrl = activeSession ? buildGuestUrl(activeSession.qr_code_hash) : '';
  const isPro = entitlements.plan === 'pro';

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
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onCreateSession(newTitle.trim() || undefined);
    setNewTitle('');
  };

  return (
    <aside className="w-[276px] shrink-0 h-full bg-[#EFEFEC] border-r border-[#E4E4E0] flex flex-col justify-between select-none">
      {/* Top: Brand + Account trigger + Sessions */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="px-4 py-3.5 border-b border-[#E4E4E0] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#111110] text-white flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" strokeWidth={1.85} />
            </div>
            <div className="min-w-0">
              <div className="text-[14px] font-bold tracking-tight text-[#111110] truncate">
                ShotDropVN
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenAccount}
            aria-label="Tài khoản và gói dịch vụ"
            aria-pressed={isAccountOpen}
            className={`h-8 pl-1.5 pr-2.5 rounded-full border transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 max-w-[132px] ${
              isAccountOpen
                ? 'bg-[#111110] border-[#111110] text-white'
                : 'bg-white border-[#CFCEC8] hover:bg-[#FAFAF8] text-[#111110]'
            }`}
          >
            {userDisplayName ? (
              <span
                className={`w-5 h-5 rounded-full text-[10px] font-extrabold flex items-center justify-center shrink-0 ${
                  isAccountOpen
                    ? 'bg-white text-[#111110]'
                    : 'bg-[#111110] text-white'
                }`}
              >
                {userDisplayName.charAt(0).toUpperCase()}
              </span>
            ) : (
              <User
                className={`w-3.5 h-3.5 shrink-0 ${
                  isAccountOpen ? 'text-white' : 'text-[#111110]'
                }`}
                strokeWidth={1.9}
              />
            )}
            <span className="text-[11px] font-semibold truncate">
              {userDisplayName || 'Đăng nhập'}
            </span>
            {userDisplayName && (
              <span
                className={`text-[9.5px] font-bold uppercase shrink-0 ${
                  isAccountOpen
                    ? 'text-[#D6D6D1]'
                    : isPro
                      ? 'text-[#166534]'
                      : 'text-[#686761]'
                }`}
              >
                {isPro ? 'Pro' : 'Free'}
              </span>
            )}
          </button>
        </div>

        {/* Pair 6-char code from Mobile */}
        <form
          onSubmit={(e) => void handlePairSubmit(e)}
          className="px-3.5 pt-3 pb-2.5 border-b border-[#E4E4E0] flex gap-1.5"
        >
          <input
            type="text"
            value={pairCode}
            onChange={(e) => setPairCode(e.target.value.toUpperCase())}
            maxLength={8}
            placeholder="Mã ghép 6 ký tự..."
            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-white border border-[#CFCEC8] text-[12px] font-semibold tracking-wider text-[#111110] placeholder:text-[#686761] placeholder:font-normal placeholder:tracking-normal uppercase tabular-nums"
          />
          <button
            type="submit"
            disabled={!pairCode.trim()}
            className="h-8 px-2.5 rounded-lg bg-[#111110] text-white text-[11.5px] font-semibold hover:bg-[#262624] disabled:opacity-40 transition-colors flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Link2 className="w-3.5 h-3.5" strokeWidth={1.9} />
            Ghép
          </button>
        </form>

        {/* Create Session + Multi-session list */}
        <div className="px-3.5 pt-3 pb-1 flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#686761]">
            Phiên chụp ({sessions.length}
            {userDisplayName ? `/${entitlements.maxActiveSessions}` : ''})
          </span>
          {!userDisplayName && (
            <button
              type="button"
              onClick={onOpenAccount}
              className="text-[11px] font-semibold text-[#111110] underline underline-offset-2 hover:text-[#4A4945] cursor-pointer"
            >
              Đăng nhập / Đăng ký
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => void handleCreateSubmit(e)}
          className="px-3.5 pb-2 flex gap-1.5"
        >
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Tên phiên mới..."
            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-white border border-[#CFCEC8] text-[12px] text-[#111110] placeholder:text-[#686761]"
          />
          <button
            type="submit"
            disabled={creatingSession}
            aria-label="Tạo phiên mới"
            className="h-8 px-2.5 rounded-lg bg-white border border-[#CFCEC8] hover:bg-[#FAFAF8] text-[#111110] text-[11.5px] font-semibold disabled:opacity-50 transition-colors flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2} />
            Tạo
          </button>
        </form>

        <div className="flex-1 overflow-y-auto px-2.5 py-1 space-y-1">
          {sessions.length === 0 ? (
            <div className="px-3 py-6 text-center text-[12px] text-[#686761] leading-relaxed">
              Tạo phiên mới hoặc nhập mã ghép từ Mobile.
            </div>
          ) : (
            sessions.map((item) => {
              const selected = item.id === activeSession?.id;
              return (
                <div
                  key={item.id}
                  className={`group rounded-xl border transition-colors flex items-center justify-between gap-2 px-3 py-2 ${
                    selected
                      ? 'bg-[#111110] border-[#111110] text-white'
                      : 'bg-white/75 border-[#E4E4E0] hover:bg-white text-[#111110]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSession(item)}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="text-[12.5px] font-semibold truncate">
                      {item.event_name}
                    </div>
                    <div
                      className={`text-[11px] tabular-nums truncate ${
                        selected ? 'text-[#D6D6D1]' : 'text-[#686761]'
                      }`}
                    >
                      #{item.qr_code_hash}
                      {item.pairing_code ? ` • ${item.pairing_code}` : ''}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void onEndSession(item)}
                    aria-label={`Kết thúc ${item.event_name}`}
                    className={`p-1.5 rounded-lg opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer ${
                      selected
                        ? 'hover:bg-white/15 text-[#D6D6D1] hover:text-white'
                        : 'hover:bg-[#FEE2E2] text-[#686761] hover:text-[#DC2626]'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.85} />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom: Active QR Card */}
      {activeSession && (
        <div className="p-3.5 border-t border-[#E4E4E0] bg-[#FAFAF8]">
          <div className="rounded-xl bg-white border border-[#E4E4E0] p-3 flex flex-col items-center gap-2.5">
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
                size={136}
                fgColor="#111110"
                bgColor="#FFFFFF"
              />
            </div>

            <div className="w-full flex gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="flex-1 h-8 rounded-lg bg-[#EFEFEC] hover:bg-[#E4E4DF] text-[#111110] text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#16A34A]" strokeWidth={2} />
                    Đã sao chép
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" strokeWidth={1.9} />
                    Copy Link
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onOpenUrl(guestUrl)}
                aria-label="Mở gallery khách trên trình duyệt"
                className="h-8 px-2.5 rounded-lg bg-[#EFEFEC] hover:bg-[#E4E4DF] text-[#111110] flex items-center justify-center transition-colors cursor-pointer"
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
