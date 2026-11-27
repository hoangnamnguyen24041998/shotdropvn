export type PlanTier = 'free' | 'pro';
export type OAuthProviderId = 'google';

export interface AuthUserProfile {
  id: string;
  email: string;
  displayName: string;
  username?: string | null;
  phone?: string | null;
  studioName?: string | null;
  phoneOrZalo?: string | null;
  avatarUrl?: string | null;
  authMethod?: string | null;
}

export interface UserEntitlements {
  plan: PlanTier;
  status: 'active' | 'expired';
  maxActiveSessions: number;
  maxPhotosPerSession: number | null;
  allowDesktopSync: boolean;
  allowWatermarkOff: boolean;
  expiresAt?: string | null;
}

export interface ProPaymentOrder {
  id: string;
  user_id: string;
  order_code: string;
  plan: 'pro';
  months: number;
  amount_vnd: number;
  status: 'pending' | 'paid' | 'expired' | 'cancelled';
  bank_code: string;
  account_number: string;
  account_holder: string;
  expires_at: string;
}

export interface SessionRecord {
  id: string;
  event_name: string;
  qr_code_hash: string;
  created_at: string;
  is_active?: boolean;
  ended_at?: string | null;
  auto_end_at?: string | null;
  owner_id?: string | null;
  pairing_code?: string | null;
  require_approval?: boolean;
  joined_via_code?: boolean;
}

export interface PhotoRecord {
  id: string;
  session_id: string;
  client_photo_id?: string | null;
  image_url: string;
  storage_path?: string | null;
  source?: string | null;
  device_id?: string | null;
  status?: string | null;
  created_at: string;
}

export interface SyncFoldersStatus {
  rootDir: string | null;
  inboxDir: string | null;
  outboxDir: string | null;
  watching: boolean;
}

export interface FtpStatus {
  running: boolean;
  port: number;
  username: string;
  password: string;
  primaryIp: string | null;
  allIps: string[];
  receivedCount: number;
  autoPushToQr: boolean;
  error: string | null;
}

export interface SyncActivityItem {
  id: string;
  direction: 'inbound' | 'outbound' | 'ftp';
  filename: string;
  status: 'done' | 'syncing' | 'error';
  detail: string;
  timestamp: number;
}
