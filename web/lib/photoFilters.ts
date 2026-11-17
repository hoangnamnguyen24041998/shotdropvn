import type { ResolvedMediaAsset } from '@/lib/mediaCodec';

export type PhotoFilterId =
  | 'original'
  | 'skin_soft'
  | 'clean_airy'
  | 'korean'
  | 'film_warm'
  | 'cinematic'
  | 'bw';

export interface FilterParams {
  brightness: number; // baseline 1.0
  contrast: number; // baseline 1.0
  saturate: number; // baseline 1.0
  sepia: number; // baseline 0.0
  hueRotateDeg: number; // baseline 0
  grayscale: number; // baseline 0.0
}

export interface PhotoFilterPreset {
  id: PhotoFilterId;
  label: string;
  swatchClass: string;
  params: FilterParams;
}

export const PHOTO_FILTER_PRESETS: PhotoFilterPreset[] = [
  {
    id: 'original',
    label: 'Ảnh gốc',
    swatchClass: 'bg-stone-500',
    params: {
      brightness: 1,
      contrast: 1,
      saturate: 1,
      sepia: 0,
      hueRotateDeg: 0,
      grayscale: 0,
    },
  },
  {
    id: 'skin_soft',
    label: 'Da mịn nhẹ',
    swatchClass: 'bg-linear-to-br from-rose-200 to-amber-100',
    params: {
      brightness: 1.09,
      contrast: 0.96,
      saturate: 1.04,
      sepia: 0.07,
      hueRotateDeg: -2,
      grayscale: 0,
    },
  },
  {
    id: 'clean_airy',
    label: 'Trong trẻo',
    swatchClass: 'bg-linear-to-br from-sky-300 to-emerald-300',
    params: {
      brightness: 1.06,
      contrast: 1.1,
      saturate: 1.18,
      sepia: 0,
      hueRotateDeg: 0,
      grayscale: 0,
    },
  },
  {
    id: 'korean',
    label: 'Hàn Quốc',
    swatchClass: 'bg-linear-to-br from-blue-100 to-rose-200',
    params: {
      brightness: 1.12,
      contrast: 0.94,
      saturate: 0.9,
      sepia: 0.05,
      hueRotateDeg: -4,
      grayscale: 0,
    },
  },
  {
    id: 'film_warm',
    label: 'Film ấm',
    swatchClass: 'bg-linear-to-br from-orange-300 to-amber-600',
    params: {
      brightness: 1.04,
      contrast: 0.97,
      saturate: 1.1,
      sepia: 0.2,
      hueRotateDeg: 0,
      grayscale: 0,
    },
  },
  {
    id: 'cinematic',
    label: 'Cinematic',
    swatchClass: 'bg-linear-to-br from-teal-700 to-amber-500',
    params: {
      brightness: 0.97,
      contrast: 1.18,
      saturate: 1.08,
      sepia: 0.14,
      hueRotateDeg: -5,
      grayscale: 0,
    },
  },
  {
    id: 'bw',
    label: 'Đen trắng',
    swatchClass: 'bg-linear-to-br from-stone-900 to-stone-400',
    params: {
      brightness: 1.03,
      contrast: 1.16,
      saturate: 1,
      sepia: 0,
      hueRotateDeg: 0,
      grayscale: 1,
    },
  },
];

export function getPhotoFilterPreset(
  filterId: PhotoFilterId
): PhotoFilterPreset {
  return (
    PHOTO_FILTER_PRESETS.find((preset) => preset.id === filterId) ??
    PHOTO_FILTER_PRESETS[0]
  );
}

export function interpolateFilterParams(
  filterId: PhotoFilterId,
  intensityPct = 85
): FilterParams {
  const preset = getPhotoFilterPreset(filterId);
  if (filterId === 'original' || intensityPct <= 0) {
    return PHOTO_FILTER_PRESETS[0].params;
  }
  const t = Math.min(1, Math.max(0, intensityPct / 100));
  const p = preset.params;
  return {
    brightness: 1 + (p.brightness - 1) * t,
    contrast: 1 + (p.contrast - 1) * t,
    saturate: 1 + (p.saturate - 1) * t,
    sepia: p.sepia * t,
    hueRotateDeg: p.hueRotateDeg * t,
    grayscale: p.grayscale * t,
  };
}

