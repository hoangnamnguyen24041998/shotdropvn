#!/usr/bin/env node
/**
 * Mobile ShipFrame — Device Screenshot Capture Helper
 * Captures raw PNG screenshots from:
 *   - Android physical device / emulator via `adb exec-out screencap -p`
 *   - iOS Simulator via `xcrun simctl io booted screenshot`
 *   - Existing image folder via `--import <dir>`
 * Supports optional clean studio status bar (09:41, 100% battery, full Wi-Fi).
 */

import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);

function getArg(flag, fallback = null) {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return fallback;
  return args[idx + 1];
}

function hasFlag(flag) {
  return args.includes(flag);
}

function printHelp() {
  console.log(`
Mobile ShipFrame Capture Tool

Usage:
  node capture-mobile.mjs [options]

Options:
  --platform <auto|android|ios-sim>  Target platform (default: auto)
  --serial <id>                      Android adb serial (if multiple connected)
  --name <slug>                      Output filename without .png (default: screen-<timestamp>)
  --out <dir>                        Raw output directory (default: marketing/screenshots/raw)
  --clean-statusbar                  Set clean 09:41 / 100% / full Wi-Fi status bar before capture
  --restore-statusbar                Restore normal status bar and exit
  --import <dir>                     Copy existing PNG/JPG captures from <dir> into --out
  --help                             Show this help
`);
}

if (hasFlag('--help') || hasFlag('-h')) {
  printHelp();
  process.exit(0);
}

const outDir = path.resolve(process.cwd(), getArg('--out', 'marketing/screenshots/raw'));
const platformArg = getArg('--platform', 'auto');
const serial = getArg('--serial', null);
const importDir = getArg('--import', null);
const cleanStatusBar = hasFlag('--clean-statusbar');
const restoreStatusBar = hasFlag('--restore-statusbar');

function runCmd(bin, cmdArgs, opts = {}) {
  return spawnSync(bin, cmdArgs, {
    encoding: opts.binary ? undefined : 'utf8',
    maxBuffer: 50 * 1024 * 1024,
    ...opts,
  });
}

function detectAndroidDevices() {
  const res = runCmd('adb', ['devices']);
  if (res.status !== 0 || !res.stdout) return [];
  return res.stdout
    .split('\n')
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => line && /\tdevice$/.test(line))
    .map((line) => line.split('\t')[0]);
}

function hasBootedIosSimulator() {
  const res = runCmd('xcrun', ['simctl', 'list', 'devices', 'booted']);
  if (res.status !== 0 || !res.stdout) return false;
  return /\(Booted\)/.test(res.stdout);
}

function adbArgs(extra, deviceSerial) {
  return deviceSerial ? ['-s', deviceSerial, ...extra] : extra;
}

function applyAndroidDemoStatusBar(deviceSerial) {
  runCmd('adb', adbArgs(['shell', 'settings', 'put', 'global', 'sysui_demo_allowed', '1'], deviceSerial));
  const broadcasts = [
    ['-e', 'command', 'enter'],
    ['-e', 'command', 'clock', '-e', 'hhmm', '0941'],
    ['-e', 'command', 'battery', '-e', 'plugged', 'false', '-e', 'level', '100'],
    ['-e', 'command', 'network', '-e', 'wifi', 'show', '-e', 'level', '4', '-e', 'mobile', 'show', '-e', 'datatype', '5g', '-e', 'level', '4'],
    ['-e', 'command', 'notifications', '-e', 'visible', 'false'],
  ];
  for (const extras of broadcasts) {
    runCmd(
      'adb',
      adbArgs(['shell', 'am', 'broadcast', '-a', 'com.android.systemui.demo', ...extras], deviceSerial)
    );
  }
}

function clearAndroidDemoStatusBar(deviceSerial) {
  runCmd(
    'adb',
    adbArgs(['shell', 'am', 'broadcast', '-a', 'com.android.systemui.demo', '-e', 'command', 'exit'], deviceSerial)
  );
}

function applyIosSimDemoStatusBar() {
  runCmd('xcrun', [
    'simctl',
    'status_bar',
    'booted',
    'override',
    '--time',
    '09:41',
    '--dataNetwork',
    '5g',
    '--wifiMode',
    'active',
    '--wifiBars',
    '3',
    '--cellularMode',
    'active',
    '--cellularBars',
    '4',
    '--batteryState',
    'charged',
    '--batteryLevel',
    '100',
  ]);
}

