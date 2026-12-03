import { Alert, Platform } from 'react-native';
import type { MutableRefObject } from 'react';
import { pickMedia, type Asset as MediaPickerAsset } from 'react-native-media-picker-kit';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as FileSystem from 'expo-file-system/legacy';
import type { LocalPhotoItem } from '../../types';
import { resolveRemotePhotoUriForDisplay } from '../../lib/mediaCodec';
import { getStorageAdapter } from '../../services/storageRepository';
import {
  listOtgDirectoryJpegs,
  type CameraCardPhotoItem,
  type ImportedOtgPhoto,
} from '../../lib/usbOtg';

export const ACTIVE_PHOTOS_FILE = 'shotdrop_active_photos.json';

export interface UploadedTrackingRefs {
  uploadedIdsSetRef: MutableRefObject<Set<string>>;
  uploadedUrisSetRef: MutableRefObject<Set<string>>;
  uploadedCameraKeysSetRef: MutableRefObject<Set<string>>;
  uploadedMetaMapRef: MutableRefObject<Map<string, { storagePath?: string }>>;
}

export function getActivePhotosFilePath(): string {
  return `${FileSystem.documentDirectory ?? ''}${ACTIVE_PHOTOS_FILE}`;
}

export async function readOtgJpegFiles(directoryUri: string): Promise<string[]> {
  if (Platform.OS === 'ios') {
    return listOtgDirectoryJpegs(directoryUri);
  }
  const files =
    await FileSystem.StorageAccessFramework.readDirectoryAsync(directoryUri);
  return files.filter((f) => /\.(jpe?g)$/i.test(decodeURIComponent(f)));
}

export function mapImportedOtgPhoto(p: ImportedOtgPhoto): LocalPhotoItem {
  return {
    id: p.id,
    uri: p.uri,
    filename: p.filename,
    creationTime: p.creationTime,
    cameraHandle: p.handle,
    cameraKey: p.cameraKey,
    fileSize: p.size,
  };
}

export function mapSafFilesToLocalPhotoItems(
  fileUris: string[],
  idPrefix: string,
  knownSafFilesSet?: Set<string>
): LocalPhotoItem[] {
  const now = Date.now();
  return fileUris.map((fileUri, idx) => {
    knownSafFilesSet?.add(fileUri);
    const decoded = decodeURIComponent(fileUri);
    const namePart =
      decoded.split('/').pop()?.split(':').pop() ||
      `OTG_${now}_${idx}.JPG`;
    return {
      id: `${idPrefix}-${now}-${idx}`,
      uri: fileUri,
      filename: namePart,
      creationTime: now + idx,
    };
  });
}

export function collectOtgIdentityTokens(item: {
  handle?: number;
  filename: string;
  size?: number;
  cameraKey?: string;
}): string[] {
  const lower = item.filename.trim().toLowerCase();
  const tokens: string[] = [];
  if (item.cameraKey) tokens.push(`key:${item.cameraKey}`);
  if (item.handle !== undefined) tokens.push(`h:${item.handle}:${lower}`);
  if (item.size && item.size > 0) tokens.push(`sz:${lower}#${item.size}`);
  return tokens;
}

export function resolvePickedPhotoFilename(
  asset: MediaPickerAsset,
  idx: number
): string {
  const fallback = `PHOTO_${Date.now()}_${idx + 1}.jpg`;
  const rawName = (asset.fileName || fallback).trim();
  const uriLower = (asset.uri || '').toLowerCase();
  const isJpegAsset =
    asset.type === 'image/jpeg' ||
    uriLower.endsWith('.jpg') ||
    uriLower.endsWith('.jpeg');

  if (isJpegAsset && /\.(heic|heif)$/i.test(rawName)) {
    return rawName.replace(/\.(heic|heif)$/i, '.jpg');
  }
  if (!/\.[a-z0-9]{2,5}$/i.test(rawName)) {
    return `${rawName}.jpg`;
  }
  return rawName;
}

