import { getSupabaseClient } from './dataService';

/**
 * JFT A2 Basic — Picture Therapy.
 *
 * A small set of picture questions (one image + exactly three options) that is
 * shown on the student home page. The host can add / edit / remove questions,
 * pin which question is shown right now, and let the app rotate the question
 * automatically after a configurable number of seconds.
 *
 * Storage: one public JSON document in the `app-apk` bucket
 *   therapy/jft-a2-basic.json
 * Images are uploaded to the same public bucket under therapy/images/.
 */

export interface TherapyQuestion {
  id: string;
  imageUrl: string;
  prompt: string;
  options: [string, string, string];
  correctIndex: number;
}

export interface PictureTherapyData {
  title: string;
  /** 0 = no automatic rotation (only the host changes the question). */
  autoAdvanceSeconds: number;
  /** Question pinned by the host, or null to start from the first one. */
  activeQuestionId: string | null;
  /** When the host pinned / rotated the question. Used for deterministic rotation. */
  activeSince: string;
  questions: TherapyQuestion[];
  updatedAt: string;
}

const BUCKET = 'app-apk';
const FILE = 'therapy/jft-a2-basic.json';
const IMAGE_FOLDER = 'therapy/images';

export const DEFAULT_THERAPY_TITLE = 'JFT A2 Basic • Picture Therapy';
export const DEFAULT_AUTO_ADVANCE_SECONDS = 25;

export function newTherapyQuestion(): TherapyQuestion {
  return {
    id: `pt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    imageUrl: '',
    prompt: '',
    options: ['', '', ''],
    correctIndex: 0,
  };
}

export function emptyTherapyData(): PictureTherapyData {
  return {
    title: DEFAULT_THERAPY_TITLE,
    autoAdvanceSeconds: DEFAULT_AUTO_ADVANCE_SECONDS,
    activeQuestionId: null,
    activeSince: new Date().toISOString(),
    questions: [],
    updatedAt: new Date().toISOString(),
  };
}

function normalizeQuestion(raw: unknown): TherapyQuestion | null {
  if (!raw || typeof raw !== 'object') return null;
  const q = raw as Record<string, unknown>;
  const options = Array.isArray(q.options) ? q.options.map((o) => String(o ?? '')) : [];
  const [a = '', b = '', c = ''] = options;
  if (!a.trim() && !b.trim() && !c.trim()) return null;
  const correct = Number(q.correctIndex);
  return {
    id: typeof q.id === 'string' && q.id ? q.id : newTherapyQuestion().id,
    imageUrl: typeof q.imageUrl === 'string' ? q.imageUrl : '',
    prompt: typeof q.prompt === 'string' ? q.prompt : '',
    options: [a, b, c],
    correctIndex: Number.isFinite(correct) ? Math.min(2, Math.max(0, correct)) : 0,
  };
}

export function normalizeTherapyData(raw: unknown): PictureTherapyData | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Record<string, unknown>;
  const list = Array.isArray(src.questions) ? src.questions : [];
  const questions = list
    .map(normalizeQuestion)
    .filter((q): q is TherapyQuestion => Boolean(q));
  const seconds = Number(src.autoAdvanceSeconds);
  return {
    title:
      typeof src.title === 'string' && src.title.trim()
        ? src.title.trim().slice(0, 120)
        : DEFAULT_THERAPY_TITLE,
    autoAdvanceSeconds: Number.isFinite(seconds)
      ? Math.min(600, Math.max(0, Math.round(seconds)))
      : DEFAULT_AUTO_ADVANCE_SECONDS,
    activeQuestionId:
      typeof src.activeQuestionId === 'string' && src.activeQuestionId
        ? src.activeQuestionId
        : null,
    activeSince:
      typeof src.activeSince === 'string' && !Number.isNaN(Date.parse(src.activeSince))
        ? src.activeSince
        : new Date().toISOString(),
    questions,
    updatedAt:
      typeof src.updatedAt === 'string' ? src.updatedAt : new Date().toISOString(),
  };
}

export async function loadPictureTherapy(): Promise<PictureTherapyData | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  try {
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(FILE);
    if (!data?.publicUrl) return null;
    const response = await fetch(`${data.publicUrl}?v=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) return null;
    return normalizeTherapyData(await response.json());
  } catch {
    return null;
  }
}

export async function savePictureTherapy(input: PictureTherapyData): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (!supabase) return false;
  const payload: PictureTherapyData = {
    ...input,
    title: input.title.trim().slice(0, 120) || DEFAULT_THERAPY_TITLE,
    autoAdvanceSeconds: Math.min(600, Math.max(0, Math.round(input.autoAdvanceSeconds))),
    updatedAt: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/octet-stream' });
  const { error } = await supabase.storage.from(BUCKET).upload(FILE, blob, {
    contentType: 'application/octet-stream',
    cacheControl: '30',
    upsert: true,
  });
  return !error;
}

/**
 * Uploads a (already compressed) image data URL to the public bucket and
 * returns the public URL that can be stored inside the therapy JSON.
 */
