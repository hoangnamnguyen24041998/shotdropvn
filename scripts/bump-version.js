#!/usr/bin/env node

/**
 * ShotDropVN Version Bumper
 * Usage:
 *   node scripts/bump-version.js [patch|minor|major]
 *
 * Automatically increments version x.y.z and buildNumber across all mobile & web configs:
 * - version.json
 * - mobile/package.json
 * - mobile/app.json (version & android.versionCode)
 * - mobile/android/app/build.gradle (versionName & versionCode)
 * - mobile/App.tsx (APP_VERSION & APP_BUILD)
 * - web/package.json
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const VERSION_FILE = path.join(ROOT_DIR, 'version.json');
const MOBILE_PKG = path.join(ROOT_DIR, 'mobile', 'package.json');
const MOBILE_APP_JSON = path.join(ROOT_DIR, 'mobile', 'app.json');
const MOBILE_GRADLE = path.join(
  ROOT_DIR,
  'mobile',
  'android',
  'app',
  'build.gradle'
);
const MOBILE_APP_TSX = path.join(ROOT_DIR, 'mobile', 'App.tsx');
const WEB_PKG = path.join(ROOT_DIR, 'web', 'package.json');

const bumpType = process.argv[2] || 'patch';
const bumpNativeRuntime = process.argv.includes('--native');

// 1. Read current version
let currentVersion = '1.2.0';
let currentBuild = 3;

if (fs.existsSync(VERSION_FILE)) {
  try {
    const data = JSON.parse(fs.readFileSync(VERSION_FILE, 'utf8'));
    if (data.version) currentVersion = data.version;
    if (data.buildNumber) currentBuild = Number(data.buildNumber);
  } catch (err) {
    console.warn('Could not read version.json, falling back to defaults:', err);
  }
}

// 2. Parse Semver x.y.z
const parts = currentVersion.split('.').map((p) => parseInt(p, 10));
while (parts.length < 3) parts.push(0);

let [major, minor, patch] = parts;

if (bumpType === 'major') {
  major += 1;
  minor = 0;
  patch = 0;
} else if (bumpType === 'minor') {
  minor += 1;
  patch = 0;
} else {
  // default: patch
  patch += 1;
}

const nextVersion = `${major}.${minor}.${patch}`;
const nextBuild = currentBuild + 1;

console.log(
  `🚀 Bumping version: ${currentVersion} (build ${currentBuild}) -> ${nextVersion} (build ${nextBuild})`
);

// 3. Update version.json
fs.writeFileSync(
  VERSION_FILE,
  JSON.stringify({ version: nextVersion, buildNumber: nextBuild }, null, 2) + '\n',
  'utf8'
);

// 4. Update mobile/package.json
if (fs.existsSync(MOBILE_PKG)) {
  const pkg = JSON.parse(fs.readFileSync(MOBILE_PKG, 'utf8'));
  pkg.version = nextVersion;
  fs.writeFileSync(MOBILE_PKG, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
}

// 5. Update mobile/app.json
if (fs.existsSync(MOBILE_APP_JSON)) {
  const appJson = JSON.parse(fs.readFileSync(MOBILE_APP_JSON, 'utf8'));
  if (appJson.expo) {
    appJson.expo.version = nextVersion;
    if (bumpNativeRuntime) {
      appJson.expo.runtimeVersion = nextVersion;
    }
    if (!appJson.expo.ios) appJson.expo.ios = {};
    appJson.expo.ios.buildNumber = String(nextBuild);
    if (!appJson.expo.android) appJson.expo.android = {};
    appJson.expo.android.versionCode = nextBuild;
  }
  fs.writeFileSync(MOBILE_APP_JSON, JSON.stringify(appJson, null, 2) + '\n', 'utf8');
}

// 5b. Update Android strings.xml runtimeVersion only on --native bump
const ANDROID_STRINGS = path.join(
  ROOT_DIR,
  'mobile',
  'android',
  'app',
  'src',
  'main',
  'res',
  'values',
  'strings.xml'
);
if (bumpNativeRuntime && fs.existsSync(ANDROID_STRINGS)) {
  let stringsXml = fs.readFileSync(ANDROID_STRINGS, 'utf8');
  if (/<string name="expo_runtime_version">[^<]*<\/string>/.test(stringsXml)) {
    stringsXml = stringsXml.replace(
      /<string name="expo_runtime_version">[^<]*<\/string>/,
      `<string name="expo_runtime_version">${nextVersion}</string>`
    );
    fs.writeFileSync(ANDROID_STRINGS, stringsXml, 'utf8');
  }
}

// 5c. Update iOS Info.plist & Expo.plist on --native / regular bump
const IOS_INFO_PLIST = path.join(ROOT_DIR, 'mobile', 'ios', 'ShotDropVN', 'Info.plist');
if (fs.existsSync(IOS_INFO_PLIST)) {
  let infoPlist = fs.readFileSync(IOS_INFO_PLIST, 'utf8');
  infoPlist = infoPlist.replace(
    /(<key>CFBundleShortVersionString<\/key>\s*<string>)[^<]*(<\/string>)/,
    `$1${nextVersion}$2`
  );
  infoPlist = infoPlist.replace(
    /(<key>CFBundleVersion<\/key>\s*<string>)[^<]*(<\/string>)/,
    `$1${nextBuild}$2`
  );
  fs.writeFileSync(IOS_INFO_PLIST, infoPlist, 'utf8');
}
const IOS_EXPO_PLIST = path.join(
  ROOT_DIR,
  'mobile',
  'ios',
  'ShotDropVN',
  'Supporting',
  'Expo.plist'
);
if (bumpNativeRuntime && fs.existsSync(IOS_EXPO_PLIST)) {
  let expoPlist = fs.readFileSync(IOS_EXPO_PLIST, 'utf8');
  expoPlist = expoPlist.replace(
    /(<key>EXUpdatesRuntimeVersion<\/key>\s*<string>)[^<]*(<\/string>)/,
    `$1${nextVersion}$2`
  );
  fs.writeFileSync(IOS_EXPO_PLIST, expoPlist, 'utf8');
}

// 6. Update mobile/android/app/build.gradle
if (fs.existsSync(MOBILE_GRADLE)) {
  let gradleContent = fs.readFileSync(MOBILE_GRADLE, 'utf8');
  gradleContent = gradleContent.replace(
    /versionCode\s+\d+/,
    `versionCode ${nextBuild}`
  );
  gradleContent = gradleContent.replace(
    /versionName\s+["'][^"']+["']/,
    `versionName "${nextVersion}"`
  );
  fs.writeFileSync(MOBILE_GRADLE, gradleContent, 'utf8');
}

// 7. Update mobile/App.tsx
if (fs.existsSync(MOBILE_APP_TSX)) {
  let tsxContent = fs.readFileSync(MOBILE_APP_TSX, 'utf8');
  tsxContent = tsxContent.replace(
    /export const APP_VERSION\s*=\s*['"][^'"]+['"];/,
    `export const APP_VERSION = '${nextVersion}';`
  );
  if (/export const APP_BUILD\s*=/.test(tsxContent)) {
    tsxContent = tsxContent.replace(
      /export const APP_BUILD\s*=\s*\d+;/,
      `export const APP_BUILD = ${nextBuild};`
    );
  } else {
    tsxContent = tsxContent.replace(
      `export const APP_VERSION = '${nextVersion}';`,
      `export const APP_VERSION = '${nextVersion}';\nexport const APP_BUILD = ${nextBuild};`
    );
  }
  tsxContent = tsxContent.replace(
    /ShotDropVN Studio • Version \{APP_VERSION\} \(Build \d+\)/,
    `ShotDropVN Studio • Version {APP_VERSION} (Build {APP_BUILD})`
  );
  fs.writeFileSync(MOBILE_APP_TSX, tsxContent, 'utf8');
}

// 8. Update web/package.json
if (fs.existsSync(WEB_PKG)) {
  const webPkg = JSON.parse(fs.readFileSync(WEB_PKG, 'utf8'));
  webPkg.version = nextVersion;
  fs.writeFileSync(WEB_PKG, JSON.stringify(webPkg, null, 2) + '\n', 'utf8');
}

// 9. Update desktop/package.json, tauri.conf.json & Cargo.toml
const DESKTOP_PKG = path.join(ROOT_DIR, 'desktop', 'package.json');
if (fs.existsSync(DESKTOP_PKG)) {
  const desktopPkg = JSON.parse(fs.readFileSync(DESKTOP_PKG, 'utf8'));
  desktopPkg.version = nextVersion;
  fs.writeFileSync(DESKTOP_PKG, JSON.stringify(desktopPkg, null, 2) + '\n', 'utf8');
}
const TAURI_CONF = path.join(ROOT_DIR, 'desktop', 'src-tauri', 'tauri.conf.json');
if (fs.existsSync(TAURI_CONF)) {
  const tauriConf = JSON.parse(fs.readFileSync(TAURI_CONF, 'utf8'));
  tauriConf.version = nextVersion;
  fs.writeFileSync(TAURI_CONF, JSON.stringify(tauriConf, null, 2) + '\n', 'utf8');
}
const CARGO_TOML = path.join(ROOT_DIR, 'desktop', 'src-tauri', 'Cargo.toml');
if (fs.existsSync(CARGO_TOML)) {
  let cargo = fs.readFileSync(CARGO_TOML, 'utf8');
  cargo = cargo.replace(/^version\s*=\s*["'][^"']+["']/m, `version = "${nextVersion}"`);
  fs.writeFileSync(CARGO_TOML, cargo, 'utf8');
}

console.log(
  `✅ All version configurations updated successfully to v${nextVersion} (Build ${nextBuild})!`
);
