import { SessionGalleryClient } from '@/components/SessionGalleryClient';
import {
  loadInitialSessionSnapshot,
  type SessionSnapshot,
} from '@/services/sessionRepository';

export const dynamic = 'force-dynamic';

export default async function GuestSessionPage({
  params,
}: {
  params: Promise<{ hash?: string }>;
}) {
  const resolvedParams = await params;
  const hash =
    typeof resolvedParams?.hash === 'string' && resolvedParams.hash.trim()
      ? resolvedParams.hash.trim()
      : undefined;

  let initialSnapshot: SessionSnapshot | null = null;
  if (hash) {
    try {
      initialSnapshot = await loadInitialSessionSnapshot(hash);
    } catch {
      initialSnapshot = null;
    }
  }

  return (
    <SessionGalleryClient hash={hash} initialSnapshot={initialSnapshot} />
  );
}
