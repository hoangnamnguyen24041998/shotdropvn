export interface PreparedImageFile {
  file: File;
  filename: string;
  mimeType: string;
}

/**
 * Detects iPhone, iPad, iPod, and modern iPadOS (which reports a Macintosh UA with multi-touch).
 */
export function detectAppleTouchDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  return /Macintosh/i.test(ua) && (navigator.maxTouchPoints ?? 0) > 1;
}

/**
 * Normalizes MIME type and extension so iOS Share Sheet recognizes the payload
 * as a Photo (showing "Save Image" / "Lưu ảnh") rather than a generic file.
 */
export function inferImageMimeAndExt(
  url: string,
  blobType?: string
): { mimeType: string; ext: string } {
  const cleanUrl = url.split('?')[0].toLowerCase();
  const validMime =
    blobType &&
    blobType.toLowerCase().startsWith('image/') &&
    blobType.toLowerCase() !== 'image/*'
      ? blobType.toLowerCase()
      : '';

  if (validMime.includes('png') || cleanUrl.endsWith('.png')) {
    return { mimeType: 'image/png', ext: 'png' };
  }
  if (validMime.includes('webp') || cleanUrl.endsWith('.webp')) {
    return { mimeType: 'image/webp', ext: 'webp' };
  }
  if (validMime.includes('heic') || cleanUrl.endsWith('.heic')) {
    return { mimeType: 'image/heic', ext: 'heic' };
  }
  if (validMime.includes('heif') || cleanUrl.endsWith('.heif')) {
    return { mimeType: 'image/heif', ext: 'heif' };
  }
  return { mimeType: 'image/jpeg', ext: 'jpg' };
}

export function normalizeDownloadFilename(
  rawName: string | undefined,
  ext: string,
  fallbackBase = 'shotdrop_photo'
): string {
  const base = (rawName || fallbackBase)
    .replace(/\.(jpe?g|png|webp|heic|heif)$/i, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${base || fallbackBase}.${ext}`;
}

export async function prepareShareableImageFile(
  imageUrl: string,
  preferredFilename?: string
): Promise<PreparedImageFile> {
  const res = await fetch(imageUrl, { mode: 'cors' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const rawBlob = await res.blob();
  const { mimeType, ext } = inferImageMimeAndExt(imageUrl, rawBlob.type);
  const filename = normalizeDownloadFilename(preferredFilename, ext);
  const typedBlob =
    rawBlob.type === mimeType
      ? rawBlob
      : new Blob([rawBlob], { type: mimeType });
  const file = new File([typedBlob], filename, {
    type: mimeType,
    lastModified: Date.now(),
  });
  return { file, filename, mimeType };
}

export function canShareImageFiles(files: File[]): boolean {
  if (typeof navigator === 'undefined' || files.length === 0) return false;
  if (typeof navigator.share !== 'function') return false;
  if (typeof navigator.canShare !== 'function') return true;
  try {
    return navigator.canShare({ files });
  } catch {
    return false;
  }
}

export function triggerBlobDownload(
  blobOrUrl: Blob | string,
  filename: string
): void {
  const isBlob = typeof blobOrUrl !== 'string';
  const href = isBlob ? window.URL.createObjectURL(blobOrUrl) : blobOrUrl;
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (isBlob) {
    setTimeout(() => window.URL.revokeObjectURL(href), 1500);
  }
}
