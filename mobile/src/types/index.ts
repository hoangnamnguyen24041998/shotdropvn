import type { UsbCameraStatus } from '../lib/usbOtg';
import type { WifiFtpStatus } from '../lib/wifiFtp';

export type PlanTier = 'free' | 'pro';

export interface UserEntitlements {
  plan: PlanTier;
  status: 'active' | 'expired';
  maxActiveSessions: number;
  maxPhotosPerSession: number | null;
  allowDesktopSync: boolean;
  allowWatermarkOff: boolean;
  expiresAt: string | null;
}

export type OAuthProviderId = 'google';

export interface AuthFeedback {
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface AuthUserSummary {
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

export interface ActiveSession {
  id: string;
  event_name: string;
  qr_code_hash: string;
  created_at?: string;
  owner_id?: string | null;
  pairing_code?: string | null;
  require_approval?: boolean;
  auto_end_at?: string | null;
  joined_via_code?: boolean;
  team_member_count?: number;
}

export interface LocalPhotoItem {
  id: string;
  uri: string;
  filename: string;
  creationTime: number;
  base64?: string | null;
  assetId?: string | null;
  cameraHandle?: number;
  cameraKey?: string;
  fileSize?: number;
}

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

export type { UsbCameraStatus, WifiFtpStatus };
