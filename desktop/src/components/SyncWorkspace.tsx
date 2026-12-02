import React, { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Cpu,
  FolderOpen,
  ImagePlus,
  Maximize2,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { getCachedPhotoUrl, resolvePhotoObjectUrl } from '../lib/mediaDecoder';
import { summarizePhotoCounts } from '../lib/studioCore';
import type {
  FtpStatus,
  PhotoRecord,
  SessionRecord,
  SyncActivityItem,
  SyncFoldersStatus,
} from '../types/shotdrop';

interface SyncWorkspaceProps {
  activeSession: SessionRecord | null;
  teamMemberCount?: number;
  isCollaborator?: boolean;
  rustNativeActive?: boolean;
  isPro?: boolean;
  photos: PhotoRecord[];
  folders: SyncFoldersStatus;
  ftpStatus: FtpStatus;
  autoSaveInbox: boolean;
  resizeOnUpload: boolean;
  activities: SyncActivityItem[];
  isUploading: boolean;
  creatingSession?: boolean;
  onCreateQuickSession?: () => Promise<void>;
  onClearActivities?: () => void;
  onUpdateAutoEnd?: (
    sessionId: string,
    autoEndAt: string | null
  ) => Promise<boolean>;
  onOpenUpgrade?: () => void;
  onPickRootFolder: () => Promise<void>;
  onToggleWatcher: () => Promise<void>;
  onScanOutboxNow: () => Promise<void>;
  onOpenFolder: (path: string) => void;
  onToggleFtp: () => Promise<void>;
  onToggleFtpAutoPush: () => Promise<void>;
  onToggleAutoSaveInbox: () => void;
  onToggleResize: () => void;
  onUploadFiles: (files: FileList | File[]) => Promise<void>;
  onDeletePhoto: (photo: PhotoRecord) => Promise<void>;
  onApprovePhoto: (photo: PhotoRecord) => Promise<void>;
}

const TIME_SHORT_FORMATTER = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
});

