export type StorageProviderType = 'supabase' | 'custom-rest';
export type MediaCodecMode = 'none' | 'sdx-v1';

export interface ShotDropBackendConfig {
  /**
   * Active DB & storage backend.
   * Switch from 'supabase' to 'custom-rest' here (or via EXPO_PUBLIC_STORAGE_PROVIDER)
   * when migrating to your own server/DB without touching hooks or UI components.
   */
  provider: StorageProviderType;
  codec: {
    mode: MediaCodecMode;
    /** Shared secret key between Mobile encoder and Web/Server decoder */
    secret: string;
    /**
     * Upload MIME header override for encoded binaries.
     * Keeping 'image/jpeg' ensures compatibility with buckets restricted to image/* MIME types.
     */
    encodedUploadMimeType: string;
  };
  supabase: {
    url: string;
    anonKey: string;
    storageBucket: string;
    sessionsTable: string;
    photosTable: string;
  };
  customRest: {
    baseUrl: string;
    authToken: string;
    endpoints: {
      createSession: string;
      getSession: string;
      endAllSessions: string;
      listPhotos: string;
      uploadPhoto: string;
      deletePhotos: string;
    };
  };
  webOrigin: string;
}

export const DEFAULT_SUPABASE_PROJECT_URL =
  'https://larjhgvrctokpwfhrlpc.supabase.co';

export const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_Xdor_OSHSSVTzoauwrzdyg_eEMr4QeN';

export const DEFAULT_MEDIA_CODEC_SECRET =
  process.env.EXPO_PUBLIC_MEDIA_SECRET?.trim() || 'shotdrop-sdx-v1-2026';

export const PRODUCTION_WEB_URL = 'https://web-six-alpha-35.vercel.app';

export function isUsablePublicWebOrigin(url?: string | null): boolean {
  const normalized = (url ?? '').trim().replace(/\/$/, '');
  if (
    !normalized.startsWith('http://') &&
    !normalized.startsWith('https://')
  ) {
    return false;
  }

  return (
    !normalized.includes('localhost') &&
    !normalized.includes('192.168.') &&
    !normalized.includes('127.0.0.1') &&
    !normalized.includes('.trycloudflare.com') &&
    !normalized.includes('shotdropvn-web.onrender.com') &&
    !normalized.includes('shotdropvn.onrender.com')
  );
}

export function isValidAnonKey(key?: string): boolean {
  const k = (key ?? '').trim();
  return (
    Boolean(k) &&
    k.length > 20 &&
    !k.includes('PASTE_YOUR_ANON_KEY') &&
    !k.includes('placeholder')
  );
}

function resolveDefaultWebOrigin(): string {
  const envUrl = process.env.EXPO_PUBLIC_WEB_URL?.trim();
  if (envUrl && isUsablePublicWebOrigin(envUrl)) {
    return envUrl.replace(/\/$/, '');
  }
  return PRODUCTION_WEB_URL;
}

function resolveProvider(): StorageProviderType {
  const raw = process.env.EXPO_PUBLIC_STORAGE_PROVIDER?.trim().toLowerCase();
  return raw === 'custom-rest' ? 'custom-rest' : 'supabase';
}

function resolveCodecMode(): MediaCodecMode {
  const raw = process.env.EXPO_PUBLIC_MEDIA_CODEC?.trim().toLowerCase();
  return raw === 'none' ? 'none' : 'sdx-v1';
}

const envSupabaseUrl =
  process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || DEFAULT_SUPABASE_PROJECT_URL;
const envAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

const runtimeConfig: ShotDropBackendConfig = {
  provider: resolveProvider(),
  codec: {
    mode: resolveCodecMode(),
    secret: DEFAULT_MEDIA_CODEC_SECRET,
    encodedUploadMimeType:
      process.env.EXPO_PUBLIC_ENCODED_MIME?.trim() || 'image/jpeg',
  },
  supabase: {
    url: envSupabaseUrl,
    anonKey: isValidAnonKey(envAnonKey)
      ? envAnonKey
      : DEFAULT_SUPABASE_PUBLISHABLE_KEY,
    storageBucket:
      process.env.EXPO_PUBLIC_STORAGE_BUCKET?.trim() || 'shotdrop_photos',
    sessionsTable:
      process.env.EXPO_PUBLIC_SESSIONS_TABLE?.trim() || 'sessions',
    photosTable: process.env.EXPO_PUBLIC_PHOTOS_TABLE?.trim() || 'photos',
  },
  customRest: {
    baseUrl:
      process.env.EXPO_PUBLIC_CUSTOM_API_URL?.trim().replace(/\/$/, '') ||
      resolveDefaultWebOrigin(),
    authToken: process.env.EXPO_PUBLIC_CUSTOM_API_TOKEN?.trim() || '',
    endpoints: {
      createSession: '/api/sync',
      getSession: '/api/sync',
      endAllSessions: '/api/sync',
      listPhotos: '/api/sync',
      uploadPhoto: '/api/sync',
      deletePhotos: '/api/sync',
    },
  },
  webOrigin: resolveDefaultWebOrigin(),
};

export function getBackendConfig(): ShotDropBackendConfig {
  return runtimeConfig;
}

export function updateBackendConfig(
  patch: Partial<{
    provider: StorageProviderType;
    codecMode: MediaCodecMode;
    codecSecret: string;
    supabaseAnonKey: string;
    supabaseUrl: string;
    storageBucket: string;
    customRestBaseUrl: string;
    customRestAuthToken: string;
    webOrigin: string;
  }>
): void {
  if (patch.provider) runtimeConfig.provider = patch.provider;
  if (patch.codecMode) runtimeConfig.codec.mode = patch.codecMode;
  if (patch.codecSecret) runtimeConfig.codec.secret = patch.codecSecret;
  if (patch.supabaseUrl) runtimeConfig.supabase.url = patch.supabaseUrl.trim();
  if (patch.supabaseAnonKey && isValidAnonKey(patch.supabaseAnonKey)) {
    runtimeConfig.supabase.anonKey = patch.supabaseAnonKey.trim();
  }
  if (patch.storageBucket) {
    runtimeConfig.supabase.storageBucket = patch.storageBucket.trim();
  }
  if (patch.customRestBaseUrl) {
    runtimeConfig.customRest.baseUrl = patch.customRestBaseUrl
      .trim()
      .replace(/\/$/, '');
  }
  if (patch.customRestAuthToken !== undefined) {
    runtimeConfig.customRest.authToken = patch.customRestAuthToken.trim();
  }
  if (patch.webOrigin) {
    runtimeConfig.webOrigin = patch.webOrigin.trim().replace(/\/$/, '');
  }
}
