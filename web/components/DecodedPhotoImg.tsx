'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  getCachedDecodedMedia,
  resolveDecodedMedia,
} from '@/lib/mediaCodec';

interface DecodedPhotoImgProps {
  src: string;
  alt: string;
  filenameHint?: string;
  className?: string;
  style?: React.CSSProperties;
  loading?: 'eager' | 'lazy';
  onDecoded?: () => void;
}

/**
 * Transparently decodes SDX1-encoded images (and caches Blob/File for instant iOS Share / Download),
 * while falling back cleanly to the raw URL if unencoded or CORS-restricted.
 */
export function DecodedPhotoImg({
  src,
  alt,
  filenameHint = 'shotdrop_photo.jpg',
  className,
  style,
  loading = 'lazy',
  onDecoded,
}: DecodedPhotoImgProps) {
  const cachedAsset = getCachedDecodedMedia(src);
  const [fetched, setFetched] = useState<{
    source: string;
    url: string;
  } | null>(null);
  const onDecodedRef = useRef(onDecoded);

  useEffect(() => {
    onDecodedRef.current = onDecoded;
  }, [onDecoded]);

  const handleImgLoad = useCallback(() => {
    onDecodedRef.current?.();
  }, []);

  useEffect(() => {
    let active = true;
    if (getCachedDecodedMedia(src)) {
      onDecodedRef.current?.();
      return () => {
        active = false;
      };
    }

    void resolveDecodedMedia(src, filenameHint)
      .then((asset) => {
        if (!active) return;
        setFetched({ source: src, url: asset.objectUrl });
        onDecodedRef.current?.();
      })
      .catch(() => {
        if (!active) return;
        setFetched({ source: src, url: src });
      });

    return () => {
      active = false;
    };
  }, [filenameHint, src]);

  const resolvedSrc =
    cachedAsset?.objectUrl ?? (fetched?.source === src ? fetched.url : '');

  if (!resolvedSrc) {
    return null;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={resolvedSrc}
      alt={alt}
      loading={loading}
      style={style}
      onLoad={handleImgLoad}
      className={className}
    />
  );
}
