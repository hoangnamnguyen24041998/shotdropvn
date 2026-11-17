import { webBackendConfig, type MediaCodecMode } from '../config/backendConfig';

// 14-byte header: "SDX1" (4) + version (1) + mimeCode (1) + salt (4) + originalLengthLE (4)
const MAGIC = [0x53, 0x44, 0x58, 0x31] as const;
const FORMAT_VERSION = 1;
const HEADER_SIZE = 14;

const MIME_TO_CODE: Record<string, number> = {
  'image/jpeg': 1,
  'image/png': 2,
  'image/webp': 3,
  'image/heic': 4,
  'image/heif': 5,
};

const CODE_TO_MIME: Record<number, { mimeType: string; ext: string }> = {
  1: { mimeType: 'image/jpeg', ext: 'jpg' },
  2: { mimeType: 'image/png', ext: 'png' },
  3: { mimeType: 'image/webp', ext: 'webp' },
  4: { mimeType: 'image/heic', ext: 'heic' },
  5: { mimeType: 'image/heif', ext: 'heif' },
};

export interface DecodedBytesResult {
  bytes: Uint8Array;
  mimeType: string;
  extension: string;
  wasEncoded: boolean;
}

export interface ResolvedMediaAsset {
  sourceUrl: string;
  objectUrl: string;
  blob: Blob;
  file: File;
  mimeType: string;
  extension: string;
  wasEncoded: boolean;
}

function guessMimeFromUrl(url: string, headerType?: string | null): string {
  const validHeader =
    headerType &&
    headerType.toLowerCase().startsWith('image/') &&
    headerType.toLowerCase() !== 'image/*'
      ? headerType.toLowerCase()
      : '';
  const cleanUrl = url.split('?')[0].toLowerCase();

  if (validHeader.includes('png') || cleanUrl.endsWith('.png')) return 'image/png';
  if (validHeader.includes('webp') || cleanUrl.endsWith('.webp')) return 'image/webp';
  if (validHeader.includes('heic') || cleanUrl.endsWith('.heic')) return 'image/heic';
  if (validHeader.includes('heif') || cleanUrl.endsWith('.heif')) return 'image/heif';
  return 'image/jpeg';
}

function hashSecretFnv1a(secret: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < secret.length; i++) {
    hash ^= secret.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash || 0x9e3779b9;
}

function applyKeystreamXor(
  src: Uint8Array,
  dst: Uint8Array,
  srcOffset: number,
  dstOffset: number,
  length: number,
  secret: string,
  salt0: number,
  salt1: number,
  salt2: number,
  salt3: number
): void {
  const saltWord =
    (salt0 | (salt1 << 8) | (salt2 << 16) | (salt3 << 24)) >>> 0;
  let state = (hashSecretFnv1a(secret) ^ saltWord) >>> 0;
  if (state === 0) state = 0x9e3779b9;

  let i = 0;
  while (i + 3 < length) {
    state ^= (state << 13) >>> 0;
    state ^= state >>> 17;
    state ^= (state << 5) >>> 0;
    state = state >>> 0;

    dst[dstOffset + i] = src[srcOffset + i] ^ (state & 0xff);
    dst[dstOffset + i + 1] = src[srcOffset + i + 1] ^ ((state >>> 8) & 0xff);
    dst[dstOffset + i + 2] = src[srcOffset + i + 2] ^ ((state >>> 16) & 0xff);
    dst[dstOffset + i + 3] = src[srcOffset + i + 3] ^ ((state >>> 24) & 0xff);
    i += 4;
  }

  if (i < length) {
    state ^= (state << 13) >>> 0;
    state ^= state >>> 17;
    state ^= (state << 5) >>> 0;
    state = state >>> 0;
    let shift = 0;
    while (i < length) {
      dst[dstOffset + i] = src[srcOffset + i] ^ ((state >>> shift) & 0xff);
      i += 1;
      shift += 8;
    }
  }
}

export function isSdxEncodedBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= HEADER_SIZE &&
    bytes[0] === MAGIC[0] &&
    bytes[1] === MAGIC[1] &&
    bytes[2] === MAGIC[2] &&
    bytes[3] === MAGIC[3] &&
    bytes[4] === FORMAT_VERSION
  );
}

/**
 * Encodes raw bytes into SDX1 binary format (mirrors mobile mediaCodec.ts).
 */
export function encodeMediaBytes(
  rawBytes: Uint8Array,
  originalMimeType: string,
  overrideMode?: MediaCodecMode,
  overrideSecret?: string
): { bytes: Uint8Array; wasEncoded: boolean } {
  const mode = overrideMode ?? webBackendConfig.codec.mode;
  const secret = overrideSecret ?? webBackendConfig.codec.secret;
  if (mode === 'none') {
    return { bytes: rawBytes, wasEncoded: false };
  }

  const salt0 = Math.floor(Math.random() * 256) & 0xff;
  const salt1 = Math.floor(Math.random() * 256) & 0xff;
  const salt2 = Math.floor(Math.random() * 256) & 0xff;
  const salt3 = Math.floor(Math.random() * 256) & 0xff;

  const out = new Uint8Array(HEADER_SIZE + rawBytes.length);
  out[0] = MAGIC[0];
  out[1] = MAGIC[1];
  out[2] = MAGIC[2];
  out[3] = MAGIC[3];
  out[4] = FORMAT_VERSION;
  out[5] = MIME_TO_CODE[originalMimeType] ?? 1;
  out[6] = salt0;
  out[7] = salt1;
  out[8] = salt2;
  out[9] = salt3;

  const len = rawBytes.length >>> 0;
  out[10] = len & 0xff;
  out[11] = (len >>> 8) & 0xff;
  out[12] = (len >>> 16) & 0xff;
  out[13] = (len >>> 24) & 0xff;

  applyKeystreamXor(
    rawBytes,
    out,
    0,
    HEADER_SIZE,
    rawBytes.length,
    secret,
    salt0,
    salt1,
    salt2,
    salt3
  );

  return { bytes: out, wasEncoded: true };
}

