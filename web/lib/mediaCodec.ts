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

export type MediaLoadPriority = 'high' | 'normal' | 'low';

export interface DecodedBytesResult {
  bytes: Uint8Array;
  mimeType: string;
  extension: string;
  wasEncoded: boolean;
}

export interface ResolvedMediaAsset {
  sourceUrl: string;
  objectUrl: string;
  /** Lightweight downscaled WebP/JPEG URL for smooth low-RAM grid rendering */
  previewUrl?: string;
  blob: Blob;
  file: File;
  mimeType: string;
  extension: string;
  wasEncoded: boolean;
}

export interface ResolveMediaOptions {
  priority?: MediaLoadPriority;
  signal?: AbortSignal;
  /** Generate a lightweight downscaled preview URL for grid tiles (default: true) */
  generatePreview?: boolean;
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
 * Decodes SDX1 payload into original image bytes (synchronous fallback).
 * Legacy unencoded files pass straight through.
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

  // In-place decode into a single tightly-sized buffer (no extra .slice() copy needed)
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

// ============================================================================
// Web Worker Pool for Zero-Copy Off-Main-Thread SDX1 Decoding
// ============================================================================

const WORKER_SCRIPT = `
const HEADER_SIZE = 14;
const CODE_TO_MIME = {
  1: { mimeType: 'image/jpeg', ext: 'jpg' },
  2: { mimeType: 'image/png', ext: 'png' },
  3: { mimeType: 'image/webp', ext: 'webp' },
  4: { mimeType: 'image/heic', ext: 'heic' },
  5: { mimeType: 'image/heif', ext: 'heif' },
};

function hashSecretFnv1a(secret) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < secret.length; i++) {
    hash ^= secret.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash || 0x9e3779b9;
}

self.onmessage = function (ev) {
  const { id, buffer, secret } = ev.data;
  try {
    const bytes = new Uint8Array(buffer);
    const isSdx =
      bytes.length >= HEADER_SIZE &&
      bytes[0] === 0x53 &&
      bytes[1] === 0x44 &&
      bytes[2] === 0x58 &&
      bytes[3] === 0x31 &&
      bytes[4] === 1;

    if (!isSdx) {
      self.postMessage({ id, ok: true, wasEncoded: false, buffer }, [buffer]);
      return;
    }

    const meta = CODE_TO_MIME[bytes[5]] || CODE_TO_MIME[1];
    const expectedLen =
      (bytes[10] | (bytes[11] << 8) | (bytes[12] << 16) | (bytes[13] << 24)) >>> 0;
    const payloadLength = bytes.length - HEADER_SIZE;
    if (expectedLen !== payloadLength) {
      self.postMessage({ id, ok: false, error: 'Encoded image payload checksum/length mismatch' });
      return;
    }

    const saltWord = (bytes[6] | (bytes[7] << 8) | (bytes[8] << 16) | (bytes[9] << 24)) >>> 0;
    let state = (hashSecretFnv1a(secret) ^ saltWord) >>> 0;
    if (state === 0) state = 0x9e3779b9;

    const out = new Uint8Array(payloadLength);
    let i = 0;
    while (i + 3 < payloadLength) {
      state ^= (state << 13) >>> 0;
      state ^= state >>> 17;
      state ^= (state << 5) >>> 0;
      state = state >>> 0;

      out[i] = bytes[HEADER_SIZE + i] ^ (state & 0xff);
      out[i + 1] = bytes[HEADER_SIZE + i + 1] ^ ((state >>> 8) & 0xff);
      out[i + 2] = bytes[HEADER_SIZE + i + 2] ^ ((state >>> 16) & 0xff);
      out[i + 3] = bytes[HEADER_SIZE + i + 3] ^ ((state >>> 24) & 0xff);
      i += 4;
    }
    if (i < payloadLength) {
      state ^= (state << 13) >>> 0;
      state ^= state >>> 17;
      state ^= (state << 5) >>> 0;
      state = state >>> 0;
      let shift = 0;
      while (i < payloadLength) {
        out[i] = bytes[HEADER_SIZE + i] ^ ((state >>> shift) & 0xff);
        i += 1;
        shift += 8;
      }
    }

    const outBuf = out.buffer;
    self.postMessage(
      {
        id,
        ok: true,
        wasEncoded: true,
        mimeType: meta.mimeType,
        extension: meta.ext,
        buffer: outBuf,
      },
      [outBuf]
    );
  } catch (err) {
    self.postMessage({ id, ok: false, error: err && err.message ? err.message : 'Worker decode failed' });
  }
};
`;

interface WorkerDecodeResponse {
  id: number;
  ok: boolean;
  wasEncoded?: boolean;
  mimeType?: string;
  extension?: string;
  buffer?: ArrayBuffer;
  error?: string;
}

class SdxWorkerPool {
  private workers: Worker[] = [];
  private nextWorkerIdx = 0;
  private nextJobId = 1;
  private pending = new Map<
    number,
    { resolve: (r: WorkerDecodeResponse) => void; reject: (e: Error) => void }
  >();
  private initialized = false;
  private workerScriptUrl: string | null = null;

