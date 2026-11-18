import { NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

interface OtaReleasesSummary {
  updatedAt?: string | null;
  releases?: Record<
    string,
    Record<
      string,
      Record<
        string,
        {
          id: string;
          version?: string;
          createdAt: string;
        }
      >
    >
  >;
}

export async function GET() {
  const version = process.env.NEXT_PUBLIC_APP_VERSION ?? '1.2.24';
  const buildId = process.env.NEXT_PUBLIC_BUILD_ID ?? 'dev';

  let otaUpdatedAt: string | null = null;
  let otaChannels: Record<string, unknown> = {};

  try {
    const releasesPath = path.join(
      process.cwd(),
      'public',
      'ota',
      'releases.json'
    );
    const raw = await fs.readFile(releasesPath, 'utf8');
    const parsed = JSON.parse(raw) as OtaReleasesSummary;
    otaUpdatedAt = parsed.updatedAt ?? null;
    if (parsed.releases) {
      otaChannels = Object.fromEntries(
        Object.entries(parsed.releases).map(([channel, runtimes]) => [
          channel,
          Object.fromEntries(
            Object.entries(runtimes).map(([rt, platforms]) => [
              rt,
              Object.fromEntries(
                Object.entries(platforms).map(([plat, rel]) => [
                  plat,
                  {
                    id: rel.id,
                    version: rel.version ?? null,
                    createdAt: rel.createdAt,
                  },
                ])
              ),
            ])
          ),
        ])
      );
    }
  } catch {
    // Missing or empty releases.json is safe
  }

  return NextResponse.json(
    {
      version,
      buildId,
      otaUpdatedAt,
      otaChannels,
    },
    {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    }
  );
}
