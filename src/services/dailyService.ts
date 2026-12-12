import { getSupabaseClient } from './dataService';

/**
 * Daily Study / Daily Exam slots.
 *
 * Posts are small JSON documents kept in the public `app-apk` storage bucket
 * (staff-only writes, public read), so students do not need any extra table
 * or signed URL. One file per level per day:
 *   daily/study-n5-2026-12-12.json
 *   daily/exam-n4-2026-12-12.json
 */

export type DailyLevel = 'n5' | 'n4';

export interface DailyStudy {
  level: DailyLevel;
  date: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface DailyExam {
  level: DailyLevel;
  date: string;
  examId: string;
  note: string;
  updatedAt: string;
}

const BUCKET = 'app-apk';
const FOLDER = 'daily';

export function todayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function objectPath(kind: 'study' | 'exam', level: DailyLevel, date: string): string {
  return `${FOLDER}/${kind}-${level}-${date}.json`;
}

async function loadJson<T>(path: string): Promise<T | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  try {
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
    if (!data?.publicUrl) return null;
    const response = await fetch(`${data.publicUrl}?v=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

async function saveJson(path: string, payload: unknown): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (!supabase) return false;
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/octet-stream' });
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    contentType: 'application/octet-stream',
    cacheControl: '60',
    upsert: true,
  });
  return !error;
}

export async function loadDailyStudy(
  level: DailyLevel,
  date: string = todayKey()
): Promise<DailyStudy | null> {
  const payload = await loadJson<DailyStudy>(objectPath('study', level, date));
  if (!payload || (!payload.title && !payload.content)) return null;
  return payload;
}

export async function saveDailyStudy(input: {
  level: DailyLevel;
  date: string;
  title: string;
  content: string;
}): Promise<boolean> {
  const payload: DailyStudy = {
    level: input.level,
    date: input.date,
    title: input.title.trim().slice(0, 160) || 'আজকের পড়া',
    content: input.content.trim(),
    updatedAt: new Date().toISOString(),
  };
  if (!payload.title && !payload.content) return false;
  return saveJson(objectPath('study', input.level, input.date), payload);
}

export async function clearDailyStudy(level: DailyLevel, date: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  await supabase.storage.from(BUCKET).remove([objectPath('study', level, date)]);
}

export async function loadDailyExam(
  level: DailyLevel,
  date: string = todayKey()
): Promise<DailyExam | null> {
  const payload = await loadJson<DailyExam>(objectPath('exam', level, date));
  if (!payload || !payload.examId) return null;
  return payload;
}

export async function saveDailyExam(input: {
  level: DailyLevel;
  date: string;
  examId: string;
  note: string;
}): Promise<boolean> {
  const payload: DailyExam = {
    level: input.level,
    date: input.date,
    examId: input.examId,
    note: input.note.trim().slice(0, 500),
    updatedAt: new Date().toISOString(),
  };
  if (!payload.examId) return false;
  return saveJson(objectPath('exam', input.level, input.date), payload);
}

export async function clearDailyExam(level: DailyLevel, date: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  await supabase.storage.from(BUCKET).remove([objectPath('exam', level, date)]);
}
