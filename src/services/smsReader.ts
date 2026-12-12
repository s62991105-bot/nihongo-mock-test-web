import { Capacitor, registerPlugin } from '@capacitor/core';

export interface SmsMessage {
  body: string;
  address: string;
  date: number;
}

interface SmsReaderPlugin {
  scanInbox(options?: { limit?: number }): Promise<{ messages: SmsMessage[] }>;
  checkPermissions(): Promise<{ sms?: string }>;
  requestPermissions(): Promise<{ sms?: string }>;
}

const SmsReader = registerPlugin<SmsReaderPlugin>('SmsReader');

export function isSmsScanSupported(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function ensureSmsPermission(): Promise<boolean> {
  if (!isSmsScanSupported()) return false;
  try {
    const current = await SmsReader.checkPermissions();
    if (current?.sms === 'granted') return true;
    const requested = await SmsReader.requestPermissions();
    return requested?.sms === 'granted';
  } catch {
    return false;
  }
}

export async function hasSmsPermission(): Promise<boolean> {
  if (!isSmsScanSupported()) return false;
  try {
    const current = await SmsReader.checkPermissions();
    return current?.sms === 'granted';
  } catch {
    return false;
  }
}

export async function scanRecentSms(limit = 100): Promise<SmsMessage[]> {
  if (!isSmsScanSupported()) return [];
  const result = await SmsReader.scanInbox({ limit });
  return result?.messages ?? [];
}
