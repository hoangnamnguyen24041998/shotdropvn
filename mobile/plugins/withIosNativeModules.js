const fs = require('fs');
const path = require('path');
const {
  IOSConfig,
  withDangerousMod,
  withInfoPlist,
  withXcodeProject,
} = require('expo/config-plugins');

const NATIVE_FILES = [
  'ShotDropWifiFtp.swift',
  'ShotDropUsbOtg.swift',
  'ShotDropWidgetShared.swift',
  'ShotDropStatusWidget.swift',
  'ShotDropNativeBridge.m',
];

const BRIDGING_IMPORTS = [
  '#import <React/RCTBridgeModule.h>',
  '#import <React/RCTEventEmitter.h>',
];

function ensureBridgingHeaderImports(bridgingHeaderPath) {
  let content = fs.existsSync(bridgingHeaderPath)
    ? fs.readFileSync(bridgingHeaderPath, 'utf8')
    : "//\n// Use this file to import your target's public headers that you would like to expose to Swift.\n//\n";

  let updated = false;
  for (const imp of BRIDGING_IMPORTS) {
    if (!content.includes(imp)) {
      content = `${content.trimEnd()}\n${imp}\n`;
      updated = true;
    }
  }
  if (updated) {
    fs.writeFileSync(bridgingHeaderPath, content, 'utf8');
  }
}

module.exports = function withIosNativeModules(config) {
  config = withInfoPlist(config, (cfg) => {
    if (!cfg.modResults.NSLocalNetworkUsageDescription) {
      cfg.modResults.NSLocalNetworkUsageDescription =
        'Cho phép ShotDrop nhận ảnh trực tiếp từ máy ảnh Canon qua Wi-Fi FTP trên mạng nội bộ hoặc Hotspot.';
    }
    return cfg;
  });

  config = withDangerousMod(config, [
    'ios',
    (cfg) => {
      const projectRoot = cfg.modRequest.projectRoot;
      const iosRoot = cfg.modRequest.platformProjectRoot;
      const projectName = IOSConfig.XcodeUtils.getProjectName(projectRoot);
      const targetDir = path.join(iosRoot, projectName);
      const sourceDir = path.join(projectRoot, 'native-ios', 'ShotDropNative');

      for (const fileName of NATIVE_FILES) {
        const src = path.join(sourceDir, fileName);
        const dest = path.join(targetDir, fileName);
        if (!fs.existsSync(src)) {
          throw new Error(`[withIosNativeModules] Missing native file: ${src}`);
        }
        fs.copyFileSync(src, dest);
      }

      const bridgingHeaderPath = path.join(
        targetDir,
        `${projectName}-Bridging-Header.h`
      );
      ensureBridgingHeaderImports(bridgingHeaderPath);

      return cfg;
    },
  ]);

  config = withXcodeProject(config, (cfg) => {
    const projectRoot = cfg.modRequest.projectRoot;
    const project = cfg.modResults;
    const projectName = IOSConfig.XcodeUtils.getProjectName(projectRoot);
    const appTarget = IOSConfig.XcodeUtils.getApplicationNativeTarget({
      project,
      projectName,
    });

    for (const fileName of NATIVE_FILES) {
      const filepath = `${projectName}/${fileName}`;
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
        filepath,
        groupName: projectName,
        project,
        targetUuid: appTarget?.uuid,
      });
    }

    const configurations = project.pbxXCBuildConfigurationSection();
    for (const key in configurations) {
      const entry = configurations[key];
      if (
        entry &&
        entry.buildSettings &&
        entry.buildSettings.PRODUCT_NAME &&
        String(entry.buildSettings.PRODUCT_NAME).includes(projectName)
      ) {
        entry.buildSettings.SWIFT_VERSION = '5.0';
      }
    }

    return cfg;
  });

  return config;
};
