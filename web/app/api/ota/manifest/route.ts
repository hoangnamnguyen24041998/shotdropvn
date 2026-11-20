import { NextRequest, NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

interface OtaAssetEntry {
  hash: string;
  key: string;
  contentType: string;
  fileExtension?: string;
  path: string;
}

interface OtaPlatformRelease {
  id: string;
  createdAt: string;
  runtimeVersion: string;
  version?: string;
  launchAsset: OtaAssetEntry;
  assets: OtaAssetEntry[];
  metadata?: Record<string, string>;
}

interface OtaReleasesFile {
  updatedAt?: string | null;
  releases?: Record<
    string,
    Record<string, Record<string, OtaPlatformRelease>>
  >;
}

const PROTOCOL_HEADERS = {
  'expo-protocol-version': '1',
  'expo-sfv-version': '0',
  'cache-control': 'private, max-age=0',
};

const RELEASES_PATH = path.join(
  process.cwd(),
  'public',
  'ota',
  'releases.json'
);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
let cachedReleasesFile: OtaReleasesFile | null | undefined;

async function loadOtaReleases(): Promise<OtaReleasesFile | null> {
  if (IS_PRODUCTION && cachedReleasesFile !== undefined) {
    return cachedReleasesFile;
  }
  try {
    const raw = await fs.readFile(RELEASES_PATH, 'utf8');
    const parsed = JSON.parse(raw) as OtaReleasesFile;
    if (IS_PRODUCTION) {
      cachedReleasesFile = parsed;
    }
    return parsed;
  } catch {
    if (IS_PRODUCTION) {
      cachedReleasesFile = null;
    }
    return null;
  }
}

function resolvePublicOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get('x-forwarded-host');
  const forwardedProto = request.headers.get('x-forwarded-proto') || 'https';
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  const host = request.headers.get('host');
  if (host) {
    const proto = host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https';
    return `${proto}://${host}`;
  }
  return 'https://web-six-alpha-35.vercel.app';
}

function toAssetUrl(origin: string, assetPath: string): string {
  const normalized = assetPath.startsWith('/') ? assetPath : `/${assetPath}`;
  return `${origin}${normalized}`;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const platform = (
    request.headers.get('expo-platform') ||
    searchParams.get('platform') ||
    ''
  )
    .trim()
    .toLowerCase();
  const runtimeVersion = (
    request.headers.get('expo-runtime-version') ||
    searchParams.get('runtimeVersion') ||
    ''
  ).trim();
  const channel = (
    request.headers.get('expo-channel-name') ||
    searchParams.get('channel') ||
    'production'
  ).trim();
  const currentUpdateId = (
    request.headers.get('expo-current-update-id') || ''
  )
    .trim()
    .toLowerCase();

  if ((platform !== 'ios' && platform !== 'android') || !runtimeVersion) {
    return new NextResponse(null, {
      status: 204,
      headers: PROTOCOL_HEADERS,
    });
  }

  const parsedReleases = await loadOtaReleases();
  const release: OtaPlatformRelease | undefined =
    parsedReleases?.releases?.[channel]?.[runtimeVersion]?.[platform];

  if (!release || !release.id || !release.launchAsset?.path) {
    return new NextResponse(null, {
      status: 204,
      headers: PROTOCOL_HEADERS,
    });
  }

  if (currentUpdateId && currentUpdateId === release.id.toLowerCase()) {
    return new NextResponse(null, {
      status: 204,
      headers: PROTOCOL_HEADERS,
    });
  }

  const origin = resolvePublicOrigin(request);
  const manifestPayload = {
    id: release.id,
    createdAt: release.createdAt,
    runtimeVersion: release.runtimeVersion,
    launchAsset: {
      hash: release.launchAsset.hash,
      key: release.launchAsset.key,
      contentType: release.launchAsset.contentType,
      ...(release.launchAsset.fileExtension
        ? { fileExtension: release.launchAsset.fileExtension }
        : {}),
      url: toAssetUrl(origin, release.launchAsset.path),
    },
    assets: (release.assets ?? []).map((asset) => ({
      hash: asset.hash,
      key: asset.key,
      contentType: asset.contentType,
      ...(asset.fileExtension ? { fileExtension: asset.fileExtension } : {}),
      url: toAssetUrl(origin, asset.path),
    })),
    metadata: {
      channel,
      ...(release.metadata ?? {}),
    },
    extra: {
      expoClient: {
        name: 'ShotDropVN',
        slug: 'shotdropvn',
        version: release.version ?? release.runtimeVersion,
      },
    },
  };

  return new NextResponse(JSON.stringify(manifestPayload), {
    status: 200,
    headers: {
      ...PROTOCOL_HEADERS,
      'content-type': 'application/expo+json; charset=utf-8',
      'expo-manifest-filters': `channel="${channel}"`,
    },
  });
}
