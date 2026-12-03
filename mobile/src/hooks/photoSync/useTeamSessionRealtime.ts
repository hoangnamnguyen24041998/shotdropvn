import { useEffect } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { ActiveSession, LocalPhotoItem } from '../../types';
import { getBackendConfig } from '../../config/backendConfig';
import { resolveRemotePhotoUriForDisplay } from '../../lib/mediaCodec';
import { getSupabaseClient, isSupabaseReady } from '../../lib/supabase';
import type { UploadedTrackingRefs } from './photoSyncUtils';

interface UseTeamSessionRealtimeOptions {
  activeSessionId: string | null;
  activeSessionRef: MutableRefObject<ActiveSession | null>;
  recentPhotosRef: MutableRefObject<LocalPhotoItem[]>;
  trackingRefs: UploadedTrackingRefs;
  setRecentPhotos: Dispatch<SetStateAction<LocalPhotoItem[]>>;
  setSelectedPhotoIds: Dispatch<SetStateAction<string[]>>;
}

// Live Realtime sync for shared Team QR sessions: stream teammate photo inserts/deletes automatically
export function useTeamSessionRealtime({
  activeSessionId,
  activeSessionRef,
  recentPhotosRef,
  trackingRefs,
  setRecentPhotos,
  setSelectedPhotoIds,
}: UseTeamSessionRealtimeOptions): void {
  useEffect(() => {
    if (
      !activeSessionId ||
      !isSupabaseReady() ||
      getBackendConfig().provider !== 'supabase'
    ) {
      return;
    }

    let cancelled = false;
    const client = getSupabaseClient();
    const photosTable = getBackendConfig().supabase.photosTable;

    const channel = client
      .channel(`mobile_team_photos_${activeSessionId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: photosTable,
          filter: `session_id=eq.${activeSessionId}`,
        },
        (payload) => {
          const newRow = (payload.new ?? null) as {
            id?: string;
            client_photo_id?: string | null;
            image_url?: string;
            storage_path?: string | null;
            created_at?: string | null;
          } | null;
          if (!newRow?.image_url) return;

          const itemId = newRow.client_photo_id || newRow.id;
          if (!itemId) return;

          if (
            trackingRefs.uploadedIdsSetRef.current.has(itemId) ||
            recentPhotosRef.current.some((p) => p.id === itemId)
          ) {
            return;
          }

          void (async () => {
            const displayUri = await resolveRemotePhotoUriForDisplay(
              newRow.image_url!,
              itemId
            );
            if (cancelled || activeSessionRef.current?.id !== activeSessionId) {
              return;
            }
            if (trackingRefs.uploadedIdsSetRef.current.has(itemId)) {
              return;
            }
            trackingRefs.uploadedIdsSetRef.current.add(itemId);
            if (displayUri) {
              trackingRefs.uploadedUrisSetRef.current.add(displayUri);
            }
            trackingRefs.uploadedMetaMapRef.current.set(itemId, {
              storagePath: newRow.storage_path ?? undefined,
            });

            const remoteItem: LocalPhotoItem = {
              id: itemId,
              uri: displayUri,
              filename:
                newRow.storage_path?.split('/').pop() ||
                `TEAM_${Date.now()}.JPG`,
              creationTime: newRow.created_at
                ? Date.parse(newRow.created_at) || Date.now()
                : Date.now(),
            };

            setRecentPhotos((prev) =>
              prev.some((p) => p.id === itemId) ? prev : [remoteItem, ...prev]
            );
          })();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: photosTable,
        },
        (payload) => {
          const oldRow = (payload.old ?? null) as {
            id?: string;
            client_photo_id?: string | null;
          } | null;
          if (!oldRow) return;
          const targetIds = new Set<string>(
            [oldRow.id, oldRow.client_photo_id].filter((v): v is string =>
              Boolean(v)
            )
          );
          if (targetIds.size === 0) return;

          for (const tid of targetIds) {
            trackingRefs.uploadedIdsSetRef.current.delete(tid);
            trackingRefs.uploadedMetaMapRef.current.delete(tid);
          }
          setRecentPhotos((prev) => {
            const hasMatch = prev.some((p) => targetIds.has(p.id));
            return hasMatch ? prev.filter((p) => !targetIds.has(p.id)) : prev;
          });
          setSelectedPhotoIds((prev) => {
            const hasMatch = prev.some((id) => targetIds.has(id));
            return hasMatch ? prev.filter((id) => !targetIds.has(id)) : prev;
          });
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      void client.removeChannel(channel);
    };
  }, [
    activeSessionId,
    activeSessionRef,
    recentPhotosRef,
    setRecentPhotos,
    setSelectedPhotoIds,
    trackingRefs,
  ]);
}