function clearIosSimDemoStatusBar() {
  runCmd('xcrun', ['simctl', 'status_bar', 'booted', 'clear']);
}

if (importDir) {
  const srcDir = path.resolve(process.cwd(), importDir);
  if (!fs.existsSync(srcDir)) {
    console.error(`❌ Import directory not found: ${srcDir}`);
    process.exit(1);
  }
  fs.mkdirSync(outDir, { recursive: true });
  const files = fs
    .readdirSync(srcDir)
    .filter((f) => /\.(png|jpe?g)$/i.test(f))
    .sort();
  if (files.length === 0) {
    console.error(`❌ No PNG/JPG files found in ${srcDir}`);
    process.exit(1);
  }
  for (const file of files) {
    fs.copyFileSync(path.join(srcDir, file), path.join(outDir, file));
  }
  console.log(`✅ Imported ${files.length} raw screenshots into ${outDir}`);
  for (const f of files) console.log(`   • ${f}`);
  process.exit(0);
}

const androidDevices = detectAndroidDevices();
const iosSimReady = hasBootedIosSimulator();

let targetPlatform = platformArg;
if (targetPlatform === 'auto') {
  if (androidDevices.length > 0) targetPlatform = 'android';
  else if (iosSimReady) targetPlatform = 'ios-sim';
  else {
    console.error('❌ No connected Android device (adb) or booted iOS Simulator found.');
    console.error('   • Android USB: connect cable with USB debugging enabled and verify `adb devices`.');
    console.error('   • iOS Simulator: boot a simulator (`xcrun simctl boot ...`).');
    console.error('   • Physical iPhone USB: capture on-device or via Xcode Devices, then run `--import <folder>`.');
    process.exit(1);
  }
}

const targetSerial = serial || androidDevices[0] || null;

if (restoreStatusBar) {
  if (targetPlatform === 'android') {
    clearAndroidDemoStatusBar(targetSerial);
    console.log('✅ Restored Android status bar.');
  } else if (targetPlatform === 'ios-sim') {
    clearIosSimDemoStatusBar();
    console.log('✅ Restored iOS Simulator status bar.');
  }
  process.exit(0);
}

fs.mkdirSync(outDir, { recursive: true });
const rawName = (getArg('--name', `screen-${Date.now()}`) || `screen-${Date.now()}`)
  .replace(/\.png$/i, '')
  .replace(/[^a-zA-Z0-9._-]/g, '-');
const outPath = path.join(outDir, `${rawName}.png`);

if (targetPlatform === 'android') {
  if (!targetSerial) {
    console.error('❌ No Android device detected by adb.');
    process.exit(1);
  }
  if (cleanStatusBar) {
    applyAndroidDemoStatusBar(targetSerial);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 350);
  }
  const cap = runCmd('adb', adbArgs(['exec-out', 'screencap', '-p'], targetSerial), {
    binary: true,
  });
  if (cap.status !== 0 || !cap.stdout || cap.stdout.length < 100) {
    console.error('❌ adb screencap failed:', cap.stderr?.toString() || 'empty buffer');
    process.exit(1);
  }
  fs.writeFileSync(outPath, cap.stdout);
} else if (targetPlatform === 'ios-sim') {
  if (!iosSimReady) {
    console.error('❌ No booted iOS Simulator found.');
    process.exit(1);
  }
  if (cleanStatusBar) {
    applyIosSimDemoStatusBar();
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 350);
  }
  const cap = runCmd('xcrun', ['simctl', 'io', 'booted', 'screenshot', '--type=png', outPath]);
  if (cap.status !== 0) {
    console.error('❌ xcrun simctl screenshot failed:', cap.stderr || cap.stdout);
    process.exit(1);
  }
} else {
  console.error(`❌ Unsupported platform: ${targetPlatform}`);
  process.exit(1);
}

let dims = '';
try {
  const sipsOut = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', outPath], {
    encoding: 'utf8',
  });
  const wMatch = sipsOut.match(/pixelWidth:\s*(\d+)/);
  const hMatch = sipsOut.match(/pixelHeight:\s*(\d+)/);
  if (wMatch && hMatch) dims = ` (${wMatch[1]}×${hMatch[1]})`;
} catch {
  // Ignore sips read error
}

console.log(`📸 Captured [${targetPlatform}] → ${outPath}${dims}`);
