import { SessionGalleryClient } from '@/components/SessionGalleryClient';
import {
  loadInitialSessionSnapshot,
  type SessionSnapshot,
} from '@/services/sessionRepository';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  let initialSnapshot: SessionSnapshot = {
    session: null,
    photos: [],
    isLive: false,
  };

  try {
    initialSnapshot = await loadInitialSessionSnapshot();
  } catch {
    initialSnapshot = { session: null, photos: [], isLive: false };
  }

  return <SessionGalleryClient initialSnapshot={initialSnapshot} />;
}
