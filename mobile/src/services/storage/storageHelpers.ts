import { getBackendConfig } from '../../config/backendConfig';
import { getSupabaseClient } from '../../lib/supabase';

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 8000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function buildRestHeaders(): Record<string, string> {
  const { authToken } = getBackendConfig().customRest;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  return headers;
}

export function customRestUrl(endpoint: string): string {
  const { baseUrl } = getBackendConfig().customRest;
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return `${baseUrl.replace(/\/$/, '')}${cleanEndpoint}`;
}

let cachedAuthToken: {
  token: string;
  userId: string | null;
  expiresAt: number;
} | null = null;

export async function resolveUploadAuthContext(anonKey: string): Promise<{
  bearerToken: string;
  uploaderUserId: string | null;
}> {
  const now = Date.now();
  if (cachedAuthToken && now < cachedAuthToken.expiresAt) {
    return {
      bearerToken: cachedAuthToken.token,
      uploaderUserId: cachedAuthToken.userId,
    };
  }
  const client = getSupabaseClient();
  const { data: authSessData } = await client.auth
    .getSession()
    .catch(() => ({ data: { session: null } }));
  const bearerToken = authSessData.session?.access_token || anonKey;
  const uploaderUserId = authSessData.session?.user?.id ?? null;
  cachedAuthToken = {
    token: bearerToken,
    userId: uploaderUserId,
    expiresAt: now + 15_000,
  };
  return { bearerToken, uploaderUserId };
}
