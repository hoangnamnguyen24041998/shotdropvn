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

  if (!initialSnapshot.session) {
    return <main className="min-h-screen bg-[#F7F7F5]" />;
  }

  return <SessionGalleryClient initialSnapshot={initialSnapshot} />;
}