  private ensureInit(): boolean {
    if (this.initialized) return this.workers.length > 0;
    this.initialized = true;
    if (typeof window === 'undefined' || typeof Worker === 'undefined') {
      return false;
    }
    try {
      const blob = new Blob([WORKER_SCRIPT], { type: 'application/javascript' });
      this.workerScriptUrl = window.URL.createObjectURL(blob);
      const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2;
      const count = Math.max(2, Math.min(4, Math.floor(cores / 2) || 2));
      for (let i = 0; i < count; i++) {
        const w = new Worker(this.workerScriptUrl);
        w.onmessage = (ev: MessageEvent<WorkerDecodeResponse>) => {
          const msg = ev.data;
          const job = this.pending.get(msg.id);
          if (!job) return;
          this.pending.delete(msg.id);
          if (msg.ok) {
            job.resolve(msg);
          } else {
            job.reject(new Error(msg.error || 'SDX1 worker decode error'));
          }
        };
        w.onerror = () => {
          // Reject any pending jobs gracefully on unexpected worker crash
          for (const [id, job] of this.pending.entries()) {
            job.reject(new Error('SDX1 worker encountered an error'));
            this.pending.delete(id);
          }
        };
        this.workers.push(w);
      }
      return this.workers.length > 0;
    } catch {
      this.workers = [];
      return false;
    }
  }

  async decodeBuffer(
    arrayBuffer: ArrayBuffer,
    sourceUrl: string,
    headerMime?: string | null
  ): Promise<{ buffer: ArrayBuffer; mimeType: string; extension: string; wasEncoded: boolean }> {
    const secret = webBackendConfig.codec.secret;
    if (this.ensureInit()) {
      const worker = this.workers[this.nextWorkerIdx % this.workers.length];
      this.nextWorkerIdx += 1;
      const id = this.nextJobId++;

      try {
        const resp = await new Promise<WorkerDecodeResponse>((resolve, reject) => {
          this.pending.set(id, { resolve, reject });
          worker.postMessage({ id, buffer: arrayBuffer, secret }, [arrayBuffer]);
        });
        if (resp.wasEncoded && resp.buffer && resp.mimeType && resp.extension) {
          return {
            buffer: resp.buffer,
            mimeType: resp.mimeType,
            extension: resp.extension,
            wasEncoded: true,
          };
        }
        const outBuf = resp.buffer ?? new ArrayBuffer(0);
        const mimeType = guessMimeFromUrl(sourceUrl, headerMime);
        const meta = CODE_TO_MIME[MIME_TO_CODE[mimeType] ?? 1];
        return {
          buffer: outBuf,
          mimeType,
          extension: meta.ext,
          wasEncoded: false,
        };
      } catch {
        // Fall through to synchronous decode only if buffer wasn't detached
        if (arrayBuffer.byteLength === 0) {
          throw new Error('Failed to decode media payload');
        }
      }
    }

    const rawBytes = new Uint8Array(arrayBuffer);
    const decoded = decodeMediaBytes(rawBytes, sourceUrl, headerMime);
    const exactBuf =
      decoded.bytes.byteOffset === 0 &&
      decoded.bytes.byteLength === decoded.bytes.buffer.byteLength
        ? (decoded.bytes.buffer as ArrayBuffer)
        : (decoded.bytes.buffer.slice(
            decoded.bytes.byteOffset,
            decoded.bytes.byteOffset + decoded.bytes.byteLength
          ) as ArrayBuffer);

    return {
      buffer: exactBuf,
      mimeType: decoded.mimeType,
      extension: decoded.extension,
      wasEncoded: decoded.wasEncoded,
    };
  }
}

const sdxWorkerPool = new SdxWorkerPool();

// ============================================================================
// Persistent Browser Cache (Cache API with bounded LRU size)
// ============================================================================

const DECODED_CACHE_NAME = 'shotdrop-decoded-media-v1';
const MAX_PERSISTENT_CACHE_ENTRIES = 80;
let persistentPruneScheduled = false;

async function readFromPersistentCache(
  sourceUrl: string
): Promise<{ blob: Blob; mimeType: string; extension: string; wasEncoded: boolean } | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(DECODED_CACHE_NAME);
    const matched = await cache.match(sourceUrl);
    if (!matched) return null;
    const blob = await matched.blob();
    if (blob.size === 0) return null;
    const mimeType =
      matched.headers.get('content-type') || guessMimeFromUrl(sourceUrl, null);
    const extension =
      matched.headers.get('x-shotdrop-ext') ||
      CODE_TO_MIME[MIME_TO_CODE[mimeType] ?? 1]?.ext ||
      'jpg';
    const wasEncoded = matched.headers.get('x-shotdrop-encoded') === '1';
    return { blob, mimeType, extension, wasEncoded };
  } catch {
    return null;
  }
}

