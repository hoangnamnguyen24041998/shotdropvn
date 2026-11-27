export interface DesktopParsedJoinCode {
  kind: string;
  candidate: string;
  displayLabel: string;
}

export interface DesktopPhotoCounts {
  total: number;
  mobile: number;
  desktop: number;
  ftp: number;
  pending: number;
}

export function parseDesktopJoinCode(rawInput: string): DesktopParsedJoinCode {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return { kind: 'empty', candidate: '', displayLabel: '' };
  }

  const lower = trimmed.toLowerCase();
  const sIdx = lower.indexOf('/s/');
  if (sIdx >= 0) {
    const afterSlash = trimmed.slice(sIdx + 3);
    const cleanUrlHash = afterSlash
      .split('?')[0]
      .split('#')[0]
      .replace(/^\/+|\/+$/g, '')
      .trim()
      .toLowerCase();
    return {
      kind: 'url',
      candidate: cleanUrlHash,
      displayLabel: cleanUrlHash ? `#${cleanUrlHash}` : '',
    };
  }

  if (trimmed.startsWith('#')) {
    const cleanHash = trimmed
      .replace(/^[#\s]+/, '')
      .replace(/[\s-]+/g, '')
      .toLowerCase();
    return {
      kind: 'hash',
      candidate: cleanHash,
      displayLabel: cleanHash ? `#${cleanHash}` : '',
    };
  }

  const compact = trimmed.replace(/[\s-]+/g, '');
  const isLikelyQrHash =
    /^[a-z0-9]{6}$/.test(compact) &&
    compact === compact.toLowerCase() &&
    /[a-z]/.test(compact) &&
    /[0-9]/.test(compact) &&
    /[01ilo]/i.test(compact);
  const normalized = isLikelyQrHash
    ? compact.toLowerCase()
    : compact.toUpperCase();

  return {
    kind: 'team_code',
    candidate: normalized,
    displayLabel: normalized,
  };
}

export function isValidDesktopJoinCode(rawInput: string): boolean {
  const { candidate } = parseDesktopJoinCode(rawInput);
  return (
    candidate.length >= 4 &&
    candidate.length <= 32 &&
    /^[a-zA-Z0-9_-]+$/.test(candidate)
  );
}

export function isDesktopCollaboratorSession(
  ownerId: string,
  currentUserId: string,
  joinedViaCode: boolean
): boolean {
  if (joinedViaCode) return true;
  const cleanOwner = (ownerId || '').trim();
  const cleanCurrent = (currentUserId || '').trim();
  return Boolean(cleanOwner && cleanCurrent && cleanOwner !== cleanCurrent);
}

export function formatVndAmount(amount: number): string {
  if (!Number.isFinite(amount)) return '0đ';
  const sign = amount < 0 ? '-' : '';
  const absInt = Math.floor(Math.abs(amount));
  const digits = String(absInt);
  let grouped = '';
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) {
      grouped += '.';
    }
    grouped += digits[i];
  }
  return `${sign}${grouped}đ`;
}

export function buildGuestGalleryUrl(
  webOrigin: string,
  qrCodeHash: string
): string {
  const cleanOrigin = (webOrigin || '').trim().replace(/\/+$/, '');
  const cleanHash = encodeURIComponent((qrCodeHash || '').trim());
  return `${cleanOrigin}/s/${cleanHash}`;
}

export function summarizePhotoCounts(
  sources: string[],
  statuses: string[]
): DesktopPhotoCounts {
  const len = Math.min(sources.length, statuses.length);
  let mobile = 0;
  let desktop = 0;
  let ftp = 0;
  let pending = 0;

  for (let i = 0; i < len; i++) {
    const src = (sources[i] || '').trim().toLowerCase();
    const st = (statuses[i] || '').trim().toLowerCase();
    if (st === 'pending') pending += 1;
    if (src === 'desktop') {
      desktop += 1;
    } else if (src === 'camera_ftp') {
      ftp += 1;
      mobile += 1;
    } else {
      mobile += 1;
    }
  }

  return {
    total: len,
    mobile,
    desktop,
    ftp,
    pending,
  };
}
