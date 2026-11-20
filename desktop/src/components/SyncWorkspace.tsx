import React, { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FolderOpen,
  ImagePlus,
  Maximize2,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react';
import { getCachedPhotoUrl, resolvePhotoObjectUrl } from '../lib/mediaDecoder';
import type {
  FtpStatus,
  PhotoRecord,
  SessionRecord,
  SyncActivityItem,
  SyncFoldersStatus,
} from '../types/shotdrop';

interface SyncWorkspaceProps {
  activeSession: SessionRecord | null;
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

const DecodedThumb = memo<{ imageUrl: string; alt: string }>(function DecodedThumb({
  imageUrl,
  alt,
}) {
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
        className="w-full h-full bg-[#E8E8E3] animate-pulse"
      />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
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
  onOpenUpgrade,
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
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [customDateTime, setCustomDateTime] = useState('');
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [showActivityDrawer, setShowActivityDrawer] = useState(true);
  const [copiedFtp, setCopiedFtp] = useState(false);
  const scheduleInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const schedulePopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setScheduleOpen(false);
    setScheduleError(null);
    if (activeSession?.auto_end_at) {
      const d = new Date(activeSession.auto_end_at);
      if (Number.isFinite(d.getTime())) {
        setCustomDateTime(formatDateTimeLocal(d));
        return;
      }
    }
    setCustomDateTime(formatDateTimeLocal(new Date(Date.now() + 2 * 60 * 60 * 1000)));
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

  const { pendingCount, mobileCount, desktopCount } = useMemo(() => {
    let pending = 0;
    let mobile = 0;
    let desktop = 0;
    for (const p of photos) {
      if (p.status === 'pending') pending += 1;
      if (p.source === 'desktop') desktop += 1;
      else mobile += 1;
    }
    return { pendingCount: pending, mobileCount: mobile, desktopCount: desktop };
  }, [photos]);

  const filteredPhotos = useMemo(() => {
    if (filterTab === 'all') return photos;
    return photos.filter((p) => {
      if (filterTab === 'mobile') return p.source !== 'desktop';
      if (filterTab === 'desktop') return p.source === 'desktop';
      return p.status === 'pending';
    });
  }, [filterTab, photos]);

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
      className="flex-1 min-w-0 h-full flex flex-col bg-[#F7F7F5] relative"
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
      <header className="h-14 px-5 bg-white border-b border-[#E4E4E0] flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0 flex items-center gap-3">
          <div className="min-w-0">
            <h1 className="text-[15.5px] font-bold tracking-tight text-[#111110] truncate leading-tight">
              {activeSession ? activeSession.event_name : 'Chưa chọn phiên chụp'}
            </h1>
            <div className="flex items-center gap-2 text-[11.5px] text-[#686761] tabular-nums mt-0.5">
              {activeSession ? (
                <>
                  <span className="inline-flex items-center gap-1 text-[#166534] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
                    #{activeSession.qr_code_hash}
                  </span>
                  <span>•</span>
                  <span>{photos.length} ảnh</span>
                </>
              ) : (
                <span>Tạo phiên hoặc ghép mã từ cột trái để bắt đầu</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeSession && onUpdateAutoEnd && (
            <div ref={schedulePopoverRef} className="relative">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={scheduleOpen}
                onClick={() => {
                  if (!isPro) {
                    onOpenUpgrade?.();
                    return;
                  }
                  setScheduleError(null);
                  setScheduleOpen((prev) => !prev);
                }}
                className={`h-8 px-3 rounded-lg border text-[12px] font-semibold transition-colors duration-150 inline-flex items-center gap-1.5 cursor-pointer ${
                  isPro && activeSession.auto_end_at
                    ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#166534]'
                    : 'bg-white border-[#CFCEC8] text-[#4A4945] hover:bg-[#FAFAF8] hover:text-[#111110]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" strokeWidth={2} />
                {isPro
                  ? activeSession.auto_end_at
                    ? `Kết thúc ${TIME_SHORT_FORMATTER.format(
                        new Date(activeSession.auto_end_at)
                      )}`
                    : 'Hẹn giờ kết thúc'
                  : 'Hẹn giờ • PRO'}
              </button>

              {scheduleOpen && isPro && (
                <div className="studio-popover absolute right-0 mt-2 w-72 rounded-xl p-3.5 z-30 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] font-bold text-[#111110]">
                      Tự kết thúc phiên (Pro)
                    </span>
                    <button
                      type="button"
                      onClick={() => setScheduleOpen(false)}
                      className="text-[11.5px] font-semibold text-[#686761] hover:text-[#111110] cursor-pointer"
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
                                : new Date(Date.now() + p.min * 60000).toISOString()
                            )
                          }
                          className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                            isManualActive
                              ? 'bg-[#111110] text-white'
                              : 'bg-[#EFEFEC] hover:bg-[#111110] hover:text-white text-[#111110]'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-[#EFEFEC]">
                    <label
                      htmlFor={scheduleInputId}
                      className="block text-[11px] font-semibold text-[#4A4945]"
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
                      className="w-full h-9 px-2.5 rounded-lg bg-[#FAFAF8] border border-[#CFCEC8] text-[12px] text-[#111110]"
                    />
                    {scheduleError && (
                      <div role="alert" className="text-[11px] font-semibold text-[#DC2626]">
                        {scheduleError}
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={savingSchedule || !customDateTime}
                      onClick={() => {
                        const d = new Date(customDateTime);
                        if (!Number.isFinite(d.getTime()) || d.getTime() <= Date.now()) {
                          setScheduleError('Vui lòng chọn thời điểm trong tương lai.');
                          return;
                        }
                        setScheduleError(null);
                        void applySchedule(d.toISOString());
                      }}
                      className="w-full h-8 rounded-lg bg-[#111110] hover:bg-[#262624] text-white text-[12px] font-semibold cursor-pointer disabled:opacity-45 transition-colors"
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
            className={`h-8 px-3 rounded-lg border text-[12px] font-semibold transition-colors duration-150 inline-flex items-center gap-1.5 cursor-pointer ${
              resizeOnUpload
                ? 'bg-[#EFEFEC] border-[#CFCEC8] text-[#111110]'
                : 'bg-white border-[#CFCEC8] text-[#4A4945] hover:bg-[#FAFAF8]'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.9} />
            {resizeOnUpload ? 'Tối ưu 2560px' : 'Ảnh gốc 100%'}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={!activeSession || isUploading}
            className="h-8 px-3.5 rounded-lg bg-[#111110] hover:bg-[#262624] text-white text-[12.5px] font-semibold disabled:opacity-40 transition-colors duration-150 inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <Upload className="w-3.5 h-3.5" strokeWidth={2} />
            {isUploading ? 'Đang đẩy ảnh...' : 'Đẩy ảnh lên QR'}
          </button>
        </div>
      </header>

      {/* Two-Way Folder & Camera FTP Instrument Strip */}
      <section className="px-5 py-3 border-b border-[#E4E4E0] bg-[#FAFAF8] grid grid-cols-1 lg:grid-cols-2 gap-3 shrink-0">
        {/* 2-Way Folder Sync Panel */}
        <div className="studio-card rounded-xl p-3.5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  folders.watching
                    ? 'bg-[#DCFCE7] text-[#166534]'
                    : 'bg-[#EFEFEC] text-[#111110]'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[13px] font-bold text-[#111110]">
                    Thư mục Sync 2 chiều
                  </span>
                  {folders.watching && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] text-[10px] font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
                      Đang chạy
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void onPickRootFolder()}
              className="h-7 px-2.5 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] hover:bg-[#EFEFEC] text-[11.5px] font-semibold text-[#4A4945] hover:text-[#111110] transition-colors cursor-pointer shrink-0"
            >
              Đổi thư mục
            </button>
          </div>

          <div
            title={folders.rootDir || undefined}
            className="text-[11.5px] text-[#4A4945] truncate font-mono bg-[#F7F7F5] px-2.5 py-1.5 rounded-lg border border-[#E4E4E0]"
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
                  ? 'bg-[#DCFCE7] text-[#166534] border border-[#86EFAC] hover:bg-[#BBF7D0]'
                  : 'bg-[#111110] hover:bg-[#262624] text-white'
              }`}
            >
              {folders.watching ? (
                <>
                  <Pause className="w-3.5 h-3.5" strokeWidth={2} />
                  Tạm dừng Outbox
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" strokeWidth={2} />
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
                  ? 'bg-white text-[#166534] border-[#86EFAC] hover:bg-[#F0FDF4]'
                  : 'bg-white text-[#686761] border-[#E4E4E0] hover:bg-[#FAFAF8]'
              }`}
            >
              <ArrowDownToLine className="w-3.5 h-3.5" strokeWidth={2} />
              Inbox: {autoSaveInbox ? 'Bật' : 'Tắt'}
            </button>

            <div className="ml-auto flex items-center gap-1">
              {folders.inboxDir && (
                <button
                  type="button"
                  onClick={() => onOpenFolder(folders.inboxDir!)}
                  className="h-8 px-2.5 rounded-lg bg-[#EFEFEC] hover:bg-[#E4E4DF] text-[#111110] text-[11.5px] font-semibold transition-colors cursor-pointer"
                >
                  Inbox
                </button>
              )}
              {folders.outboxDir && (
                <button
                  type="button"
                  onClick={() => onOpenFolder(folders.outboxDir!)}
                  className="h-8 px-2.5 rounded-lg bg-[#EFEFEC] hover:bg-[#E4E4DF] text-[#111110] text-[11.5px] font-semibold transition-colors cursor-pointer"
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
                  className="h-8 w-8 rounded-lg bg-[#EFEFEC] hover:bg-[#E4E4DF] text-[#111110] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" strokeWidth={2} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Built-in Camera Wi-Fi FTP Panel */}
        <div className="studio-card rounded-xl p-3.5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  ftpStatus.running
                    ? 'bg-[#DCFCE7] text-[#166534]'
                    : 'bg-[#EFEFEC] text-[#111110]'
                }`}
              >
                <Wifi className="w-3.5 h-3.5" strokeWidth={2} />
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[13px] font-bold text-[#111110] truncate">
                  Wi-Fi Camera FTP
                </span>
                {ftpStatus.running && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] text-[10px] font-bold shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
                    Đang mở
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              aria-pressed={ftpStatus.running}
              onClick={() => void onToggleFtp()}
              className={`h-8 px-3 rounded-lg text-[12px] font-semibold transition-colors duration-150 cursor-pointer shrink-0 ${
                ftpStatus.running
                  ? 'bg-[#FEE2E2] hover:bg-[#FECACA] text-[#DC2626] border border-[#FECACA]'
                  : 'bg-[#111110] hover:bg-[#262624] text-white'
              }`}
            >
              {ftpStatus.running ? 'Tắt FTP' : 'Bật FTP'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 bg-[#F7F7F5] px-2.5 py-1.5 rounded-lg border border-[#E4E4E0]">
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-[11.5px] text-[#4A4945] tabular-nums min-w-0">
              <span>
                IP:{' '}
                <strong className="text-[#111110]">
                  {ftpStatus.primaryIp || 'Chưa có mạng'}
                </strong>
              </span>
              <span>
                Port: <strong className="text-[#111110]">{ftpStatus.port}</strong>
              </span>
              <span>
                Login:{' '}
                <strong className="text-[#111110]">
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
                className="p-1 rounded hover:bg-[#E4E4DF] text-[#686761] hover:text-[#111110] cursor-pointer shrink-0"
              >
                {copiedFtp ? (
                  <Check className="w-3.5 h-3.5 text-[#16A34A]" strokeWidth={2.2} />
                ) : (
                  <Copy className="w-3.5 h-3.5" strokeWidth={1.9} />
                )}
              </button>
            )}
          </div>

          {ftpStatus.error && (
            <div
              role="alert"
              className="rounded-lg bg-[#FEE2E2] border border-[#FECACA] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#DC2626] flex items-center gap-1.5"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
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
                  ? 'bg-[#EFEFEC] border-[#CFCEC8] text-[#111110]'
                  : 'bg-white border-[#E4E4E0] text-[#4A4945] hover:bg-[#FAFAF8]'
              }`}
            >
              <ArrowUpFromLine className="w-3.5 h-3.5" strokeWidth={2} />
              {ftpStatus.autoPushToQr ? 'Tự đẩy lên QR' : 'Chỉ lưu vào Inbox'}
            </button>
            <span className="text-[#686761] tabular-nums font-medium">
              Đã nhận: <strong className="text-[#111110]">{ftpStatus.receivedCount}</strong> ảnh
            </span>
          </div>
        </div>
      </section>

      {/* Main Content Area: Gallery + Collapsible Activity Drawer */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Photo Grid */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <div className="px-5 py-2.5 bg-[#F7F7F5] flex items-center justify-between gap-3 border-b border-[#E4E4E0]">
            <div className="flex items-center gap-1">
              {(
                [
                  ['all', `Tất cả (${photos.length})`],
                  ['mobile', `Mobile (${mobileCount})`],
                  ['desktop', `Desktop (${desktopCount})`],
                  ['pending', `Chờ duyệt${pendingCount > 0 ? ` (${pendingCount})` : ''}`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filterTab === key}
                  onClick={() => setFilterTab(key)}
                  className={`h-7 px-3 rounded-full text-[12px] font-semibold transition-colors duration-150 cursor-pointer tabular-nums ${
                    filterTab === key
                      ? 'bg-[#111110] text-white'
                      : 'text-[#4A4945] hover:bg-[#E4E4DF]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-expanded={showActivityDrawer}
              onClick={() => setShowActivityDrawer((prev) => !prev)}
              aria-label={showActivityDrawer ? 'Ẩn nhật ký sync' : 'Hiện nhật ký sync'}
              className={`h-7 px-2.5 rounded-lg border text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                showActivityDrawer
                  ? 'bg-white border-[#CFCEC8] text-[#111110]'
                  : 'bg-[#EFEFEC] border-transparent text-[#4A4945] hover:text-[#111110]'
              }`}
            >
              {showActivityDrawer ? (
                <PanelRightClose className="w-3.5 h-3.5" strokeWidth={1.9} />
              ) : (
                <PanelRightOpen className="w-3.5 h-3.5" strokeWidth={1.9} />
              )}
              <span>Nhật ký</span>
              {activities.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#EFEFEC] text-[#111110] text-[10px] font-bold tabular-nums">
                  {activities.length}
                </span>
              )}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {!activeSession ? (
              <div className="h-full min-h-[280px] rounded-2xl border border-dashed border-[#CFCEC8] bg-white/80 flex flex-col items-center justify-center p-8 text-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[#EFEFEC] text-[#111110] flex items-center justify-center">
                  <ImagePlus className="w-6 h-6" strokeWidth={1.7} />
                </div>
                <div className="max-w-xs space-y-1">
                  <div className="text-[15px] font-bold text-[#111110]">
                    Bắt đầu phiên chụp mới
                  </div>
                  <p className="text-[12.5px] text-[#686761] leading-relaxed">
                    Tạo nhanh một phiên QR để đồng bộ ảnh từ máy ảnh, thư mục Outbox hoặc điện thoại.
                  </p>
                </div>
                {onCreateQuickSession && (
                  <button
                    type="button"
                    disabled={creatingSession}
                    onClick={() => void onCreateQuickSession()}
                    className="h-9 px-4 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" strokeWidth={2.2} />
                    {creatingSession ? 'Đang tạo phiên...' : 'Tạo phiên chụp ngay'}
                  </button>
                )}
              </div>
            ) : filteredPhotos.length === 0 ? (
              <div className="h-full min-h-[280px] rounded-2xl border border-dashed border-[#CFCEC8] bg-white/80 flex flex-col items-center justify-center p-8 text-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[#EFEFEC] text-[#111110] flex items-center justify-center">
                  <Upload className="w-6 h-6" strokeWidth={1.7} />
                </div>
                <div className="max-w-sm space-y-1">
                  <div className="text-[15px] font-bold text-[#111110]">
                    {filterTab === 'all'
                      ? 'Kéo thả ảnh vào đây hoặc xuất vào Outbox/'
                      : 'Không có ảnh trong mục này'}
                  </div>
                  <p className="text-[12.5px] text-[#686761] leading-relaxed">
                    Ảnh từ Mobile tự lưu vào <strong className="text-[#111110]">Inbox/</strong>; ảnh xuất vào{' '}
                    <strong className="text-[#111110]">Outbox/</strong> tự đẩy lên QR.
                  </p>
                </div>
                {filterTab === 'all' && (
                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-9 px-4 rounded-xl bg-[#111110] hover:bg-[#262624] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-4 h-4" strokeWidth={2} />
                    Chọn ảnh từ máy
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
                {filteredPhotos.map((photo) => (
                  <div
                    key={photo.id}
                    className="cv-photo-card group relative aspect-[4/5] rounded-xl overflow-hidden bg-[#EFEFEC] border border-[#E4E4E0] shadow-2xs"
                  >
                    <DecodedThumb
                      imageUrl={photo.image_url}
                      alt={photo.client_photo_id || photo.id}
                    />

                    <div className="absolute top-2 left-2 flex gap-1">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#111110]/75 text-white backdrop-blur-xs">
                        {photo.source === 'desktop'
                          ? 'Desktop'
                          : photo.source === 'camera_ftp'
                            ? 'FTP'
                            : 'Mobile'}
                      </span>
                      {photo.status === 'pending' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF3C7] text-[#92400E]">
                          Chờ duyệt
                        </span>
                      )}
                    </div>

                    <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/75 via-black/30 to-transparent opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 flex items-center justify-end gap-1.5">
                      {photo.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => void onApprovePhoto(photo)}
                          aria-label="Duyệt hiển thị ảnh trên QR"
                          className="h-7 px-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} />
                          Duyệt
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onDeletePhoto(photo)}
                        aria-label="Xoá ảnh khỏi phiên"
                        title="Xoá ảnh"
                        className="h-7 w-7 rounded-lg bg-white/95 hover:bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Collapsible Right Activity Drawer */}
        {showActivityDrawer && (
          <aside className="w-[260px] shrink-0 border-l border-[#E4E4E0] bg-white flex flex-col">
            <div className="px-3.5 py-2.5 border-b border-[#E4E4E0] flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#4A4945]" strokeWidth={2} />
                <span className="text-[12px] font-bold text-[#111110]">
                  Nhật ký Sync
                </span>
              </div>
              {activities.length > 0 && onClearActivities && (
                <button
                  type="button"
                  onClick={onClearActivities}
                  className="text-[11px] font-semibold text-[#686761] hover:text-[#111110] cursor-pointer"
                >
                  Xoá
                </button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {activities.length === 0 ? (
                <div className="py-12 px-3 text-center space-y-1">
                  <div className="text-[12px] font-semibold text-[#4A4945]">
                    Chưa có hoạt động
                  </div>
                  <p className="text-[11px] text-[#686761] leading-relaxed">
                    Lịch sử đẩy ảnh, tải Inbox và nhận FTP sẽ hiện tại đây.
                  </p>
                </div>
              ) : (
                activities.map((act) => (
                  <div
                    key={act.id}
                    className="cv-activity-item p-2.5 rounded-xl bg-[#FAFAF8] border border-[#E4E4E0] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10.5px] font-bold uppercase inline-flex items-center gap-1 ${
                          act.direction === 'outbound'
                            ? 'text-[#EA580C]'
                            : act.direction === 'ftp'
                              ? 'text-[#166534]'
                              : 'text-[#111110]'
                        }`}
                      >
                        {act.direction === 'outbound'
                          ? 'Đẩy QR'
                          : act.direction === 'ftp'
                            ? 'Camera FTP'
                            : 'Inbox'}
                      </span>
                      <div className="flex items-center gap-1.5 text-[10.5px] tabular-nums">
                        <span className="text-[#686761]">
                          {formatTimeShort(act.timestamp)}
                        </span>
                        <span
                          className={`font-semibold ${
                            act.status === 'error'
                              ? 'text-[#DC2626]'
                              : act.status === 'syncing'
                                ? 'text-[#D97706]'
                                : 'text-[#16A34A]'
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
                    <div className="text-[12px] font-semibold text-[#111110] truncate">
                      {act.filename}
                    </div>
                    <div className="text-[11px] text-[#4A4945] leading-snug">
                      {act.detail}
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Fullscreen Drag Overlay */}
      {isDraggingOver && (
        <div className="absolute inset-4 rounded-2xl border-2 border-dashed border-[#16A34A] bg-[#DCFCE7]/90 backdrop-blur-xs flex flex-col items-center justify-center gap-2 pointer-events-none z-40">
          <Upload className="w-10 h-10 text-[#166534]" strokeWidth={1.8} />
          <div className="text-[16px] font-bold text-[#166534]">
            Thả ảnh để đẩy thẳng lên phiên #{activeSession?.qr_code_hash}
          </div>
        </div>
      )}
    </main>
  );
};