export async function readPhotoItemAsBase64(
  item: LocalPhotoItem
): Promise<string> {
  if (item.base64) {
    return item.base64;
  }

  let sourceUri = item.uri;
  if (
    (sourceUri.startsWith('ph://') ||
      sourceUri.startsWith('assets-library://')) &&
    item.assetId
  ) {
    const assetInfo = await MediaLibrary.getAssetInfoAsync(item.assetId, {
      shouldDownloadFromNetwork: true,
    });
    if (assetInfo.localUri) {
      sourceUri = assetInfo.localUri;
    }
  }

  try {
    return await FileSystem.readAsStringAsync(sourceUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
  } catch (directErr) {
    if (!FileSystem.cacheDirectory) {
      throw directErr;
    }
    const tempReadPath = `${FileSystem.cacheDirectory}shotdrop_read_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 7)}.tmp`;
    try {
      await FileSystem.copyAsync({ from: sourceUri, to: tempReadPath });
      return await FileSystem.readAsStringAsync(tempReadPath, {
        encoding: FileSystem.EncodingType.Base64,
      });
    } finally {
      await FileSystem.deleteAsync(tempReadPath, { idempotent: true }).catch(
        () => undefined
      );
    }
  }
}

export function showPhotoLimitAlertDialog(
  limit: number,
  currentCount: number,
  lastLimitAlertAtRef: MutableRefObject<number>,
  onOpenProUpgrade?: () => void
): void {
  const now = Date.now();
  if (now - lastLimitAlertAtRef.current < 3000) return;
  lastLimitAlertAtRef.current = now;
  Alert.alert(
    `Đã đạt giới hạn ${limit} ảnh/phiên`,
    `Gói Free hỗ trợ tối đa ${limit} ảnh cho 1 phiên chụp (hiện có ${currentCount}/${limit} ảnh). Nâng cấp gói Pro để tăng dung lượng upload không giới hạn.`,
    [
      { text: 'Để sau', style: 'cancel' },
      {
        text: 'Đổi gói Pro',
        onPress: () => onOpenProUpgrade?.(),
      },
    ]
  );
}

export function isItemTrackedUploaded(
  item: { id: string; uri?: string; cameraKey?: string },
  tracking: Pick<
    UploadedTrackingRefs,
    'uploadedIdsSetRef' | 'uploadedUrisSetRef' | 'uploadedCameraKeysSetRef'
  >
): boolean {
  return (
    tracking.uploadedIdsSetRef.current.has(item.id) ||
    (Boolean(item.uri) && tracking.uploadedUrisSetRef.current.has(item.uri!)) ||
    (item.cameraKey
      ? tracking.uploadedCameraKeysSetRef.current.has(item.cameraKey)
      : false)
  );
}

export function isCardPhotoMatchInSession(
  cardItem: CameraCardPhotoItem,
  recentPhotos: LocalPhotoItem[],
  uploadedCameraKeysSet: Set<string>
): boolean {
  if (cardItem.cameraKey && uploadedCameraKeysSet.has(cardItem.cameraKey)) {
    return true;
  }
  const lowerCardName = cardItem.filename.toLowerCase();
  return recentPhotos.some((uploaded) => {
    if (
      uploaded.cameraKey &&
      cardItem.cameraKey &&
      uploaded.cameraKey === cardItem.cameraKey
    ) {
      return true;
    }
    if (
      uploaded.cameraHandle !== undefined &&
      uploaded.cameraHandle === cardItem.handle &&
      uploaded.filename.toLowerCase() === lowerCardName
    ) {
      return true;
    }
    if (uploaded.filename.toLowerCase() === lowerCardName) {
      if (cardItem.size > 0 && uploaded.fileSize && uploaded.fileSize > 0) {
        return uploaded.fileSize === cardItem.size;
      }
      return true;
    }
    return false;
  });
}

export function persistActivePhotosMetadata(
  sessionId: string | undefined,
  recentPhotos: LocalPhotoItem[]
): void {
  const photosPath = getActivePhotosFilePath();
  if (!photosPath) return;

  if (!sessionId || recentPhotos.length === 0) {
    if (!sessionId) {
      void FileSystem.deleteAsync(photosPath, { idempotent: true }).catch(
        () => undefined
      );
    }
    return;
  }

  const compact = recentPhotos.map((p) => ({
    id: p.id,
    uri: p.uri,
    filename: p.filename,
    creationTime: p.creationTime,
    cameraHandle: p.cameraHandle,
    cameraKey: p.cameraKey,
    fileSize: p.fileSize,
  }));
  void FileSystem.writeAsStringAsync(
    photosPath,
    JSON.stringify({ sessionId, photos: compact })
  ).catch(() => undefined);
}

export function deleteActivePhotosMetadata(): void {
  const photosPath = getActivePhotosFilePath();
  if (!photosPath) return;
  void FileSystem.deleteAsync(photosPath, { idempotent: true }).catch(
    () => undefined
  );
}

export async function loadLocalActivePhotosMap(
  sessionId: string
): Promise<Map<string, LocalPhotoItem>> {
  const photosPath = getActivePhotosFilePath();
  const localById = new Map<string, LocalPhotoItem>();
  try {
    const info = await FileSystem.getInfoAsync(photosPath);
    if (info.exists) {
      const raw = await FileSystem.readAsStringAsync(photosPath);
      const parsed = JSON.parse(raw) as {
        sessionId?: string;
        photos?: LocalPhotoItem[];
      } | null;
      if (parsed?.sessionId === sessionId && Array.isArray(parsed.photos)) {
        for (const p of parsed.photos) {
          if (p?.id) localById.set(p.id, p);
        }
      }
    }
  } catch {
    // Ignore corrupt cache
  }
  return localById;
}

export async function fetchRestoredSessionPhotos(
  sessionId: string,
  localById: Map<string, LocalPhotoItem>,
  isStale: () => boolean
): Promise<{
  restored: LocalPhotoItem[];
  storagePaths: Array<string | undefined>;
} | null> {
  const rows = await getStorageAdapter().listSessionPhotos(sessionId);
  if (isStale()) return null;

  const restored: LocalPhotoItem[] = [];
  const storagePaths: Array<string | undefined> = [];
  const CHUNK_SIZE = 6;

  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE);
    const chunkItems = await Promise.all(
      chunk.map(async (row, offset) => {
        const id = row.clientPhotoId || row.id;
        const localMatch = localById.get(id);
        let validLocalUri: string | null = null;
        if (localMatch?.uri) {
          try {
            const localInfo = await FileSystem.getInfoAsync(localMatch.uri);
            if (localInfo.exists && !localInfo.isDirectory) {
              validLocalUri = localMatch.uri;
            }
          } catch {
            validLocalUri = null;
          }
        }
        const displayUri =
          validLocalUri ||
          (await resolveRemotePhotoUriForDisplay(row.imageUrl, id));
        const item: LocalPhotoItem = localMatch
          ? {
              ...localMatch,
              uri: displayUri,
            }
          : {
              id,
              uri: displayUri,
              filename:
                row.storagePath?.split('/').pop() ||
                `PHOTO_${i + offset + 1}.JPG`,
              creationTime: row.createdAt
                ? Date.parse(row.createdAt) || Date.now()
                : Date.now(),
            };
        return { item, storagePath: row.storagePath ?? undefined };
      })
    );

    if (isStale()) return null;
    for (const entry of chunkItems) {
      restored.push(entry.item);
      storagePaths.push(entry.storagePath);
    }
  }

  return { restored, storagePaths };
}

