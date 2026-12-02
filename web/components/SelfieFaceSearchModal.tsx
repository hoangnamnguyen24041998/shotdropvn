'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CameraIcon,
  CheckIcon,
  CloseIcon,
  FaceScanIcon,
  LockIcon,
} from './WebIcons';
import {
  extractSelfieDescriptor,
  filterFaceScoresBySensitivity,
  scanGalleryForFaceMatches,
  type FaceMatchSensitivity,
  type PhotoFaceScore,
  type ScannedPhotoInput,
} from '@/lib/faceSearch';

interface SelfieFaceSearchModalProps {
  visible: boolean;
  photos: ScannedPhotoInput[];
  initialSensitivity: FaceMatchSensitivity;
  onApplyResults: (matchedIds: string[], sensitivity: FaceMatchSensitivity) => void;
  onClose: () => void;
}

const SENSITIVITY_OPTIONS: Array<{
  id: FaceMatchSensitivity;
  label: string;
  hint: string;
}> = [
  { id: 'strict', label: 'Chặt', hint: 'Chính xác cao' },
  { id: 'balanced', label: 'Cân bằng', hint: 'Khuyên dùng' },
  { id: 'broad', label: 'Mở rộng', hint: 'Nhiều góc nghiêng' },
];

export function SelfieFaceSearchModal({
  visible,
  photos,
  initialSensitivity,
  onApplyResults,
  onClose,
}: SelfieFaceSearchModalProps) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const libraryInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [selfiePreviewUrl, setSelfiePreviewUrl] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'extracting' | 'scanning' | 'done'>('idle');
  const [progress, setProgress] = useState({ scanned: 0, total: 0, matched: 0 });
  const [scores, setScores] = useState<PhotoFaceScore[]>([]);
  const [sensitivity, setSensitivity] = useState<FaceMatchSensitivity>(initialSensitivity);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const stopRunningScan = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!visible) {
      stopCameraStream();
      stopRunningScan();
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [onClose, stopCameraStream, stopRunningScan, visible]);

  useEffect(() => {
    return () => {
      stopCameraStream();
      stopRunningScan();
      if (selfiePreviewUrl) {
        window.URL.revokeObjectURL(selfiePreviewUrl);
      }
    };
  }, [selfiePreviewUrl, stopCameraStream, stopRunningScan]);

  const matchedIds = useMemo(
    () => filterFaceScoresBySensitivity(scores, sensitivity),
    [scores, sensitivity]
  );

  const runSelfieSearch = useCallback(
    async (blob: Blob) => {
      stopCameraStream();
      stopRunningScan();
      setErrorMsg(null);
      setScores([]);
      setPhase('extracting');

      setSelfiePreviewUrl((prev) => {
        if (prev) window.URL.revokeObjectURL(prev);
        return window.URL.createObjectURL(blob);
      });

      const { descriptor, error } = await extractSelfieDescriptor(blob);
      if (!descriptor) {
        setPhase('idle');
        setErrorMsg(error || 'Không tìm thấy khuôn mặt rõ ràng trong ảnh.');
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setPhase('scanning');
      setProgress({ scanned: 0, total: photos.length, matched: 0 });

      try {
        const resultScores = await scanGalleryForFaceMatches(descriptor, photos, {
          signal: controller.signal,
          onProgress: (scanned, total, matched) => {
            setProgress({ scanned, total, matched });
          },
        });
        if (controller.signal.aborted) return;
        setScores(resultScores);
        setPhase('done');
      } catch {
        if (!controller.signal.aborted) {
          setPhase('idle');
          setErrorMsg('Quá trình quét ảnh bị gián đoạn. Vui lòng thử lại.');
        }
      }
    },
    [photos, stopCameraStream, stopRunningScan]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void runSelfieSearch(file);
  };

  const handleOpenLiveCamera = async () => {
    setErrorMsg(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      cameraInputRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 640 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      });
    } catch {
      // Fallback to native file capture input on iOS/Android or denied permission
      cameraInputRef.current?.click();
    }
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (blob) void runSelfieSearch(blob);
      },
      'image/jpeg',
      0.9
    );
  };

  if (!visible) return null;

  const progressPct =
    progress.total > 0
      ? Math.min(100, Math.round((progress.scanned / progress.total) * 100))
      : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tìm ảnh có mặt bạn bằng AI"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Đóng tìm ảnh"
        onClick={onClose}
        className="fixed inset-0 w-full h-full bg-black/65 backdrop-blur-xs border-0 p-0 cursor-default"
      />
      <div className="relative z-10 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-stone-200/90 shadow-2xl overflow-hidden pb-[max(1rem,env(safe-area-inset-bottom))]">
        {/* Header */}
        <div className="px-5 pt-5 pb-4 border-b border-stone-200/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <FaceScanIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-stone-900 tracking-tight truncate">
                Tìm ảnh của tôi
              </h2>
              <p className="text-xs text-stone-600 truncate">
                Chụp selfie để lọc nhanh ảnh có mặt bạn ({photos.length} ảnh)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tìm ảnh"
            className="w-10 h-10 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center cursor-pointer transition shrink-0"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="user"
            onChange={handleFileChange}
            className="hidden"
          />
          <input
            ref={libraryInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          {/* Live Camera Stage */}
          {cameraActive && (
            <div className="space-y-3">
              <div className="relative aspect-square max-h-64 mx-auto rounded-2xl overflow-hidden bg-stone-950 border border-stone-200">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-6 rounded-full border-2 border-dashed border-white/70"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCaptureFrame}
                  className="flex-1 min-h-[46px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold cursor-pointer transition"
                >
                  Chụp &amp; Quét ngay
                </button>
                <button
                  type="button"
                  onClick={stopCameraStream}
                  className="min-h-[46px] px-4 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold cursor-pointer transition"
                >
                  Huỷ
                </button>
              </div>
            </div>
          )}

          {/* Selfie Preview & Progress */}
          {!cameraActive && selfiePreviewUrl && (
            <div className="flex items-center gap-3.5 p-3 rounded-2xl bg-stone-50 border border-stone-200/90">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selfiePreviewUrl}
                alt="Ảnh selfie tham chiếu"
                className="w-16 h-16 rounded-xl object-cover shrink-0 border border-stone-200"
              />
              <div className="flex-1 min-w-0 space-y-1.5">
                {phase === 'extracting' ? (
                  <p className="text-xs font-bold text-stone-800">
                    Đang phân tích khuôn mặt...
                  </p>
                ) : phase === 'scanning' ? (
                  <>
                    <div className="flex items-center justify-between text-xs font-bold text-stone-800 tabular-nums">
                      <span>
                        Đang quét {progress.scanned}/{progress.total} ảnh
                      </span>
                      <span>{progressPct}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-stone-200 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-[width] duration-150"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </>
                ) : phase === 'done' ? (
                  <>
                    <p className="text-sm font-extrabold text-stone-900 tabular-nums">
                      Tìm thấy {matchedIds.length} ảnh khớp khuôn mặt
                    </p>
                    <p className="text-[11px] text-stone-600">
                      Bạn có thể chỉnh độ nhạy bên dưới mà không cần quét lại.
                    </p>
                  </>
                ) : null}
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700"
            >
              {errorMsg}
            </div>
          )}

          {/* Sensitivity Switcher when results are ready */}
          {phase === 'done' && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-stone-700">
                Độ nhạy nhận diện
              </div>
              <div className="grid grid-cols-3 gap-2">
                {SENSITIVITY_OPTIONS.map((opt) => {
                  const active = sensitivity === opt.id;
                  const countForOpt = filterFaceScoresBySensitivity(
                    scores,
                    opt.id
                  ).length;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSensitivity(opt.id)}
                      className={`min-h-[52px] px-2.5 py-2 rounded-xl border text-center transition cursor-pointer ${
                        active
                          ? 'bg-stone-900 border-stone-900 text-white'
                          : 'bg-stone-50 border-stone-200 text-stone-800 hover:bg-stone-100'
                      }`}
                    >
                      <div className="text-xs font-extrabold tabular-nums">
                        {opt.label} ({countForOpt})
                      </div>
                      <div
                        className={`text-[10px] mt-0.5 ${
                          active ? 'text-white/75' : 'text-stone-500'
                        }`}
                      >
                        {opt.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          {!cameraActive && (
            <div className="space-y-2.5">
              {phase === 'done' && matchedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onApplyResults(matchedIds, sensitivity);
                    onClose();
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <CheckIcon className="w-4 h-4" />
                  <span>Xem {matchedIds.length} ảnh có mặt bạn</span>
                </button>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={phase === 'extracting' || phase === 'scanning'}
                  onClick={() => void handleOpenLiveCamera()}
                  className="min-h-[46px] px-4 rounded-xl bg-stone-900 hover:bg-black disabled:opacity-50 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <CameraIcon className="w-4 h-4" />
                  <span>{phase === 'done' ? 'Chụp lại Selfie' : 'Chụp Selfie'}</span>
                </button>
                <button
                  type="button"
                  disabled={phase === 'extracting' || phase === 'scanning'}
                  onClick={() => libraryInputRef.current?.click()}
                  className="min-h-[46px] px-4 rounded-xl bg-stone-100 hover:bg-stone-200 disabled:opacity-50 text-stone-900 border border-stone-300 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <span>Chọn ảnh chân dung</span>
                </button>
              </div>
            </div>
          )}

          {/* Privacy Guarantee */}
          <div className="rounded-xl bg-stone-50 border border-stone-200/80 px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-stone-600 leading-relaxed">
            <LockIcon className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
            <span>
              <strong>Riêng tư tuyệt đối:</strong> Ảnh selfie chỉ được xử lý AI trực tiếp trên thiết bị của bạn và không bao giờ tải lên máy chủ.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
