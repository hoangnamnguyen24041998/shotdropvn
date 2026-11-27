import { NativeModules, Share } from 'react-native';

/**
 * Copies text to the system clipboard when native support is available
 * (ShotDropRustCore on Android, or RN Clipboard module if present),
 * returning true on direct clipboard copy and false if caller should fall back to Share.
 */
export async function copyTextToClipboard(
  text: string,
  shareFallbackMessage?: string
): Promise<'copied' | 'shared' | 'cancelled'> {
  const value = text.trim();
  if (!value) return 'cancelled';

  try {
    const rustCore = NativeModules?.ShotDropRustCore;
    if (rustCore && typeof rustCore.copyText === 'function') {
      rustCore.copyText(value);
      return 'copied';
    }

    const rncClipboard =
      NativeModules?.RNCClipboard ?? NativeModules?.Clipboard;
    if (rncClipboard && typeof rncClipboard.setString === 'function') {
      rncClipboard.setString(value);
      return 'copied';
    }
  } catch {
    // Fall through to native Share sheet
  }

  try {
    const res = await Share.share({
      message: shareFallbackMessage ?? value,
    });
    return res.action === Share.dismissedAction ? 'cancelled' : 'shared';
  } catch {
    return 'cancelled';
  }
}