function writeToPersistentCache(
  sourceUrl: string,
  blob: Blob,
  mimeType: string,
  extension: string,
  wasEncoded: boolean
): void {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  void (async () => {
    try {
      const cache = await window.caches.open(DECODED_CACHE_NAME);
      const response = new Response(blob, {
        status: 200,
        headers: {
          'Content-Type': mimeType,
          'Cache-Control': 'public, max-age=86400',
          'X-ShotDrop-Ext': extension,
          'X-ShotDrop-Encoded': wasEncoded ? '1' : '0',
        },
      });
      await cache.put(sourceUrl, response);

      if (!persistentPruneScheduled) {
        persistentPruneScheduled = true;
        window.setTimeout(() => {
          persistentPruneScheduled = false;
          void (async () => {
            try {
              const keys = await cache.keys();
              if (keys.length > MAX_PERSISTENT_CACHE_ENTRIES) {
                const excess = keys.length - MAX_PERSISTENT_CACHE_ENTRIES;
                for (let i = 0; i < excess; i++) {
                  await cache.delete(keys[i]);
                }
              }
            } catch {
              // Ignore pruning error
            }
          })();
        }, 3000);
      }
    } catch {
      // Ignore quota exceeded or private browsing Cache API restrictions
    }
  })();
}

// ============================================================================
// Lightweight Grid Preview Generator (OffscreenCanvas / Canvas 640px)
// ============================================================================

const GRID_PREVIEW_MAX_EDGE = 640;

async function createGridPreviewUrl(blob: Blob): Promise<string | undefined> {
  if (typeof window === 'undefined') return undefined;
  // Skip downscaling if file is already tiny (< 220 KB)
  if (blob.size < 220 * 1024) return undefined;

  try {
    if (typeof createImageBitmap !== 'function') return undefined;
    const bitmap = await createImageBitmap(blob);
    try {
      const { width, height } = bitmap;
      const maxDim = Math.max(width, height);
      if (maxDim <= GRID_PREVIEW_MAX_EDGE) {
        return undefined;
      }

      const scale = GRID_PREVIEW_MAX_EDGE / maxDim;
      const targetW = Math.max(1, Math.round(width * scale));
      const targetH = Math.max(1, Math.round(height * scale));

      let previewBlob: Blob | null = null;
      if (typeof OffscreenCanvas !== 'undefined') {
        const canvas = new OffscreenCanvas(targetW, targetH);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, targetW, targetH);
          try {
            previewBlob = await canvas.convertToBlob({
              type: 'image/webp',
              quality: 0.78,
            });
          } catch {
            previewBlob = await canvas.convertToBlob({
              type: 'image/jpeg',
              quality: 0.8,
            });
          }
        }
      } else {
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, targetW, targetH);
          previewBlob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.8)
          );
        }
      }

      if (previewBlob && previewBlob.size > 0 && previewBlob.size < blob.size * 0.75) {
        return window.URL.createObjectURL(previewBlob);
      }
      return undefined;
    } finally {
      bitmap.close();
    }
  } catch {
    return undefined;
  }
}

