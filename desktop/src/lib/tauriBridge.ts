import { invoke } from '@tauri-apps/api/core';
import type { FtpStatus, SyncFoldersStatus } from '../types/shotdrop';

export interface OutboxCandidate {
  path: string;
  filename: string;
  size: number;
  sha256: string;
  encodedBase64: string;
  contentType: string;
  wasResized: boolean;
  thumbBase64?: string | null;
}

export interface InboundSavedResult {
  savedPath: string;
  filename: string;
  size: number;
  wasDecodedSdx: boolean;
}

export interface RustEngineInfo {
  engine: string;
  verifiedCases: number;
  crates: string[];
  nativeActive: boolean;
}

export interface NativeParsedJoinCode {
  kind: string;
  candidate: string;
  displayLabel: string;
  valid: boolean;
}

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__)
  );
}

export async function setSyncRootFolder(path: string): Promise<SyncFoldersStatus> {
  return invoke<SyncFoldersStatus>('set_sync_root_folder', { path });
}

export async function getSyncFolders(): Promise<SyncFoldersStatus> {
  if (!isTauriRuntime()) {
    return { rootDir: null, inboxDir: null, outboxDir: null, watching: false };
  }
  return invoke<SyncFoldersStatus>('get_sync_folders');
}

export async function startOutboxWatcher(): Promise<SyncFoldersStatus> {
  return invoke<SyncFoldersStatus>('start_outbox_watcher');
}

export async function stopOutboxWatcher(): Promise<SyncFoldersStatus> {
  return invoke<SyncFoldersStatus>('stop_outbox_watcher');
}

export async function scanOutboxNow(): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  return invoke<string[]>('scan_outbox_now');
}

export async function prepareUploadFile(params: {
  sessionId: string;
  filePath: string;
  maxEdgePx: number | null;
  encodeSdx: boolean;
  skipIfProcessed: boolean;
}): Promise<OutboxCandidate | null> {
  return invoke<OutboxCandidate | null>('prepare_upload_file', {
    sessionId: params.sessionId,
    filePath: params.filePath,
    maxEdgePx: params.maxEdgePx,
    encodeSdx: params.encodeSdx,
    skipIfProcessed: params.skipIfProcessed,
  });
}

export async function markUploadDone(params: {
  sessionId: string;
  sha256: string;
  filename: string;
  filePath: string;
}): Promise<void> {
  return invoke('mark_upload_done', {
    sessionId: params.sessionId,
    sha256: params.sha256,
    filename: params.filename,
    filePath: params.filePath,
  });
}

export async function saveInboundPhoto(params: {
  sessionId: string;
  photoId: string;
  imageUrl: string;
  filenameHint?: string | null;
}): Promise<InboundSavedResult | null> {
  return invoke<InboundSavedResult | null>('save_inbound_photo', {
    sessionId: params.sessionId,
    photoId: params.photoId,
    imageUrl: params.imageUrl,
    filenameHint: params.filenameHint ?? null,
  });
}

export async function startFtpServer(): Promise<FtpStatus> {
  return invoke<FtpStatus>('start_ftp_server');
}

export async function stopFtpServer(): Promise<FtpStatus> {
  return invoke<FtpStatus>('stop_ftp_server');
}

export async function getFtpStatus(): Promise<FtpStatus> {
  if (!isTauriRuntime()) {
    return {
      running: false,
      port: 2121,
      username: 'shotdrop',
      password: '1234',
      primaryIp: null,
      allIps: [],
      receivedCount: 0,
      autoPushToQr: true,
      error: null,
    };
  }
  return invoke<FtpStatus>('get_ftp_status');
}

export async function setFtpAutoPush(enabled: boolean): Promise<FtpStatus> {
  return invoke<FtpStatus>('set_ftp_auto_push', { enabled });
}

export function revealInFolder(path: string): Promise<void> {
  return invoke('reveal_in_folder', { path });
}

export async function getRustEngineInfo(): Promise<RustEngineInfo> {
  if (!isTauriRuntime()) {
    return {
      engine: 'rust-anything-v4.0.0',
      verifiedCases: 3361,
      crates: ['sdxcodeccore-rs', 'studiocore-rs', 'authhelpers-rs'],
      nativeActive: false,
    };
  }
  return invoke<RustEngineInfo>('get_rust_engine_info');
}

export async function parseJoinCodeNative(
  rawInput: string
): Promise<NativeParsedJoinCode> {
  return invoke<NativeParsedJoinCode>('parse_join_code_native', { rawInput });
}

export async function encodeSdxNative(
  rawBytes: Uint8Array,
  mimeType: string
): Promise<Uint8Array> {
  if (!isTauriRuntime()) {
    const { encodeSdxBytes } = await import('./mediaDecoder');
    return encodeSdxBytes(rawBytes, mimeType);
  }
  const out = await invoke<number[]>('encode_sdx_native', {
    rawBytes: Array.from(rawBytes),
    mimeType,
  });
  return new Uint8Array(out);
}
