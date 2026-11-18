#!/usr/bin/env node

/**
 * ShotDropVN Self-Hosted OTA Publisher (Expo Updates v1)
 * Usage:
 *   node scripts/ota-publish.js [--channel production]
 *
 * Exports iOS + Android Hermes/JS bundles from `mobile/` into `web/public/ota/`
 * and updates `web/public/ota/releases.json` for `/api/ota/manifest`.
 *
 * Note: Only JS/TS/image assets change safely via OTA while `runtimeVersion`
 * remains unchanged. If native Swift/Kotlin/Pods/Gradle changed, run
 * `npm run bump:native` and rebuild full `.ipa`/`.apk` binaries.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const MOBILE_DIR = path.join(ROOT_DIR, 'mobile');
const WEB_OTA_DIR = path.join(ROOT_DIR, 'web', 'public', 'ota');
const RELEASES_FILE = path.join(WEB_OTA_DIR, 'releases.json');
const TMP_EXPORT_DIR = path.join(ROOT_DIR, '.ota-export-tmp');

function parseArg(flag, fallback) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1].trim();
  }
  return fallback;
}

function sha256Base64Url(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('base64url');
}

function md5Hex(buffer) {
  return crypto.createHash('md5').update(buffer).digest('hex');
}

function resolveMimeType(ext) {
  switch ((ext || '').replace(/^\./, '').toLowerCase()) {
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    case 'gif':
      return 'image/gif';
    case 'svg':
      return 'image/svg+xml';
    case 'ttf':
      return 'font/ttf';
    case 'otf':
      return 'font/otf';
    case 'woff2':
      return 'font/woff2';
    case 'json':
      return 'application/json';
    case 'js':
    case 'hbc':
      return 'application/javascript';
    default:
      return 'application/octet-stream';
  }
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function main() {
  const channel = parseArg('--channel', 'production');
  const appJson = JSON.parse(
    fs.readFileSync(path.join(MOBILE_DIR, 'app.json'), 'utf8')
  );
  const expoCfg = appJson.expo || {};
  const runtimeVersion = String(
    expoCfg.runtimeVersion || expoCfg.version || '1.2.24'
  );
  const appVersion = String(expoCfg.version || runtimeVersion);

  console.log(
    `📦 Exporting ShotDropVN OTA bundle (version=${appVersion}, runtime=${runtimeVersion}, channel=${channel})...`
  );

  fs.rmSync(TMP_EXPORT_DIR, { recursive: true, force: true });
  execSync(
    `npx expo export --platform ios --platform android --output-dir "${TMP_EXPORT_DIR}"`,
    {
      cwd: MOBILE_DIR,
      stdio: 'inherit',
      env: { ...process.env, EXPO_NO_TELEMETRY: '1' },
    }
  );

  const metadataPath = path.join(TMP_EXPORT_DIR, 'metadata.json');
  if (!fs.existsSync(metadataPath)) {
    throw new Error('Missing metadata.json from expo export');
  }
  const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
  const fileMetadata = metadata.fileMetadata || {};

  let existing = { updatedAt: null, releases: {} };
  if (fs.existsSync(RELEASES_FILE)) {
    try {
      existing = JSON.parse(fs.readFileSync(RELEASES_FILE, 'utf8'));
    } catch {
      existing = { updatedAt: null, releases: {} };
    }
  }
  if (!existing.releases) existing.releases = {};
  if (!existing.releases[channel]) existing.releases[channel] = {};
  if (!existing.releases[channel][runtimeVersion]) {
    existing.releases[channel][runtimeVersion] = {};
  }

  const nowIso = new Date().toISOString();
  const targetChannelDir = path.join(WEB_OTA_DIR, channel, runtimeVersion);
  fs.rmSync(targetChannelDir, { recursive: true, force: true });
  ensureDir(targetChannelDir);

  const sharedAssetsOut = path.join(targetChannelDir, 'assets');
  ensureDir(sharedAssetsOut);

  for (const platform of ['ios', 'android']) {
    const platMeta = fileMetadata[platform];
    if (!platMeta || !platMeta.bundle) {
      throw new Error(`Missing exported bundle for ${platform}`);
    }

    const srcBundlePath = path.join(TMP_EXPORT_DIR, platMeta.bundle);
    const bundleBuf = fs.readFileSync(srcBundlePath);
    const bundleExt = path.extname(srcBundlePath) || '.hbc';
    const bundleHash = sha256Base64Url(bundleBuf);
    const bundleKey = md5Hex(bundleBuf);

    const platDir = path.join(targetChannelDir, platform);
    ensureDir(platDir);
    const destBundleName = `bundle-${bundleKey}${bundleExt}`;
    fs.copyFileSync(srcBundlePath, path.join(platDir, destBundleName));

    const assetsManifest = [];
    for (const asset of platMeta.assets || []) {
      const srcAssetPath = path.join(TMP_EXPORT_DIR, asset.path);
      if (!fs.existsSync(srcAssetPath)) continue;
      const assetBuf = fs.readFileSync(srcAssetPath);
      const extWithDot = asset.ext
        ? asset.ext.startsWith('.')
          ? asset.ext
          : `.${asset.ext}`
        : '';
      const assetKey = path.basename(asset.path) || md5Hex(assetBuf);
      const destAssetFilename = `${assetKey}${extWithDot}`;
      fs.copyFileSync(
        srcAssetPath,
        path.join(sharedAssetsOut, destAssetFilename)
      );

      assetsManifest.push({
        hash: sha256Base64Url(assetBuf),
        key: assetKey,
        contentType: resolveMimeType(extWithDot),
        ...(extWithDot ? { fileExtension: extWithDot } : {}),
        path: `/ota/${channel}/${runtimeVersion}/assets/${destAssetFilename}`,
      });
    }

    const releaseId = crypto.randomUUID();
    existing.releases[channel][runtimeVersion][platform] = {
      id: releaseId,
      createdAt: nowIso,
      runtimeVersion,
      version: appVersion,
      launchAsset: {
        hash: bundleHash,
        key: bundleKey,
        contentType: 'application/javascript',
        fileExtension: bundleExt,
        path: `/ota/${channel}/${runtimeVersion}/${platform}/${destBundleName}`,
      },
      assets: assetsManifest,
      metadata: {},
    };

    console.log(
      `✅ ${platform.toUpperCase()} OTA ready: id=${releaseId} bundle=${destBundleName} (${(
        bundleBuf.length / 1024
      ).toFixed(1)} KB, ${assetsManifest.length} assets)`
    );
  }

  existing.updatedAt = nowIso;
  ensureDir(WEB_OTA_DIR);
  fs.writeFileSync(
    RELEASES_FILE,
    JSON.stringify(existing, null, 2) + '\n',
    'utf8'
  );

  fs.rmSync(TMP_EXPORT_DIR, { recursive: true, force: true });
  console.log(`🎉 Updated ${RELEASES_FILE}`);
  console.log(
    '👉 Commit & push web/public/ota/ so Vercel serves the new OTA update immediately.'
  );
}

main();
