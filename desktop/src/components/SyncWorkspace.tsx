import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  Clock,
  FolderOpen,
  ImagePlus,
  Pause,
  Play,
  RefreshCw,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react';
import { resolvePhotoObjectUrl } from '../lib/mediaDecoder';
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

const DecodedThumb: React.FC<{ photo: PhotoRecord }> = ({ photo }) => {
  const [src, setSrc] = useState<string>(photo.image_url);

  useEffect(() => {
    let alive = true;
    void resolvePhotoObjectUrl(photo.image_url).then((resolved) => {
      if (alive) setSrc(resolved);
    });
    return () => {
      alive = false;
    };
  }, [photo.image_url]);

  return (
    <img
      src={src}
      alt={photo.client_photo_id || photo.id}
      loading="lazy"
      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
    />
  );
};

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
  const [savingSchedule, setSavingSchedule] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setScheduleOpen(false);
    if (activeSession?.auto_end_at) {
      const d = new Date(activeSession.auto_end_at);
      if (Number.isFinite(d.getTime())) {
        const pad = (n: number) => String(n).padStart(2, '0');
        setCustomDateTime(
          `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
            d.getHours()
          )}:${pad(d.getMinutes())}`
        );
        return;
      }
    }
    const def = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    setCustomDateTime(
      `${def.getFullYear()}-${pad(def.getMonth() + 1)}-${pad(def.getDate())}T${pad(
        def.getHours()
      )}:${pad(def.getMinutes())}`
    );
  }, [activeSession?.id, activeSession?.auto_end_at]);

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

  const filteredPhotos = photos.filter((p) => {
    if (filterTab === 'mobile') return p.source !== 'desktop';
    if (filterTab === 'desktop') return p.source === 'desktop';
    if (filterTab === 'pending') return p.status === 'pending';
    return true;
  });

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
        if (activeSession) setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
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

      {/* Top Toolbar */}
      <header className="px-5 py-3 bg-white border-b border-[#E4E4E0] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[16px] font-bold tracking-tight text-[#111110] truncate">
            {activeSession ? activeSession.event_name : 'Chưa chọn phiên chụp'}
          </h1>
          <p className="text-[12px] text-[#4A4945] truncate">
            {activeSession
              ? `#${activeSession.qr_code_hash} • ${photos.length} ảnh`
              : 'Chọn hoặc tạo phiên ở cột trái'}
          </p>
        </div>

        <div className="flex items-center gap-2 relative">
          {activeSession && onUpdateAutoEnd && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  if (!isPro) {
                    onOpenUpgrade?.();
                    return;
                  }
                  setScheduleOpen((prev) => !prev);
                }}
                className={`h-8 px-3 rounded-lg border text-[12px] font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                  isPro && activeSession.auto_end_at
                    ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#166534]'
                    : 'bg-white border-[#E4E4E0] text-[#4A4945] hover:bg-[#FAFAF8]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" strokeWidth={2} />
                {isPro
                  ? activeSession.auto_end_at
                    ? `Tự kết thúc: ${new Date(
                        activeSession.auto_end_at
                      ).toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`
                    : 'Hẹn giờ kết thúc'
                  : 'Hẹn giờ • PRO'}
              </button>

              {scheduleOpen && isPro && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl bg-white border border-[#E4E4E0] shadow-xl p-3.5 z-30 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] font-extrabold text-[#111110]">
                      Hẹn giờ tự kết thúc (Pro)
                    </span>
                    <button
                      type="button"
                      onClick={() => setScheduleOpen(false)}
                      className="text-[11px] font-semibold text-[#7A7872] hover:text-[#111110] cursor-pointer"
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
                    ].map((p) => (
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
                        className="px-2.5 py-1 rounded-full text-[11.5px] font-bold bg-[#EFEFEC] hover:bg-[#111110] hover:text-white text-[#111110] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1.5 pt-1 border-t border-[#EFEFEC]">
                    <label className="block text-[11px] font-bold text-[#4A4945]">
                      Hoặc chọn ngày & giờ cụ thể
                    </label>
                    <input
                      type="datetime-local"
                      value={customDateTime}
                      onChange={(e) => setCustomDateTime(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg bg-[#FAFAF8] border border-[#CFCEC8] text-[12px] text-[#111110]"
                    />
                    <button
                      type="button"
                      disabled={savingSchedule || !customDateTime}
                      onClick={() => {
                        const d = new Date(customDateTime);
                        if (!Number.isFinite(d.getTime()) || d.getTime() <= Date.now()) {
                          return;
                        }
                        void applySchedule(d.toISOString());
                      }}
                      className="w-full h-8 rounded-lg bg-[#111110] hover:bg-[#262624] text-white text-[12px] font-bold cursor-pointer disabled:opacity-45"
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
            onClick={onToggleResize}
            className={`h-8 px-3 rounded-lg border text-[12px] font-semibold transition-colors cursor-pointer ${
              resizeOnUpload
                ? 'bg-[#EFEFEC] border-[#CFCEC8] text-[#111110]'
                : 'bg-white border-[#E4E4E0] text-[#686761]'
            }`}
          >
            {resizeOnUpload ? 'Tối ưu 2560px: Bật' : 'Ảnh gốc 100%'}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={!activeSession || isUploading}
            className="h-8 px-3.5 rounded-lg bg-[#111110] hover:bg-[#262624] text-white text-[12.5px] font-semibold disabled:opacity-40 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" strokeWidth={2} />
            {isUploading ? 'Đang đẩy lên QR...' : 'Đẩy ảnh lên QR'}
          </button>
        </div>
      </header>

      {/* Two-Way Folder & Camera FTP Control Strip */}
      <section className="px-5 py-3 border-b border-[#E4E4E0] bg-[#FAFAF8] grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* 2-Way Folder Sync Control */}
        <div className="rounded-xl bg-white border border-[#E4E4E0] p-3.5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-[#111110]" strokeWidth={1.9} />
              <span className="text-[13px] font-bold text-[#111110]">
                Thư mục Inbox / Outbox
              </span>
            </div>
            <button
              type="button"
              onClick={() => void onPickRootFolder()}
              className="text-[11.5px] font-semibold text-[#4A4945] hover:text-[#111110] underline underline-offset-2 cursor-pointer"
            >
              Đổi thư mục
            </button>
          </div>

          <div className="text-[11.5px] text-[#4A4945] truncate font-mono bg-[#F7F7F5] px-2.5 py-1.5 rounded-lg border border-[#E4E4E0]">
            {folders.rootDir || 'Chưa chọn thư mục'}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void onToggleWatcher()}
              disabled={!folders.outboxDir || !activeSession}
              className={`h-7 px-2.5 rounded-lg text-[11.5px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 ${
                folders.watching
                  ? 'bg-[#DCFCE7] text-[#166534] border border-[#86EFAC]'
                  : 'bg-[#111110] text-white'
              }`}
            >
              {folders.watching ? (
                <>
                  <Pause className="w-3 h-3" strokeWidth={2} />
                  Đang đẩy Outbox
                </>
              ) : (
                <>
                  <Play className="w-3 h-3" strokeWidth={2} />
                  Auto-Outbox
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleAutoSaveInbox}
              className={`h-7 px-2.5 rounded-lg text-[11.5px] font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                autoSaveInbox
                  ? 'bg-[#DCFCE7] text-[#166534] border-[#86EFAC]'
                  : 'bg-white text-[#4A4945] border-[#CFCEC8]'
              }`}
            >
              <ArrowDownToLine className="w-3 h-3" strokeWidth={2} />
              {autoSaveInbox ? 'Lưu Inbox: Bật' : 'Lưu Inbox: Tắt'}
            </button>

            {folders.inboxDir && (
              <button
                type="button"
                onClick={() => onOpenFolder(folders.inboxDir!)}
                className="h-7 px-2.5 rounded-lg bg-[#EFEFEC] hover:bg-[#E4E4DF] text-[#111110] text-[11.5px] font-semibold cursor-pointer"
              >
                Mở Inbox
              </button>
            )}
            {folders.outboxDir && (
              <button
                type="button"
                onClick={() => onOpenFolder(folders.outboxDir!)}
                className="h-7 px-2.5 rounded-lg bg-[#EFEFEC] hover:bg-[#E4E4DF] text-[#111110] text-[11.5px] font-semibold cursor-pointer"
              >
                Mở Outbox
              </button>
            )}
            {folders.outboxDir && activeSession && (
              <button
                type="button"
                onClick={() => void onScanOutboxNow()}
                aria-label="Quét thư mục Outbox ngay"
                className="h-7 px-2 rounded-lg bg-[#EFEFEC] hover:bg-[#E4E4DF] text-[#111110] flex items-center cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" strokeWidth={2} />
              </button>
            )}
          </div>
        </div>

        {/* Built-in Camera Wi-Fi FTP Server Control */}
        <div className="rounded-xl bg-white border border-[#E4E4E0] p-3.5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wifi
                className={`w-4 h-4 ${
                  ftpStatus.running ? 'text-[#16A34A]' : 'text-[#111110]'
                }`}
                strokeWidth={1.9}
              />
              <span className="text-[13px] font-bold text-[#111110]">
                Wi-Fi Camera FTP
              </span>
            </div>
            <button
              type="button"
              onClick={() => void onToggleFtp()}
              className={`h-7 px-2.5 rounded-lg text-[11.5px] font-semibold transition-colors cursor-pointer ${
                ftpStatus.running
                  ? 'bg-[#FEE2E2] text-[#DC2626] border border-[#FECACA]'
                  : 'bg-[#111110] text-white'
              }`}
            >
              {ftpStatus.running ? 'Tắt FTP' : 'Bật FTP'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#4A4945] tabular-nums bg-[#F7F7F5] px-2.5 py-1.5 rounded-lg border border-[#E4E4E0]">
            <span>
              IP:{' '}
              <strong className="text-[#111110]">
                {ftpStatus.primaryIp || 'Chưa có Wi-Fi/LAN'}
              </strong>
            </span>
            <span>
              Port: <strong className="text-[#111110]">{ftpStatus.port}</strong>
            </span>
            <span>
              User/Pass:{' '}
              <strong className="text-[#111110]">
                {ftpStatus.username} / {ftpStatus.password}
              </strong>
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11.5px]">
            <button
              type="button"
              onClick={() => void onToggleFtpAutoPush()}
              className={`h-7 px-2.5 rounded-lg border font-semibold flex items-center gap-1.5 cursor-pointer ${
                ftpStatus.autoPushToQr
                  ? 'bg-[#EFEFEC] border-[#CFCEC8] text-[#111110]'
                  : 'bg-white border-[#E4E4E0] text-[#686761]'
              }`}
            >
              <ArrowUpFromLine className="w-3 h-3" strokeWidth={2} />
              {ftpStatus.autoPushToQr ? 'FTP → Lên QR' : 'FTP → Inbox'}
            </button>
            <span className="text-[#686761] tabular-nums font-medium">
              FTP: {ftpStatus.receivedCount} ảnh
            </span>
          </div>
        </div>
      </section>

      {/* Main Content Area: Gallery + Activity Stream */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Photo Grid */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <div className="px-5 py-2.5 flex items-center justify-between gap-3 border-b border-[#E4E4E0]">
            <div className="flex items-center gap-1">
              {(
                [
                  ['all', `Tất cả (${photos.length})`],
                  ['mobile', 'Mobile'],
                  ['desktop', 'Desktop'],
                  ['pending', 'Chờ duyệt'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilterTab(key)}
                  className={`h-7 px-3 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                    filterTab === key
                      ? 'bg-[#111110] text-white'
                      : 'text-[#4A4945] hover:bg-[#EFEFEC]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {!activeSession ? (
              <div className="h-full min-h-[280px] rounded-2xl border border-dashed border-[#CFCEC8] bg-white/70 flex flex-col items-center justify-center p-8 text-center gap-3">
                <ImagePlus className="w-8 h-8 text-[#4A4945]" strokeWidth={1.6} />
                <div className="max-w-sm space-y-1">
                  <div className="text-[15px] font-bold text-[#111110]">
                    Chưa chọn phiên chụp
                  </div>
                  <p className="text-[13px] text-[#4A4945] leading-relaxed">
                    Tạo phiên hoặc nhập mã ghép 6 ký tự ở cột trái.
                  </p>
                </div>
              </div>
            ) : filteredPhotos.length === 0 ? (
              <div className="h-full min-h-[280px] rounded-2xl border border-dashed border-[#CFCEC8] bg-white/70 flex flex-col items-center justify-center p-8 text-center gap-3">
                <Upload className="w-8 h-8 text-[#4A4945]" strokeWidth={1.6} />
                <div className="max-w-sm space-y-1">
                  <div className="text-[15px] font-bold text-[#111110]">
                    Kéo thả ảnh hoặc xuất vào Outbox/
                  </div>
                  <p className="text-[13px] text-[#4A4945] leading-relaxed">
                    Ảnh từ Mobile tự vào <span className="font-semibold">Inbox/</span>; ảnh từ <span className="font-semibold">Outbox/</span> tự lên QR.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
                {filteredPhotos.map((photo) => (
                  <div
                    key={photo.id}
                    className="group relative aspect-[4/5] rounded-xl overflow-hidden bg-[#EFEFEC] border border-[#E4E4E0]"
                  >
                    <DecodedThumb photo={photo} />

                    <div className="absolute top-2 left-2 flex gap-1">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#111110]/75 text-white backdrop-blur-sm">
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

                    <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/70 via-black/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-end gap-1.5">
                      {photo.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => void onApprovePhoto(photo)}
                          aria-label="Duyệt hiển thị ảnh trên QR"
                          className="h-7 px-2 rounded-lg bg-[#16A34A] text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} />
                          Duyệt
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onDeletePhoto(photo)}
                        aria-label="Xoá ảnh khỏi phiên"
                        className="h-7 w-7 rounded-lg bg-white/90 hover:bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center cursor-pointer"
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

        {/* Right Activity Drawer (Sync Log) */}
        <aside className="w-[264px] shrink-0 border-l border-[#E4E4E0] bg-white flex flex-col">
          <div className="px-4 py-2.5 border-b border-[#E4E4E0] flex items-center justify-between">
            <span className="text-[12px] font-bold text-[#111110]">
              Nhật ký Sync
            </span>
            <span className="text-[11px] text-[#686761] tabular-nums">
              {activities.length}
            </span>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {activities.length === 0 ? (
              <div className="py-10 px-2 text-center text-[12px] text-[#686761]">
                Chưa có hoạt động sync.
              </div>
            ) : (
              activities.map((act) => (
                <div
                  key={act.id}
                  className="p-2.5 rounded-lg bg-[#F7F7F5] border border-[#E4E4E0] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10.5px] font-bold uppercase ${
                        act.direction === 'outbound'
                          ? 'text-[#EA580C]'
                          : act.direction === 'ftp'
                            ? 'text-[#166534]'
                            : 'text-[#111110]'
                      }`}
                    >
                      {act.direction === 'outbound'
                        ? 'Đẩy lên QR'
                        : act.direction === 'ftp'
                          ? 'Camera FTP'
                          : 'Nhận Inbox'}
                    </span>
                    <span
                      className={`text-[10.5px] font-semibold ${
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
      </div>

      {/* Fullscreen Drag Overlay */}
      {isDraggingOver && (
        <div className="absolute inset-4 rounded-2xl border-2 border-dashed border-[#16A34A] bg-[#DCFCE7]/90 backdrop-blur-sm flex flex-col items-center justify-center gap-2 pointer-events-none z-40">
          <Upload className="w-10 h-10 text-[#166534]" strokeWidth={1.8} />
          <div className="text-[16px] font-bold text-[#166534]">
            Thả ảnh để đẩy thẳng lên phiên #{activeSession?.qr_code_hash}
          </div>
        </div>
      )}
    </main>
  );
};