export async function runWithConcurrency<T>(
  workQueue: T[],
  concurrency: number,
  processItem: (item: T) => Promise<void>,
  onBeforeNext?: () => void
): Promise<void> {
  let nextIndex = 0;
  const workerCount = Math.min(concurrency, workQueue.length);
  const runWorker = async () => {
    while (true) {
      onBeforeNext?.();
      if (nextIndex >= workQueue.length) break;
      const currentItem = workQueue[nextIndex++];
      if (currentItem) {
        await processItem(currentItem);
      }
    }
  };
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
}

export async function pickPhoneGalleryItems(): Promise<LocalPhotoItem[] | null> {
  const result = await pickMedia({
    mediaType: 'photo',
    selectionLimit: 20,
    quality: 0.88,
    forceJpg: true,
    includeBase64: false,
    includeExtra: true,
  });

  if (result.errorMessage) {
    Alert.alert('Lỗi chọn ảnh', result.errorMessage);
    return null;
  }
  if (result.didCancel || !result.assets || result.assets.length === 0) {
    return null;
  }

  const now = Date.now();
  const pickedItems: LocalPhotoItem[] = [];
  for (let idx = 0; idx < result.assets.length; idx++) {
    const asset = result.assets[idx];
    if (!asset.uri) continue;
    pickedItems.push({
      id: asset.id || asset.originalPath || `pick-${now}-${idx}`,
      uri: asset.uri,
      assetId: asset.id ?? null,
      filename: resolvePickedPhotoFilename(asset, idx),
      creationTime: now + idx,
      fileSize: asset.fileSize > 0 ? asset.fileSize : undefined,
      base64: asset.base64,
    });
  }
  return pickedItems.length > 0 ? pickedItems : null;
}
