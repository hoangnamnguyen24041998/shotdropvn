'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  HeartIcon,
} from './WebIcons';
import { DecodedPhotoImg } from './DecodedPhotoImg';
import { SessionPinGate } from './SessionPinGate';
import {
  loadInitialSessionSnapshot,
  loadSessionPhotosById,
  loadSessionWishes,
  pollActiveSessionState,
  subscribeToSessionRealtime,
  subscribeToSessionWishesRealtime,
  type PhotoRecord,
  type PhotoWishRecord,
  type SessionRecord,
  type SessionSnapshot,
} from '@/services/sessionRepository';
import { prefetchDecodedMedia } from '@/lib/mediaCodec';

interface LiveWallClientProps {
  hash: string;
  initialSnapshot: SessionSnapshot | null;
}

export function LiveWallClient({
  hash,
  initialSnapshot,
}: LiveWallClientProps) {
  const [session, setSession] = useState<SessionRecord | null>(
    () => initialSnapshot?.session ?? null
  );
  const [photos, setPhotos] = useState<PhotoRecord[]>(
    () => initialSnapshot?.photos ?? []
  );
  const [wishes, setWishes] = useState<PhotoWishRecord[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [freshPhotoId, setFreshPhotoId] = useState<string | null>(null);
  const [pinUnlocked, setPinUnlocked] = useState(
    () => !initialSnapshot?.session?.pin_required
  );
  const [loading, setLoading] = useState(() => initialSnapshot === null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const knownIdsRef = useRef<Set<string>>(
    new Set((initialSnapshot?.photos ?? []).map((p) => p.id))
  );
  const freshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sessionId = session?.id ?? null;
  const isPinRequired = Boolean(session?.pin_required);
  const canViewContent = !isPinRequired || pinUnlocked;

  // Restore tab PIN unlock
  useEffect(() => {
    if (!sessionId || !isPinRequired || pinUnlocked) return;
    try {
      if (
        window.sessionStorage.getItem(`shotdrop_pin_ok_${sessionId}`) === '1'
      ) {
        setPinUnlocked(true);
        void loadSessionPhotosById(sessionId).then((loaded) => {
          knownIdsRef.current = new Set(loaded.map((p) => p.id));
          setPhotos(loaded);
        });
      }
    } catch {
      // Ignore
    }
  }, [isPinRequired, pinUnlocked, sessionId]);

  // Load initial snapshot if SSR missed
  useEffect(() => {
    if (initialSnapshot !== null) return;
    let active = true;
    void loadInitialSessionSnapshot(hash).then((snap) => {
      if (!active) return;
      setSession(snap.session);
      setPhotos(snap.photos);
      knownIdsRef.current = new Set(snap.photos.map((p) => p.id));
      setPinUnlocked(!snap.session?.pin_required);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [hash, initialSnapshot]);

  // Generate local scannable QR pointing to /s/[hash]
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const guestUrl = `${window.location.origin}/s/${hash}`;
    void QRCode.toDataURL(guestUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#111110', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => undefined);
  }, [hash]);

  // Load wishes + subscribe realtime for both photos & wishes
  useEffect(() => {
    if (!sessionId || !canViewContent) return;
    let active = true;

    void loadSessionWishes(sessionId, 20).then((rows) => {
      if (active) setWishes(rows.filter((w) => w.status === 'approved'));
    });

    const unsubSession = subscribeToSessionRealtime(
      {
        id: sessionId,
        is_active: session?.is_active,
        ended_at: session?.ended_at,
      },
      {
        onPhotoInsert: (newPhoto) => {
          if (knownIdsRef.current.has(newPhoto.id)) return;
          knownIdsRef.current.add(newPhoto.id);
          prefetchDecodedMedia(
            newPhoto.image_url,
            `live_${newPhoto.id}.jpg`,
            'high'
          );
          setPhotos((prev) => [newPhoto, ...prev]);
          setCurrentIdx(0);
          setFreshPhotoId(newPhoto.id);
          if (freshTimerRef.current) clearTimeout(freshTimerRef.current);
          freshTimerRef.current = setTimeout(() => setFreshPhotoId(null), 5000);
        },
        onPhotoDelete: (photoId) => {
          knownIdsRef.current.delete(photoId);
          setPhotos((prev) => prev.filter((p) => p.id !== photoId));
        },
        onSessionEnded: () => {
          setSession((prev) => (prev ? { ...prev, is_active: false } : null));
        },
        onSessionUpdated: (updated) => {
          setSession((prev) => (prev ? { ...prev, ...updated } : updated));
        },
        onLiveStateChange: () => undefined,
      }
    );

    const unsubWishes = subscribeToSessionWishesRealtime(sessionId, {
      onWishInsert: (wish) => {
        setWishes((prev) =>
          prev.some((w) => w.id === wish.id)
            ? prev
            : [wish, ...prev].slice(0, 20)
        );
      },
      onWishUpdate: (wish) => {
        setWishes((prev) => {
          if (wish.status !== 'approved') {
            return prev.filter((w) => w.id !== wish.id);
          }
          return prev.some((w) => w.id === wish.id)
            ? prev.map((w) => (w.id === wish.id ? wish : w))
            : [wish, ...prev];
        });
      },
    });

    const pollTimer = setInterval(async () => {
      try {
        const update = await pollActiveSessionState(sessionId, hash);
        if (!active || !update) return;
        if (update.session) {
          setSession((prev) =>
            prev ? { ...prev, ...update.session } : update.session!
          );
        }
        if (update.photos) {
          const fresh = update.photos.filter(
            (p) => !knownIdsRef.current.has(p.id)
          );
          knownIdsRef.current = new Set(update.photos.map((p) => p.id));
          setPhotos(update.photos);
          if (fresh.length > 0) {
            setCurrentIdx(0);
            setFreshPhotoId(fresh[0].id);
          }
        }
      } catch {
        // Ignore transient poll error
      }
    }, 10000);

    return () => {
      active = false;
      unsubSession();
      unsubWishes();
      clearInterval(pollTimer);
    };
  }, [canViewContent, hash, session?.ended_at, session?.is_active, sessionId]);

  useEffect(() => {
    return () => {
      if (freshTimerRef.current) clearTimeout(freshTimerRef.current);
    };
  }, []);

  // Auto-advance slideshow every 6 seconds
  useEffect(() => {
    if (!isPlaying || photos.length <= 1 || !canViewContent) return;
    const timer = setInterval(() => {
      setCurrentIdx((idx) => (idx + 1) % photos.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [canViewContent, isPlaying, photos.length]);

  // Preload next photo for seamless transitions
  useEffect(() => {
    if (photos.length <= 1) return;
    const nextPhoto = photos[(currentIdx + 1) % photos.length];
    if (nextPhoto) {
      prefetchDecodedMedia(
        nextPhoto.image_url,
        `live_${nextPhoto.id}.jpg`,
        'high'
      );
    }
  }, [currentIdx, photos]);

  const toggleFullscreen = useCallback(async () => {
    if (typeof document === 'undefined') return;
    try {
      if (!document.fullscreenElement) {
        await (stageRef.current ?? document.documentElement).requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen denial
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handlePrev = useCallback(() => {
    if (photos.length === 0) return;
    setCurrentIdx((idx) => (idx - 1 + photos.length) % photos.length);
  }, [photos.length]);

  const handleNext = useCallback(() => {
    if (photos.length === 0) return;
    setCurrentIdx((idx) => (idx + 1) % photos.length);
  }, [photos.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') handlePrev();
      else if (e.key === 'ArrowRight') handleNext();
      else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'f' || e.key === 'F') {
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, handlePrev, toggleFullscreen]);

  const activePhoto = useMemo(() => {
    if (photos.length === 0) return null;
    return photos[currentIdx % photos.length] ?? photos[0];
  }, [currentIdx, photos]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0A0A09] text-white flex items-center justify-center text-sm font-bold">
        Đang kết nối màn hình trình chiếu Live...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-[#0A0A09] text-white flex flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-xl font-extrabold">
          Phiên #{hash} không tồn tại hoặc đã kết thúc
        </h1>
        <Link
          href={`/s/${hash}`}
          className="px-5 py-2.5 rounded-full bg-white text-stone-900 text-xs font-extrabold"
        >
          Quay lại trang Album
        </Link>
      </div>
    );
  }

  if (isPinRequired && !pinUnlocked) {
    return (
      <SessionPinGate
        session={session}
        onUnlocked={() => {
          try {
            window.sessionStorage.setItem(`shotdrop_pin_ok_${session.id}`, '1');
          } catch {
            // Ignore
          }
          setPinUnlocked(true);
          void loadSessionPhotosById(session.id).then((loaded) => {
            knownIdsRef.current = new Set(loaded.map((p) => p.id));
            setPhotos(loaded);
          });
        }}
      />
    );
  }

  const showWishes = session.live_wall_show_wishes !== false;
  const showQr = session.live_wall_show_qr !== false;
  const visibleWishes = wishes.slice(0, 3);

  return (
    <div
      ref={stageRef}
      className="relative min-h-dvh w-full bg-[#0A0A09] text-white overflow-hidden flex flex-col justify-between select-none"
    >
      {/* Ambient Blurred Backdrop */}
      {activePhoto && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-30 blur-3xl scale-110 transition-opacity duration-700 motion-reduce:transition-none"
          style={{
            backgroundImage: `url(${activePhoto.thumb_url || activePhoto.image_url})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-linear-to-b from-black/70 via-black/25 to-black/80"
      />

      {/* Top Stage Header */}
      <header className="relative z-20 px-4 sm:px-8 pt-4 sm:pt-6 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse motion-reduce:animate-none" />
              LIVE WALL
            </span>
            {session.brand_name && (
              <span className="text-xs font-bold text-white/75 truncate hidden sm:inline">
                {session.brand_name}
              </span>
            )}
          </div>
          <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight text-white truncate mt-1">
            {session.event_name}
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="min-h-[40px] px-3.5 rounded-full bg-white/12 hover:bg-white/22 border border-white/20 text-xs font-bold cursor-pointer transition"
          >
            {isPlaying ? 'Tạm dừng' : 'Tiếp tục'}
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="min-h-[40px] px-3.5 rounded-full bg-white/12 hover:bg-white/22 border border-white/20 text-xs font-bold cursor-pointer transition hidden sm:inline-flex items-center"
          >
            {isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình (F)'}
          </button>
          <Link
            href={`/s/${hash}`}
            className="min-h-[40px] px-3.5 rounded-full bg-white text-stone-900 hover:bg-stone-200 text-xs font-extrabold inline-flex items-center transition"
          >
            Xem Album
          </Link>
        </div>
      </header>

      {/* Center Photo Stage */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-14 py-4">
        {activePhoto ? (
          <div className="relative flex items-center justify-center w-full h-full max-h-[72dvh]">
            {photos.length > 1 && (
              <button
                type="button"
                aria-label="Ảnh trước"
                onClick={handlePrev}
                className="absolute left-0 sm:left-2 z-20 w-11 h-11 rounded-full bg-black/55 hover:bg-black/80 border border-white/20 text-white flex items-center justify-center cursor-pointer transition"
              >
                <ChevronLeftIcon />
              </button>
            )}

            <div className="relative flex items-center justify-center">
              <DecodedPhotoImg
                key={activePhoto.id}
                src={activePhoto.image_url}
                alt={session.event_name}
                filenameHint={`live_${activePhoto.id}.jpg`}
                loading="eager"
                priority="high"
                variant="full"
                className="max-h-[68dvh] sm:max-h-[74dvh] w-auto max-w-full object-contain rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.65)] ring-1 ring-white/15 animate-slide-up-fade"
              />

              {freshPhotoId === activePhoto.id && (
                <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-extrabold tracking-wider uppercase shadow-lg">
                  MỚI VỪA CHỤP
                </span>
              )}

              {(activePhoto.heart_count ?? 0) > 0 && (
                <span className="absolute bottom-3 right-3 px-3 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-rose-400 text-xs font-extrabold inline-flex items-center gap-1.5 tabular-nums">
                  <HeartIcon filled className="w-3.5 h-3.5" />
                  <span>{activePhoto.heart_count}</span>
                </span>
              )}
            </div>

            {photos.length > 1 && (
              <button
                type="button"
                aria-label="Ảnh tiếp theo"
                onClick={handleNext}
                className="absolute right-0 sm:right-2 z-20 w-11 h-11 rounded-full bg-black/55 hover:bg-black/80 border border-white/20 text-white flex items-center justify-center cursor-pointer transition"
              >
                <ChevronRightIcon />
              </button>
            )}
          </div>
        ) : (
          <div className="text-center space-y-2 py-16">
            <p className="text-lg font-extrabold text-white/90">
              Đang chờ những khoảnh khắc đầu tiên...
            </p>
            <p className="text-xs text-white/60">
              Ảnh mới chụp sẽ tự động bay lên màn hình LED này ngay lập tức.
            </p>
          </div>
        )}
      </main>

      {/* Bottom Interactive Overlay: Live Guest Wishes + Scannable QR */}
      <footer className="relative z-20 px-4 sm:px-8 pb-5 sm:pb-7 flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-4">
        {/* Live Guest Wishes Ticker */}
        <div className="flex-1 max-w-2xl space-y-2">
          {showWishes && visibleWishes.length > 0 && (
            <div className="space-y-2">
              {visibleWishes.map((w, idx) => (
                <div
                  key={w.id}
                  className={`rounded-2xl px-4 py-2.5 backdrop-blur-md border transition-all ${
                    idx === 0
                      ? 'bg-white/16 border-white/25 text-white shadow-lg'
                      : 'bg-black/45 border-white/12 text-white/80'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-extrabold text-emerald-300">
                      {w.guest_name}
                    </span>
                    <span className="text-white/40">•</span>
                    <span className="text-white/95 font-medium line-clamp-2">
                      {w.message}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {photos.length > 0 && (
            <div className="text-xs font-bold text-white/65 tabular-nums">
              Ảnh {(currentIdx % photos.length) + 1} / {photos.length} • Quét mã QR để nhận ảnh &amp; gửi lời chúc lên màn hình
            </div>
          )}
        </div>

        {/* Scannable QR Card for Guests */}
        {showQr && qrDataUrl && (
          <div className="self-end flex items-center gap-3 p-2.5 pr-4 rounded-2xl bg-white text-stone-900 shadow-2xl shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt={`QR Album #${hash}`}
              className="w-18 h-18 sm:w-22 sm:h-22 rounded-xl"
            />
            <div className="space-y-0.5">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                Quét nhận ảnh gốc
              </div>
              <div className="text-sm font-extrabold text-stone-900">
                #{hash}
              </div>
              <div className="text-[11px] text-stone-600 max-w-[130px] leading-snug">
                Thả tim &amp; gửi lời chúc lên màn hình LED
              </div>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
}
