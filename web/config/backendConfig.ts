export type StorageProviderType = 'supabase' | 'custom-rest';
export type MediaCodecMode = 'none' | 'sdx-v1';

export interface WebBackendConfig {
  /**
   * Active DB & storage backend.
   * Change NEXT_PUBLIC_STORAGE_PROVIDER to 'custom-rest' when migrating away from Supabase
   * so all session queries, photo syncs, and gallery polling switch via configuration only.
   */
  provider: StorageProviderType;
  codec: {
    mode: MediaCodecMode;
    /** Must match Mobile backendConfig.codec.secret */
    secret: string;
  };
  supabase: {
    url: string;
    anonKey: string;
    sessionsTable: string;
    photosTable: string;
    storageBucket: string;
  };
  customRest: {
    baseUrl: string;
    endpoints: {
      sync: string;
    };
    pollIntervalMs: number;
  };
}

export const DEFAULT_SUPABASE_URL = 'https://larjhgvrctokpwfhrlpc.supabase.co';
export const DEFAULT_SUPABASE_ANON_KEY =
  'sb_publishable_Xdor_OSHSSVTzoauwrzdyg_eEMr4QeN';
export const DEFAULT_MEDIA_CODEC_SECRET =
  process.env.NEXT_PUBLIC_MEDIA_SECRET?.trim() || 'shotdrop-sdx-v1-2026';

const envUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const envAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

function resolveProvider(): StorageProviderType {
  const raw = process.env.NEXT_PUBLIC_STORAGE_PROVIDER?.trim().toLowerCase();
  return raw === 'custom-rest' ? 'custom-rest' : 'supabase';
}

function resolveCodecMode(): MediaCodecMode {
  const raw = process.env.NEXT_PUBLIC_MEDIA_CODEC?.trim().toLowerCase();
  return raw === 'none' ? 'none' : 'sdx-v1';
}

export const webBackendConfig: WebBackendConfig = {
  provider: resolveProvider(),
  codec: {
    mode: resolveCodecMode(),
    secret: DEFAULT_MEDIA_CODEC_SECRET,
  },
  supabase: {
    url:
      envUrl && !envUrl.includes('placeholder') ? envUrl : DEFAULT_SUPABASE_URL,
    anonKey:
      envAnonKey &&
      !envAnonKey.includes('PASTE_YOUR_ANON_KEY') &&
      !envAnonKey.includes('placeholder')
        ? envAnonKey
        : DEFAULT_SUPABASE_ANON_KEY,
    sessionsTable:
      process.env.NEXT_PUBLIC_SESSIONS_TABLE?.trim() || 'sessions',
    photosTable: process.env.NEXT_PUBLIC_PHOTOS_TABLE?.trim() || 'photos',
    storageBucket:
      process.env.NEXT_PUBLIC_STORAGE_BUCKET?.trim() || 'shotdrop_photos',
  },
  customRest: {
    baseUrl:
      process.env.NEXT_PUBLIC_CUSTOM_API_URL?.trim().replace(/\/$/, '') || '',
    endpoints: {
      sync: process.env.NEXT_PUBLIC_CUSTOM_SYNC_ENDPOINT?.trim() || '/api/sync',
    },
    pollIntervalMs: Number(process.env.NEXT_PUBLIC_POLL_INTERVAL_MS) || 2000,
  },
};
