import { Capacitor } from '@capacitor/core';
import { copyToClipboard } from '@/lib/clipboard';

/** How a file reached the user; `cancelled` when they closed the share sheet. */
export type FileDelivery = 'file' | 'shared' | 'clipboard' | 'cancelled';

/**
 * Hands the user a text file. A browser downloads it. The Android WebView can't
 * download, so there the file goes to the system share sheet, and to the
 * clipboard in app versions built before the share plugins. `null` = nothing worked.
 */
export async function deliverTextFile(name: string, text: string, type: string): Promise<FileDelivery | null> {
  if (!Capacitor.isNativePlatform()) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return 'file';
  }

  if (Capacitor.isPluginAvailable('Filesystem') && Capacitor.isPluginAvailable('Share')) {
    try {
      const [{ Directory, Encoding, Filesystem }, { Share }] = await Promise.all([
        import('@capacitor/filesystem'),
        import('@capacitor/share'),
      ]);
      const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
      await Share.share({ title: name, files: [uri] });
      return 'shared';
    } catch (error) {
      if (/cancel/i.test((error as Error | null)?.message ?? '')) return 'cancelled';
      console.error('Sharing a file failed:', error);
    }
  } else {
    try {
      const file = new File([text], name, { type });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: name });
        return 'shared';
      }
    } catch (error) {
      if ((error as { name?: string } | null)?.name === 'AbortError') return 'cancelled';
      // Sharing failed for another reason: fall back to the clipboard.
    }
  }

  return (await copyToClipboard(text)) ? 'clipboard' : null;
}