export function buildCssFilterString(
  filterId: PhotoFilterId,
  intensityPct = 85
): string {
  if (filterId === 'original' || intensityPct <= 0) return 'none';
  const p = interpolateFilterParams(filterId, intensityPct);
  const parts: string[] = [];
  if (Math.abs(p.brightness - 1) > 0.005) {
    parts.push(`brightness(${p.brightness.toFixed(3)})`);
  }
  if (Math.abs(p.contrast - 1) > 0.005) {
    parts.push(`contrast(${p.contrast.toFixed(3)})`);
  }
  if (Math.abs(p.saturate - 1) > 0.005) {
    parts.push(`saturate(${p.saturate.toFixed(3)})`);
  }
  if (p.sepia > 0.005) {
    parts.push(`sepia(${p.sepia.toFixed(3)})`);
  }
  if (Math.abs(p.hueRotateDeg) > 0.2) {
    parts.push(`hue-rotate(${p.hueRotateDeg.toFixed(1)}deg)`);
  }
  if (p.grayscale > 0.005) {
    parts.push(`grayscale(${p.grayscale.toFixed(3)})`);
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

interface CachedFilteredAsset {
  blob: Blob;
  file: File;
}

const filteredCache = new Map<string, CachedFilteredAsset>();

function makeFilterCacheKey(
  sourceUrl: string,
  filterId: PhotoFilterId,
  intensityPct: number
): string {
  return `${sourceUrl}::${filterId}::${intensityPct}`;
}

export function getCachedFilteredMedia(
  sourceUrl: string,
  filterId: PhotoFilterId,
  intensityPct = 85
): CachedFilteredAsset | undefined {
  return filteredCache.get(
    makeFilterCacheKey(sourceUrl, filterId, intensityPct)
  );
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

/**
 * Pixel-level fallback for browsers where CanvasRenderingContext2D.filter
 * is unavailable (e.g., older iOS Safari builds).
 */
function applyPixelToneFallback(
  data: Uint8ClampedArray,
  p: FilterParams
): void {
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] * p.brightness;
    let g = data[i + 1] * p.brightness;
    let b = data[i + 2] * p.brightness;

    if (p.grayscale > 0) {
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = r * (1 - p.grayscale) + lum * p.grayscale;
      g = g * (1 - p.grayscale) + lum * p.grayscale;
      b = b * (1 - p.grayscale) + lum * p.grayscale;
    }

    if (Math.abs(p.saturate - 1) > 0.005) {
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = lum + (r - lum) * p.saturate;
      g = lum + (g - lum) * p.saturate;
      b = lum + (b - lum) * p.saturate;
    }

    if (p.sepia > 0) {
      const sr = 0.393 * r + 0.769 * g + 0.189 * b;
      const sg = 0.349 * r + 0.686 * g + 0.168 * b;
      const sb = 0.272 * r + 0.534 * g + 0.131 * b;
      r = r * (1 - p.sepia) + sr * p.sepia;
      g = g * (1 - p.sepia) + sg * p.sepia;
      b = b * (1 - p.sepia) + sb * p.sepia;
    }

    if (Math.abs(p.contrast - 1) > 0.005) {
      r = (r - 128) * p.contrast + 128;
      g = (g - 128) * p.contrast + 128;
      b = (b - 128) * p.contrast + 128;
    }

    data[i] = clampByte(r);
    data[i + 1] = clampByte(g);
    data[i + 2] = clampByte(b);
  }
}

async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image for filtering'));
    img.src = src;
  });
}

/**
 * Renders the selected quick filter + intensity into a high-resolution JPEG Blob & File
 * for download / iOS Photos Share, caching per (sourceUrl, filterId, intensity).
 */
export async function renderFilteredMediaAsset(
  asset: ResolvedMediaAsset,
  filterId: PhotoFilterId,
  intensityPct = 85
): Promise<CachedFilteredAsset> {
  if (filterId === 'original' || intensityPct <= 0) {
    return { blob: asset.blob, file: asset.file };
  }

  const cacheKey = makeFilterCacheKey(asset.sourceUrl, filterId, intensityPct);
  const existing = filteredCache.get(cacheKey);
  if (existing) return existing;

  const cssFilter = buildCssFilterString(filterId, intensityPct);
  const params = interpolateFilterParams(filterId, intensityPct);
  const img = await loadImageElement(asset.objectUrl);

  // Stay well under iOS Safari's ~16.7MP canvas allocation ceiling
  const maxDim = 3600;
  const rawW = img.naturalWidth || img.width || 1600;
  const rawH = img.naturalHeight || img.height || 1200;
  const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
  const width = Math.max(1, Math.round(rawW * scale));
  const height = Math.max(1, Math.round(rawH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { blob: asset.blob, file: asset.file };
  }

  const supportsNativeFilter =
    'filter' in ctx && typeof ctx.filter === 'string';

  if (supportsNativeFilter) {
    ctx.filter = cssFilter;
    ctx.drawImage(img, 0, 0, width, height);
    ctx.filter = 'none';
  } else {
    ctx.drawImage(img, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    applyPixelToneFallback(imageData.data, params);
    ctx.putImageData(imageData, 0, 0);
  }

  const filteredBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Canvas export failed'))),
      'image/jpeg',
      0.94
    );
  });

  const baseName = asset.file.name.replace(
    /\.(jpe?g|png|webp|heic|heif)$/i,
    ''
  );
  const finalName = `${baseName}_${filterId}.jpg`;
  const filteredFile = new File([filteredBlob], finalName, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });

  if (filteredCache.size > 60) {
    const oldest = filteredCache.keys().next().value;
    if (oldest) filteredCache.delete(oldest);
  }
  const result = { blob: filteredBlob, file: filteredFile };
  filteredCache.set(cacheKey, result);
  return result;
}
