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

const RELEASES_PATH = path.join(
  process.cwd(),
  'public',
  'ota',
  'releases.json'
);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

interface CachedOtaSummary {
  otaUpdatedAt: string | null;
  otaChannels: Record<string, unknown>;
}

let cachedOtaSummary: CachedOtaSummary | undefined;

async function loadOtaSummary(): Promise<CachedOtaSummary> {
  if (IS_PRODUCTION && cachedOtaSummary !== undefined) {
    return cachedOtaSummary;
  }

  let otaUpdatedAt: string | null = null;
  let otaChannels: Record<string, unknown> = {};

  try {
    const raw = await fs.readFile(RELEASES_PATH, 'utf8');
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

  const summary = { otaUpdatedAt, otaChannels };
  if (IS_PRODUCTION) {
    cachedOtaSummary = summary;
  }
  return summary;
}

export async function GET() {
  const version = process.env.NEXT_PUBLIC_APP_VERSION ?? '1.2.24';
  const buildId = process.env.NEXT_PUBLIC_BUILD_ID ?? 'dev';
  const { otaUpdatedAt, otaChannels } = await loadOtaSummary();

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
