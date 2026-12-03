import type { EncodedMediaPayload } from '../../lib/mediaCodec';
import type {
  ActiveSession,
  SessionAnalyticsSummary,
  UpdateSessionBrandingInput,
  UpdateSessionPhase3Input,
} from '../../types';

export interface RemotePhotoRow {
  id: string;
  clientPhotoId?: string | null;
  imageUrl: string;
  storagePath?: string | null;
  createdAt?: string | null;
}

export interface UploadPhotoInput {
  session: ActiveSession;
  clientPhotoId: string;
  cleanFilename: string;
  payload: EncodedMediaPayload;
  thumbBase64?: string | null;
}

export interface UploadPhotoOutput {
  imageUrl: string;
  storagePath: string;
  thumbUrl?: string | null;
  thumbStoragePath?: string | null;
}

export interface CreateSessionOptions {
  ownerId?: string | null;
  pairingCode?: string | null;
  autoEndAt?: string | null;
}

export interface StorageBackendAdapter {
  createSession(
    eventName: string,
    qrCodeHash: string,
    options?: CreateSessionOptions
  ): Promise<ActiveSession>;
  updateSessionAutoEnd(
    sessionId: string,
    autoEndAt: string | null
  ): Promise<ActiveSession | null>;
  updateSessionBrandingAndPin(
    input: UpdateSessionBrandingInput
  ): Promise<ActiveSession | null>;
  updateSessionPhase3Settings(
    input: UpdateSessionPhase3Input
  ): Promise<ActiveSession | null>;
  getSessionAnalytics(
    sessionId: string
  ): Promise<SessionAnalyticsSummary | null>;
  getSessionById(sessionId: string): Promise<ActiveSession | null>;
  joinSessionByCode(rawCode: string): Promise<ActiveSession>;
  leaveJoinedSession(sessionId: string): Promise<void>;
  getSessionTeamCount(sessionId: string): Promise<number>;
  listOwnedSessions(ownerId: string): Promise<ActiveSession[]>;
  listSessionPhotos(sessionId: string): Promise<RemotePhotoRow[]>;
  uploadPhoto(input: UploadPhotoInput): Promise<UploadPhotoOutput>;
  deletePhotos(
    clientPhotoIds: string[],
    knownStoragePaths?: string[]
  ): Promise<void>;
  endSession(sessionId: string, qrCodeHash?: string): Promise<void>;
  endAllSessions(sessionHint?: {
    id?: string | null;
    qrCodeHash?: string | null;
  }): Promise<void>;
}

export class SupabaseNotConfiguredError extends Error {
  constructor() {
    super(
      'Chưa cấu hình Supabase Anon Key. Chạm vào nút Cài đặt trên thanh tiêu đề → dán Anon Key rồi bấm Lưu.'
    );
    this.name = 'SupabaseNotConfiguredError';
  }
}
