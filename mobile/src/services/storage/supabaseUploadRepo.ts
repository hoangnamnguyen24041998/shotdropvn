import * as FileSystem from 'expo-file-system/legacy';
import { getBackendConfig } from '../../config/backendConfig';
import { getSupabaseClient } from '../../lib/supabase';
import { fetchWithTimeout, resolveUploadAuthContext } from './storageHelpers';
import type { UploadPhotoInput, UploadPhotoOutput } from './storageTypes';

export async function uploadPhotoToSupabase({
  session,
  clientPhotoId,
  cleanFilename,
  payload,
  thumbBase64,
}: UploadPhotoInput): Promise<UploadPhotoOutput> {
  const cfg = getBackendConfig();
  const { url: supabaseUrl, anonKey, storageBucket, photosTable } =
    cfg.supabase;
  const client = getSupabaseClient();
  const { bearerToken, uploaderUserId } =
    await resolveUploadAuthContext(anonKey);
  const ts = Date.now();
  const storagePath = `${session.id}/${ts}_${cleanFilename}`;
  const baseName = cleanFilename.replace(/\.[^.]+$/, '') || 'photo';

  const uploadBinaryViaFs = async (
    targetPath: string,
    base64Content: string,
    contentType: string
  ): Promise<void> => {
    const tempUploadPath = `${FileSystem.cacheDirectory}shotdrop_up_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 8)}.bin`;
    try {
      await FileSystem.writeAsStringAsync(tempUploadPath, base64Content, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const encodedPath = targetPath
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/');
      const uploadEndpoint = `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/${encodeURIComponent(storageBucket)}/${encodedPath}`;

      const uploadRes = await FileSystem.uploadAsync(
        uploadEndpoint,
        tempUploadPath,
        {
          httpMethod: 'POST',
          uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
          sessionType: FileSystem.FileSystemSessionType.FOREGROUND,
          headers: {
            apikey: anonKey,
            Authorization: `Bearer ${bearerToken}`,
            'Content-Type': contentType,
            'x-upsert': 'false',
          },
        }
      );

      if (uploadRes.status < 200 || uploadRes.status >= 300) {
        let detail = uploadRes.body || `HTTP ${uploadRes.status}`;
        try {
          const parsed = JSON.parse(uploadRes.body) as {
            message?: string;
            error?: string;
          };
          detail = parsed.message || parsed.error || detail;
        } catch {
          // Keep raw response text
        }
        throw new Error(
          `Lỗi Supabase Storage (${uploadRes.status}): ${detail}`
        );
      }
    } finally {
      await FileSystem.deleteAsync(tempUploadPath, { idempotent: true }).catch(
        () => undefined
      );
    }
  };

  let thumbUrl: string | null = null;
  let thumbStoragePath: string | null = null;

  const uploadTasks: Array<Promise<void>> = [];

  if (FileSystem.cacheDirectory) {
    uploadTasks.push(
      uploadBinaryViaFs(storagePath, payload.base64, payload.uploadContentType)
    );
    if (thumbBase64) {
      const candidateThumbPath = `${session.id}/thumbs/${ts}_${baseName}_thumb.jpg`;
      uploadTasks.push(
        uploadBinaryViaFs(candidateThumbPath, thumbBase64, 'image/jpeg')
          .then(() => {
            thumbStoragePath = candidateThumbPath;
            const { data: thumbPub } = client.storage
              .from(storageBucket)
              .getPublicUrl(candidateThumbPath);
            thumbUrl = thumbPub.publicUrl;
          })
          .catch(() => {
            // Thumbnail upload is best-effort; never fail the full-res photo upload
          })
      );
    }
    await Promise.all(uploadTasks);
  } else {
    const { error: storageErr } = await client.storage
      .from(storageBucket)
      .upload(storagePath, payload.arrayBuffer, {
        contentType: payload.uploadContentType,
        upsert: false,
      });

    if (storageErr) {
      const statusCode =
        (storageErr as { statusCode?: string | number }).statusCode ?? '';
      throw new Error(
        `Lỗi Supabase Storage${statusCode ? ` (${statusCode})` : ''}: ${storageErr.message}`
      );
    }
  }

  const { data: urlData } = client.storage
    .from(storageBucket)
    .getPublicUrl(storagePath);

  const insertRow: Record<string, unknown> = {
    session_id: session.id,
    image_url: urlData.publicUrl,
    client_photo_id: clientPhotoId,
    storage_path: storagePath,
  };
  if (uploaderUserId) {
    insertRow.uploaded_by = uploaderUserId;
  }
  if (thumbUrl) {
    insertRow.thumb_url = thumbUrl;
  }
  if (thumbStoragePath) {
    insertRow.thumb_storage_path = thumbStoragePath;
  }

  let { error: dbErr } = await client.from(photosTable).insert(insertRow);
  if (
    dbErr &&
    (dbErr.code === '42703' ||
      dbErr.code === 'PGRST204' ||
      /uploaded_by|thumb_url|thumb_storage_path|column/i.test(dbErr.message))
  ) {
    const fallbackInsert = await client.from(photosTable).insert({
      session_id: session.id,
      image_url: urlData.publicUrl,
      client_photo_id: clientPhotoId,
      storage_path: storagePath,
    });
    dbErr = fallbackInsert.error;
  }

  if (dbErr) {
    throw new Error(
      `Lỗi lưu bảng photos (${dbErr.code ?? 'unknown'}): ${dbErr.message}`
    );
  }

  void fetchWithTimeout(
    `${cfg.webOrigin}/api/sync`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'upload_photo',
        session_id: session.id,
        qr_code_hash: session.qr_code_hash,
        client_photo_id: clientPhotoId,
        filename: cleanFilename,
        image_url: urlData.publicUrl,
        thumb_url: thumbUrl,
        codec_mode: payload.codecMode,
      }),
    },
    4000
  ).catch(() => undefined);

  return {
    imageUrl: urlData.publicUrl,
    storagePath,
    thumbUrl,
    thumbStoragePath,
  };
}
