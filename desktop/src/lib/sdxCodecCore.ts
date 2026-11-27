export const SDX_DEFAULT_SECRET = 'shotdrop-sdx-v1-2026';

export function mimeToCode(mimeType: string): number {
  const clean = (mimeType || '').trim().toLowerCase();
  if (clean === 'image/png') return 2;
  if (clean === 'image/webp') return 3;
  if (clean === 'image/heic') return 4;
  if (clean === 'image/heif') return 5;
  return 1;
}

export function codeToMimeType(code: number): string {
  const c = Math.trunc(code);
  if (c === 2) return 'image/png';
  if (c === 3) return 'image/webp';
  if (c === 4) return 'image/heic';
  if (c === 5) return 'image/heif';
  return 'image/jpeg';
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

function hexToBytes(hex: string): number[] | null {
  const clean = (hex || '').trim().toLowerCase();
  if (clean.length % 2 !== 0) return null;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 2) {
    const hi = clean.charCodeAt(i);
    const lo = clean.charCodeAt(i + 1);
    const hv =
      hi >= 48 && hi <= 57
        ? hi - 48
        : hi >= 97 && hi <= 102
          ? hi - 87
          : -1;
    const lv =
      lo >= 48 && lo <= 57
        ? lo - 48
        : lo >= 97 && lo <= 102
          ? lo - 87
          : -1;
    if (hv < 0 || lv < 0) return null;
    out.push((hv << 4) | lv);
  }
  return out;
}

function bytesToHex(bytes: number[]): string {
  const alphabet = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i] & 0xff;
    out += alphabet[(b >>> 4) & 0x0f] + alphabet[b & 0x0f];
  }
  return out;
}

export function isSdxHeaderHex(hex: string): boolean {
  const bytes = hexToBytes(hex);
  if (!bytes || bytes.length < 14) return false;
  return (
    bytes[0] === 0x53 &&
    bytes[1] === 0x44 &&
    bytes[2] === 0x58 &&
    bytes[3] === 0x31 &&
    bytes[4] === 1
  );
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
  const raw = hexToBytes(rawHex);
  if (!raw) return '';

  const s0 = salt0 & 0xff;
  const s1 = salt1 & 0xff;
  const s2 = salt2 & 0xff;
  const s3 = salt3 & 0xff;
  const len = raw.length >>> 0;

  const out = new Array<number>(14 + raw.length);
  out[0] = 0x53;
  out[1] = 0x44;
  out[2] = 0x58;
  out[3] = 0x31;
  out[4] = 1;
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
  while (i + 3 < raw.length) {
    state = nextXorState(state);
    out[14 + i] = raw[i] ^ (state & 0xff);
    out[14 + i + 1] = raw[i + 1] ^ ((state >>> 8) & 0xff);
    out[14 + i + 2] = raw[i + 2] ^ ((state >>> 16) & 0xff);
    out[14 + i + 3] = raw[i + 3] ^ ((state >>> 24) & 0xff);
    i += 4;
  }
  if (i < raw.length) {
    state = nextXorState(state);
    let shift = 0;
    while (i < raw.length) {
      out[14 + i] = raw[i] ^ ((state >>> shift) & 0xff);
      i += 1;
      shift += 8;
    }
  }

  return bytesToHex(out);
}
