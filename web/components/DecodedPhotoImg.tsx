'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  getCachedDecodedMedia,
  resolveDecodedMedia,
  type MediaLoadPriority,
} from '@/lib/mediaCodec';

interface DecodedPhotoImgProps {
  src: string;
  alt: string;
  filenameHint?: string;
  className?: string;
  style?: React.CSSProperties;
  loading?: 'eager' | 'lazy';
  priority?: MediaLoadPriority;
  /** 'grid' uses lightweight downscaled preview URL when available; 'full' always renders full resolution */
  variant?: 'grid' | 'full';
  onDecoded?: () => void;
}

/**
 * Transparently decodes SDX1-encoded images via Web Worker + Priority Queue + Cache API,
 * gating off-screen lazy cards behind IntersectionObserver so a 60-photo gallery never
 * floods the network with simultaneous full-res downloads.
 */
export function DecodedPhotoImg({
  src,
  alt,
  filenameHint = 'shotdrop_photo.jpg',
  className,
  style,
  loading = 'lazy',
  priority,
  variant = 'full',
  onDecoded,
}: DecodedPhotoImgProps) {
  const cachedAsset = getCachedDecodedMedia(src);
  const effectivePriority: MediaLoadPriority =
    priority ?? (loading === 'eager' ? 'high' : 'normal');

  const [inViewport, setInViewport] = useState<boolean>(
    () => loading === 'eager' || Boolean(cachedAsset)
  );
  const [fetched, setFetched] = useState<{
    source: string;
    url: string;
  } | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const onDecodedRef = useRef(onDecoded);

  useEffect(() => {
    onDecodedRef.current = onDecoded;
  }, [onDecoded]);

  const handleImgLoad = useCallback(() => {
    onDecodedRef.current?.();
  }, []);

  // Viewport observer for lazy grid tiles (rootMargin 450px preloads ~1.5 screens ahead)
  useEffect(() => {
    if (inViewport || loading === 'eager' || getCachedDecodedMedia(src)) {
      if (!inViewport) setInViewport(true);
      return;
    }

    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: '450px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [inViewport, loading, src]);

  useEffect(() => {
    if (!inViewport) return;

    let active = true;
    const cached = getCachedDecodedMedia(src);
    if (cached) {
      onDecodedRef.current?.();
      return () => {
        active = false;
      };
    }

    const controller = new AbortController();

    void resolveDecodedMedia(src, filenameHint, {
      priority: effectivePriority,
      signal: controller.signal,
      generatePreview: true,
    })
      .then((asset) => {
        if (!active) return;
        const chosenUrl =
          variant === 'grid' && asset.previewUrl
            ? asset.previewUrl
            : asset.objectUrl;
        setFetched({ source: src, url: chosenUrl });
        onDecodedRef.current?.();
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setFetched({ source: src, url: src });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [effectivePriority, filenameHint, inViewport, src, variant]);

  const cachedUrl = cachedAsset
    ? variant === 'grid' && cachedAsset.previewUrl
      ? cachedAsset.previewUrl
      : cachedAsset.objectUrl
    : '';
  const resolvedSrc = cachedUrl || (fetched?.source === src ? fetched.url : '');

  if (!resolvedSrc) {
    return (
      <div
        ref={sentinelRef}
        aria-hidden="true"
        className="w-full min-h-[180px]"
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={resolvedSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      fetchPriority={effectivePriority === 'high' ? 'high' : 'auto'}
      style={style}
      onLoad={handleImgLoad}
      className={className}
    />
  );
}
