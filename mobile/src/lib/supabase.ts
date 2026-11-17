import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_MEDIA_CODEC_SECRET,
  DEFAULT_SUPABASE_PROJECT_URL,
  DEFAULT_SUPABASE_PUBLISHABLE_KEY,
  PRODUCTION_WEB_URL,
  getBackendConfig,
  isUsablePublicWebOrigin,
  isValidAnonKey,
  updateBackendConfig,
} from '../config/backendConfig';

export {
  DEFAULT_MEDIA_CODEC_SECRET,
  DEFAULT_SUPABASE_PROJECT_URL,
  DEFAULT_SUPABASE_PUBLISHABLE_KEY,
  PRODUCTION_WEB_URL,
  isUsablePublicWebOrigin,
  isValidAnonKey,
};

const initialConfig = getBackendConfig();

export const SUPABASE_PROJECT_URL = initialConfig.supabase.url;
export const STORAGE_BUCKET = initialConfig.supabase.storageBucket;
export const GUEST_WEB_ORIGIN = initialConfig.webOrigin;

let activeClient: SupabaseClient = createClient(
  initialConfig.supabase.url,
  initialConfig.supabase.anonKey,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
);

export function setRuntimeSupabaseAnonKey(newKey: string): void {
  const cleaned = newKey.trim();
  if (isValidAnonKey(cleaned)) {
    updateBackendConfig({ supabaseAnonKey: cleaned });
    const cfg = getBackendConfig();
    activeClient = createClient(cfg.supabase.url, cfg.supabase.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
}

export function getRuntimeSupabaseAnonKey(): string {
  return getBackendConfig().supabase.anonKey;
}

export function isSupabaseReady(): boolean {
  const cfg = getBackendConfig();
  return (
    Boolean(cfg.supabase.url) &&
    !cfg.supabase.url.includes('your-project-id') &&
    isValidAnonKey(cfg.supabase.anonKey)
  );
}

export const isSupabaseConfigured = isSupabaseReady();

export function getSupabaseClient(): SupabaseClient {
  return activeClient;
}

export const supabase = activeClient;

export function buildGuestUrl(
  qrCodeHash: string,
  customOrigin?: string
): string {
  const candidate = customOrigin?.trim();
  const fallbackOrigin = getBackendConfig().webOrigin;
  const origin = (
    candidate && isUsablePublicWebOrigin(candidate) ? candidate : fallbackOrigin
  ).replace(/\/$/, '');
  return `${origin}/s/${qrCodeHash}`;
}