export async function uploadTherapyImage(dataUrl: string): Promise<string> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const ext = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg';
  const path = `${IMAGE_FOLDER}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
  // The public bucket only allows APK/octet-stream MIME types. Passing a Blob
  // makes supabase-js send the blob's own type (image/jpeg) in the multipart
  // body, ignoring contentType, so upload the raw bytes instead: that path
  // sends the requested octet-stream header. WebView sniffs the image from
  // the file extension/magic bytes, so <img> still renders correctly.
  const bytes = await blob.arrayBuffer();
  const { error } = await supabase.storage.from(BUCKET).upload(path, bytes, {
    upsert: true,
    contentType: 'application/octet-stream',
    cacheControl: '3600',
  });
  if (error) throw new Error(error.message);
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  if (!data?.publicUrl) throw new Error('Could not create the image link.');
  return data.publicUrl;
}

/**
 * Deterministic current question index shared by every student:
 * the host's pinned question plus one step for every elapsed interval.
 */
export function currentTherapyIndex(data: PictureTherapyData, nowMs = Date.now()): number {
  const count = data.questions.length;
  if (count === 0) return -1;
  const pinnedIndex = data.activeQuestionId
    ? data.questions.findIndex((q) => q.id === data.activeQuestionId)
    : 0;
  const base = pinnedIndex >= 0 ? pinnedIndex : 0;
  if (!data.autoAdvanceSeconds || data.autoAdvanceSeconds <= 0) return base % count;
  const since = Date.parse(data.activeSince);
  if (!Number.isFinite(since)) return base % count;
  const elapsed = Math.max(0, nowMs - since);
  const steps = Math.floor(elapsed / (data.autoAdvanceSeconds * 1000));
  return (base + steps) % count;
}

export function therapyCorrectIndex(data: PictureTherapyData, index: number): number {
  const q = data.questions[index];
  if (!q) return 0;
  return Math.min(2, Math.max(0, q.correctIndex));
}

// ---------------------------------------------------------------------------
// Per-student answer tracking for Picture Therapy
//
// Each student writes only their own file:
//   therapy/answers/{studentId}.json
//   { "<questionId>": { answerIndex: number, answeredAt: string }, ... }
// Host lists the folder and aggregates counts per question.
// ---------------------------------------------------------------------------

export interface TherapyAnswerRecord {
  answerIndex: number;
  answeredAt: string;
}

export interface TherapyAnswerFile {
  studentId: string;
  answers: Record<string, TherapyAnswerRecord>;
}

const ANSWER_FOLDER = 'therapy/answers';

export function studentAnswerPath(studentId: string): string {
  return `${ANSWER_FOLDER}/${studentId}.json`;
}

export async function saveTherapyAnswer(
  studentId: string,
  questionId: string,
  answerIndex: number
): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (!supabase) return false;
  try {
    // Load existing answers for this student.
    const existing = await loadTherapyAnswers(studentId);
    const answers: Record<string, TherapyAnswerRecord> = { ...existing };
    // Do not overwrite if already answered (one answer per question).
    if (answers[questionId]) return true;
    answers[questionId] = {
      answerIndex,
      answeredAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(answers)], { type: 'application/octet-stream' });
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(studentAnswerPath(studentId), blob, {
        contentType: 'application/octet-stream',
        cacheControl: '30',
        upsert: true,
      });
    return !error;
  } catch {
    return false;
  }
}

export async function loadTherapyAnswers(studentId: string): Promise<Record<string, TherapyAnswerRecord>> {
  const supabase = getSupabaseClient();
  if (!supabase) return {};
  try {
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(studentAnswerPath(studentId));
    if (!data?.publicUrl) return {};
    const response = await fetch(`${data.publicUrl}?v=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) return {};
    return (await response.json()) as Record<string, TherapyAnswerRecord>;
  } catch {
    return {};
  }
}

export async function listTherapyAnswerStudentIds(): Promise<string[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];
  try {
    const { data } = await supabase.storage.from(BUCKET).list(ANSWER_FOLDER, {
      limit: 1000,
      sortBy: { column: 'name', order: 'asc' },
    });
    if (!data) return [];
    return data
      .filter((f) => f.name.endsWith('.json'))
      .map((f) => f.name.replace('.json', ''));
  } catch {
    return [];
  }
}

export async function loadAllTherapyAnswers(): Promise<TherapyAnswerFile[]> {
  const studentIds = await listTherapyAnswerStudentIds();
  const files: TherapyAnswerFile[] = [];
  for (const studentId of studentIds) {
    const answers = await loadTherapyAnswers(studentId);
    if (answers && Object.keys(answers).length > 0) {
      files.push({ studentId, answers });
    }
  }
  return files;
}

export function countAnswersPerQuestion(
  allAnswers: TherapyAnswerFile[],
  questionIds: string[]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const qid of questionIds) counts[qid] = 0;
  for (const file of allAnswers) {
    for (const qid of Object.keys(file.answers)) {
      if (counts[qid] !== undefined) counts[qid] += 1;
    }
  }
  return counts;
}
