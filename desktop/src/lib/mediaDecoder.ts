const MAGIC = [0x53, 0x44, 0x58, 0x31] as const; // "SDX1"
const FORMAT_VERSION = 1;
const HEADER_SIZE = 14;
const DEFAULT_SECRET = 'shotdrop-sdx-v1-2026';

const MIME_TO_CODE: Record<string, number> = {
  'image/jpeg': 1,
  'image/png': 2,
  'image/webp': 3,
  'image/heic': 4,
  'image/heif': 5,
};

const CODE_TO_MIME: Record<number, string> = {
  1: 'image/jpeg',
  2: 'image/png',
  3: 'image/webp',
  4: 'image/heic',
  5: 'image/heif',
};

function hashSecretFnv1a(secret: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < secret.length; i++) {
    hash ^= secret.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash || 0x9e3779b9;
}

function xorKeystream(
  src: Uint8Array,
  dst: Uint8Array,
  srcOffset: number,
  dstOffset: number,
  len: number,
  secret: string,
  salt0: number,
  salt1: number,
  salt2: number,
  salt3: number
): void {
  const saltWord = (salt0 | (salt1 << 8) | (salt2 << 16) | (salt3 << 24)) >>> 0;
  let state = (hashSecretFnv1a(secret) ^ saltWord) >>> 0;
  if (state === 0) state = 0x9e3779b9;

  let i = 0;
  while (i + 3 < len) {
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
  if (i < len) {
    state ^= (state << 13) >>> 0;
    state ^= state >>> 17;
    state ^= (state << 5) >>> 0;
    state = state >>> 0;
    let shift = 0;
    while (i < len) {
      dst[dstOffset + i] = src[srcOffset + i] ^ ((state >>> shift) & 0xff);
      i += 1;
      shift += 8;
    }
  }
}

export function isSdxEncoded(bytes: Uint8Array): boolean {
  return (
    bytes.length >= HEADER_SIZE &&
    bytes[0] === MAGIC[0] &&
    bytes[1] === MAGIC[1] &&
    bytes[2] === MAGIC[2] &&
    bytes[3] === MAGIC[3] &&
    bytes[4] === FORMAT_VERSION
  );
}

export function encodeSdxBytes(rawBytes: Uint8Array, mimeType: string): Uint8Array {
  const s0 = Math.floor(Math.random() * 256) & 0xff;
  const s1 = Math.floor(Math.random() * 256) & 0xff;
  const s2 = Math.floor(Math.random() * 256) & 0xff;
  const s3 = Math.floor(Math.random() * 256) & 0xff;
  const out = new Uint8Array(HEADER_SIZE + rawBytes.length);
  out[0] = MAGIC[0];
  out[1] = MAGIC[1];
  out[2] = MAGIC[2];
  out[3] = MAGIC[3];
  out[4] = FORMAT_VERSION;
  out[5] = MIME_TO_CODE[mimeType] ?? 1;
  out[6] = s0;
  out[7] = s1;
  out[8] = s2;
  out[9] = s3;
  const len = rawBytes.length >>> 0;
  out[10] = len & 0xff;
  out[11] = (len >>> 8) & 0xff;
  out[12] = (len >>> 16) & 0xff;
  out[13] = (len >>> 24) & 0xff;
  xorKeystream(rawBytes, out, 0, HEADER_SIZE, rawBytes.length, DEFAULT_SECRET, s0, s1, s2, s3);
  return out;
}

const MAX_DECODED_CACHE_ENTRIES = 200;
const decodedUrlCache = new Map<string, string>();
const inFlightDecodes = new Map<string, Promise<string>>();

function revokeIfBlobUrl(url: string | undefined): void {
  if (url && url.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore revoke failure
    }
  }
}

function setCacheEntry(imageUrl: string, resolvedUrl: string): void {
  const existing = decodedUrlCache.get(imageUrl);
  if (existing && existing !== resolvedUrl) {
    revokeIfBlobUrl(existing);
  }
  decodedUrlCache.delete(imageUrl);
  decodedUrlCache.set(imageUrl, resolvedUrl);

  while (decodedUrlCache.size > MAX_DECODED_CACHE_ENTRIES) {
    const oldestKey = decodedUrlCache.keys().next().value;
    if (!oldestKey) break;
    const evicted = decodedUrlCache.get(oldestKey);
    decodedUrlCache.delete(oldestKey);
    revokeIfBlobUrl(evicted);
  }
}

export function getCachedPhotoUrl(imageUrl: string): string | null {
  const cached = decodedUrlCache.get(imageUrl);
  if (!cached) return null;
  // Refresh LRU recency
  decodedUrlCache.delete(imageUrl);
  decodedUrlCache.set(imageUrl, cached);
  return cached;
}

export function revokePhotoObjectUrl(imageUrl: string): void {
  const cached = decodedUrlCache.get(imageUrl);
  decodedUrlCache.delete(imageUrl);
  revokeIfBlobUrl(cached);
}

export function clearPhotoObjectUrlCache(): void {
  for (const url of decodedUrlCache.values()) {
    revokeIfBlobUrl(url);
  }
  decodedUrlCache.clear();
}

export async function resolvePhotoObjectUrl(imageUrl: string): Promise<string> {
  const cached = getCachedPhotoUrl(imageUrl);
  if (cached) return cached;

  const existingPromise = inFlightDecodes.get(imageUrl);
  if (existingPromise) return existingPromise;

  const task = (async () => {
    try {
      const res = await fetch(imageUrl);
      if (!res.ok) return imageUrl;
      const buf = new Uint8Array(await res.arrayBuffer());
      if (!isSdxEncoded(buf)) {
        setCacheEntry(imageUrl, imageUrl);
        return imageUrl;
      }

      const mime = CODE_TO_MIME[buf[5]] ?? 'image/jpeg';
      const expectedLen =
        (buf[10] | (buf[11] << 8) | (buf[12] << 16) | (buf[13] << 24)) >>> 0;
      const payloadLen = Math.min(expectedLen, buf.length - HEADER_SIZE);
      const out = new Uint8Array(payloadLen);
      xorKeystream(
        buf,
        out,
        HEADER_SIZE,
        0,
        payloadLen,
        DEFAULT_SECRET,
        buf[6],
        buf[7],
        buf[8],
        buf[9]
      );
      const blobUrl = URL.createObjectURL(new Blob([out], { type: mime }));
      setCacheEntry(imageUrl, blobUrl);
      return blobUrl;
    } catch {
      return imageUrl;
    } finally {
      inFlightDecodes.delete(imageUrl);
    }
  })();

  inFlightDecodes.set(imageUrl, task);
  return task;
}
