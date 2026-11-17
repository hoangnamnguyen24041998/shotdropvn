import { decode, encode } from 'base64-arraybuffer';
import * as FileSystem from 'expo-file-system/legacy';
import { getBackendConfig, type MediaCodecMode } from '../config/backendConfig';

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

export interface EncodedMediaPayload {
  bytes: Uint8Array;
  arrayBuffer: ArrayBuffer;
  base64: string;
  uploadContentType: string;
  originalMimeType: string;
  codecMode: MediaCodecMode;
  wasEncoded: boolean;
}

export interface DecodedMediaResult {
  bytes: Uint8Array;
  mimeType: string;
  extension: string;
  wasEncoded: boolean;
}

export function guessImageContentType(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.heic')) return 'image/heic';
  if (lower.endsWith('.heif')) return 'image/heif';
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
 * Encodes raw image bytes into SDX1 container when codec.mode === 'sdx-v1',
 * or returns raw bytes directly when codec.mode === 'none'.
 */
export function encodeMediaBytes(
  rawBytes: Uint8Array,
  originalMimeType: string,
  overrideMode?: MediaCodecMode,
  overrideSecret?: string
): { bytes: Uint8Array; wasEncoded: boolean; codecMode: MediaCodecMode } {
  const cfg = getBackendConfig();
  const mode = overrideMode ?? cfg.codec.mode;
  const secret = overrideSecret ?? cfg.codec.secret;

  if (mode === 'none') {
    return { bytes: rawBytes, wasEncoded: false, codecMode: 'none' };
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

  return { bytes: out, wasEncoded: true, codecMode: 'sdx-v1' };
}

/**
 * Encodes base64 image file data for upload according to backendConfig.codec.
 */
export function encodeBase64ForUpload(
  rawBase64: string,
  filename: string
): EncodedMediaPayload {
  const cfg = getBackendConfig();
  const originalMimeType = guessImageContentType(filename);
  const rawBuffer = decode(rawBase64);
  const rawBytes = new Uint8Array(rawBuffer);

  const { bytes, wasEncoded, codecMode } = encodeMediaBytes(
    rawBytes,
    originalMimeType
  );
  const exactBuffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;

  return {
    bytes,
    arrayBuffer: exactBuffer,
    base64: wasEncoded ? encode(exactBuffer) : rawBase64,
    uploadContentType: wasEncoded
      ? cfg.codec.encodedUploadMimeType || originalMimeType
      : originalMimeType,
    originalMimeType,
    codecMode,
    wasEncoded,
  };
}

/**
 * Decodes SDX1-encoded bytes back into original image bytes.
 * Raw unencoded image payloads pass through untouched.
 */
export function decodeMediaBytes(
  inputBytes: Uint8Array,
  overrideSecret?: string,
  fallbackUrl = ''
): DecodedMediaResult {
  if (!isSdxEncodedBytes(inputBytes)) {
    const fallbackMime = guessImageContentType(fallbackUrl);
    return {
      bytes: inputBytes,
      mimeType: fallbackMime,
      extension: CODE_TO_MIME[MIME_TO_CODE[fallbackMime] ?? 1].ext,
      wasEncoded: false,
    };
  }

  const secret = overrideSecret ?? getBackendConfig().codec.secret;
  const mimeMeta = CODE_TO_MIME[inputBytes[5]] ?? CODE_TO_MIME[1];
  const expectedLen =
    (inputBytes[10] |
      (inputBytes[11] << 8) |
      (inputBytes[12] << 16) |
      (inputBytes[13] << 24)) >>>
    0;

  const payloadLength = inputBytes.length - HEADER_SIZE;
  if (expectedLen !== payloadLength) {
    throw new Error('Dữ liệu ảnh mã hoá không hợp lệ (sai kích thước).');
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
    mimeType: mimeMeta.mimeType,
    extension: mimeMeta.ext,
    wasEncoded: true,
  };
}

const decodedLocalUriCache = new Map<string, string>();

/**
 * Downloads a remote photo URL and decodes SDX1 payload into a cached local file URI
 * so React Native <Image> can render restored encoded photos after app restart.
 */
export async function resolveRemotePhotoUriForDisplay(
  remoteUrl: string,
  cacheKey: string
): Promise<string> {
  if (!remoteUrl.startsWith('http://') && !remoteUrl.startsWith('https://')) {
    return remoteUrl;
  }

  const cached = decodedLocalUriCache.get(remoteUrl);
  if (cached) return cached;

  try {
    const res = await fetch(remoteUrl);
    if (!res.ok) return remoteUrl;
    const buffer = await res.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (!isSdxEncodedBytes(bytes)) {
      decodedLocalUriCache.set(remoteUrl, remoteUrl);
      return remoteUrl;
    }

    const decoded = decodeMediaBytes(bytes, undefined, remoteUrl);
    const exactBuf = decoded.bytes.buffer.slice(
      decoded.bytes.byteOffset,
      decoded.bytes.byteOffset + decoded.bytes.byteLength
    ) as ArrayBuffer;
    const base64 = encode(exactBuf);
    const safeKey = cacheKey.replace(/[^a-zA-Z0-9_-]/g, '_');
    const targetPath = `${FileSystem.cacheDirectory ?? ''}shotdrop_decoded_${safeKey}.${decoded.extension}`;
    await FileSystem.writeAsStringAsync(targetPath, base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
    decodedLocalUriCache.set(remoteUrl, targetPath);
    return targetPath;
  } catch {
    return remoteUrl;
  }
}
