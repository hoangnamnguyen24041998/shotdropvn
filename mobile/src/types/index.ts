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

export type WatermarkPosition =
  | 'bottom-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'tiled';

export type EventFramePreset =
  | 'none'
  | 'wedding-editorial'
  | 'polaroid-classic'
  | 'party-neon'
  | 'custom';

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
  pin_required?: boolean;
  brand_name?: string | null;
  brand_contact?: string | null;
  watermark_enabled?: boolean;
  watermark_text?: string | null;
  watermark_position?: WatermarkPosition;
  view_count?: number;
  download_count?: number;
  event_frame_enabled?: boolean;
  event_frame_preset?: EventFramePreset;
  event_frame_url?: string | null;
  live_wall_enabled?: boolean;
  live_wall_show_wishes?: boolean;
  live_wall_show_qr?: boolean;
}

export interface UpdateSessionPhase3Input {
  sessionId: string;
  eventFrameEnabled?: boolean;
  eventFramePreset?: EventFramePreset;
  liveWallEnabled?: boolean;
  liveWallShowWishes?: boolean;
  liveWallShowQr?: boolean;
}

export interface UpdateSessionBrandingInput {
  sessionId: string;
  brandName?: string;
  brandContact?: string;
  watermarkEnabled?: boolean;
  watermarkText?: string;
  watermarkPosition?: WatermarkPosition;
  newPin?: string;
  clearPin?: boolean;
}

export interface SessionAnalyticsSummary {
  session_id: string;
  view_count: number;
  download_count: number;
  photo_count: number;
  pin_required: boolean;
  watermark_enabled: boolean;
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
