#!/usr/bin/env node
/**
 * Mobile ShipFrame — App Store & Google Play Screenshot Exporter
 * Inspired by https://getshipframe.com/#how
 *
 * Features:
 *   - 6 hand-tuned themes (Editorial Light, Studio Dark, Emerald Pro, Warm Film, Midnight Indigo, Sunset Coral)
 *   - Headline *keyword* accent highlighting
 *   - Flat & 3D tilted iPhone / Android / Duo / Panoramic device frames
 *   - Exports 100% flat RGB PNGs (hasAlpha: no) across all App Store & Google Play sizes
 *   - Generates interactive Before/After preview.html + single ZIP archive
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SKILL_ROOT = path.resolve(__dirname, '..');

const STORE_SIZES = {
  'iphone-6.9': { label: 'iPhone 6.9″ (App Store)', width: 1320, height: 2868, defaultDevice: 'iphone-titanium-black' },
  'iphone-6.5': { label: 'iPhone 6.5″ (App Store)', width: 1284, height: 2778, defaultDevice: 'iphone-titanium-black' },
  'iphone-5.5': { label: 'iPhone 5.5″ (App Store)', width: 1242, height: 2208, defaultDevice: 'iphone-titanium-black' },
  'ipad-13': { label: 'iPad Pro 13″ (App Store)', width: 2064, height: 2752, defaultDevice: 'ipad-pro' },
  'android-phone': { label: 'Android Phone (Google Play)', width: 1080, height: 1920, defaultDevice: 'android-obsidian' },
  'android-tablet': { label: 'Android 10″ Tablet (Google Play)', width: 1600, height: 2560, defaultDevice: 'android-tablet' },
  'social-carousel': { label: 'Social Carousel (4:5)', width: 1080, height: 1350, defaultDevice: 'iphone-titanium-black' },
  'web-hero': { label: 'Web Browser Showcase (16:10)', width: 1920, height: 1200, defaultDevice: 'browser-light' },
  'desktop-studio': { label: 'Desktop macOS Tauri (16:10)', width: 1920, height: 1200, defaultDevice: 'desktop-macos-dark' },
  'mac-app-store': { label: 'Mac App Store Retina (16:10)', width: 2880, height: 1800, defaultDevice: 'desktop-macos-dark' },
};

const SIZE_ALIASES = {
  default: ['iphone-6.9', 'iphone-6.5', 'android-phone'],
  ios: ['iphone-6.9', 'iphone-6.5', 'iphone-5.5', 'ipad-13'],
  android: ['android-phone', 'android-tablet'],
  web: ['web-hero'],
  desktop: ['desktop-studio', 'mac-app-store'],
  store: ['iphone-6.9', 'iphone-6.5', 'iphone-5.5', 'ipad-13', 'android-phone', 'android-tablet'],
  all: Object.keys(STORE_SIZES),
};

const THEMES = {
  'editorial-light': {
    bgTop: '#F7F7F5',
    bgMid: '#F4F6F4',
    bgBottom: '#E9F2EC',
    glowPrimary: '#16A34A',
    glowSecondary: '#0EA5E9',
    textPrimary: '#111110',
    textSecondary: '#4B5563',
    accent: '#15803D',
    pillBg: '#ECFDF3',
    pillBorder: '#BBF7D0',
    pillText: '#166534',
    chipBg: '#FFFFFF',
    chipBorder: '#E5E7EB',
    chipText: '#111827',
    isDark: false,
  },
  'studio-dark': {
    bgTop: '#0B0C0E',
    bgMid: '#101315',
    bgBottom: '#0B1A13',
    glowPrimary: '#22C55E',
    glowSecondary: '#38BDF8',
    textPrimary: '#F9FAFB',
    textSecondary: '#A1A1AA',
    accent: '#4ADE80',
    pillBg: '#12281D',
    pillBorder: '#1E4A34',
    pillText: '#86EFAC',
    chipBg: '#181A1F',
    chipBorder: '#2C3038',
    chipText: '#F4F4F5',
    isDark: true,
  },
  'emerald-pro': {
    bgTop: '#05231A',
    bgMid: '#0A3B2C',
    bgBottom: '#071F17',
    glowPrimary: '#34D399',
    glowSecondary: '#10B981',
    textPrimary: '#FFFFFF',
    textSecondary: '#A7F3D0',
    accent: '#4ADE80',
    pillBg: '#0D4A36',
    pillBorder: '#227256',
    pillText: '#D1FAE5',
    chipBg: '#0B3A2A',
    chipBorder: '#1F634C',
    chipText: '#ECFDF5',
    isDark: true,
  },
  'warm-film': {
    bgTop: '#FAF6EF',
    bgMid: '#F6EFE3',
    bgBottom: '#EDE1CE',
    glowPrimary: '#D97706',
    glowSecondary: '#EA580C',
    textPrimary: '#1C1917',
    textSecondary: '#57534E',
    accent: '#B45309',
    pillBg: '#FEF3C7',
    pillBorder: '#FDE68A',
    pillText: '#92400E',
    chipBg: '#FFFDF9',
    chipBorder: '#E7DDD0',
    chipText: '#292524',
    isDark: false,
  },
  'midnight-indigo': {
    bgTop: '#090E1E',
    bgMid: '#111A36',
    bgBottom: '#0C1226',
    glowPrimary: '#6366F1',
    glowSecondary: '#06B6D4',
    textPrimary: '#F8FAFC',
    textSecondary: '#94A3B8',
    accent: '#818CF8',
    pillBg: '#1E2550',
    pillBorder: '#374082',
    pillText: '#C7D2FE',
    chipBg: '#151D38',
    chipBorder: '#2A355E',
    chipText: '#E2E8F0',
    isDark: true,
  },
  'sunset-coral': {
    bgTop: '#FFF8F6',
    bgMid: '#FEF0EC',
    bgBottom: '#FCE3DC',
    glowPrimary: '#F43F5E',
    glowSecondary: '#FB923C',
    textPrimary: '#18181B',
    textSecondary: '#52525B',
    accent: '#E11D48',
    pillBg: '#FFE4E6',
    pillBorder: '#FECDD3',
    pillText: '#9F1239',
    chipBg: '#FFFFFF',
    chipBorder: '#F5D0D6',
    chipText: '#27272A',
    isDark: false,
  },
};

const args = process.argv.slice(2);

function getArg(flag, fallback = null) {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return fallback;
  return args[idx + 1];
}

function hasFlag(flag) {
  return args.includes(flag);
}

if (hasFlag('--help') || hasFlag('-h')) {
  console.log(`
Mobile ShipFrame Exporter (Flat RGB PNGs + Preview + ZIP)

Usage:
  node shipframe-export.mjs [options]

Options:
  --config <path>     Path to slides.json (default: templates/shotdropvn-slides.json)
  --raw-dir <dir>     Directory containing raw mobile PNG/JPG captures
  --out <dir>         Export output directory (default: marketing/screenshots/export)
  --sizes <csv>       Comma-separated presets or alias: default | ios | android | store | all
                      Presets: ${Object.keys(STORE_SIZES).join(', ')}
  --theme <id>        Override theme: ${Object.keys(THEMES).join(', ')}
  --device <finish>   Override device frame: auto | iphone-titanium-black | iphone-natural-titanium |
                      iphone-silver | android-obsidian | android-silver
  --no-zip            Skip creating ZIP bundle
  --no-verify         Skip sips dimension & alpha verification
`);
  process.exit(0);
}

const configPath = path.resolve(
  process.cwd(),
  getArg('--config', path.join(SKILL_ROOT, 'templates', 'shotdropvn-slides.json'))
);
const outDir = path.resolve(process.cwd(), getArg('--out', 'marketing/screenshots/export'));
const rawDirArg = getArg('--raw-dir', null);
const themeOverride = getArg('--theme', null);
const deviceOverride = getArg('--device', null);
const sizesArg = getArg('--sizes', 'default');
const makeZip = !hasFlag('--no-zip');
const runVerify = !hasFlag('--no-verify');

if (!fs.existsSync(configPath)) {
  console.error(`❌ Config file not found: ${configPath}`);
  process.exit(1);
}

const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
if (!Array.isArray(config.slides) || config.slides.length === 0) {
  console.error('❌ slides.json must contain a non-empty "slides" array.');
  process.exit(1);
}

const resolvedSizeIds = [];
for (const token of sizesArg.split(',').map((s) => s.trim()).filter(Boolean)) {
  if (SIZE_ALIASES[token]) {
    for (const id of SIZE_ALIASES[token]) {
      if (!resolvedSizeIds.includes(id)) resolvedSizeIds.push(id);
    }
  } else if (STORE_SIZES[token]) {
    if (!resolvedSizeIds.includes(token)) resolvedSizeIds.push(token);
  } else {
    console.error(`❌ Unknown store size preset: "${token}". Valid: ${Object.keys(STORE_SIZES).join(', ')}`);
    process.exit(1);
  }
}

const defaultRawDir = rawDirArg
  ? path.resolve(process.cwd(), rawDirArg)
  : path.resolve(path.dirname(configPath), 'raw');

function resolveScreenshotPath(entryPath) {
  if (!entryPath) return null;
  if (path.isAbsolute(entryPath) && fs.existsSync(entryPath)) return entryPath;
  const candidates = [
    path.resolve(defaultRawDir, entryPath),
    path.resolve(path.dirname(configPath), entryPath),
    path.resolve(process.cwd(), 'marketing/screenshots/raw', entryPath),
    path.resolve(process.cwd(), entryPath),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function resolveTheme(slideThemeId, customColors) {
  const id = themeOverride || slideThemeId || config.theme || 'editorial-light';
  const base = THEMES[id];
  if (!base) {
    console.error(`❌ Unknown theme "${id}". Valid: ${Object.keys(THEMES).join(', ')}`);
    process.exit(1);
  }
  return { ...base, ...(config.customColors || {}), ...(customColors || {}) };
}

function ensureSwiftRenderer() {
  const swiftSrc = path.join(__dirname, 'render-shipframe.swift');
  const binPath = path.join(os.tmpdir(), 'shotdrop-shipframe-renderer');
  const cacheDir = path.join(os.tmpdir(), 'swift-mc');

  const srcStat = fs.statSync(swiftSrc);
  const needsBuild =
    !fs.existsSync(binPath) || fs.statSync(binPath).mtimeMs < srcStat.mtimeMs;

  if (needsBuild) {
    fs.mkdirSync(cacheDir, { recursive: true });
    console.log('⚙️  Compiling native macOS CoreGraphics/CoreText renderer...');
    execFileSync(
      'swiftc',
      ['-O', '-module-cache-path', cacheDir, swiftSrc, '-o', binPath],
      { stdio: 'inherit' }
    );
  }
  return binPath;
}

const jobs = [];
const slideMeta = [];

for (let i = 0; i < config.slides.length; i++) {
  const slide = config.slides[i];
  const slideId = slide.id || `slide-${String(i + 1).padStart(2, '0')}`;
  const rawPath = resolveScreenshotPath(slide.screenshot);
  if (!rawPath) {
    console.error(`❌ Missing raw screenshot for slide "${slideId}": ${slide.screenshot}`);
    console.error(`   Searched in: ${defaultRawDir}`);
    process.exit(1);
  }
  const secondaryRawPath = slide.secondaryScreenshot
    ? resolveScreenshotPath(slide.secondaryScreenshot)
    : null;

  slideMeta.push({ id: slideId, headline: slide.headline, rawPath });

  for (const sizeId of resolvedSizeIds) {
    const spec = STORE_SIZES[sizeId];
    const requestedDevice = deviceOverride || slide.device || config.device || 'auto';
    const resolvedDevice =
      requestedDevice === 'auto'
        ? spec.defaultDevice
        : sizeId === 'ipad-13'
          ? 'ipad-pro'
          : sizeId === 'android-tablet'
            ? 'android-tablet'
            : requestedDevice;

    const outputPath = path.join(outDir, sizeId, `${slideId}.png`);
    jobs.push({
      width: spec.width,
      height: spec.height,
      outputPath,
      theme: resolveTheme(slide.theme, slide.customColors),
      eyebrow: slide.eyebrow ?? null,
      eyebrowDot: Boolean(slide.eyebrowDot),
      headline: slide.headline,
      subtitle: slide.subtitle ?? null,
      badges: Array.isArray(slide.badges) ? slide.badges : [],
      layout: slide.layout || 'hero-center',
      device: resolvedDevice,
      browserUrl: slide.browserUrl ?? config.browserUrl ?? null,
      windowTitle: slide.windowTitle ?? config.windowTitle ?? null,
      showCutout:
        slide.showCutout !== undefined
          ? Boolean(slide.showCutout)
          : config.showCutout !== undefined
            ? Boolean(config.showCutout)
            : true,
      screenshotPath: rawPath,
      secondaryScreenshotPath: secondaryRawPath,
    });
  }
}

const rendererBin = ensureSwiftRenderer();
const batchPath = path.join(os.tmpdir(), `shipframe-batch-${Date.now()}.json`);
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(batchPath, JSON.stringify({ jobs }, null, 2));

const startedAt = Date.now();
console.log(
  `🎨 Rendering ${jobs.length} flat-RGB PNGs (${config.slides.length} slides × ${resolvedSizeIds.length} store sizes)...`
);

try {
  execFileSync(rendererBin, [batchPath], { stdio: 'pipe' });
} catch (err) {
  console.error('❌ Render failed:', err.stderr?.toString() || err.message);
  process.exit(1);
} finally {
  fs.rmSync(batchPath, { force: true });
}

const elapsedMs = Date.now() - startedAt;
console.log(`✅ Rendered ${jobs.length} PNGs in ${(elapsedMs / 1000).toFixed(2)}s`);

// Verify exact pixel dimensions + zero alpha channel via macOS sips
if (runVerify) {
  let verifiedCount = 0;
  let alphaErrors = 0;
  let sizeErrors = 0;

  for (const job of jobs) {
    const out = execFileSync(
      'sips',
      ['-g', 'pixelWidth', '-g', 'pixelHeight', '-g', 'hasAlpha', job.outputPath],
      { encoding: 'utf8' }
    );
    const pw = Number(out.match(/pixelWidth:\s*(\d+)/)?.[1] || 0);
    const ph = Number(out.match(/pixelHeight:\s*(\d+)/)?.[1] || 0);
    const hasAlpha = out.match(/hasAlpha:\s*(\w+)/)?.[1] || 'unknown';
    if (pw !== job.width || ph !== job.height) {
      sizeErrors++;
      console.error(`❌ Size mismatch: ${job.outputPath} got ${pw}x${ph}, expected ${job.width}x${job.height}`);
    }
    if (hasAlpha !== 'no') {
      alphaErrors++;
      console.error(`❌ Alpha channel found (App Store Connect rejects alpha): ${job.outputPath} (hasAlpha=${hasAlpha})`);
    }
    verifiedCount++;
  }

  if (sizeErrors > 0 || alphaErrors > 0) {
    process.exit(1);
  }
  console.log(`🔍 Verified ${verifiedCount}/${jobs.length} PNGs: exact dimensions & hasAlpha=no (App Store & Play ready)`);
}

// Generate interactive Before / After + Multi-Size HTML Preview (like getshipframe.com)
function generatePreviewHtml() {
  const primarySize = resolvedSizeIds[0];
  const heroSlide = slideMeta[0];
  const rawRelForPreview = path.relative(outDir, heroSlide.rawPath);
  const framedRelForPreview = `${primarySize}/${heroSlide.id}.png`;

  const sizeTabsHtml = resolvedSizeIds
    .map((id, idx) => {
      const s = STORE_SIZES[id];
      return `<button class="tab-btn${idx === 0 ? ' active' : ''}" data-size="${id}">${s.label} <span>${s.width}×${s.height}</span></button>`;
    })
    .join('\n');

  const decksHtml = resolvedSizeIds
    .map((sizeId, idx) => {
      const cards = slideMeta
        .map(
          (slide) => `
          <figure class="slide-card">
            <img src="${sizeId}/${slide.id}.png" alt="${slide.id}" loading="lazy" />
            <figcaption><strong>${slide.id}</strong><span>${STORE_SIZES[sizeId].width}×${STORE_SIZES[sizeId].height} • RGB PNG</span></figcaption>
          </figure>`
        )
        .join('\n');
      return `<div class="deck${idx === 0 ? ' active' : ''}" data-deck="${sizeId}">${cards}</div>`;
    })
    .join('\n');

  const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${config.appName || 'ShotDropVN'} — Mobile ShipFrame Preview</title>
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif; background: #0f1115; color: #f4f4f5; padding: 32px 24px 64px; }
  .wrap { max-width: 1320px; margin: 0 auto; }
  header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 28px; }
  h1 { margin: 0; font-size: 24px; letter-spacing: -0.02em; }
  .meta { color: #a1a1aa; font-size: 13px; margin-top: 4px; }
  .pill { display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 999px; background: #142b1f; border: 1px solid #1f5137; color: #86efac; font-size: 12px; font-weight: 700; }
  .compare-section { background: #161920; border: 1px solid #262a34; border-radius: 20px; padding: 24px; margin-bottom: 32px; display: grid; grid-template-columns: 320px 1fr; gap: 28px; align-items: center; }
  @media (max-width: 820px) { .compare-section { grid-template-columns: 1fr; } }
  .ba-box { position: relative; width: 100%; max-width: 300px; aspect-ratio: 9 / 19.5; border-radius: 22px; overflow: hidden; margin: 0 auto; user-select: none; box-shadow: 0 24px 60px rgba(0,0,0,0.45); background: #000; }
  .ba-box img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
  .ba-before { clip-path: inset(0 50% 0 0); }
  .ba-divider { position: absolute; top: 0; bottom: 0; left: 50%; width: 2px; background: #fff; box-shadow: 0 0 12px rgba(0,0,0,0.6); pointer-events: none; }
  .ba-range { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: ew-resize; margin: 0; }
  .ba-label { position: absolute; top: 12px; padding: 4px 10px; border-radius: 999px; background: rgba(0,0,0,0.65); color: #fff; font-size: 11px; font-weight: 700; pointer-events: none; }
  .ba-label.left { left: 12px; } .ba-label.right { right: 12px; }
  .tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; }
  .tab-btn { background: #1a1e26; border: 1px solid #2b303c; color: #d4d4d8; padding: 9px 14px; border-radius: 12px; font-size: 13px; font-weight: 600; cursor: pointer; display: inline-flex; gap: 8px; align-items: center; }
  .tab-btn span { color: #71717a; font-size: 11px; }
  .tab-btn.active { background: #16a34a; border-color: #22c55e; color: #fff; }
  .tab-btn.active span { color: #dcfce7; }
  .deck { display: none; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 18px; }
  .deck.active { display: grid; }
  .slide-card { margin: 0; background: #161920; border: 1px solid #262a34; border-radius: 16px; padding: 10px; }
  .slide-card img { width: 100%; height: auto; border-radius: 10px; display: block; }
  .slide-card figcaption { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; font-size: 11px; color: #a1a1aa; padding: 0 2px; }
  .slide-card figcaption strong { color: #f4f4f5; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>${config.appName || 'ShotDropVN'} — Store Screenshot Pack</h1>
      <div class="meta">${config.slides.length} slides • ${resolvedSizeIds.length} kích thước • Flat RGB PNG (hasAlpha: no)</div>
    </div>
    <div class="pill">✓ App Store Connect & Google Play Ready</div>
  </header>

  <section class="compare-section">
    <div class="ba-box" id="baBox">
      <img src="${framedRelForPreview}" alt="After ShipFrame" />
      <img src="${rawRelForPreview}" alt="Before Raw" class="ba-before" id="baBefore" />
      <div class="ba-divider" id="baDivider"></div>
      <span class="ba-label left">Raw</span>
      <span class="ba-label right">ShipFrame</span>
      <input type="range" min="0" max="100" value="42" class="ba-range" id="baRange" aria-label="Before after slider" />
    </div>
    <div>
      <h2 style="margin:0 0 8px;font-size:20px;">So sánh Trước / Sau (Before & After)</h2>
      <p style="margin:0 0 14px;color:#a1a1aa;font-size:14px;line-height:1.6;">
        Kéo thanh trượt trên hình để xem ảnh chụp thô từ điện thoại được đóng khung chuẩn Studio với tiêu đề nổi bật, khung máy 3D/phẳng và định dạng Flat RGB PNG không lỗi alpha khi upload lên App Store Connect & Google Play Console.
      </p>
      <p style="margin:0;color:#86efac;font-size:13px;font-weight:600;">
        ZIP xuất sẵn: <code>shotdropvn-store-screenshots.zip</code>
      </p>
    </div>
  </section>

  <div class="tabs">${sizeTabsHtml}</div>
  ${decksHtml}
</div>
<script>
  const range = document.getElementById('baRange');
  const before = document.getElementById('baBefore');
  const divider = document.getElementById('baDivider');
  const syncSlider = () => {
    const v = Number(range.value);
    before.style.clipPath = 'inset(0 ' + (100 - v) + '% 0 0)';
    divider.style.left = v + '%';
  };
  range.addEventListener('input', syncSlider);
  syncSlider();

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.deck').forEach((d) => d.classList.remove('active'));
      btn.classList.add('active');
      document.querySelector('[data-deck="' + btn.dataset.size + '"]').classList.add('active');
    });
  });
</script>
</body>
</html>`;

  const previewPath = path.join(outDir, 'preview.html');
  fs.writeFileSync(previewPath, html, 'utf8');
  console.log(`🖼️  Preview generated → ${previewPath}`);
}

generatePreviewHtml();

// Bundle into single ZIP archive
if (makeZip) {
  const slug = (config.appName || 'shotdropvn').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const zipName = `${slug}-store-screenshots.zip`;
  const zipPath = path.join(outDir, zipName);
  fs.rmSync(zipPath, { force: true });
  execFileSync('zip', ['-rq', zipName, ...resolvedSizeIds], { cwd: outDir });
  const kb = (fs.statSync(zipPath).size / 1024).toFixed(1);
  console.log(`📦 ZIP exported → ${zipPath} (${kb} KB)`);
}

// Auto-sync lightweight 2x README screenshots into docs/screenshots/ when present
const readmeScreenshotsDir = path.resolve(process.cwd(), 'docs/screenshots');
const sourceSizeForReadme = resolvedSizeIds.includes('iphone-6.9')
  ? 'iphone-6.9'
  : resolvedSizeIds[0];
if (
  !hasFlag('--no-readme-sync') &&
  sourceSizeForReadme &&
  (fs.existsSync(readmeScreenshotsDir) || hasFlag('--sync-readme'))
) {
  fs.mkdirSync(readmeScreenshotsDir, { recursive: true });
  for (const slide of slideMeta) {
    const srcPng = path.join(outDir, sourceSizeForReadme, `${slide.id}.png`);
    const dstPng = path.join(readmeScreenshotsDir, `${slide.id}.png`);
    if (fs.existsSync(srcPng)) {
      fs.copyFileSync(srcPng, dstPng);
      try {
        execFileSync('sips', ['-Z', '1434', dstPng], { stdio: 'ignore' });
      } catch {
        // Keep original if sips resize fails
      }
    }
  }
  console.log(`📝 Synced ${slideMeta.length} README screenshots → ${readmeScreenshotsDir}`);
}
