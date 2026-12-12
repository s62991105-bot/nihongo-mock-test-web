import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface DownloadProgress {
  /** 0-100, or -1 when the server does not report a size */
  percent: number;
  downloaded: number;
  total: number;
}

interface ApkInstallerPlugin {
  download(options: { url: string; fileName: string }): Promise<{ path: string; size: number }>;
  install(options: { path: string }): Promise<void>;
  canInstall(): Promise<{ allowed: boolean }>;
  addListener(
    eventName: 'downloadProgress',
    listener: (data: DownloadProgress) => void
  ): Promise<PluginListenerHandle>;
}

const ApkInstaller = registerPlugin<ApkInstallerPlugin>('ApkInstaller');

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function fileNameFromUrl(url: string): string {
  try {
    const clean = url.split('?')[0];
    const name = clean.substring(clean.lastIndexOf('/') + 1);
    if (name && name.toLowerCase().endsWith('.apk')) return decodeURIComponent(name);
  } catch {
    // ignore
  }
  return `update-${Date.now()}.apk`;
}

/**
 * Downloads the APK natively (in the app) and reports progress.
 * Returns the absolute file path of the downloaded APK.
 */
export async function downloadApk(
  url: string,
  onProgress: (progress: DownloadProgress) => void
): Promise<string> {
  let handle: PluginListenerHandle | null = null;
  try {
    handle = await ApkInstaller.addListener('downloadProgress', onProgress);
    const result = await ApkInstaller.download({ url, fileName: fileNameFromUrl(url) });
    return result.path;
  } finally {
    if (handle) {
      try {
        await handle.remove();
      } catch {
        // ignore
      }
    }
  }
}

/**
 * Opens the Android system installer for a downloaded APK.
 * Throws an error with message "ALLOW_UNKNOWN_SOURCES" when the user must
 * first allow "Install unknown apps" for this app.
 */
export async function installApk(path: string): Promise<void> {
  await ApkInstaller.install({ path });
}

export async function canInstallApk(): Promise<boolean> {
  try {
    const result = await ApkInstaller.canInstall();
    return result.allowed;
  } catch {
    return false;
  }
}

export function isUnknownSourcesError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /ALLOW_UNKNOWN_SOURCES/i.test(msg);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
