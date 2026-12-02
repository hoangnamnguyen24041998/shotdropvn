export type EventFramePreset =
  | 'none'
  | 'wedding-editorial'
  | 'polaroid-classic'
  | 'party-neon'
  | 'custom';

export interface EventFrameConfig {
  enabled: boolean;
  preset: EventFramePreset;
  customFrameUrl?: string | null;
  eventName?: string;
  brandName?: string | null;
  qrHash?: string;
}

export const EVENT_FRAME_PRESETS: Array<{
  id: EventFramePreset;
  label: string;
  hint: string;
}> = [
  { id: 'wedding-editorial', label: 'Tiệc Cưới Kem Gold', hint: 'Viền kem sang trọng' },
  { id: 'polaroid-classic', label: 'Polaroid Cổ Điển', hint: 'Viền trắng chữ ký' },
  { id: 'party-neon', label: 'Tiệc Đêm Live', hint: 'Viền đen huyền bí' },
  { id: 'custom', label: 'Khung PNG Riêng', hint: 'Tải lên file PNG trong suốt' },
];

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = window.URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      window.URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      window.URL.revokeObjectURL(url);
      reject(new Error('Không đọc được ảnh để ghép khung sự kiện'));
    };
    img.src = url;
  });
}

function loadExternalFrameImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không tải được khung PNG sự kiện'));
    img.src = url;
  });
}

/**
 * Composites an Event Frame (either built-in editorial frame or custom transparent PNG overlay)
 * onto a photo Blob prior to Download, iOS Save Sheet, or Batch ZIP export.
 */
export async function applyEventFrameToBlob(
  sourceBlob: Blob,
  filename: string,
  config: EventFrameConfig
): Promise<{ blob: Blob; file: File }> {
  if (
    !config.enabled ||
    config.preset === 'none' ||
    typeof document === 'undefined'
  ) {
    const file = new File([sourceBlob], filename, {
      type: sourceBlob.type || 'image/jpeg',
      lastModified: Date.now(),
    });
    return { blob: sourceBlob, file };
  }

  const img = await loadImageFromBlob(sourceBlob);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const minSide = Math.min(w, h);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const file = new File([sourceBlob], filename, {
      type: sourceBlob.type || 'image/jpeg',
      lastModified: Date.now(),
    });
    return { blob: sourceBlob, file };
  }

  const cleanEvent = (config.eventName ?? '').trim() || 'ShotDropVN Live';
  const cleanBrand = (config.brandName ?? '').trim();

  if (config.preset === 'custom' && config.customFrameUrl) {
    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(img, 0, 0, w, h);
    try {
      const frameImg = await loadExternalFrameImage(config.customFrameUrl);
      ctx.drawImage(frameImg, 0, 0, w, h);
    } catch {
      // Fallback safely to original photo if custom PNG fails to load
    }
  } else if (config.preset === 'polaroid-classic') {
    const padSide = Math.round(minSide * 0.045);
    const padTop = Math.round(minSide * 0.045);
    const padBottom = Math.round(minSide * 0.14);

    canvas.width = w + padSide * 2;
    canvas.height = h + padTop + padBottom;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle inner shadow edge
    ctx.fillStyle = '#E7E5E4';
    ctx.fillRect(padSide - 2, padTop - 2, w + 4, h + 4);
    ctx.drawImage(img, padSide, padTop, w, h);

    const titleSize = Math.max(22, Math.round(minSide * 0.032));
    const subSize = Math.max(15, Math.round(minSide * 0.02));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#111110';
    ctx.font = `700 ${titleSize}px Georgia, "Times New Roman", serif`;
    ctx.fillText(
      cleanEvent,
      canvas.width / 2,
      padTop + h + padBottom * 0.42,
      w - padSide
    );

    const subText = [
      cleanBrand || 'ShotDropVN',
      config.qrHash ? `#${config.qrHash}` : null,
    ]
      .filter(Boolean)
      .join(' • ');
    ctx.fillStyle = '#78716C';
    ctx.font = `600 ${subSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText(
      subText,
      canvas.width / 2,
      padTop + h + padBottom * 0.72,
      w - padSide
    );
  } else if (config.preset === 'party-neon') {
    const padSide = Math.round(minSide * 0.032);
    const padTop = Math.round(minSide * 0.032);
    const padBottom = Math.round(minSide * 0.105);

    canvas.width = w + padSide * 2;
    canvas.height = h + padTop + padBottom;

    ctx.fillStyle = '#111110';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, padSide, padTop, w, h);

    // Emerald editorial border accent
    ctx.strokeStyle = 'rgba(22, 163, 74, 0.75)';
    ctx.lineWidth = Math.max(3, Math.round(minSide * 0.004));
    ctx.strokeRect(padSide, padTop, w, h);

    const titleSize = Math.max(20, Math.round(minSide * 0.028));
    const subSize = Math.max(14, Math.round(minSide * 0.018));
    const footerCenterY = padTop + h + padBottom * 0.52;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FAFAF9';
    ctx.font = `800 ${titleSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText(cleanEvent, padSide, footerCenterY, w * 0.62);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#4ADE80';
    ctx.font = `700 ${subSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText(
      [cleanBrand || 'ShotDropVN', config.qrHash ? `#${config.qrHash}` : null]
        .filter(Boolean)
        .join(' • '),
      canvas.width - padSide,
      footerCenterY,
      w * 0.35
    );
  } else {
    // 'wedding-editorial'
    const padSide = Math.round(minSide * 0.038);
    const padTop = Math.round(minSide * 0.038);
    const padBottom = Math.round(minSide * 0.115);

    canvas.width = w + padSide * 2;
    canvas.height = h + padTop + padBottom;

    ctx.fillStyle = '#FAF7F2';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Outer champagne gold hairline border
    const inset = Math.round(padSide * 0.42);
    ctx.strokeStyle = '#C8A97E';
    ctx.lineWidth = Math.max(2, Math.round(minSide * 0.003));
    ctx.strokeRect(
      inset,
      inset,
      canvas.width - inset * 2,
      canvas.height - inset * 2
    );

    ctx.drawImage(img, padSide, padTop, w, h);

    const titleSize = Math.max(22, Math.round(minSide * 0.03));
    const subSize = Math.max(14, Math.round(minSide * 0.018));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#292524';
    ctx.font = `600 ${titleSize}px Georgia, "Times New Roman", serif`;
    ctx.fillText(
      cleanEvent,
      canvas.width / 2,
      padTop + h + padBottom * 0.42,
      w - padSide
    );

    ctx.fillStyle = '#8C7456';
    ctx.font = `700 ${subSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText(
      (cleanBrand || 'ShotDropVN').toUpperCase(),
      canvas.width / 2,
      padTop + h + padBottom * 0.72,
      w - padSide
    );
  }

  const outMime =
    sourceBlob.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const outBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(
      (b) => resolve(b),
      outMime,
      outMime === 'image/jpeg' ? 0.94 : undefined
    )
  );
  const finalBlob = outBlob ?? sourceBlob;
  const finalFile = new File([finalBlob], filename, {
    type: finalBlob.type || outMime,
    lastModified: Date.now(),
  });
  return { blob: finalBlob, file: finalFile };
}
