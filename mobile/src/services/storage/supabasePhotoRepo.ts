import { getBackendConfig } from '../../config/backendConfig';
import { getSupabaseClient, isSupabaseReady } from '../../lib/supabase';
import { fetchWithTimeout } from './storageHelpers';
import type { RemotePhotoRow, StorageBackendAdapter } from './storageTypes';

type SupabasePhotoMethods = Pick<
  StorageBackendAdapter,
  'listSessionPhotos' | 'deletePhotos' | 'endSession' | 'endAllSessions'
>;

export const supabasePhotoRepo: SupabasePhotoMethods = {
  async listSessionPhotos(sessionId: string): Promise<RemotePhotoRow[]> {
    const { photosTable } = getBackendConfig().supabase;
    const { data: rows, error } = await getSupabaseClient()
      .from(photosTable)
      .select('id, client_photo_id, image_url, storage_path, created_at')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    return (rows ?? []).map((row) => ({
      id: row.id as string,
      clientPhotoId: (row.client_photo_id as string | null) ?? null,
      imageUrl: row.image_url as string,
      storagePath: (row.storage_path as string | null) ?? null,
      createdAt: (row.created_at as string | null) ?? null,
    }));
  },

  async deletePhotos(
    clientPhotoIds: string[],
    knownStoragePaths: string[] = []
  ): Promise<void> {
    if (clientPhotoIds.length === 0) return;

    const cfg = getBackendConfig();
    const { storageBucket, photosTable } = cfg.supabase;
    const client = getSupabaseClient();

    if (client) {
      try {
        const { data: dbRows } = await client
          .from(photosTable)
          .select('id, storage_path, thumb_storage_path, client_photo_id')
          .in('client_photo_id', clientPhotoIds);

        const storagePaths = new Set<string>(knownStoragePaths);
        for (const row of dbRows ?? []) {
          if (row.storage_path) {
            storagePaths.add(row.storage_path as string);
          }
          if (row.thumb_storage_path) {
            storagePaths.add(row.thumb_storage_path as string);
          }
        }

        const cleanupTasks: PromiseLike<unknown>[] = [
          client
            .from(photosTable)
            .delete()
            .in('client_photo_id', clientPhotoIds),
        ];
        if (storagePaths.size > 0) {
          cleanupTasks.push(
            client.storage
              .from(storageBucket)
              .remove(Array.from(storagePaths))
          );
        }
        await Promise.all(cleanupTasks);
      } catch (sbErr) {
        console.warn('[StorageAdapter] Lỗi xoá remote photo:', sbErr);
      }
    }

    await fetchWithTimeout(`${cfg.webOrigin}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'delete_photos',
        client_photo_ids: clientPhotoIds,
      }),
    }).catch(() => undefined);
  },

  async endSession(sessionId: string, qrCodeHash?: string): Promise<void> {
    const cfg = getBackendConfig();
    const { storageBucket, photosTable, sessionsTable } = cfg.supabase;

    if (isSupabaseReady()) {
      const client = getSupabaseClient();

      // Delete DB records first so Web/Mobile immediately reflect session termination
      const { error: photosDelErr } = await client
        .from(photosTable)
        .delete()
        .eq('session_id', sessionId);
      if (photosDelErr) {
        throw new Error(`Lỗi xoá ảnh phiên: ${photosDelErr.message}`);
      }

      const { error: sessDelErr } = await client
        .from(sessionsTable)
        .delete()
        .eq('id', sessionId);
      if (sessDelErr) {
        throw new Error(`Lỗi xoá phiên chụp: ${sessDelErr.message}`);
      }

      // Clean up Storage objects in parallel in the background without blocking UI
      void Promise.all([
        client.storage.from(storageBucket).list(sessionId, { limit: 1000 }),
        client.storage
          .from(storageBucket)
          .list(`${sessionId}/thumbs`, { limit: 1000 }),
      ])
        .then(async ([{ data: childFiles }, { data: thumbFiles }]) => {
          const paths = [
            ...(childFiles ?? [])
              .filter((c) => Boolean(c.name) && Boolean(c.id))
              .map((c) => `${sessionId}/${c.name}`),
            ...(thumbFiles ?? [])
              .filter((c) => Boolean(c.name) && Boolean(c.id))
              .map((c) => `${sessionId}/thumbs/${c.name}`),
          ];
          const chunks: Promise<unknown>[] = [];
          for (let i = 0; i < paths.length; i += 100) {
            chunks.push(
              client.storage.from(storageBucket).remove(paths.slice(i, i + 100))
            );
          }
          await Promise.all(chunks);
        })
        .catch(() => undefined);
    }

    void fetchWithTimeout(`${cfg.webOrigin}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'end_session',
        session_id: sessionId,
        qr_code_hash: qrCodeHash ?? null,
      }),
    }).catch(() => undefined);
  },

  async endAllSessions(sessionHint?: {
    id?: string | null;
    qrCodeHash?: string | null;
  }): Promise<void> {
    const cfg = getBackendConfig();
    const { storageBucket, photosTable, sessionsTable } = cfg.supabase;

    if (isSupabaseReady()) {
      const client = getSupabaseClient();

      const pathsToRemove = new Set<string>();
      const { data: rootEntries, error: rootListErr } = await client.storage
        .from(storageBucket)
        .list('', { limit: 1000 });
      if (rootListErr) {
        throw new Error(
          `Không đọc được kho ảnh để dọn dẹp: ${rootListErr.message}`
        );
      }

      const folderNames = new Set<string>();
      if (sessionHint?.id) {
        folderNames.add(sessionHint.id);
      }

      for (const entry of rootEntries ?? []) {
        if (!entry.name) continue;
        if (!entry.id) {
          folderNames.add(entry.name);
        } else {
          pathsToRemove.add(entry.name);
        }
      }

      const folderListings = await Promise.all(
        Array.from(folderNames).map(async (folder) => {
          const { data: childFiles } = await client.storage
            .from(storageBucket)
            .list(folder, { limit: 1000 });
          return { folder, childFiles: childFiles ?? [] };
        })
      );
      for (const { folder, childFiles } of folderListings) {
        for (const child of childFiles) {
          if (child.name) {
            pathsToRemove.add(`${folder}/${child.name}`);
          }
        }
      }

      const allPaths = Array.from(pathsToRemove);
      for (let i = 0; i < allPaths.length; i += 100) {
        const chunk = allPaths.slice(i, i + 100);
        const { error: rmErr } = await client.storage
          .from(storageBucket)
          .remove(chunk);
        if (rmErr) {
          throw new Error(`Lỗi xoá file ảnh trên Storage: ${rmErr.message}`);
        }
      }

      const { error: photosDelErr } = await client
        .from(photosTable)
        .delete()
        .not('id', 'is', null);
      if (photosDelErr) {
        throw new Error(`Lỗi xoá danh sách ảnh: ${photosDelErr.message}`);
      }

      const { error: sessionsDelErr } = await client
        .from(sessionsTable)
        .delete()
        .not('id', 'is', null);
      if (sessionsDelErr) {
        throw new Error(`Lỗi xoá phiên chụp: ${sessionsDelErr.message}`);
      }

      const { data: remainingSessions, error: verifyErr } = await client
        .from(sessionsTable)
        .select('id')
        .limit(1);
      if (verifyErr) {
        throw new Error(`Lỗi xác minh xoá phiên: ${verifyErr.message}`);
      }
      if (remainingSessions && remainingSessions.length > 0) {
        throw new Error('Vẫn còn phiên trên máy chủ chưa xoá được.');
      }
    }

    await fetchWithTimeout(`${cfg.webOrigin}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'end_all_sessions',
        session_id: sessionHint?.id ?? null,
        qr_code_hash: sessionHint?.qrCodeHash ?? null,
      }),
    }).catch(() => undefined);
  },
};
