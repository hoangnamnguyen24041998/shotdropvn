import * as FileSystem from 'expo-file-system/legacy';
import type { LocalPhotoItem } from '../types';

export interface OfflineQueuedPhoto {
  id: string;
  sessionId: string;
  uri: string;
  originalUri: string;
  assetId?: string | null;
  filename: string;
  creationTime: number;
  cameraHandle?: number;
  cameraKey?: string;
  fileSize?: number;
  attempts: number;
  nextRetryAt: number;
  lastError: string;
  queuedAt: number;
}

const QUEUE_FILE_NAME = 'shotdrop_offline_upload_queue.json';
const DURABLE_MEDIA_DIR = 'shotdrop_offline_media/';
const MAX_QUEUE_SIZE = 150;

function queueFilePath(): string | null {
  if (!FileSystem.documentDirectory) return null;
  return `${FileSystem.documentDirectory}${QUEUE_FILE_NAME}`;
}

function durableMediaDirPath(): string | null {
  if (!FileSystem.documentDirectory) return null;
  return `${FileSystem.documentDirectory}${DURABLE_MEDIA_DIR}`;
}

async function ensureDurableMediaDir(): Promise<string | null> {
  const dir = durableMediaDirPath();
  if (!dir) return null;
  try {
    const info = await FileSystem.getInfoAsync(dir);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    }
    return dir;
  } catch {
    return null;
  }
}

async function persistMediaFileDurably(
  item: LocalPhotoItem
): Promise<string> {
  const dir = await ensureDurableMediaDir();
  if (!dir || !item.uri) return item.uri;
  // Already stored inside durable offline dir
  if (item.uri.startsWith(dir)) return item.uri;
  // Don't copy ph:// asset URIs directly — keep original URI + assetId
  if (
    item.uri.startsWith('ph://') ||
    item.uri.startsWith('assets-library://') ||
    item.uri.startsWith('content://')
  ) {
    return item.uri;
  }

  const safeName = (item.filename || 'photo.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
  const dest = `${dir}${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${safeName}`;
  try {
    await FileSystem.copyAsync({ from: item.uri, to: dest });
    return dest;
  } catch {
    return item.uri;
  }
}

export async function loadOfflineQueue(): Promise<OfflineQueuedPhoto[]> {
  const path = queueFilePath();
  if (!path) return [];
  try {
    const info = await FileSystem.getInfoAsync(path);
    if (!info.exists) return [];
    const raw = await FileSystem.readAsStringAsync(path);
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is OfflineQueuedPhoto =>
        Boolean(entry) &&
        typeof entry === 'object' &&
        typeof (entry as OfflineQueuedPhoto).id === 'string' &&
        typeof (entry as OfflineQueuedPhoto).sessionId === 'string' &&
        typeof (entry as OfflineQueuedPhoto).uri === 'string'
    );
  } catch {
    return [];
  }
}

async function saveOfflineQueue(items: OfflineQueuedPhoto[]): Promise<void> {
  const path = queueFilePath();
  if (!path) return;
  try {
    await FileSystem.writeAsStringAsync(path, JSON.stringify(items));
  } catch {
    // Ignore disk write failure
  }
}

function computeBackoffMs(attempts: number): number {
  const exp = Math.min(attempts, 4);
  return Math.min(60_000, 5_000 * Math.pow(2, exp));
}

export async function enqueueOfflinePhoto(
  sessionId: string,
  item: LocalPhotoItem,
  errorMessage: string
): Promise<OfflineQueuedPhoto[]> {
  const existing = await loadOfflineQueue();
  const idx = existing.findIndex(
    (entry) =>
      entry.sessionId === sessionId &&
      (entry.id === item.id ||
        (Boolean(item.cameraKey) && entry.cameraKey === item.cameraKey) ||
        (Boolean(item.uri) && entry.originalUri === item.uri))
  );

  const now = Date.now();
  if (idx >= 0) {
    const current = existing[idx];
    const nextAttempts = current.attempts + 1;
    existing[idx] = {
      ...current,
      attempts: nextAttempts,
      nextRetryAt: now + computeBackoffMs(nextAttempts),
      lastError: errorMessage,
    };
    await saveOfflineQueue(existing);
    return existing;
  }

  const durableUri = await persistMediaFileDurably(item);
  const entry: OfflineQueuedPhoto = {
    id: item.id,
    sessionId,
    uri: durableUri,
    originalUri: item.uri,
    assetId: item.assetId ?? null,
    filename: item.filename,
    creationTime: item.creationTime,
    cameraHandle: item.cameraHandle,
    cameraKey: item.cameraKey,
    fileSize: item.fileSize,
    attempts: 1,
    nextRetryAt: now + computeBackoffMs(0),
    lastError: errorMessage,
    queuedAt: now,
  };

  const next = [...existing, entry];
  if (next.length > MAX_QUEUE_SIZE) {
    const dropped = next.splice(0, next.length - MAX_QUEUE_SIZE);
    const dir = durableMediaDirPath();
    if (dir) {
      for (const d of dropped) {
        if (d.uri.startsWith(dir)) {
          void FileSystem.deleteAsync(d.uri, { idempotent: true }).catch(
            () => undefined
          );
        }
      }
    }
  }

  await saveOfflineQueue(next);
  return next;
}

export async function removeOfflinePhotoById(
  itemId: string
): Promise<OfflineQueuedPhoto[]> {
  const existing = await loadOfflineQueue();
  const target = existing.find((e) => e.id === itemId);
  if (!target) return existing;

  const remaining = existing.filter((e) => e.id !== itemId);
  await saveOfflineQueue(remaining);

  const dir = durableMediaDirPath();
  if (dir && target.uri.startsWith(dir)) {
    void FileSystem.deleteAsync(target.uri, { idempotent: true }).catch(
      () => undefined
    );
  }
  return remaining;
}

export async function clearOfflineQueueForSession(
  sessionId?: string | null
): Promise<OfflineQueuedPhoto[]> {
  const existing = await loadOfflineQueue();
  const dir = durableMediaDirPath();
  const toDelete = sessionId
    ? existing.filter((e) => e.sessionId === sessionId)
    : existing;
  const remaining = sessionId
    ? existing.filter((e) => e.sessionId !== sessionId)
    : [];

  await saveOfflineQueue(remaining);
  if (dir) {
    for (const d of toDelete) {
      if (d.uri.startsWith(dir)) {
        void FileSystem.deleteAsync(d.uri, { idempotent: true }).catch(
          () => undefined
        );
      }
    }
  }
  return remaining;
}

export function toLocalPhotoItem(entry: OfflineQueuedPhoto): LocalPhotoItem {
  return {
    id: entry.id,
    uri: entry.uri,
    assetId: entry.assetId ?? null,
    filename: entry.filename,
    creationTime: entry.creationTime,
    cameraHandle: entry.cameraHandle,
    cameraKey: entry.cameraKey,
    fileSize: entry.fileSize,
  };
}
