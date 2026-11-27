export type WatermarkPosition =
  | 'bottom-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'tiled';

export interface WatermarkConfig {
  enabled: boolean;
  text: string;
  position: WatermarkPosition;
}

export interface StudioContactAction {
  href: string;
  label: string;
  displayText: string;
  external: boolean;
}

/**
 * Resolves a photographer's Studio Contact string (phone, Zalo, email, @instagram, or URL)
 * into a safe one-tap link CTA for guests.
 */
export function resolveStudioContactAction(
  rawContact: string | null | undefined
): StudioContactAction | null {
  const cleaned = (rawContact ?? '').trim();
  if (!cleaned) return null;

  // Full HTTP(S) URL
  if (/^https?:\/\//i.test(cleaned)) {
    const label = /zalo\.me/i.test(cleaned)
      ? 'Nhắn Zalo'
      : /fb\.com|facebook\.com|m\.me/i.test(cleaned)
        ? 'Facebook Studio'
        : /instagram\.com/i.test(cleaned)
          ? 'Instagram'
          : 'Liên hệ Studio';
    return {
      href: cleaned,
      label,
      displayText: cleaned.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''),
      external: true,
    };
  }

  // Domain without scheme (e.g. zalo.me/0912345678, facebook.com/mystudio)
  if (/^(zalo\.me|fb\.com|facebook\.com|instagram\.com|www\.)/i.test(cleaned)) {
    const href = `https://${cleaned}`;
    const label = /^zalo\.me/i.test(cleaned) ? 'Nhắn Zalo' : 'Liên hệ Studio';
    return {
      href,
      label,
      displayText: cleaned,
      external: true,
    };
  }

  // Email
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
    return {
      href: `mailto:${cleaned}`,
      label: 'Gửi Email',
      displayText: cleaned,
      external: false,
    };
  }

  // @instagram handle
  if (/^@[a-zA-Z0-9._]{2,30}$/.test(cleaned)) {
    return {
      href: `https://instagram.com/${cleaned.slice(1)}`,
      label: 'Instagram',
      displayText: cleaned,
      external: true,
    };
  }

  // Vietnamese / International phone number (also works cleanly with Zalo or tel:)
  const digits = cleaned.replace(/[\s().-]/g, '');
  if (/^\+?[0-9]{8,14}$/.test(digits)) {
    const vnZalo = digits.startsWith('+84')
      ? `0${digits.slice(3)}`
      : digits.startsWith('84') && digits.length >= 10
        ? `0${digits.slice(2)}`
        : digits;
    if (/^0[0-9]{8,10}$/.test(vnZalo)) {
      return {
        href: `https://zalo.me/${vnZalo}`,
        label: `Zalo ${vnZalo}`,
        displayText: cleaned,
        external: true,
      };
    }
    return {
      href: `tel:${digits}`,
      label: `Gọi ${cleaned}`,
      displayText: cleaned,
      external: false,
    };
  }

  return null;
}

export function resolveEffectiveWatermarkText(session: {
  watermark_enabled?: boolean | null;
  watermark_text?: string | null;
  brand_name?: string | null;
}): string {
  const explicit = (session.watermark_text ?? '').trim();
  if (explicit) return explicit;
  const brand = (session.brand_name ?? '').trim();
  if (brand) return brand;
  return 'ShotDropVN';
}

function loadBlobToImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = window.URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      window.URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      window.URL.revokeObjectURL(url);
      reject(new Error('Không thể đọc ảnh để đóng watermark'));
    };
    img.src = url;
  });
}

/**
 * Composites an editorial photographer watermark directly onto a high-res photo Blob
 * prior to Download, iOS Save Sheet, or Batch ZIP export.
 */
export async function applyWatermarkToBlob(
  sourceBlob: Blob,
  filename: string,
  config: WatermarkConfig
): Promise<{ blob: Blob; file: File }> {
  const cleanText = config.text.trim();
  if (!config.enabled || !cleanText || typeof document === 'undefined') {
    const file = new File([sourceBlob], filename, {
      type: sourceBlob.type || 'image/jpeg',
      lastModified: Date.now(),
    });
    return { blob: sourceBlob, file };
  }

  const img = await loadBlobToImage(sourceBlob);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const file = new File([sourceBlob], filename, {
      type: sourceBlob.type || 'image/jpeg',
      lastModified: Date.now(),
    });
    return { blob: sourceBlob, file };
  }

  ctx.drawImage(img, 0, 0, w, h);

  const minSide = Math.min(w, h);
  const maxSide = Math.max(w, h);
  const fontSize = Math.max(18, Math.round(minSide * 0.032));
  const padX = Math.max(20, Math.round(minSide * 0.034));
  const padY = Math.max(18, Math.round(minSide * 0.03));

  ctx.save();
  ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.textBaseline = 'bottom';

  if (config.position === 'tiled') {
    const tileFontSize = Math.max(18, Math.round(minSide * 0.036));
    ctx.font = `700 ${tileFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
    ctx.shadowBlur = Math.max(4, Math.round(tileFontSize * 0.22));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1;

    ctx.translate(w / 2, h / 2);
    ctx.rotate(-Math.PI / 6);

    const stepX = Math.max(
      ctx.measureText(cleanText).width + tileFontSize * 3.2,
      minSide * 0.38
    );
    const stepY = Math.max(tileFontSize * 4.5, minSide * 0.24);
    const span = maxSide * 1.3;

    for (let y = -span; y <= span; y += stepY) {
      for (let x = -span; x <= span; x += stepX) {
        ctx.fillText(cleanText, x, y);
      }
    }
  } else {
    // Crisp editorial pill-free corner/center signature with soft contrast halo
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = Math.max(6, Math.round(fontSize * 0.35));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(1, Math.round(fontSize * 0.08));

    let x = w - padX;
    if (config.position === 'bottom-left') {
      ctx.textAlign = 'left';
      x = padX;
    } else if (config.position === 'bottom-center') {
      ctx.textAlign = 'center';
      x = w / 2;
    } else {
      ctx.textAlign = 'right';
      x = w - padX;
    }

    const y = h - padY;
    ctx.fillText(cleanText, x, y, Math.max(120, w - padX * 2));
  }

  ctx.restore();

  const outMime =
    sourceBlob.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const renderedBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(
      (b) => resolve(b),
      outMime,
      outMime === 'image/jpeg' ? 0.94 : undefined
    )
  );

  const finalBlob = renderedBlob ?? sourceBlob;
  const finalFile = new File([finalBlob], filename, {
    type: finalBlob.type || outMime,
    lastModified: Date.now(),
  });
  return { blob: finalBlob, file: finalFile };
}
