import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { toJpeg, toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';

type ImageFormat = 'png' | 'jpeg';

/** Native helper that writes straight into the public Downloads folder. */
const FileSaver = registerPlugin<{
  saveToDownloads: (opts: {
    fileName: string;
    mimeType: string;
    base64: string;
  }) => Promise<{ path: string }>;
}>('FileSaver');

/**
 * Render the marksheet sheet to an image data URL.
 * Retries with progressively safer options so a webfont or cross-origin
 * photo fetch failure cannot silently break the whole export.
 */
async function renderSheet(element: HTMLElement, format: ImageFormat): Promise<string> {
  const render = (format === 'png' ? toPng : toJpeg) as typeof toPng;
  const base = {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor: '#ffffff',
    quality: 0.92,
  };
  const attempts: Array<Parameters<typeof toPng>[1]> = [
    base,
    { ...base, skipFonts: true },
    {
      ...base,
      skipFonts: true,
      filter: (node: Node) => !(node instanceof HTMLImageElement),
    },
  ];

  let lastError: unknown = null;
  for (const opts of attempts) {
    try {
      return await render(element, opts);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Could not render the marksheet image.');
}

async function saveOrDownloadFile(params: {
  base64Data: string;
  fileName: string;
  mimeType: string;
  shareAfterSave?: boolean;
}): Promise<string> {
  const { base64Data, fileName, mimeType, shareAfterSave } = params;
  // Strip characters Android rejects in file names.
  const safeFileName = fileName.replace(/[\\/:*?"<>|]+/g, '_');

  if (Capacitor.isNativePlatform()) {
    // Preferred path: write directly into public Downloads (visible in Files app).
    try {
      const result = await FileSaver.saveToDownloads({ fileName: safeFileName, mimeType, base64: base64Data });
      return `Saved to ${result.path}`;
    } catch {
      // Plugin missing or blocked — fall back to the share sheet below.
    }

    // Cache always works on Android; Documents is a best-effort extra copy.
    const saved = await Filesystem.writeFile({
      path: safeFileName,
      data: base64Data,
      directory: Directory.Cache,
    });
    try {
      await Filesystem.writeFile({
        path: `NihongoMockTest/${safeFileName}`,
        data: base64Data,
        directory: Directory.Documents,
        recursive: true,
      });
    } catch {
      // Some Android versions block the Documents dir; share sheet below still works.
    }

    // NOTE: must use `files` (file attachment). Using `url` shares a link
    // instead of the file, which is why downloads appeared to do nothing.
    await Share.share({
      title: safeFileName,
      files: [saved.uri],
      dialogTitle: 'Save Score Report',
    });
    return `Marksheet ready: ${safeFileName} — choose Save/Download from the share menu.`;
  }

  // Browser download (or Web Share)
  const byteChars = atob(base64Data);
  const byteArray = new Uint8Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i += 1) {
    byteArray[i] = byteChars.charCodeAt(i);
  }
  const blob = new Blob([byteArray], { type: mimeType });

  if (shareAfterSave && typeof navigator !== 'undefined' && navigator.share) {
    const file = new File([blob], safeFileName, { type: mimeType });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({
        title: 'Nihongo Mock Test Score Report',
        files: [file],
      });
      return 'Shared successfully.';
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeFileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return `Downloaded ${safeFileName}`;
}

export async function exportMarksheetAsPng(
  element: HTMLElement,
  fileBaseName: string,
  shareAfter = false
): Promise<string> {
  const dataUrl = await renderSheet(element, 'png');
  const base64Data = dataUrl.split(',')[1] ?? '';
  return saveOrDownloadFile({
    base64Data,
    fileName: `${fileBaseName}.png`,
    mimeType: 'image/png',
    shareAfterSave: shareAfter,
  });
}

export async function exportMarksheetAsJpg(
  element: HTMLElement,
  fileBaseName: string,
  shareAfter = false
): Promise<string> {
  const dataUrl = await renderSheet(element, 'jpeg');
  const base64Data = dataUrl.split(',')[1] ?? '';
  return saveOrDownloadFile({
    base64Data,
    fileName: `${fileBaseName}.jpg`,
    mimeType: 'image/jpeg',
    shareAfterSave: shareAfter,
  });
}

export async function exportMarksheetAsPdf(
  element: HTMLElement,
  fileBaseName: string,
  shareAfter = false
): Promise<string> {
  // JPEG rendering keeps the PDF small while staying sharp at 2x pixel ratio.
  const dataUrl = await renderSheet(element, 'jpeg');

  const rect = element.getBoundingClientRect();
  const aspect = rect.width / Math.max(1, rect.height);

  // Use A4 landscape when wide or portrait if tall
  const orientation = aspect >= 1.1 ? 'landscape' : 'portrait';
  const pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 8;
  const maxW = pageWidth - margin * 2;
  const maxH = pageHeight - margin * 2;

  let renderW = maxW;
  let renderH = renderW / aspect;
  if (renderH > maxH) {
    renderH = maxH;
    renderW = renderH * aspect;
  }

  const offsetX = (pageWidth - renderW) / 2;
  const offsetY = (pageHeight - renderH) / 2;

  pdf.addImage(dataUrl, 'JPEG', offsetX, offsetY, renderW, renderH);
  const dataUri = pdf.output('datauristring');
  const base64Data = dataUri.split(',')[1] ?? '';

  return saveOrDownloadFile({
    base64Data,
    fileName: `${fileBaseName}.pdf`,
    mimeType: 'application/pdf',
    shareAfterSave: shareAfter,
  });
}
