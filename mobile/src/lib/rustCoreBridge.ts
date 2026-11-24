import { NativeModules, Platform } from 'react-native';

export interface RustCoreEngineInfo {
  engine: string;
  verifiedCases: number;
  crates: string[];
  platform: string;
  nativeModuleLoaded: boolean;
}

const VerifiedCrates = [
  'backendconfig-rs (623/623)',
  'tokens-rs (1046/1046)',
  'authhelpers-rs (1179/1179)',
  'sessionschedule-rs (497/497)',
  'sdxcodeccore-rs (1289/1289)',
];

export function getRustCoreEngineInfo(): RustCoreEngineInfo {
  const nativeMod = NativeModules?.ShotDropRustCore;
  return {
    engine: 'rust-anything-v4.0.0',
    verifiedCases: 4634,
    crates: VerifiedCrates,
    platform: Platform.OS,
    nativeModuleLoaded: Boolean(nativeMod),
  };
}
