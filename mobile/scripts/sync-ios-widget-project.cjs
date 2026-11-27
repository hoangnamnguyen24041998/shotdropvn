const fs = require('fs');
const path = require('path');
const xcode = require('xcode');

const mobileRoot = path.resolve(__dirname, '..');
const iosRoot = path.join(mobileRoot, 'ios');
const pbxprojPath = path.join(iosRoot, 'ShotDropVN.xcodeproj', 'project.pbxproj');
const nativeSrcDir = path.join(mobileRoot, 'native-ios', 'ShotDropNative');
const appTargetDir = path.join(iosRoot, 'ShotDropVN');
const widgetDir = path.join(iosRoot, 'ShotDropWidgetExtension');

// 1. Sync native Swift/ObjC files into ios/ShotDropVN/
for (const fname of [
  'ShotDropUsbOtg.swift',
  'ShotDropWidgetShared.swift',
  'ShotDropStatusWidget.swift',
  'ShotDropNativeBridge.m',
]) {
  fs.copyFileSync(path.join(nativeSrcDir, fname), path.join(appTargetDir, fname));
}

// 2. Also mirror ShotDropWidgetShared.swift into ShotDropWidgetExtension/ so both targets compile cleanly
fs.copyFileSync(
  path.join(nativeSrcDir, 'ShotDropWidgetShared.swift'),
  path.join(widgetDir, 'ShotDropWidgetShared.swift')
);

const project = xcode.project(pbxprojPath);
project.parseSync();

const mainTarget = project.getFirstTarget();
const mainTargetUuid = mainTarget.uuid;

// Find ShotDropVN group key
const pbxGroups = project.hash.project.objects.PBXGroup;
let appGroupKey = null;
for (const [k, v] of Object.entries(pbxGroups)) {
  if (!k.endsWith('_comment') && v && v.name === 'ShotDropVN') {
    appGroupKey = k;
    break;
  }
}

// Ensure ShotDropWidgetShared.swift & ShotDropStatusWidget.swift are in main app target
const existingFileRefs = Object.values(project.hash.project.objects.PBXFileReference || {})
  .filter((v) => v && typeof v === 'object')
  .map((v) => String(v.path || '').replace(/^"|"$/g, ''));

for (const fname of ['ShotDropWidgetShared.swift', 'ShotDropStatusWidget.swift']) {
  const rel = `ShotDropVN/${fname}`;
  if (!existingFileRefs.includes(rel) && !existingFileRefs.includes(fname)) {
    project.addSourceFile(rel, { target: mainTargetUuid }, appGroupKey);
  }
}

// Check if ShotDropWidgetExtension target already exists
const nativeTargets = project.hash.project.objects.PBXNativeTarget || {};
let widgetTargetUuid = null;
for (const [k, v] of Object.entries(nativeTargets)) {
  if (!k.endsWith('_comment') && v && String(v.name || '').replace(/^"|"$/g, '') === 'ShotDropWidgetExtension') {
    widgetTargetUuid = k;
    break;
  }
}

