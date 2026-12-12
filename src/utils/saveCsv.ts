import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

/** UTF-8 safe base64 (btoa alone breaks Japanese text). */
function textToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Save a CSV on Android (Filesystem + share sheet) or download it in a browser.
 * Android WebView does not support Blob/<a download>, which is why the plain
 * browser approach silently fails inside the packaged app.
 */
export async function saveOrShareCsv(fileName: string, csv: string): Promise<string> {
  // Excel needs the UTF-8 BOM to read Japanese correctly.
  const contents = '\uFEFF' + csv;

  if (Capacitor.isNativePlatform()) {
    const base64Data = textToBase64(contents);
    const saved = await Filesystem.writeFile({
      path: fileName,
      data: base64Data,
      directory: Directory.Cache,
    });

    // Best effort: also keep a copy in the app's Documents folder.
    try {
      await Filesystem.writeFile({
        path: `NihongoMockTest/${fileName}`,
        data: base64Data,
        directory: Directory.Documents,
        recursive: true,
      });
    } catch {
      // Some Android versions block Documents; the share sheet still works.
    }

    await Share.share({
      title: fileName,
      text: 'Nihongo Mock Test — CSV Template',
      files: [saved.uri],
      dialogTitle: 'Save / Share CSV',
    });
    return `CSV ready: ${fileName}`;
  }

  const blob = new Blob([contents], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return `Downloaded ${fileName}`;
}
