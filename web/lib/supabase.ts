import { createClient } from '@supabase/supabase-js';
import {
  DEFAULT_SUPABASE_ANON_KEY,
  DEFAULT_SUPABASE_URL,
  webBackendConfig,
} from '@/config/backendConfig';

export { DEFAULT_SUPABASE_ANON_KEY, DEFAULT_SUPABASE_URL };

const { url: supabaseUrl, anonKey: supabaseAnonKey } = webBackendConfig.supabase;

export const isSupabaseConfigured =
  Boolean(supabaseUrl) && Boolean(supabaseAnonKey);

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});
