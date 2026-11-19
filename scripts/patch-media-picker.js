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

if (fs.existsSync(target)) {
  const original = fs.readFileSync(target, 'utf8');
  const updated = original.replace(/=\s*currentActivity\b/g, '= getCurrentActivity()');

  if (updated !== original) {
    fs.writeFileSync(target, updated, 'utf8');
    console.log('✅ Patched MediaPickerModule.kt currentActivity -> getCurrentActivity()');
  }
}

// Patch expo-modules-jsi Swift 6 strict concurrency issue for Xcode 26+
const jsiSlotPath = path.resolve(
  __dirname,
  '..',
  'mobile',
  'node_modules',
  'expo-modules-jsi',
  'apple',
  'Sources',
  'ExpoModulesJSI',
  'Runtime',
  'Values',
  'JavaScriptValue+Slot.swift'
);
if (fs.existsSync(jsiSlotPath)) {
  const slotOrig = fs.readFileSync(jsiSlotPath, 'utf8');
  const slotUpdated = slotOrig.replace(
    'public struct Slot: ~Copyable {',
    'public struct Slot: ~Copyable, @unchecked Sendable {'
  );
  if (slotUpdated !== slotOrig) {
    fs.writeFileSync(jsiSlotPath, slotUpdated, 'utf8');
    console.log('✅ Patched JavaScriptValue+Slot.swift (@unchecked Sendable)');
  }
}

const jsiObjPath = path.resolve(
  __dirname,
  '..',
  'mobile',
  'node_modules',
  'expo-modules-jsi',
  'apple',
  'Sources',
  'ExpoModulesJSI',
  'Runtime',
  'Values',
  'JavaScriptObject.swift'
);
if (fs.existsSync(jsiObjPath)) {
  const objOrig = fs.readFileSync(jsiObjPath, 'utf8');
  const objUpdated = objOrig
    .replace(
      'try runtime._withUnsafeGuaranteedRef { runtime in\n      try JavaScriptActor.assumeIsolated {\n        try encode(JavaScriptValue.Slot(slot), runtime)',
      'let encodedSlot = JavaScriptValue.Slot(slot)\n    try runtime._withUnsafeGuaranteedRef { runtime in\n      try JavaScriptActor.assumeIsolated {\n        try encode(encodedSlot, runtime)'
    );
  if (objUpdated !== objOrig) {
    fs.writeFileSync(jsiObjPath, objUpdated, 'utf8');
    console.log('✅ Patched JavaScriptObject.swift (pre-create encodedSlot for Swift 6)');
  }
}