/**
 * Decodes SDX1 payload into original image bytes. Legacy unencoded files pass straight through.
 */
export function decodeMediaBytes(
  inputBytes: Uint8Array,
  fallbackUrl = '',
  headerMime?: string | null,
  overrideSecret?: string
): DecodedBytesResult {
  if (!isSdxEncodedBytes(inputBytes)) {
    const mimeType = guessMimeFromUrl(fallbackUrl, headerMime);
    const meta = CODE_TO_MIME[MIME_TO_CODE[mimeType] ?? 1];
    return {
      bytes: inputBytes,
      mimeType,
      extension: meta.ext,
      wasEncoded: false,
    };
  }

  const secret = overrideSecret ?? webBackendConfig.codec.secret;
  const meta = CODE_TO_MIME[inputBytes[5]] ?? CODE_TO_MIME[1];
  const expectedLen =
    (inputBytes[10] |
      (inputBytes[11] << 8) |
      (inputBytes[12] << 16) |
      (inputBytes[13] << 24)) >>>
    0;

  const payloadLength = inputBytes.length - HEADER_SIZE;
  if (expectedLen !== payloadLength) {
    throw new Error('Encoded image payload checksum/length mismatch');
  }

  const out = new Uint8Array(payloadLength);
  applyKeystreamXor(
    inputBytes,
    out,
    HEADER_SIZE,
    0,
    payloadLength,
    secret,
    inputBytes[6],
    inputBytes[7],
    inputBytes[8],
    inputBytes[9]
  );

  return {
    bytes: out,
    mimeType: meta.mimeType,
    extension: meta.ext,
    wasEncoded: true,
  };
}

const resolvedCache = new Map<string, ResolvedMediaAsset>();
const inFlightCache = new Map<string, Promise<ResolvedMediaAsset>>();

export function getCachedDecodedMedia(
  sourceUrl: string
): ResolvedMediaAsset | undefined {
  return resolvedCache.get(sourceUrl);
}

/**
 * Fetches, decodes (if SDX1), caches Blob + File + ObjectURL so Grid, Lightbox,
 * and Download/iOS Share all reuse one single decoded network payload.
 */
export async function resolveDecodedMedia(
  sourceUrl: string,
  preferredFilename = 'shotdrop_photo.jpg'
): Promise<ResolvedMediaAsset> {
  const cached = resolvedCache.get(sourceUrl);
  if (cached) return cached;

  const existingPromise = inFlightCache.get(sourceUrl);
  if (existingPromise) return existingPromise;

  const task = (async (): Promise<ResolvedMediaAsset> => {
    const res = await fetch(sourceUrl, { mode: 'cors' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const headerMime = res.headers.get('content-type');
    const arrayBuffer = await res.arrayBuffer();
    const rawBytes = new Uint8Array(arrayBuffer);
    const decoded = decodeMediaBytes(rawBytes, sourceUrl, headerMime);

    const exactBytes = decoded.bytes.buffer.slice(
      decoded.bytes.byteOffset,
      decoded.bytes.byteOffset + decoded.bytes.byteLength
    ) as ArrayBuffer;
    const blob = new Blob([exactBytes], { type: decoded.mimeType });
    const baseName = preferredFilename
      .replace(/\.(jpe?g|png|webp|heic|heif|sdx)$/i, '')
      .replace(/[^a-zA-Z0-9._-]/g, '_');
    const finalName = `${baseName || 'shotdrop_photo'}.${decoded.extension}`;
    const file = new File([blob], finalName, {
      type: decoded.mimeType,
      lastModified: Date.now(),
    });
    const objectUrl = window.URL.createObjectURL(blob);

    const asset: ResolvedMediaAsset = {
      sourceUrl,
      objectUrl,
      blob,
      file,
      mimeType: decoded.mimeType,
      extension: decoded.extension,
      wasEncoded: decoded.wasEncoded,
    };

    // Bound cache size cleanly
    if (resolvedCache.size > 160) {
      const oldestKey = resolvedCache.keys().next().value;
      if (oldestKey) {
        const old = resolvedCache.get(oldestKey);
        if (old) window.URL.revokeObjectURL(old.objectUrl);
        resolvedCache.delete(oldestKey);
      }
    }
    resolvedCache.set(sourceUrl, asset);
    return asset;
  })();

  inFlightCache.set(sourceUrl, task);
  try {
    return await task;
  } finally {
    inFlightCache.delete(sourceUrl);
  }
}
