import type { ActiveSession } from '../types';

export type JoinCodeInputKind = 'empty' | 'url' | 'hash' | 'team_code';

export interface ParsedJoinCode {
  kind: JoinCodeInputKind;
  candidate: string;
  displayLabel: string;
}

/**
 * Extracts a clean session join token from:
 * - A full guest QR link (e.g. "https://shotdrop.vn/s/8f3k2a?ref=qr" -> "8f3k2a")
 * - A hash-prefixed QR ID (e.g. "#8f3k2a" -> "8f3k2a")
 * - A 6-char Team / Pairing code (e.g. "k7m-9p2" or "K7M 9P2" -> "K7M9P2")
 */
export function parseJoinCodeInput(rawInput: string): ParsedJoinCode {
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
  // Lowercase if user explicitly typed lowercase 6-char hash, otherwise uppercase team code
  const isLikelyQrHash = /^[a-z0-9]{6}$/.test(compact) && compact === compact.toLowerCase() && /[a-z]/.test(compact) && /[0-9]/.test(compact) && /[01ilo]/i.test(compact);
  const normalized = isLikelyQrHash ? compact.toLowerCase() : compact.toUpperCase();

  return {
    kind: 'team_code',
    candidate: normalized,
    displayLabel: normalized,
  };
}

export function isValidJoinCodeCandidate(rawInput: string): boolean {
  const { candidate } = parseJoinCodeInput(rawInput);
  return candidate.length >= 4 && candidate.length <= 32 && /^[a-zA-Z0-9_-]+$/.test(candidate);
}

/**
 * Determines whether the current device is participating in `session` as a
 * joined Team Collaborator (rather than the originating Host who owns and can delete it).
 */
export function isTeamCollaboratorSession(
  session: ActiveSession | null | undefined,
  currentUserId: string | null | undefined
): boolean {
  if (!session) return false;
  if (session.joined_via_code) return true;
  if (session.owner_id && currentUserId && session.owner_id !== currentUserId) {
    return true;
  }
  return false;
}
