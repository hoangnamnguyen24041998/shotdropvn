import * as FileSystem from 'expo-file-system/legacy';
import type { User } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseReady } from '../../lib/supabase';
import type { AuthUserSummary, UserEntitlements } from '../../types';

export const AUTH_SESSION_FILE = 'shotdrop_auth_session.json';
export const MOBILE_OAUTH_REDIRECT_URI = 'vn.shotdrop.mobile://auth-callback';

export const DEFAULT_FREE_ENTITLEMENTS: UserEntitlements = {
  plan: 'free',
  status: 'active',
  maxActiveSessions: 1,
  maxPhotosPerSession: 80,
  allowDesktopSync: false,
  allowWatermarkOff: false,
  expiresAt: null,
};

export interface PersistedAuthTokens {
  access_token: string;
  refresh_token: string;
}

export interface SignUpAccountPayload {
  email: string;
  password: string;
  displayName?: string;
  username?: string;
  studioName?: string;
  phone?: string;
}

export interface ProfileUpdatePayload {
  displayName?: string;
  username?: string;
  studioName?: string;
  phoneOrZalo?: string;
  avatarLocalUri?: string | null;
}

export type NotifyAuthFn = (
  type: 'success' | 'error' | 'info',
  message: string
) => void;

export function buildFallbackSummary(authUser: User): AuthUserSummary {
  const meta = (authUser.user_metadata || {}) as Record<string, unknown>;
  const appMeta = (authUser.app_metadata || {}) as Record<string, unknown>;
  const email = authUser.email ?? '';
  const phone = authUser.phone ?? (meta.phone as string | undefined) ?? null;
  const username = (meta.username as string | undefined) ?? null;
  const fullName =
    (meta.full_name as string | undefined) ||
    (meta.name as string | undefined) ||
    username ||
    email.split('@')[0] ||
    phone ||
    'Nhiếp ảnh gia';

  return {
    id: authUser.id,
    email,
    displayName: fullName,
    username,
    phone,
    studioName: (meta.studio_name as string | undefined) ?? null,
    phoneOrZalo: (meta.phone_or_zalo as string | undefined) ?? phone,
    avatarUrl:
      (meta.avatar_url as string | undefined) ||
      (meta.picture as string | undefined) ||
      null,
    authMethod:
      (appMeta.provider as string | undefined) ??
      (phone && !email ? 'phone' : 'email'),
  };
}

export async function persistAuthTokens(
  authFilePath: string,
  tokens: PersistedAuthTokens | null
): Promise<void> {
  if (!authFilePath) return;
  try {
    if (!tokens) {
      await FileSystem.deleteAsync(authFilePath, { idempotent: true });
    } else {
      await FileSystem.writeAsStringAsync(authFilePath, JSON.stringify(tokens));
    }
  } catch {
    // Ignore persistence errors
  }
}

export async function fetchUserEntitlements(): Promise<UserEntitlements> {
  if (!isSupabaseReady()) {
    return DEFAULT_FREE_ENTITLEMENTS;
  }
  try {
    const client = getSupabaseClient();
    const { data: sessData } = await client.auth.getSession();
    if (!sessData.session?.user) {
      return DEFAULT_FREE_ENTITLEMENTS;
    }
    const { data, error } = await client.rpc('get_my_entitlements');
    if (error || !data) {
      return DEFAULT_FREE_ENTITLEMENTS;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (row && (row.plan === 'free' || row.plan === 'pro')) {
      return {
        plan: row.plan,
        status: row.status === 'expired' ? 'expired' : 'active',
        maxActiveSessions: Number(row.max_active_sessions) || 1,
        maxPhotosPerSession:
          row.max_photos_per_session == null
            ? null
            : Number(row.max_photos_per_session),
        allowDesktopSync: Boolean(row.allow_desktop_sync),
        allowWatermarkOff: Boolean(row.allow_watermark_off),
        expiresAt: (row.expires_at as string | null) ?? null,
      };
    }
    return DEFAULT_FREE_ENTITLEMENTS;
  } catch {
    return DEFAULT_FREE_ENTITLEMENTS;
  }
}

export async function fetchHydratedProfile(
  authUser: User,
  fallback: AuthUserSummary
): Promise<AuthUserSummary | null> {
  if (!isSupabaseReady()) return null;
  try {
    const client = getSupabaseClient();
    const { data, error } = await client.rpc('get_my_profile');
    if (error || !data) return null;
    const row = (Array.isArray(data) ? data[0] : data) as Record<
      string,
      unknown
    > | null;
    if (!row) return null;
    return {
      id: authUser.id,
      email: String(row.email || fallback.email || ''),
      displayName: String(row.display_name || fallback.displayName),
      username: (row.username as string | null) ?? fallback.username ?? null,
      phone: (row.phone as string | null) ?? fallback.phone ?? null,
      studioName:
        (row.studio_name as string | null) ?? fallback.studioName ?? null,
      phoneOrZalo:
        (row.phone_or_zalo as string | null) ?? fallback.phoneOrZalo ?? null,
      avatarUrl:
        (row.avatar_url as string | null) ?? fallback.avatarUrl ?? null,
      authMethod:
        (row.auth_method as string | null) ?? fallback.authMethod ?? null,
    };
  } catch {
    // Migration 20261118133000 not yet applied; fallback summary already set
    return null;
  }
}
