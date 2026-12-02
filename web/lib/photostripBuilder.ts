import { resolveDecodedMedia } from './mediaCodec';

export type PhotostripLayout = 'story-3' | 'story-4' | 'story-2' | 'grid-2x2';
export type PhotostripTheme = 'cream' | 'obsidian' | 'white' | 'blush';

export interface PhotostripBuildOptions {
  layout: PhotostripLayout;
  theme: PhotostripTheme;
  eventName: string;
  brandName?: string | null;
  qrHash?: string;
}

export const PHOTOSTRIP_LAYOUTS: Array<{
  id: PhotostripLayout;
  label: string;
  slots: number;
  aspectLabel: string;
}> = [
  { id: 'story-3', label: 'Dải Story 3 ảnh', slots: 3, aspectLabel: '9:16' },
  { id: 'story-4', label: 'Dải Story 4 ảnh', slots: 4, aspectLabel: '9:16' },
  { id: 'grid-2x2', label: 'Khung 2×2 Feed', slots: 4, aspectLabel: '4:5' },
  { id: 'story-2', label: 'Cặp Đôi 2 ảnh', slots: 2, aspectLabel: '9:16' },
];

export const PHOTOSTRIP_THEMES: Array<{
  id: PhotostripTheme;
  label: string;
  bg: string;
  border: string;
  titleColor: string;
  subColor: string;
  accent: string;
}> = [
  {
    id: 'cream',
    label: 'Kem Editorial',
    bg: '#F7F5F0',
    border: '#DDD6CA',
    titleColor: '#1C1917',
    subColor: '#78716C',
    accent: '#C8A97E',
  },
  {
    id: 'obsidian',
    label: 'Đen Tiệc Đêm',
    bg: '#111110',
    border: '#292524',
    titleColor: '#FAFAF9',
    subColor: '#A8A29E',
    accent: '#22C55E',
  },
  {
    id: 'white',
    label: 'Trắng Tối Giản',
    bg: '#FFFFFF',
    border: '#E7E5E4',
    titleColor: '#111110',
    subColor: '#78716C',
    accent: '#111110',
  },
  {
    id: 'blush',
    label: 'Hồng Tiệc Cưới',
    bg: '#FDF2F4',
    border: '#FBCFE8',
    titleColor: '#4C0519',
    subColor: '#9D174D',
    accent: '#EC4899',
  },
];

function loadImageFromObjectUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể tải ảnh để ghép photostrip'));
    img.src = url;
  });
}

function drawRoundedCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  radius: number
): void {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;

  const scale = Math.max(dw / iw, dh / ih);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = (iw - sw) * 0.5;
  const sy = (ih - sh) * 0.5;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(dx, dy, dw, dh, radius);
  ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  ctx.restore();
}

export async function generatePhotostripImage(
  photoUrls: string[],
  options: PhotostripBuildOptions
): Promise<{ blob: Blob; file: File; previewUrl: string }> {
  const layoutMeta =
    PHOTOSTRIP_LAYOUTS.find((l) => l.id === options.layout) ??
    PHOTOSTRIP_LAYOUTS[0];
  const theme =
    PHOTOSTRIP_THEMES.find((t) => t.id === options.theme) ??
    PHOTOSTRIP_THEMES[0];

  const targetUrls = photoUrls.slice(0, layoutMeta.slots);
  if (targetUrls.length === 0) {
    throw new Error('Cần ít nhất 1 ảnh để tạo Photostrip.');
  }

  // Decode selected photos (using memory/persistent cache when already loaded)
  const resolvedList = await Promise.all(
    targetUrls.map((url, idx) =>
      resolveDecodedMedia(url, `strip_${idx + 1}.jpg`, {
        priority: 'high',
        generatePreview: false,
      })
    )
  );
  const images = await Promise.all(
    resolvedList.map((asset) => loadImageFromObjectUrl(asset.objectUrl))
  );

  const width = 1080;
  const height = options.layout === 'grid-2x2' ? 1350 : 1920;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ Canvas 2D.');
  }

  // Background
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle editorial outer border
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  const padX = 64;
  const padTop = 64;
  const footerHeight = 200;
  const gap = 28;
  const contentW = width - padX * 2;
  const contentH = height - padTop - footerHeight;

  if (options.layout === 'grid-2x2') {
    const cellW = (contentW - gap) / 2;
    const cellH = (contentH - gap) / 2;
    const slots = [
      { x: padX, y: padTop },
      { x: padX + cellW + gap, y: padTop },
      { x: padX, y: padTop + cellH + gap },
      { x: padX + cellW + gap, y: padTop + cellH + gap },
    ];
    slots.forEach((slot, i) => {
      const img = images[i % images.length];
      drawRoundedCoverImage(ctx, img, slot.x, slot.y, cellW, cellH, 18);
    });
  } else {
    const count = layoutMeta.slots;
    const slotH = (contentH - gap * (count - 1)) / count;
    for (let i = 0; i < count; i++) {
      const img = images[i % images.length];
      const y = padTop + i * (slotH + gap);
      drawRoundedCoverImage(ctx, img, padX, y, contentW, slotH, 20);
    }
  }

  // Editorial Footer
  const footerTop = height - footerHeight;
  ctx.fillStyle = theme.accent;
  ctx.fillRect(width / 2 - 44, footerTop + 26, 88, 4);

  const cleanEvent = options.eventName.trim() || 'ShotDropVN Live';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.titleColor;
  ctx.font = '700 40px Georgia, "Times New Roman", serif';
  ctx.fillText(cleanEvent, width / 2, footerTop + 86, width - 140);

  const subLine = [
    (options.brandName ?? '').trim() || 'ShotDropVN Studio',
    options.qrHash ? `#${options.qrHash}` : null,
  ]
    .filter(Boolean)
    .join('  •  ');
  ctx.fillStyle = theme.subColor;
  ctx.font =
    '700 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(subLine, width / 2, footerTop + 136, width - 140);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.94)
  );
  if (!blob) {
    throw new Error('Không xuất được ảnh Photostrip.');
  }

  const safeHash = (options.qrHash || 'story').replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `shotdrop_${safeHash}_photostrip.jpg`;
  const file = new File([blob], filename, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });
  const previewUrl = window.URL.createObjectURL(blob);

  return { blob, file, previewUrl };
}
