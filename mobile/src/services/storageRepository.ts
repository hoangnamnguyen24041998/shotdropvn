import { getBackendConfig } from '../config/backendConfig';
import { customRestAdapter } from './storage/customRestAdapter';
import type { StorageBackendAdapter } from './storage/storageTypes';
import { supabasePhotoRepo } from './storage/supabasePhotoRepo';
import { supabaseSessionRepo } from './storage/supabaseSessionRepo';
import { uploadPhotoToSupabase } from './storage/supabaseUploadRepo';

export {
  type CreateSessionOptions,
  type RemotePhotoRow,
  type StorageBackendAdapter,
  SupabaseNotConfiguredError,
  type UploadPhotoInput,
  type UploadPhotoOutput,
} from './storage/storageTypes';

const supabaseAdapter: StorageBackendAdapter = {
  ...supabaseSessionRepo,
  ...supabasePhotoRepo,
  uploadPhoto: uploadPhotoToSupabase,
};

export function getStorageAdapter(): StorageBackendAdapter {
  return getBackendConfig().provider === 'custom-rest'
    ? customRestAdapter
    : supabaseAdapter;
}