if (!widgetTargetUuid) {
  const target = project.addTarget(
    'ShotDropWidgetExtension',
    'app_extension',
    'ShotDropWidgetExtension',
    'vn.shotdrop.mobile.ShotDropWidget'
  );
  widgetTargetUuid = target.uuid;

  // Create PBXGroup for ShotDropWidgetExtension
  const widgetGroup = project.addPbxGroup(
    [
      'ShotDropWidgetExtension.swift',
      'ShotDropWidgetShared.swift',
      'Info.plist',
      'ShotDropWidgetExtension.entitlements',
    ],
    'ShotDropWidgetExtension',
    'ShotDropWidgetExtension'
  );

  // Attach group to main project root group
  const rootGroupKey = project.getFirstProject().firstProject.mainGroup;
  project.addToPbxGroup(widgetGroup.uuid, rootGroupKey);

  // Add Sources build phase + Frameworks build phase + Resources build phase to widget target
  project.addBuildPhase(
    [
      'ShotDropWidgetExtension/ShotDropWidgetExtension.swift',
      'ShotDropWidgetExtension/ShotDropWidgetShared.swift',
    ],
    'PBXSourcesBuildPhase',
    'Sources',
    widgetTargetUuid
  );

  project.addBuildPhase(
    [],
    'PBXFrameworksBuildPhase',
    'Frameworks',
    widgetTargetUuid
  );

  project.addBuildPhase(
    [],
    'PBXResourcesBuildPhase',
    'Resources',
    widgetTargetUuid
  );

  // Configure build settings on ShotDropWidgetExtension Debug & Release configs
  const widgetTargetObj = project.pbxNativeTargetSection()[widgetTargetUuid];
  const cfgListUuid = widgetTargetObj.buildConfigurationList;
  const cfgList = project.pbxXCConfigurationList()[cfgListUuid];
  const allBuildCfgs = project.pbxXCBuildConfigurationSection();

  for (const ref of cfgList.buildConfigurations) {
    const cfg = allBuildCfgs[ref.value];
    if (!cfg || !cfg.buildSettings) continue;
    Object.assign(cfg.buildSettings, {
      ALWAYS_EMBED_SWIFT_STANDARD_LIBRARIES: 'NO',
      APPLICATION_EXTENSION_API_ONLY: 'YES',
      CLANG_ENABLE_MODULES: 'YES',
      CODE_SIGN_ENTITLEMENTS: '"ShotDropWidgetExtension/ShotDropWidgetExtension.entitlements"',
      CODE_SIGN_STYLE: 'Automatic',
      CURRENT_PROJECT_VERSION: '36',
      DEVELOPMENT_TEAM: 'KPSXS65ZDL',
      GENERATE_INFOPLIST_FILE: 'NO',
      INFOPLIST_FILE: '"ShotDropWidgetExtension/Info.plist"',
      IPHONEOS_DEPLOYMENT_TARGET: '16.4',
      LD_RUNPATH_SEARCH_PATHS: '"$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks"',
      MARKETING_VERSION: '"1.4.0"',
      PRODUCT_BUNDLE_IDENTIFIER: '"vn.shotdrop.mobile.ShotDropWidget"',
      PRODUCT_NAME: '"$(TARGET_NAME)"',
      SKIP_INSTALL: 'YES',
      SWIFT_EMIT_LOC_STRINGS: 'YES',
      SWIFT_VERSION: '5.0',
      TARGETED_DEVICE_FAMILY: '"1,2"',
    });
  }

  // Ensure main app target embeds the widget extension properly (dstSubfolderSpec = 13 = PlugIns)
  const copyPhases = project.hash.project.objects.PBXCopyFilesBuildPhase || {};
  let hasEmbedAppExt = false;
  for (const [k, v] of Object.entries(copyPhases)) {
    if (!k.endsWith('_comment') && v && String(v.name || '').includes('Embed Foundation Extensions')) {
      hasEmbedAppExt = true;
      break;
    }
  }
  if (!hasEmbedAppExt) {
    // xcode.addTarget('app_extension') already creates a Copy Files build phase if none exists,
    // verify its dstSubfolderSpec is 13 (PlugIns) and dstPath is ""
    for (const [k, v] of Object.entries(copyPhases)) {
      if (!k.endsWith('_comment') && v && String(v.name || '').includes('Copy Files')) {
        v.dstSubfolderSpec = 13;
        v.dstPath = '""';
        v.name = '"Embed Foundation Extensions"';
      }
    }
  }

  console.log('Added ShotDropWidgetExtension target:', widgetTargetUuid);
} else {
  console.log('ShotDropWidgetExtension target already exists:', widgetTargetUuid);
}

// Update main app CURRENT_PROJECT_VERSION to 34 & ensure Swift 5.0
const allCfgs = project.pbxXCBuildConfigurationSection();
for (const [k, cfg] of Object.entries(allCfgs)) {
  if (!k.endsWith('_comment') && cfg && cfg.buildSettings) {
    const bundleId = String(cfg.buildSettings.PRODUCT_BUNDLE_IDENTIFIER || '').replace(/^"|"$/g, '');
    if (bundleId === 'vn.shotdrop.mobile' || bundleId === 'vn.shotdrop.mobile.ShotDropWidget') {
      cfg.buildSettings.CURRENT_PROJECT_VERSION = '36';
      cfg.buildSettings.MARKETING_VERSION = '"1.4.0"';
      cfg.buildSettings.DEVELOPMENT_TEAM = 'KPSXS65ZDL';
      cfg.buildSettings.CODE_SIGN_STYLE = 'Automatic';
      if (bundleId === 'vn.shotdrop.mobile') {
        cfg.buildSettings.CODE_SIGN_ENTITLEMENTS = '"ShotDropVN/ShotDropVN.entitlements"';
      }
    }
  }
}

fs.writeFileSync(pbxprojPath, project.writeSync(), 'utf8');
console.log('Updated project.pbxproj successfully.');