const DecodedThumb = memo<{
  imageUrl: string;
  alt: string;
  contain?: boolean;
}>(function DecodedThumb({ imageUrl, alt, contain = false }) {
  const [src, setSrc] = useState<string | null>(() => getCachedPhotoUrl(imageUrl));

  useEffect(() => {
    const cached = getCachedPhotoUrl(imageUrl);
    if (cached) {
      setSrc(cached);
      return;
    }
    let alive = true;
    setSrc(null);
    void resolvePhotoObjectUrl(imageUrl)
      .then((resolved) => {
        if (alive) setSrc(resolved);
      })
      .catch(() => {
        if (alive) setSrc(imageUrl);
      });
    return () => {
      alive = false;
    };
  }, [imageUrl]);

  if (!src) {
    return (
      <div
        aria-hidden="true"
        className="w-full h-full bg-[var(--surface-subtle)] animate-pulse motion-reduce:animate-none"
      />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className={
        contain
          ? 'max-w-full max-h-full object-contain rounded-lg select-none'
          : 'w-full h-full object-cover transition-opacity duration-200 group-hover:opacity-90'
      }
    />
  );
});

function formatTimeShort(ts: number): string {
  return TIME_SHORT_FORMATTER.format(ts);
}

function formatDateTimeLocal(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const SyncWorkspace: React.FC<SyncWorkspaceProps> = ({
  activeSession,
  teamMemberCount = 1,
  isCollaborator = false,
  rustNativeActive = false,
  isPro = false,
  photos,
  folders,
  ftpStatus,
  autoSaveInbox,
  resizeOnUpload,
  activities,
  isUploading,
  creatingSession = false,
  onCreateQuickSession,
  onClearActivities,
  onUpdateAutoEnd,
  onPickRootFolder,
  onToggleWatcher,
  onScanOutboxNow,
  onOpenFolder,
  onToggleFtp,
  onToggleFtpAutoPush,
  onToggleAutoSaveInbox,
  onToggleResize,
  onUploadFiles,
  onDeletePhoto,
  onApprovePhoto,
}) => {
  const [filterTab, setFilterTab] = useState<
    'all' | 'mobile' | 'desktop' | 'pending'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [customDateTime, setCustomDateTime] = useState('');
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [showActivityDrawer, setShowActivityDrawer] = useState(true);
  const [copiedFtp, setCopiedFtp] = useState(false);
  const scheduleInputId = useId();
  const searchInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const schedulePopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setScheduleOpen(false);
    setScheduleError(null);
    setLightboxId(null);
    if (activeSession?.auto_end_at) {
      const d = new Date(activeSession.auto_end_at);
      if (Number.isFinite(d.getTime())) {
        setCustomDateTime(formatDateTimeLocal(d));
        return;
      }
    }
    setCustomDateTime(
      formatDateTimeLocal(new Date(Date.now() + 2 * 60 * 60 * 1000))
    );
  }, [activeSession?.id, activeSession?.auto_end_at]);

  useEffect(() => {
    if (!scheduleOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setScheduleOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (
        schedulePopoverRef.current &&
        !schedulePopoverRef.current.contains(e.target as Node)
      ) {
        setScheduleOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [scheduleOpen]);

  const counts = useMemo(
    () =>
      summarizePhotoCounts(
        photos.map((p) => p.source || 'mobile'),
        photos.map((p) => p.status || 'approved')
      ),
    [photos]
  );

  const filteredPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return photos.filter((p) => {
      if (filterTab === 'mobile' && p.source === 'desktop') return false;
      if (filterTab === 'desktop' && p.source !== 'desktop') return false;
      if (filterTab === 'pending' && p.status !== 'pending') return false;
      if (q) {
        const name = (
          p.storage_path?.split('/').pop() ||
          p.client_photo_id ||
          p.id
        ).toLowerCase();
        return name.includes(q);
      }
      return true;
    });
  }, [filterTab, photos, searchQuery]);

  const lightboxIndex = useMemo(
    () =>
      lightboxId ? filteredPhotos.findIndex((p) => p.id === lightboxId) : -1,
    [filteredPhotos, lightboxId]
  );
  const lightboxPhoto =
    lightboxIndex >= 0 ? filteredPhotos[lightboxIndex] : null;

  useEffect(() => {
    if (!lightboxPhoto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxId(null);
      } else if (e.key === 'ArrowRight' && filteredPhotos.length > 1) {
        const next =
          filteredPhotos[(lightboxIndex + 1) % filteredPhotos.length];
        if (next) setLightboxId(next.id);
      } else if (e.key === 'ArrowLeft' && filteredPhotos.length > 1) {
        const prev =
          filteredPhotos[
            (lightboxIndex - 1 + filteredPhotos.length) % filteredPhotos.length
          ];
        if (prev) setLightboxId(prev.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filteredPhotos, lightboxIndex, lightboxPhoto]);

  const applySchedule = async (iso: string | null) => {
    if (!activeSession || !onUpdateAutoEnd || savingSchedule) return;
    setSavingSchedule(true);
    try {
      const ok = await onUpdateAutoEnd(activeSession.id, iso);
      if (ok) setScheduleOpen(false);
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleCopyFtp = async () => {
    if (!ftpStatus.primaryIp) return;
    try {
      await navigator.clipboard.writeText(
        `${ftpStatus.primaryIp}:${ftpStatus.port}`
      );
      setCopiedFtp(true);
      window.setTimeout(() => setCopiedFtp(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (!activeSession || e.dataTransfer.files.length === 0) return;
    await onUploadFiles(e.dataTransfer.files);
  };

  return (
    <main
      onDragOver={(e) => {
        e.preventDefault();
        if (activeSession && !isDraggingOver) setIsDraggingOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsDraggingOver(false);
        }
      }}
      onDrop={(e) => void handleDrop(e)}
      className="flex-1 min-w-0 h-full flex flex-col bg-[var(--canvas)] relative"
    >
      {/* Hidden multi-file picker */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void onUploadFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Top Studio Toolbar */}
      <header className="h-14 px-5 bg-[var(--surface)] border-b border-[var(--border)] flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0 flex items-center gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-[15.5px] font-bold tracking-tight text-[var(--ink)] truncate leading-tight m-0">
                {activeSession
                  ? activeSession.event_name
                  : 'Chưa chọn phiên chụp'}
              </h1>
              {activeSession && (isCollaborator || teamMemberCount > 1) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--live-soft)] border border-[var(--live-border)] text-[var(--live-ink)] text-[10.5px] font-bold shrink-0 tabular-nums">
                  <Users className="w-3 h-3" strokeWidth={1.9} />
                  {isCollaborator
                    ? 'Team Đồng đội'
                    : `Team • ${teamMemberCount} máy`}
                </span>
              )}
              {rustNativeActive && (
                <span
                  title="Đang chạy lõi Rust biên dịch gốc (SDX-v1 & Studio Core)"
                  className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--ink-secondary)] text-[10.5px] font-semibold shrink-0"
                >
                  <Cpu className="w-3 h-3" strokeWidth={1.9} />
                  Rust Core
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11.5px] text-[var(--ink-muted)] tabular-nums mt-0.5">
              {activeSession ? (
                <>
                  <span className="inline-flex items-center gap-1 text-[var(--live-ink)] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--live-dot)]" />
                    #{activeSession.qr_code_hash}
                  </span>
                  <span>•</span>
                  <span>{photos.length} ảnh</span>
                </>
              ) : (
                <span>Tạo phiên hoặc ghép mã Team từ cột trái để bắt đầu</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isPro && !isCollaborator && activeSession && onUpdateAutoEnd && (
            <div ref={schedulePopoverRef} className="relative">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={scheduleOpen}
                onClick={() => {
                  setScheduleError(null);
                  setScheduleOpen((prev) => !prev);
                }}
                className={`h-8 px-3 rounded-lg border text-[12px] font-semibold transition-colors duration-150 inline-flex items-center gap-1.5 cursor-pointer tabular-nums ${
                  activeSession.auto_end_at
                    ? 'bg-[var(--live-soft)] border-[var(--live-border)] text-[var(--live-ink)]'
                    : 'bg-[var(--surface)] border-[var(--border-strong)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" strokeWidth={1.9} />
                {activeSession.auto_end_at
                  ? `Kết thúc ${TIME_SHORT_FORMATTER.format(
                      new Date(activeSession.auto_end_at)
                    )}`
                  : 'Hẹn giờ kết thúc'}
              </button>

              {scheduleOpen && isPro && (
                <div className="studio-popover absolute right-0 mt-2 w-72 rounded-xl p-3.5 z-30 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] font-bold text-[var(--ink)]">
                      Tự kết thúc phiên (Pro)
                    </span>
                    <button
                      type="button"
                      onClick={() => setScheduleOpen(false)}
                      className="text-[11.5px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      Đóng
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: 'Thủ công', min: null },
                      { label: '+30p', min: 30 },
                      { label: '+1g', min: 60 },
                      { label: '+2g', min: 120 },
                      { label: '+4g', min: 240 },
                      { label: '+12g', min: 720 },
                      { label: '+24g', min: 1440 },
                      { label: '+3 ngày', min: 4320 },
                    ].map((p) => {
                      const isManualActive =
                        p.min === null && !activeSession.auto_end_at;
                      return (
                        <button
                          key={p.label}
                          type="button"
                          disabled={savingSchedule}
                          onClick={() =>
                            void applySchedule(
                              p.min == null
                                ? null
                                : new Date(
                                    Date.now() + p.min * 60000
                                  ).toISOString()
                            )
                          }
                          className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                            isManualActive
                              ? 'bg-[var(--cta-bg)] text-[var(--cta-ink)]'
                              : 'bg-[var(--surface-subtle)] hover:bg-[var(--cta-bg)] hover:text-[var(--cta-ink)] text-[var(--ink)]'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-[var(--border)]">
                    <label
                      htmlFor={scheduleInputId}
                      className="block text-[11.5px] font-semibold text-[var(--ink-secondary)]"
                    >
                      Hoặc chọn ngày &amp; giờ cụ thể
                    </label>
                    <input
                      id={scheduleInputId}
                      type="datetime-local"
                      min={formatDateTimeLocal(new Date(Date.now() + 60_000))}
                      value={customDateTime}
                      onChange={(e) => {
                        setCustomDateTime(e.target.value);
                        setScheduleError(null);
                      }}
                      className="w-full h-9 px-2.5 rounded-lg bg-[var(--canvas)] border border-[var(--border-strong)] text-[12px] text-[var(--ink)] tabular-nums"
                    />
                    {scheduleError && (
                      <div
                        role="alert"
                        className="text-[11px] font-semibold text-[var(--error)]"
                      >
                        {scheduleError}
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={savingSchedule || !customDateTime}
                      onClick={() => {
                        const d = new Date(customDateTime);
                        if (
                          !Number.isFinite(d.getTime()) ||
                          d.getTime() <= Date.now()
                        ) {
                          setScheduleError(
                            'Vui lòng chọn thời điểm trong tương lai.'
                          );
                          return;
                        }
                        setScheduleError(null);
                        void applySchedule(d.toISOString());
                      }}
                      className="w-full h-8 rounded-lg bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-ink)] text-[12px] font-semibold cursor-pointer disabled:opacity-45 transition-colors"
                    >
                      {savingSchedule ? 'Đang lưu...' : 'Lưu giờ kết thúc'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            aria-pressed={resizeOnUpload}
            onClick={onToggleResize}
            title={
              resizeOnUpload
                ? 'Đang nén cạnh dài tối đa 2560px để đẩy nhanh'
                : 'Đang đẩy ảnh gốc nguyên kích thước'
            }
            className={`h-8 px-3 rounded-lg border text-[12px] font-semibold transition-colors duration-150 inline-flex items-center gap-1.5 cursor-pointer tabular-nums ${
              resizeOnUpload
                ? 'bg-[var(--surface-subtle)] border-[var(--border-strong)] text-[var(--ink)]'
                : 'bg-[var(--surface)] border-[var(--border-strong)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.9} />
            {resizeOnUpload ? 'Tối ưu 2560px' : 'Ảnh gốc 100%'}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={!activeSession || isUploading}
            className="h-8 px-3.5 rounded-lg bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-ink)] text-[12.5px] font-semibold disabled:opacity-40 transition-colors duration-150 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" strokeWidth={1.9} />
            {isUploading
              ? 'Đang đẩy ảnh...'
              : isCollaborator
                ? 'Đẩy vào QR chung'
                : 'Đẩy ảnh lên QR'}
          </button>
        </div>
      </header>

      {/* Structural Divided Instrument Strip (Zero Nested Cards) */}
      <section className="border-b border-[var(--border)] bg-[var(--rail-elevated)] grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)] shrink-0">
        {/* 2-Way Folder Sync Instrument */}
        <div className="px-5 py-3.5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  folders.watching
                    ? 'bg-[var(--live-soft)] text-[var(--live-ink)]'
                    : 'bg-[var(--surface)] text-[var(--ink)] border border-[var(--border)]'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" strokeWidth={1.9} />
              </div>
              <h2 className="text-[13px] font-bold text-[var(--ink)] m-0">
                Thư mục đồng bộ 2 chiều
              </h2>
              {folders.watching && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--live-soft)] text-[var(--live-ink)] text-[10.5px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--live-dot)]" />
                  Đang canh Outbox
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => void onPickRootFolder()}
              className="h-7 px-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-[11.5px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors cursor-pointer shrink-0"
            >
              Đổi thư mục
            </button>
          </div>

          <div
            title={folders.rootDir || undefined}
            className="text-[11.5px] text-[var(--ink-secondary)] truncate font-mono bg-[var(--surface)] px-2.5 py-1.5 rounded-lg border border-[var(--border)]"
          >
            {folders.rootDir || 'Chưa chọn thư mục chứa Inbox/ và Outbox/'}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-pressed={folders.watching}
              onClick={() => void onToggleWatcher()}
              disabled={!folders.outboxDir || !activeSession}
              className={`h-8 px-3 rounded-lg text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer disabled:opacity-40 ${
                folders.watching
                  ? 'bg-[var(--live-soft)] text-[var(--live-ink)] border border-[var(--live-border)]'
                  : 'bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-ink)]'
              }`}
            >
              {folders.watching ? (
                <>
                  <Pause className="w-3.5 h-3.5" strokeWidth={1.9} />
                  Tạm dừng Outbox
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" strokeWidth={1.9} />
                  Bật Auto-Outbox
                </>
              )}
            </button>

            <button
              type="button"
              aria-pressed={autoSaveInbox}
              onClick={onToggleAutoSaveInbox}
              className={`h-8 px-2.5 rounded-lg text-[11.5px] font-semibold border inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                autoSaveInbox
                  ? 'bg-[var(--surface)] text-[var(--live-ink)] border-[var(--live-border)]'
                  : 'bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--border)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              <ArrowDownToLine className="w-3.5 h-3.5" strokeWidth={1.9} />
              Inbox: {autoSaveInbox ? 'Bật' : 'Tắt'}
            </button>

            <div className="ml-auto flex items-center gap-1">
              {folders.inboxDir && (
                <button
                  type="button"
                  onClick={() => onOpenFolder(folders.inboxDir!)}
                  className="h-8 px-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] hover:bg-[var(--surface-subtle)] text-[var(--ink)] text-[11.5px] font-semibold transition-colors cursor-pointer"
                >
                  Inbox
                </button>
              )}
              {folders.outboxDir && (
                <button
                  type="button"
                  onClick={() => onOpenFolder(folders.outboxDir!)}
                  className="h-8 px-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] hover:bg-[var(--surface-subtle)] text-[var(--ink)] text-[11.5px] font-semibold transition-colors cursor-pointer"
                >
                  Outbox
                </button>
              )}
              {folders.outboxDir && activeSession && (
                <button
                  type="button"
                  onClick={() => void onScanOutboxNow()}
                  aria-label="Quét thư mục Outbox ngay"
                  title="Quét Outbox ngay"
                  className="h-8 w-8 rounded-lg bg-[var(--surface)] border border-[var(--border)] hover:bg-[var(--surface-subtle)] text-[var(--ink)] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.9} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Built-in Camera Wi-Fi FTP Instrument */}
        <div className="px-5 py-3.5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  ftpStatus.running
                    ? 'bg-[var(--live-soft)] text-[var(--live-ink)]'
                    : 'bg-[var(--surface)] text-[var(--ink)] border border-[var(--border)]'
                }`}
              >
                <Wifi className="w-3.5 h-3.5" strokeWidth={1.9} />
              </div>
              <h2 className="text-[13px] font-bold text-[var(--ink)] truncate m-0">
                Máy chủ Wi-Fi Camera FTP
              </h2>
              {ftpStatus.running && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--live-soft)] text-[var(--live-ink)] text-[10.5px] font-bold shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--live-dot)]" />
                  Đang mở
                </span>
              )}
            </div>

            <button
              type="button"
              aria-pressed={ftpStatus.running}
              onClick={() => void onToggleFtp()}
              className={`h-8 px-3 rounded-lg text-[12px] font-semibold transition-colors duration-150 cursor-pointer shrink-0 ${
                ftpStatus.running
                  ? 'bg-[var(--error-soft)] text-[var(--error)] border border-[var(--error-border)]'
                  : 'bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-ink)]'
              }`}
            >
              {ftpStatus.running ? 'Tắt FTP' : 'Bật FTP'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 bg-[var(--surface)] px-2.5 py-1.5 rounded-lg border border-[var(--border)]">
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-[11.5px] text-[var(--ink-secondary)] font-mono tabular-nums min-w-0">
              <span>
                IP:{' '}
                <strong className="text-[var(--ink)]">
                  {ftpStatus.primaryIp || 'Chưa có mạng'}
                </strong>
              </span>
              <span>
                Port: <strong className="text-[var(--ink)]">{ftpStatus.port}</strong>
              </span>
              <span>
                User:{' '}
                <strong className="text-[var(--ink)]">
                  {ftpStatus.username}/{ftpStatus.password}
                </strong>
              </span>
            </div>
            {ftpStatus.primaryIp && (
              <button
                type="button"
                onClick={() => void handleCopyFtp()}
                aria-label="Sao chép địa chỉ FTP"
                title="Sao chép IP:Port"
                className="p-1 rounded hover:bg-[var(--surface-hover)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
              >
                {copiedFtp ? (
                  <Check
                    className="w-3.5 h-3.5 text-[var(--live-dot)]"
                    strokeWidth={2.1}
                  />
                ) : (
                  <Copy className="w-3.5 h-3.5" strokeWidth={1.9} />
                )}
              </button>
            )}
          </div>

          {ftpStatus.error && (
            <div
              role="alert"
              className="rounded-lg bg-[var(--error-soft)] border border-[var(--error-border)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--error)] flex items-center gap-1.5"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.9} />
              <span className="truncate">{ftpStatus.error}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 text-[11.5px]">
            <button
              type="button"
              aria-pressed={ftpStatus.autoPushToQr}
              onClick={() => void onToggleFtpAutoPush()}
              className={`h-8 px-2.5 rounded-lg border font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                ftpStatus.autoPushToQr
                  ? 'bg-[var(--surface)] border-[var(--border-strong)] text-[var(--ink)]'
                  : 'bg-[var(--surface)] border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              <ArrowUpFromLine className="w-3.5 h-3.5" strokeWidth={1.9} />
              {ftpStatus.autoPushToQr ? 'Tự đẩy lên QR' : 'Chỉ lưu vào Inbox'}
            </button>
            <span className="text-[var(--ink-muted)] tabular-nums font-medium">
              Đã nhận:{' '}
              <strong className="text-[var(--ink)]">{ftpStatus.receivedCount}</strong>{' '}
              ảnh
            </span>
          </div>
        </div>
      </section>

      {/* Main Content Area: Contact Sheet Gallery + Collapsible Activity Drawer */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Contact Sheet Grid */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <div className="px-5 py-2.5 bg-[var(--canvas)] flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border)]">
            <div className="flex items-center gap-1">
              {(
                [
                  ['all', `Tất cả (${counts.total})`],
                  ['mobile', `Mobile (${counts.mobile})`],
                  ['desktop', `Desktop (${counts.desktop})`],
                  [
                    'pending',
                    `Chờ duyệt${counts.pending > 0 ? ` (${counts.pending})` : ''}`,
                  ],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filterTab === key}
                  onClick={() => setFilterTab(key)}
                  className={`h-7 px-3 rounded-full text-[12px] font-semibold transition-colors duration-150 cursor-pointer tabular-nums ${
                    filterTab === key
                      ? 'bg-[var(--cta-bg)] text-[var(--cta-ink)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {photos.length > 0 && (
                <div className="relative flex items-center">
                  <label htmlFor={searchInputId} className="sr-only">
                    Tìm theo tên ảnh
                  </label>
                  <Search
                    className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2.5 pointer-events-none"
                    strokeWidth={1.9}
                  />
                  <input
                    id={searchInputId}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm tên ảnh..."
                    className="h-7 w-40 pl-7 pr-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[11.5px] text-[var(--ink)] placeholder:text-[var(--ink-muted)]"
                  />
                </div>
              )}

              <button
                type="button"
                aria-expanded={showActivityDrawer}
                onClick={() => setShowActivityDrawer((prev) => !prev)}
                aria-label={
                  showActivityDrawer ? 'Ẩn nhật ký sync' : 'Hiện nhật ký sync'
                }
                className={`h-7 px-2.5 rounded-lg border text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  showActivityDrawer
                    ? 'bg-[var(--surface)] border-[var(--border-strong)] text-[var(--ink)]'
                    : 'bg-[var(--surface-subtle)] border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {showActivityDrawer ? (
                  <PanelRightClose className="w-3.5 h-3.5" strokeWidth={1.9} />
                ) : (
                  <PanelRightOpen className="w-3.5 h-3.5" strokeWidth={1.9} />
                )}
                <span>Nhật ký</span>
                {activities.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--ink)] text-[10px] font-bold tabular-nums leading-none">
                    {activities.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {!activeSession ? (
              <div className="h-full min-h-[280px] rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)]/75 flex flex-col items-center justify-center p-8 text-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[var(--surface-subtle)] text-[var(--ink)] flex items-center justify-center">
                  <ImagePlus className="w-6 h-6" strokeWidth={1.8} />
                </div>
                <div className="max-w-xs space-y-1">
                  <h2 className="text-[15px] font-bold text-[var(--ink)] m-0">
                    Bắt đầu phiên chụp mới
                  </h2>
                  <p className="text-[12.5px] text-[var(--ink-muted)] leading-relaxed m-0">
                    Tạo phiên QR mới hoặc ghép mã Team để đồng bộ ảnh từ máy ảnh,
                    thư mục Outbox và điện thoại.
                  </p>
                </div>
                {onCreateQuickSession && (
                  <button
                    type="button"
                    disabled={creatingSession}
                    onClick={() => void onCreateQuickSession()}
                    className="h-9 px-4 rounded-xl bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-ink)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" strokeWidth={2} />
                    {creatingSession ? 'Đang tạo phiên...' : 'Tạo phiên chụp ngay'}
                  </button>
                )}
              </div>
            ) : filteredPhotos.length === 0 ? (
              <div className="h-full min-h-[280px] rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)]/75 flex flex-col items-center justify-center p-8 text-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[var(--surface-subtle)] text-[var(--ink)] flex items-center justify-center">
                  <Upload className="w-6 h-6" strokeWidth={1.8} />
                </div>
                <div className="max-w-sm space-y-1">
                  <h2 className="text-[15px] font-bold text-[var(--ink)] m-0">
                    {searchQuery.trim()
                      ? 'Không tìm thấy ảnh khớp từ khoá'
                      : filterTab === 'all'
                        ? 'Kéo thả ảnh vào đây hoặc xuất vào Outbox/'
                        : 'Không có ảnh trong bộ lọc này'}
                  </h2>
                  <p className="text-[12.5px] text-[var(--ink-muted)] leading-relaxed m-0">
                    Ảnh từ Mobile tự lưu vào{' '}
                    <strong className="text-[var(--ink)]">Inbox/</strong>; ảnh
                    xuất vào{' '}
                    <strong className="text-[var(--ink)]">Outbox/</strong> tự đẩy
                    lên QR.
                  </p>
                </div>
                {filterTab === 'all' && !searchQuery.trim() && (
                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-9 px-4 rounded-xl bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-ink)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-4 h-4" strokeWidth={1.9} />
                    Chọn ảnh từ máy
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
                {filteredPhotos.map((photo) => {
                  const filename =
                    photo.storage_path?.split('/').pop() ||
                    photo.client_photo_id ||
                    photo.id.slice(0, 8);
                  return (
                    <div
                      key={photo.id}
                      className="cv-photo-card group relative aspect-[4/5] rounded-xl overflow-hidden bg-[var(--surface-subtle)] border border-[var(--border)]"
                    >
                      <button
                        type="button"
                        onClick={() => setLightboxId(photo.id)}
                        aria-label={`Xem lớn ảnh ${filename}`}
                        className="w-full h-full block cursor-pointer p-0 border-0 bg-transparent"
                      >
                        <DecodedThumb
                          imageUrl={photo.image_url}
                          alt={filename}
                        />
                      </button>

                      <div className="absolute top-2 left-2 flex gap-1 pointer-events-none">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-black/72 text-white">
                          {photo.source === 'desktop'
                            ? 'Desktop'
                            : photo.source === 'camera_ftp'
                              ? 'FTP'
                              : 'Mobile'}
                        </span>
                        {photo.status === 'pending' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--warning-soft)] text-[var(--warning)] border border-[var(--warning-border)]">
                            Chờ duyệt
                          </span>
                        )}
                      </div>

                      <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/80 via-black/35 to-transparent opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 flex items-center justify-between gap-1.5">
                        <span className="text-[10.5px] font-medium text-white/90 truncate pl-1 font-mono">
                          {filename}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {photo.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => void onApprovePhoto(photo)}
                              aria-label={`Duyệt ảnh ${filename}`}
                              className="h-7 px-2.5 rounded-lg bg-[var(--live)] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-opacity hover:opacity-90"
                            >
                              <CheckCircle2
                                className="w-3.5 h-3.5"
                                strokeWidth={1.9}
                              />
                              Duyệt
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void onDeletePhoto(photo)}
                            aria-label={`Xoá ảnh ${filename}`}
                            title="Xoá ảnh"
                            className="h-7 w-7 rounded-lg bg-white/95 hover:bg-red-50 text-red-600 flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.9} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Collapsible Right Activity Drawer */}
        {showActivityDrawer && (
          <aside className="w-[264px] shrink-0 border-l border-[var(--border)] bg-[var(--surface)] flex flex-col">
            <div className="px-3.5 py-2.5 border-b border-[var(--border)] flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Activity
                  className="w-3.5 h-3.5 text-[var(--ink-secondary)]"
                  strokeWidth={1.9}
                />
                <h2 className="text-[12px] font-bold text-[var(--ink)] m-0">
                  Nhật ký đồng bộ
                </h2>
              </div>
              {activities.length > 0 && onClearActivities && (
                <button
                  type="button"
                  onClick={onClearActivities}
                  className="text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  Xoá
                </button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {activities.length === 0 ? (
                <div className="py-12 px-3 text-center space-y-1">
                  <div className="text-[12px] font-semibold text-[var(--ink-secondary)]">
                    Chưa có hoạt động
                  </div>
                  <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed m-0">
                    Lịch sử đẩy ảnh, tải Inbox và nhận FTP sẽ hiện tại đây.
                  </p>
                </div>
              ) : (
                activities.map((act) => (
                  <div
                    key={act.id}
                    className="cv-activity-item p-2.5 rounded-xl bg-[var(--canvas)] border border-[var(--border)] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10.5px] font-bold inline-flex items-center gap-1 ${
                          act.direction === 'outbound'
                            ? 'text-[var(--syncing)]'
                            : act.direction === 'ftp'
                              ? 'text-[var(--live-ink)]'
                              : 'text-[var(--ink)]'
                        }`}
                      >
                        {act.direction === 'outbound'
                          ? 'Đẩy QR'
                          : act.direction === 'ftp'
                            ? 'Camera FTP'
                            : 'Inbox'}
                      </span>
                      <div className="flex items-center gap-1.5 text-[10.5px] tabular-nums">
                        <span className="text-[var(--ink-muted)]">
                          {formatTimeShort(act.timestamp)}
                        </span>
                        <span
                          className={`font-semibold ${
                            act.status === 'error'
                              ? 'text-[var(--error)]'
                              : act.status === 'syncing'
                                ? 'text-[var(--warning)]'
                                : 'text-[var(--live-dot)]'
                          }`}
                        >
                          {act.status === 'error'
                            ? 'Lỗi'
                            : act.status === 'syncing'
                              ? 'Đang xử lý'
                              : 'Xong'}
                        </span>
                      </div>
                    </div>
                    <div className="text-[12px] font-semibold text-[var(--ink)] truncate font-mono">
                      {act.filename}
                    </div>
                    <div className="text-[11px] text-[var(--ink-secondary)] leading-snug">
                      {act.detail}
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Contact Sheet Lightbox Inspector */}
      {lightboxPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem chi tiết ảnh trong phiên"
          className="fixed inset-0 z-50 flex flex-col justify-between p-5"
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label="Đóng xem ảnh"
            onClick={() => setLightboxId(null)}
            className="studio-lightbox-backdrop fixed inset-0 w-full h-full border-0 p-0 cursor-default"
          />
          <div className="relative z-10 flex items-center justify-between gap-3 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="px-2.5 py-1 rounded-full bg-white/15 text-[11.5px] font-bold tabular-nums">
                {lightboxIndex + 1} / {filteredPhotos.length}
              </span>
              <span className="text-[13px] font-semibold truncate font-mono">
                {lightboxPhoto.storage_path?.split('/').pop() ||
                  lightboxPhoto.client_photo_id ||
                  lightboxPhoto.id}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {lightboxPhoto.status === 'pending' && (
                <button
                  type="button"
                  onClick={() => void onApprovePhoto(lightboxPhoto)}
                  className="h-8 px-3 rounded-lg bg-[var(--live)] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.9} />
                  Duyệt ảnh
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const target = lightboxPhoto;
                  setLightboxId(null);
                  void onDeletePhoto(target);
                }}
                className="h-8 px-3 rounded-lg bg-red-600/90 hover:bg-red-600 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.9} />
                Xoá
              </button>
              <button
                type="button"
                onClick={() => setLightboxId(null)}
                aria-label="Đóng xem ảnh"
                className="h-8 w-8 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>
          </div>

          <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center gap-4 my-3">
            {filteredPhotos.length > 1 && (
              <button
                type="button"
                aria-label="Ảnh trước"
                onClick={() => {
                  const prev =
                    filteredPhotos[
                      (lightboxIndex - 1 + filteredPhotos.length) %
                        filteredPhotos.length
                    ];
                  if (prev) setLightboxId(prev.id);
                }}
                className="h-10 w-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-5 h-5" strokeWidth={2} />
              </button>
            )}

            <div className="flex-1 h-full flex items-center justify-center overflow-hidden">
              <DecodedThumb
                imageUrl={lightboxPhoto.image_url}
                alt={lightboxPhoto.client_photo_id || lightboxPhoto.id}
                contain
              />
            </div>

            {filteredPhotos.length > 1 && (
              <button
                type="button"
                aria-label="Ảnh tiếp theo"
                onClick={() => {
                  const next =
                    filteredPhotos[(lightboxIndex + 1) % filteredPhotos.length];
                  if (next) setLightboxId(next.id);
                }}
                className="h-10 w-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <ChevronRight className="w-5 h-5" strokeWidth={2} />
              </button>
            )}
          </div>

          <div className="relative z-10 text-center text-[11.5px] text-white/70">
            Dùng phím mũi tên ← → để chuyển ảnh • Nhấn Esc để đóng
          </div>
        </div>
      )}

      {/* Fullscreen Drag Overlay */}
      {isDraggingOver && (
        <div className="absolute inset-4 rounded-2xl border-2 border-dashed border-[var(--live-dot)] bg-[var(--live-soft)] flex flex-col items-center justify-center gap-2 pointer-events-none z-40">
          <Upload
            className="w-10 h-10 text-[var(--live-ink)]"
            strokeWidth={1.8}
          />
          <div className="text-[16px] font-bold text-[var(--live-ink)]">
            Thả ảnh để đẩy thẳng lên phiên #{activeSession?.qr_code_hash}
          </div>
        </div>
      )}
    </main>
  );
};
