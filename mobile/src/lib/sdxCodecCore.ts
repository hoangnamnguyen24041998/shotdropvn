// Pure SDX-v1 FNV-1a XOR keystream codec core (14-byte header: "SDX1" + v1 + mimeCode + 4-byte salt + 4-byte LE length)

const MAGIC = [0x53, 0x44, 0x58, 0x31] as const;
const FORMAT_VERSION = 1;
const HEADER_SIZE = 14;

export function guessImageContentType(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.heic')) return 'image/heic';
  if (lower.endsWith('.heif')) return 'image/heif';
  return 'image/jpeg';
}

export function mimeToCode(mimeType: string): number {
  if (mimeType === 'image/png') return 2;
  if (mimeType === 'image/webp') return 3;
  if (mimeType === 'image/heic') return 4;
  if (mimeType === 'image/heif') return 5;
  return 1;
}

export function codeToMimeType(code: number): string {
  if (code === 2) return 'image/png';
  if (code === 3) return 'image/webp';
  if (code === 4) return 'image/heic';
  if (code === 5) return 'image/heif';
  return 'image/jpeg';
}

export function codeToExtension(code: number): string {
  if (code === 2) return 'png';
  if (code === 3) return 'webp';
  if (code === 4) return 'heic';
  if (code === 5) return 'heif';
  return 'jpg';
}

export function hashSecretFnv1a(secret: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < secret.length; i++) {
    hash ^= secret.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash || 0x9e3779b9;
}

export function nextXorState(state: number): number {
  let s = state >>> 0;
  s ^= (s << 13) >>> 0;
  s ^= s >>> 17;
  s ^= (s << 5) >>> 0;
  return s >>> 0;
}

export function isSdxEncodedHex(hexPayload: string): boolean {
  const cleaned = hexPayload.trim().toLowerCase();
  if (cleaned.length < HEADER_SIZE * 2 || cleaned.length % 2 !== 0) {
    return false;
  }
  return cleaned.startsWith('5344583101');
}

export function encodeSdxHexWithSalt(
  rawHex: string,
  mimeType: string,
  secret: string,
  salt0: number,
  salt1: number,
  salt2: number,
  salt3: number
): string {
  const cleaned = rawHex.trim().toLowerCase();
  if (cleaned.length % 2 !== 0 || !/^[0-9a-f]*$/.test(cleaned)) {
    return '';
  }
  const len = cleaned.length / 2;
  const s0 = salt0 & 0xff;
  const s1 = salt1 & 0xff;
  const s2 = salt2 & 0xff;
  const s3 = salt3 & 0xff;

  const out = new Uint8Array(HEADER_SIZE + len);
  out[0] = MAGIC[0];
  out[1] = MAGIC[1];
  out[2] = MAGIC[2];
  out[3] = MAGIC[3];
  out[4] = FORMAT_VERSION;
  out[5] = mimeToCode(mimeType);
  out[6] = s0;
  out[7] = s1;
  out[8] = s2;
  out[9] = s3;
  out[10] = len & 0xff;
  out[11] = (len >>> 8) & 0xff;
  out[12] = (len >>> 16) & 0xff;
  out[13] = (len >>> 24) & 0xff;

  const saltWord = (s0 | (s1 << 8) | (s2 << 16) | (s3 << 24)) >>> 0;
  let state = (hashSecretFnv1a(secret) ^ saltWord) >>> 0;
  if (state === 0) state = 0x9e3779b9;

  let i = 0;
  while (i + 3 < len) {
    state = nextXorState(state);
    const b0 = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
    const b1 = parseInt(cleaned.slice((i + 1) * 2, (i + 1) * 2 + 2), 16);
    const b2 = parseInt(cleaned.slice((i + 2) * 2, (i + 2) * 2 + 2), 16);
    const b3 = parseInt(cleaned.slice((i + 3) * 2, (i + 3) * 2 + 2), 16);
    out[HEADER_SIZE + i] = b0 ^ (state & 0xff);
    out[HEADER_SIZE + i + 1] = b1 ^ ((state >>> 8) & 0xff);
    out[HEADER_SIZE + i + 2] = b2 ^ ((state >>> 16) & 0xff);
    out[HEADER_SIZE + i + 3] = b3 ^ ((state >>> 24) & 0xff);
    i += 4;
  }

  if (i < len) {
    state = nextXorState(state);
    let shift = 0;
    while (i < len) {
      const b = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
      out[HEADER_SIZE + i] = b ^ ((state >>> shift) & 0xff);
      i += 1;
      shift += 8;
    }
  }

  let hexOut = '';
  for (let j = 0; j < out.length; j++) {
    hexOut += out[j].toString(16).padStart(2, '0');
  }
  return hexOut;
}
