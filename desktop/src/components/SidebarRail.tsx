import React, { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Camera,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  LogOut,
  Moon,
  Plus,
  Sun,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { buildGuestUrl } from '../lib/supabase';
import {
  isDesktopCollaboratorSession,
  isValidDesktopJoinCode,
  parseDesktopJoinCode,
} from '../lib/studioCore';
import type { SessionRecord, UserEntitlements } from '../types/shotdrop';

interface SidebarRailProps {
  currentUserId?: string | null;
  userDisplayName: string | null;
  userAvatarUrl?: string | null;
  entitlements: UserEntitlements;
  sessions: SessionRecord[];
  activeSession: SessionRecord | null;
  teamMemberCount?: number;
  creatingSession: boolean;
  isAccountOpen?: boolean;
  isDarkTheme?: boolean;
  onToggleTheme?: () => void;
  onSelectSession: (session: SessionRecord) => void;
  onCreateSession: (title?: string) => Promise<void>;
  onPairByCode: (code: string) => Promise<void>;
  onEndSession: (session: SessionRecord) => Promise<void>;
  onLeaveSession?: (session: SessionRecord) => Promise<void>;
  onOpenAccount: () => void;
  onOpenUrl: (url: string) => void;
}

export const SidebarRail: React.FC<SidebarRailProps> = ({
  currentUserId = null,
  userDisplayName,
  userAvatarUrl,
  entitlements,
  sessions,
  activeSession,
  teamMemberCount = 1,
  creatingSession,
  isAccountOpen = false,
  isDarkTheme = false,
  onToggleTheme,
  onSelectSession,
  onCreateSession,
  onPairByCode,
  onEndSession,
  onLeaveSession,
  onOpenAccount,
  onOpenUrl,
}) => {
  const [activeAction, setActiveAction] = useState<'none' | 'create' | 'pair'>('none');
  const [pairCode, setPairCode] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedTeamCode, setCopiedTeamCode] = useState(false);
  const [confirmEndId, setConfirmEndId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const guestUrl = activeSession ? buildGuestUrl(activeSession.qr_code_hash) : '';
  const isPro = entitlements.plan === 'pro';
  const activeTeamCode = activeSession
    ? (activeSession.pairing_code || activeSession.qr_code_hash).toUpperCase()
    : '';
  const parsedPair = useMemo(() => parseDesktopJoinCode(pairCode), [pairCode]);
  const pairValid = useMemo(() => isValidDesktopJoinCode(pairCode), [pairCode]);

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

  const handleCopyUrl = async () => {
    if (!guestUrl) return;
    try {
      await navigator.clipboard.writeText(guestUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyTeamCode = async () => {
    if (!activeTeamCode) return;
    try {
      await navigator.clipboard.writeText(activeTeamCode);
      setCopiedTeamCode(true);
      window.setTimeout(() => setCopiedTeamCode(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handlePairSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pairValid) return;
    await onPairByCode(parsedPair.candidate);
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
    <aside className="w-[280px] shrink-0 h-full bg-[var(--rail)] border-r border-[var(--border)] flex flex-col justify-between select-none">
      {/* Top: Brand + Theme Toggle + Account Pill + Sessions */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="h-14 px-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--cta-bg)] text-[var(--cta-ink)] flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" strokeWidth={1.9} />
            </div>
            <div className="min-w-0">
              <div className="text-[14px] font-bold tracking-tight text-[var(--ink)] truncate leading-tight">
                ShotDropVN
              </div>
              <div className="text-[11px] font-medium text-[var(--ink-muted)] leading-tight">
                Desktop Studio
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={
                  isDarkTheme
                    ? 'Chuyển sang giao diện Studio Sáng'
                    : 'Chuyển sang giao diện Phòng tối'
                }
                aria-pressed={isDarkTheme}
                title={isDarkTheme ? 'Chế độ Sáng' : 'Chế độ Phòng tối'}
                className="h-8 w-8 rounded-lg bg-[var(--surface)] border border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] text-[var(--ink)] flex items-center justify-center transition-colors duration-150 cursor-pointer"
              >
                {isDarkTheme ? (
                  <Sun className="w-3.5 h-3.5" strokeWidth={1.9} />
                ) : (
                  <Moon className="w-3.5 h-3.5" strokeWidth={1.9} />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onOpenAccount}
              aria-label={
                userDisplayName
                  ? 'Tài khoản và gói dịch vụ'
                  : 'Đăng nhập hoặc đăng ký'
              }
              aria-pressed={isAccountOpen}
              className={`h-8 pl-1.5 pr-2.5 rounded-full border transition-colors duration-150 flex items-center gap-1.5 cursor-pointer max-w-[132px] ${
                isAccountOpen
                  ? 'bg-[var(--cta-bg)] border-[var(--cta-bg)] text-[var(--cta-ink)]'
                  : 'bg-[var(--surface)] border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] text-[var(--ink)]'
              }`}
            >
              {userDisplayName ? (
                userAvatarUrl ? (
                  <img
                    src={userAvatarUrl}
                    alt={userDisplayName}
                    className="w-5 h-5 rounded-full object-cover shrink-0 border border-[var(--border)]"
                  />
                ) : (
                  <span
                    className={`w-5 h-5 rounded-full text-[10px] font-extrabold flex items-center justify-center shrink-0 ${
                      isAccountOpen
                        ? 'bg-[var(--cta-ink)] text-[var(--cta-bg)]'
                        : 'bg-[var(--cta-bg)] text-[var(--cta-ink)]'
                    }`}
                  >
                    {userDisplayName.charAt(0).toUpperCase()}
                  </span>
                )
              ) : (
                <User className="w-3.5 h-3.5 shrink-0" strokeWidth={1.9} />
              )}
              <span className="text-[11.5px] font-semibold truncate">
                {userDisplayName || 'Đăng nhập'}
              </span>
              {userDisplayName && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-bold shrink-0 leading-none ${
                    isAccountOpen
                      ? 'bg-black/15 text-current'
                      : isPro
                        ? 'bg-[var(--live-soft)] text-[var(--live-ink)]'
                        : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {isPro ? 'Pro' : 'Free'}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Primary Session Actions */}
        <div className="px-3.5 pt-3 pb-2.5 space-y-2 border-b border-[var(--border)]">
          <div className="flex items-center justify-between">
            <h2 className="text-[12.5px] font-bold text-[var(--ink)] m-0">
              Phiên chụp
            </h2>
            {isPro && (
              <span className="text-[11px] font-semibold text-[var(--ink-muted)] tabular-nums">
                {sessions.length}/{entitlements.maxActiveSessions}
              </span>
            )}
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
              className="h-8 px-2.5 rounded-lg bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-ink)] text-[12px] font-semibold transition-colors duration-150 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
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
                  ? 'bg-[var(--cta-bg)] border-[var(--cta-bg)] text-[var(--cta-ink)]'
                  : 'bg-[var(--surface)] border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] text-[var(--ink)]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" strokeWidth={1.9} />
              Ghép mã Team
            </button>
          </div>

          {/* Contextual Inline Create Form */}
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
                placeholder="Tên phiên (trống = tạo nhanh)..."
                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border-strong)] text-[12px] text-[var(--ink)] placeholder:text-[var(--ink-muted)]"
              />
              <button
                type="submit"
                disabled={creatingSession}
                className="h-8 px-2.5 rounded-lg bg-[var(--live)] text-white text-[11.5px] font-bold transition-opacity hover:opacity-90 cursor-pointer shrink-0 disabled:opacity-50"
              >
                {creatingSession ? '...' : 'Tạo'}
              </button>
              <button
                type="button"
                onClick={() => setActiveAction('none')}
                aria-label="Đóng tạo phiên"
                className="h-8 w-8 rounded-lg hover:bg-[var(--surface-hover)] text-[var(--ink-muted)] hover:text-[var(--ink)] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.9} />
              </button>
            </form>
          )}

          {/* Contextual Inline Team / Mobile Pair Form */}
          {activeAction === 'pair' && (
            <form
              onSubmit={(e) => void handlePairSubmit(e)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setActiveAction('none');
              }}
              className="space-y-1.5 pt-0.5"
            >
              <div className="flex items-center gap-1.5">
                <input
                  ref={inputRef}
                  type="text"
                  aria-label="Mã Team, mã QR hoặc link phiên"
                  value={pairCode}
                  onChange={(e) => setPairCode(e.target.value)}
                  maxLength={120}
                  placeholder="Mã K7M9P2 hoặc dán link /s/..."
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border-strong)] text-[12px] font-semibold text-[var(--ink)] placeholder:text-[var(--ink-muted)] placeholder:font-normal tabular-nums"
                />
                <button
                  type="submit"
                  disabled={!pairValid}
                  className="h-8 px-2.5 rounded-lg bg-[var(--live)] text-white text-[11.5px] font-bold transition-opacity hover:opacity-90 cursor-pointer shrink-0 disabled:opacity-40"
                >
                  Ghép
                </button>
                <button
                  type="button"
                  onClick={() => setActiveAction('none')}
                  aria-label="Đóng ghép mã"
                  className="h-8 w-8 rounded-lg hover:bg-[var(--surface-hover)] text-[var(--ink-muted)] hover:text-[var(--ink)] flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.9} />
                </button>
              </div>
              {pairValid && (
                <div className="text-[11px] font-semibold text-[var(--live-ink)] px-1 tabular-nums truncate">
                  {parsedPair.kind === 'url'
                    ? `Đã tách mã từ link: ${parsedPair.displayLabel}`
                    : `Sẵn sàng ghép mã: ${parsedPair.displayLabel}`}
                </div>
              )}
            </form>
          )}
        </div>

        {/* Session List */}
        <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-1">
          {sessions.length === 0 ? (
            <div className="px-3 py-8 text-center space-y-1.5">
              <div className="text-[12.5px] font-semibold text-[var(--ink-secondary)]">
                Chưa có phiên chụp nào
              </div>
              <p className="text-[11.5px] text-[var(--ink-muted)] leading-relaxed m-0">
                Nhấn <strong className="text-[var(--ink)]">Tạo phiên</strong> hoặc{' '}
                <strong className="text-[var(--ink)]">Ghép mã Team</strong> từ điện
                thoại.
              </p>
            </div>
          ) : (
            sessions.map((item) => {
              const selected = item.id === activeSession?.id;
              const isCollaborator = isDesktopCollaboratorSession(
                item.owner_id || '',
                currentUserId || '',
                Boolean(item.joined_via_code)
              );
              return (
                <div
                  key={item.id}
                  className={`group rounded-xl border transition-colors duration-150 flex items-center justify-between gap-2 px-3 py-2.5 ${
                    selected
                      ? 'bg-[var(--cta-bg)] border-[var(--cta-bg)] text-[var(--cta-ink)]'
                      : 'bg-[var(--surface)]/75 border-transparent hover:bg-[var(--surface)] hover:border-[var(--border)] text-[var(--ink)]'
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
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--live-dot)] shrink-0" />
                      )}
                      <span className="text-[12.5px] font-semibold truncate">
                        {item.event_name}
                      </span>
                    </div>
                    <div
                      className={`mt-0.5 flex items-center gap-1.5 text-[11px] tabular-nums truncate ${
                        selected ? 'opacity-80' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      <span>#{item.qr_code_hash}</span>
                      {isCollaborator && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-0.5 font-semibold">
                            <Users className="w-3 h-3" strokeWidth={1.9} />
                            Team
                          </span>
                        </>
                      )}
                      {item.pairing_code && !isCollaborator && (
                        <>
                          <span>•</span>
                          <span>{item.pairing_code}</span>
                        </>
                      )}
                      {item.auto_end_at && (
                        <Clock
                          className="w-3 h-3 shrink-0 text-[var(--live-dot)]"
                          strokeWidth={1.9}
                        />
                      )}
                    </div>
                  </button>
                  {confirmEndId === item.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmEndId(null);
                        if (isCollaborator && onLeaveSession) {
                          void onLeaveSession(item);
                        } else {
                          void onEndSession(item);
                        }
                      }}
                      aria-label={
                        isCollaborator
                          ? `Xác nhận rời ${item.event_name}`
                          : `Xác nhận xoá ${item.event_name}`
                      }
                      className="px-2 h-7 rounded-lg bg-[var(--error)] text-white text-[10.5px] font-bold cursor-pointer shrink-0 transition-opacity hover:opacity-90"
                    >
                      {isCollaborator ? 'Rời?' : 'Xoá?'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmEndId(item.id)}
                      aria-label={
                        isCollaborator
                          ? `Rời phiên ${item.event_name}`
                          : `Kết thúc ${item.event_name}`
                      }
                      title={
                        isCollaborator ? 'Rời phiên Team' : 'Kết thúc phiên'
                      }
                      className={`p-1.5 rounded-lg opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer shrink-0 ${
                        selected
                          ? 'hover:bg-white/15 text-current'
                          : 'hover:bg-[var(--error-soft)] text-[var(--ink-muted)] hover:text-[var(--error)]'
                      }`}
                    >
                      {isCollaborator ? (
                        <LogOut className="w-3.5 h-3.5" strokeWidth={1.9} />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.9} />
                      )}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom: Active QR & Team Code Dock */}
      {activeSession && (
        <div className="p-3 border-t border-[var(--border)] bg-[var(--rail-elevated)] space-y-2.5">
          <div className="flex items-center justify-between text-[11.5px]">
            <span className="inline-flex items-center gap-1.5 font-bold text-[var(--live-ink)]">
              <span className="w-2 h-2 rounded-full bg-[var(--live-dot)]" />
              {teamMemberCount > 1
                ? `Team (${teamMemberCount} máy)`
                : 'QR Đang Mở'}
            </span>
            <span className="font-bold text-[var(--ink)] tabular-nums">
              #{activeSession.qr_code_hash}
            </span>
          </div>

          <div className="flex justify-center">
            <div className="p-2.5 rounded-xl bg-white border border-[var(--border)]">
              <QRCodeSVG
                value={guestUrl}
                size={132}
                fgColor="#141413"
                bgColor="#FFFFFF"
              />
            </div>
          </div>

          {/* 1-Click Copy Team Invite Code */}
          {activeTeamCode && (
            <button
              type="button"
              onClick={() => void handleCopyTeamCode()}
              aria-label={`Sao chép mã mời Team ${activeTeamCode}`}
              className="w-full h-8 px-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] flex items-center justify-between text-[11.5px] transition-colors duration-150 cursor-pointer"
            >
              <span className="text-[var(--ink-secondary)] font-medium">
                Mã mời Team
              </span>
              <span className="inline-flex items-center gap-1.5 font-extrabold text-[var(--ink)] tracking-wider tabular-nums">
                {activeTeamCode}
                {copiedTeamCode ? (
                  <Check
                    className="w-3.5 h-3.5 text-[var(--live-dot)]"
                    strokeWidth={2.1}
                  />
                ) : (
                  <Copy
                    className="w-3.5 h-3.5 text-[var(--ink-muted)]"
                    strokeWidth={1.9}
                  />
                )}
              </span>
            </button>
          )}

          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              className="flex-1 h-8 rounded-lg bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--ink)] text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
            >
              {copiedUrl ? (
                <>
                  <Check
                    className="w-3.5 h-3.5 text-[var(--live-dot)]"
                    strokeWidth={2.1}
                  />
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
              className="h-8 w-8 rounded-lg bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--ink)] flex items-center justify-center transition-colors duration-150 cursor-pointer shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.9} />
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