// ============================================================================
// Priority Concurrency Scheduler (prevents 60+ simultaneous DSLR fetches)
// ============================================================================

const PRIORITY_RANK: Record<MediaLoadPriority, number> = {
  high: 0,
  normal: 1,
  low: 2,
};

interface QueuedFetchJob {
  priority: MediaLoadPriority;
  seq: number;
  signal?: AbortSignal;
  run: () => Promise<void>;
  reject: (err: Error) => void;
}

function getMaxConcurrentFetches(): number {
  if (typeof navigator === 'undefined') return 4;
  const ua = navigator.userAgent || '';
  const isMobile = /iPhone|iPad|iPod|Android|Mobile/i.test(ua);
  return isMobile ? 4 : 6;
}

class MediaFetchScheduler {
  private queue: QueuedFetchJob[] = [];
  private activeCount = 0;
  private seqCounter = 0;

  enqueue<T>(
    priority: MediaLoadPriority,
    fn: () => Promise<T>,
    signal?: AbortSignal
  ): Promise<T> {
    if (signal?.aborted) {
      return Promise.reject(new DOMException('Aborted', 'AbortError'));
    }

    return new Promise<T>((resolve, reject) => {
      const job: QueuedFetchJob = {
        priority,
        seq: this.seqCounter++,
        signal,
        run: async () => {
          if (signal?.aborted) {
            reject(new DOMException('Aborted', 'AbortError'));
            return;
          }
          try {
            const val = await fn();
            resolve(val);
          } catch (err) {
            reject(err instanceof Error ? err : new Error(String(err)));
          }
        },
        reject: (err) => reject(err),
      };

      if (signal) {
        signal.addEventListener(
          'abort',
          () => {
            const idx = this.queue.indexOf(job);
            if (idx >= 0) {
              this.queue.splice(idx, 1);
              reject(new DOMException('Aborted', 'AbortError'));
            }
          },
          { once: true }
        );
      }

      this.queue.push(job);
      this.pump();
    });
  }

  private pump(): void {
    const limit = getMaxConcurrentFetches();
    while (this.activeCount < limit && this.queue.length > 0) {
      // Pick highest-priority (lowest rank), FIFO within same priority
      let bestIdx = 0;
      for (let i = 1; i < this.queue.length; i++) {
        const a = this.queue[i];
        const b = this.queue[bestIdx];
        const rankDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (rankDiff < 0 || (rankDiff === 0 && a.seq < b.seq)) {
          bestIdx = i;
        }
      }
      const next = this.queue.splice(bestIdx, 1)[0];
      if (next.signal?.aborted) {
        next.reject(new DOMException('Aborted', 'AbortError'));
        continue;
      }

      this.activeCount += 1;
      void next.run().finally(() => {
        this.activeCount -= 1;
        this.pump();
      });
    }
  }
}

const fetchScheduler = new MediaFetchScheduler();

// ============================================================================
// Public Media Cache & Resolution API
// ============================================================================

const resolvedCache = new Map<string, ResolvedMediaAsset>();
const inFlightCache = new Map<string, Promise<ResolvedMediaAsset>>();
const MAX_MEMORY_CACHE_ENTRIES = 120;

export function getCachedDecodedMedia(
  sourceUrl: string
): ResolvedMediaAsset | undefined {
  const hit = resolvedCache.get(sourceUrl);
  if (hit) {
    // Refresh LRU order
    resolvedCache.delete(sourceUrl);
    resolvedCache.set(sourceUrl, hit);
  }
  return hit;
}

