'use client';

import { useEffect, useRef, useState } from 'react';

const CHECK_INTERVAL_MS = 3 * 60 * 1000;

interface VersionApiResponse {
  version?: string;
  buildId?: string;
}

export function WebOtaWatcher() {
  const clientVersion = process.env.NEXT_PUBLIC_APP_VERSION ?? '';
  const clientBuildId = process.env.NEXT_PUBLIC_BUILD_ID ?? '';

  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<boolean>(false);
  const lastCheckRef = useRef<number>(0);

  useEffect(() => {
    if (!clientBuildId || clientBuildId.startsWith('local-')) {
      return;
    }

    let cancelled = false;

    const checkWebVersion = async (force = false) => {
      const now = Date.now();
      if (!force && now - lastCheckRef.current < 30_000) return;
      lastCheckRef.current = now;

      try {
        const res = await fetch('/api/version', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as VersionApiResponse;
        if (cancelled || !data.buildId || data.buildId.startsWith('local-')) {
          return;
        }
        const hasNewBuild = data.buildId !== clientBuildId;
        const hasNewVersion = Boolean(
          data.version && clientVersion && data.version !== clientVersion
        );
        if (hasNewBuild || hasNewVersion) {
          setAvailableVersion(data.version || 'mới');
        }
      } catch {
        // Ignore transient offline/network errors
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkWebVersion(false);
      }
    };

    const timer = window.setInterval(
      () => void checkWebVersion(true),
      CHECK_INTERVAL_MS
    );
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [clientBuildId, clientVersion]);

  if (!availableVersion || dismissed) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 rounded-full bg-neutral-900/95 text-white px-4 py-2 text-xs font-medium shadow-lg backdrop-blur border border-white/10"
    >
      <span>Có bản cập nhật mới (v{availableVersion})</span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="rounded-full bg-white text-neutral-900 px-3 py-1 font-semibold hover:bg-neutral-200 transition cursor-pointer"
      >
        Tải lại
      </button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Đóng thông báo cập nhật"
        className="min-w-8 min-h-8 inline-flex items-center justify-center rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
      >
        ✕
      </button>
    </div>
  );
}
