#!/usr/bin/env node

/**
 * Patches react-native-media-picker-kit Android Kotlin source for React Native 0.88+
 * where ReactContextBaseJavaModule.getCurrentActivity() must be invoked as a method.
 */

const fs = require('fs');
const path = require('path');

const target = path.resolve(
  __dirname,
  '..',
  'mobile',
  'node_modules',
  'react-native-media-picker-kit',
  'android',
  'src',
  'main',
  'java',
  'com',
  'mediapicker',
  'MediaPickerModule.kt'
);

if (!fs.existsSync(target)) {
  process.exit(0);
}

const original = fs.readFileSync(target, 'utf8');
const updated = original.replace(/=\s*currentActivity\b/g, '= getCurrentActivity()');

if (updated !== original) {
  fs.writeFileSync(target, updated, 'utf8');
  console.log('✅ Patched MediaPickerModule.kt currentActivity -> getCurrentActivity()');
}