function buildResolvedAsset(
  sourceUrl: string,
  preferredFilename: string,
  blob: Blob,
  mimeType: string,
  extension: string,
  wasEncoded: boolean,
  previewUrl?: string
): ResolvedMediaAsset {
  const baseName = preferredFilename
    .replace(/\.(jpe?g|png|webp|heic|heif|sdx)$/i, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_');
  const finalName = `${baseName || 'shotdrop_photo'}.${extension}`;
  const file = new File([blob], finalName, {
    type: mimeType,
    lastModified: Date.now(),
  });
  const objectUrl = window.URL.createObjectURL(blob);

  const asset: ResolvedMediaAsset = {
    sourceUrl,
    objectUrl,
    previewUrl,
    blob,
    file,
    mimeType,
    extension,
    wasEncoded,
  };

  if (resolvedCache.size >= MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = resolvedCache.keys().next().value;
    if (oldestKey) {
      const old = resolvedCache.get(oldestKey);
      if (old) {
        window.URL.revokeObjectURL(old.objectUrl);
        if (old.previewUrl) window.URL.revokeObjectURL(old.previewUrl);
      }
      resolvedCache.delete(oldestKey);
    }
  }
  resolvedCache.set(sourceUrl, asset);
  return asset;
}

/**
 * Fetches (via Priority Queue + Persistent Cache API), decodes SDX1 off-main-thread
 * (via Web Worker Pool), generates a lightweight grid preview, and caches Blob + File + ObjectURL
 * so Grid, Lightbox, and Download/iOS Share all reuse one single decoded payload.
 */
export async function resolveDecodedMedia(
  sourceUrl: string,
  preferredFilename = 'shotdrop_photo.jpg',
  options?: ResolveMediaOptions
): Promise<ResolvedMediaAsset> {
  const cached = getCachedDecodedMedia(sourceUrl);
  if (cached) return cached;

  const existingPromise = inFlightCache.get(sourceUrl);
  if (existingPromise) return existingPromise;

  const priority = options?.priority ?? 'normal';
  const signal = options?.signal;
  const shouldGeneratePreview = options?.generatePreview ?? true;

  const task = (async (): Promise<ResolvedMediaAsset> => {
    // 1. Check persistent browser Cache API first (instant ~0ms on reload / revisit)
    const persisted = await readFromPersistentCache(sourceUrl);
    if (persisted) {
      const previewUrl = shouldGeneratePreview
        ? await createGridPreviewUrl(persisted.blob)
        : undefined;
      return buildResolvedAsset(
        sourceUrl,
        preferredFilename,
        persisted.blob,
        persisted.mimeType,
        persisted.extension,
        persisted.wasEncoded,
        previewUrl
      );
    }

    // 2. Network fetch + off-main-thread Worker SDX1 decode inside Priority Scheduler
    const fetched = await fetchScheduler.enqueue(
      priority,
      async () => {
        const res = await fetch(sourceUrl, {
          mode: 'cors',
          cache: 'force-cache',
          signal,
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const headerMime = res.headers.get('content-type');
        const arrayBuffer = await res.arrayBuffer();
        const decoded = await sdxWorkerPool.decodeBuffer(
          arrayBuffer,
          sourceUrl,
          headerMime
        );
        const blob = new Blob([decoded.buffer], { type: decoded.mimeType });
        return {
          blob,
          mimeType: decoded.mimeType,
          extension: decoded.extension,
          wasEncoded: decoded.wasEncoded,
        };
      },
      signal
    );

    // 3. Persist decoded image in background for future visits
    writeToPersistentCache(
      sourceUrl,
      fetched.blob,
      fetched.mimeType,
      fetched.extension,
      fetched.wasEncoded
    );

    // 4. Generate lightweight preview for Grid to keep mobile GPU/RAM usage low
    const previewUrl = shouldGeneratePreview
      ? await createGridPreviewUrl(fetched.blob)
      : undefined;

    return buildResolvedAsset(
      sourceUrl,
      preferredFilename,
      fetched.blob,
      fetched.mimeType,
      fetched.extension,
      fetched.wasEncoded,
      previewUrl
    );
  })();

  inFlightCache.set(sourceUrl, task);
  try {
    return await task;
  } finally {
    inFlightCache.delete(sourceUrl);
  }
}

/**
 * Fire-and-forget background prefetch (e.g. Realtime newly captured shot or Lightbox neighbors).
 */
export function prefetchDecodedMedia(
  sourceUrl: string,
  preferredFilename = 'shotdrop_photo.jpg',
  priority: MediaLoadPriority = 'low'
): void {
  if (!sourceUrl || getCachedDecodedMedia(sourceUrl) || inFlightCache.has(sourceUrl)) {
    return;
  }
  void resolveDecodedMedia(sourceUrl, preferredFilename, { priority }).catch(
    () => undefined
  );
}
