import { createClient } from '@supabase/supabase-js';
import {
  DEFAULT_SUPABASE_ANON_KEY,
  DEFAULT_SUPABASE_URL,
  webBackendConfig,
} from '@/config/backendConfig';

export { DEFAULT_SUPABASE_ANON_KEY, DEFAULT_SUPABASE_URL };

const { url: supabaseUrl, anonKey: supabaseAnonKey } = webBackendConfig.supabase;

export const SUPABASE_URL = supabaseUrl;
export const SUPABASE_ANON_KEY = supabaseAnonKey;

export const isSupabaseConfigured =
  Boolean(supabaseUrl) && Boolean(supabaseAnonKey);

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'shotdrop_web_auth',
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});
