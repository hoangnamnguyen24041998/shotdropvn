import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://larjhgvrctokpwfhrlpc.supabase.co';
export const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_Xdor_OSHSSVTzoauwrzdyg_eEMr4QeN';
export const STORAGE_BUCKET = 'shotdrop_photos';
export const GUEST_WEB_ORIGIN = 'https://web-six-alpha-35.vercel.app';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    storageKey: 'shotdrop_desktop_auth',
  },
});

export function buildGuestUrl(qrCodeHash: string): string {
  return `${GUEST_WEB_ORIGIN}/s/${encodeURIComponent(qrCodeHash)}`;
}

export function getOrCreateDesktopDeviceId(): string {
  const key = 'shotdrop_desktop_device_id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = `desktop-${crypto.randomUUID().slice(0, 12)}`;
    localStorage.setItem(key, id);
  }
  return id;
}
