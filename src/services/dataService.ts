import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_HOST_SETTINGS, INITIAL_EXAMS } from '../data/n5SampleExam';
import type {
  Exam,
  ExamAttempt,
  HostSettings,
  PaymentProvider,
  PaymentRecord,
  PaymentStatus,
  Question,
  StudentProfile,
} from '../types/exam';

const STORAGE_KEYS = {
  SETTINGS: 'nmt_host_settings_v1',
  SESSION_PROFILE: 'nmt_session_profile_v2',
  HOST_DEVICE: 'nmt_host_device_v1',
} as const;

const APP_VERSION_CODE = Number(import.meta.env.VITE_APP_VERSION_CODE ?? '4');
const APP_VERSION_NAME = String(import.meta.env.VITE_APP_VERSION_NAME ?? '2.2');

export function getAppVersion() {
  return { code: APP_VERSION_CODE, name: APP_VERSION_NAME };
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

export function isOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

function requireOnline(): void {
  if (!isOnline()) {
    throw new Error('Internet connection required. Please turn on Wi-Fi or mobile data.');
  }
}

function isSchemaMissingError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /could not find the table|pgrst205|relation .* does not exist|schema cache|function .* does not exist/i.test(msg);
}

function friendlyError(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    const msg = err.message;
    if (isSchemaMissingError(msg)) {
      return 'Cloud database is not set up yet. Ask the host to run the Supabase SQL setup.';
    }
    if (/invalid login credentials/i.test(msg)) return 'Incorrect email or password.';
    if (/email not confirmed/i.test(msg)) return 'Please confirm your email, then sign in.';
    if (/user already registered|already been registered/i.test(msg)) {
      return 'This email is already registered. Please sign in instead.';
    }
    if (/failed to fetch|network|offline|load failed|timeout/i.test(msg)) {
      return 'No internet connection. Please turn on Wi-Fi or mobile data.';
    }
    return msg || fallback;
  }
  return fallback;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export function getHostSettings(): HostSettings {
  const saved = readJson<Partial<HostSettings>>(STORAGE_KEYS.SETTINGS, {});
  const envUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  const savedUrl = (saved.supabaseUrl ?? '').trim();
  const savedKey = (saved.supabaseAnonKey ?? '').trim();
  const useSaved =
    savedUrl.length > 0 &&
    savedKey.length > 0 &&
    !/^https?:\/\/xxxxx\.supabase\.co/i.test(savedUrl);

  return {
    ...DEFAULT_HOST_SETTINGS,
    ...saved,
    cloudDisabled: false,
    supabaseUrl: useSaved ? savedUrl : envUrl,
    supabaseAnonKey: useSaved ? savedKey : envKey,
  };
}

export function saveHostSettingsLocal(settings: HostSettings): void {
  writeJson(STORAGE_KEYS.SETTINGS, { ...settings, cloudDisabled: false });
}

export function applyCloudConfig(url: string, key: string): void {
  const current = getHostSettings();
  saveHostSettingsLocal({
    ...current,
    cloudDisabled: false,
    supabaseUrl: url.trim(),
    supabaseAnonKey: key.trim(),
  });
  cachedClient = null;
}

export function disableCloud(): void {
  // Cloud is required in secure mode; keep function for compatibility.
  const current = getHostSettings();
  saveHostSettingsLocal({ ...current, cloudDisabled: false });
}

let cachedClient: { url: string; key: string; client: SupabaseClient } | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  const settings = getHostSettings();
  const url = settings.supabaseUrl.trim();
  const key = settings.supabaseAnonKey.trim();
  if (!url || !key) return null;
  if (cachedClient && cachedClient.url === url && cachedClient.key === key) {
    return cachedClient.client;
  }
  try {
    const client = createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storage: localStorage,
        storageKey: 'nmt-auth-v2',
      },
    });
    cachedClient = { url, key, client };
    return client;
  } catch {
    return null;
  }
}

export function isCloudModeEnabled(): boolean {
  return getSupabaseClient() !== null;
}

export async function testCloudConnection(
  url: string,
  key: string
): Promise<{ ok: boolean; message: string }> {
  try {
    requireOnline();
    const client = createClient(url.trim(), key.trim(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await client.from('host_settings').select('id').limit(1);
    if (error) {
      if (isSchemaMissingError(error.message)) {
        return {
          ok: false,
          message:
            'Connected to Supabase, but the secure database is not set up yet. Run supabase-schema.sql in the Supabase SQL Editor.',
        };
      }
      return { ok: false, message: error.message };
    }
    return { ok: true, message: 'Connected successfully. Secure cloud is ready.' };
  } catch (err) {
    return { ok: false, message: friendlyError(err, 'Could not connect to this project.') };
  }
}

export function encodeCloudCode(url: string, key: string): string {
  try {
    return `NMT1-${btoa(JSON.stringify({ u: url.trim(), k: key.trim() }))}`;
  } catch {
    return '';
  }
}

export function decodeCloudCode(code: string): { url: string; key: string } | null {
  try {
    const raw = code.trim().replace(/^NMT1-/, '');
    const parsed = JSON.parse(atob(raw)) as { u?: string; k?: string };
    if (typeof parsed.u === 'string' && typeof parsed.k === 'string') {
      return { url: parsed.u, key: parsed.k };
    }
  } catch {
    // ignored
  }
  return null;
}

// ---------------------------------------------------------------------------
// Session / profile
// ---------------------------------------------------------------------------

export function getSessionUser(): StudentProfile | null {
  return readJson<StudentProfile | null>(STORAGE_KEYS.SESSION_PROFILE, null);
}

export function setSessionUser(user: StudentProfile | null): void {
  if (!user) {
    localStorage.removeItem(STORAGE_KEYS.SESSION_PROFILE);
    return;
  }
  writeJson(STORAGE_KEYS.SESSION_PROFILE, user);
}

export function isHostDevice(): boolean {
  return localStorage.getItem(STORAGE_KEYS.HOST_DEVICE) === '1';
}

export function setHostDevice(value: boolean): void {
  if (value) localStorage.setItem(STORAGE_KEYS.HOST_DEVICE, '1');
  else localStorage.removeItem(STORAGE_KEYS.HOST_DEVICE);
}

// Legacy no-op exports kept so older imports compile during refactor.
export function getLastSyncAt(): string { return ''; }
export function getLastSyncError(): string { return ''; }
export function clearLastSyncError(): void { /* no-op */ }
export function getPendingCount(): number { return 0; }
export async function syncOutbox(): Promise<{ synced: number; pending: number }> {
  return { synced: 0, pending: 0 };
}

function mapProfile(row: Record<string, unknown>): StudentProfile {
  return {
    id: String(row.id),
    fullName: String(row.full_name ?? ''),
    email: String(row.email ?? ''),
    phone: String(row.phone ?? ''),
    examineeNumber: String(row.examinee_number ?? ''),
    photoUrl: (row.photo_url as string | null) ?? undefined,
    targetLevel: String(row.target_level ?? '5Q (N5相当)'),
    batchName: String(row.batch_name ?? ''),
    role: (row.role as StudentProfile['role']) ?? 'student',
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

async function fetchOwnProfile(): Promise<StudentProfile | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userData.user.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const profile = mapProfile(data as Record<string, unknown>);
  setSessionUser(profile);
  return profile;
}

export async function restoreSession(): Promise<StudentProfile | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  if (!isOnline()) return getSessionUser();
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      setSessionUser(null);
      return null;
    }
    return await fetchOwnProfile();
  } catch {
    return getSessionUser();
  }
}

export async function logoutStudent(): Promise<void> {
  const supabase = getSupabaseClient();
  try {
    if (supabase) await supabase.auth.signOut();
  } finally {
    setSessionUser(null);
  }
}

/** Send a password-change verification code (nonce) to the user's confirmed Gmail. */
export async function sendPasswordChangeVerificationCode(): Promise<void> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured. Connect to the center first.');
  const { error } = await supabase.auth.reauthenticate();
  if (error) {
    throw new Error(friendlyError(error, 'Could not send verification code.'));
  }
}

/** Change password after the user enters the verification code sent to Gmail. */
export async function changePasswordWithVerificationCode(
  newPassword: string,
  verificationCode: string
): Promise<void> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured. Connect to the center first.');

  const password = newPassword;
  const nonce = verificationCode.trim();
  if (password.length < 6) throw new Error('Password must be at least 6 characters.');
  if (!nonce) throw new Error('Verification code is required.');

  const { error } = await supabase.auth.updateUser({ password, nonce });
  if (error) {
    throw new Error(friendlyError(error, 'Could not change password. Check the verification code.'));
  }

  // Keep the optional saved-login auto-fill in sync on this phone.
  try {
    const raw = localStorage.getItem('nmt_saved_login');
    if (raw) {
      const saved = JSON.parse(raw) as { email?: string; password?: string };
      saved.password = password;
      localStorage.setItem('nmt_saved_login', JSON.stringify(saved));
    }
  } catch {
    // non-critical
  }
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export async function registerStudent(input: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  targetLevel: string;
  batchName?: string;
  photoDataUrl?: string;
}): Promise<StudentProfile> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured. Connect to the center first.');

  const emailNorm = input.email.trim().toLowerCase();
  const { data, error } = await supabase.auth.signUp({
    email: emailNorm,
    password: input.password,
    options: {
      data: {
        full_name: input.fullName.trim(),
        phone: input.phone.trim(),
        target_level: input.targetLevel,
        batch_name: input.batchName?.trim() || '',
      },
    },
  });
  if (error) throw new Error(friendlyError(error, 'Sign up failed.'));
  if (!data.user) throw new Error('Sign up failed. Please try again.');

  // If email confirmation is ON, session may be null.
  if (!data.session) {
    throw new Error(
      'Account created. Please confirm your email, then sign in. (Host can disable email confirmation in Supabase Auth settings.)'
    );
  }

  // Upload avatar if provided.
  let photoUrl: string | undefined;
  if (input.photoDataUrl?.startsWith('data:')) {
    photoUrl = await uploadAvatar(input.photoDataUrl, data.user.id);
  }

  // Ensure profile row exists (trigger should create it) and apply photo/fields.
  const profilePayload = {
    id: data.user.id,
    full_name: input.fullName.trim(),
    email: emailNorm,
    phone: input.phone.trim(),
    target_level: input.targetLevel,
    batch_name: input.batchName?.trim() || '',
    ...(photoUrl ? { photo_url: photoUrl } : {}),
  };

  // Try update first (trigger-created row), then fallback.
  const { error: upErr } = await supabase.from('profiles').update({
    full_name: profilePayload.full_name,
    phone: profilePayload.phone,
    target_level: profilePayload.target_level,
    batch_name: profilePayload.batch_name,
    ...(photoUrl ? { photo_url: photoUrl } : {}),
  }).eq('id', data.user.id);

  if (upErr) {
    // Profile might not exist yet due to trigger timing; wait briefly and re-read.
    await new Promise((r) => setTimeout(r, 800));
  }

  const profile = await fetchOwnProfile();
  if (profile) return profile;

  // Fallback local shape (should be rare)
  const fallback: StudentProfile = {
    id: data.user.id,
    fullName: input.fullName.trim(),
    email: emailNorm,
    phone: input.phone.trim(),
    examineeNumber: '',
    photoUrl,
    targetLevel: input.targetLevel,
    batchName: input.batchName?.trim() || '',
    role: 'student',
    createdAt: new Date().toISOString(),
  };
  setSessionUser(fallback);
  return fallback;
}

export async function loginStudent(emailOrPhone: string, password: string): Promise<StudentProfile> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured. Connect to the center first.');

  const raw = emailOrPhone.trim();
  if (!raw.includes('@')) {
    throw new Error('Please sign in with your email address (phone login is not supported in secure mode).');
  }

  const { error } = await supabase.auth.signInWithPassword({
    email: raw.toLowerCase(),
    password,
  });
  if (error) throw new Error(friendlyError(error, 'Login failed.'));

  const profile = await fetchOwnProfile();
  if (!profile) throw new Error('Login succeeded but profile was not found. Contact the host.');
  return profile;
}

export async function loginWithEmail(email: string, password: string): Promise<StudentProfile> {
  return loginStudent(email, password);
}

export async function updateStudentProfile(updated: StudentProfile): Promise<StudentProfile> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');

  let photoUrl = updated.photoUrl;
  if (photoUrl?.startsWith('data:')) {
    photoUrl = await uploadAvatar(photoUrl, updated.id);
  }

  const { error } = await supabase
    .from('profiles')
    .update({
      full_name: updated.fullName.trim(),
      phone: updated.phone.trim(),
      target_level: updated.targetLevel,
      batch_name: updated.batchName?.trim() || '',
      photo_url: photoUrl ?? null,
    })
    .eq('id', updated.id);
  if (error) throw new Error(friendlyError(error, 'Could not update profile.'));

  const next = { ...updated, photoUrl };
  setSessionUser(next);
  return next;
}

export async function getMyRole(): Promise<'student' | 'host' | 'admin' | null> {
  const profile = getSessionUser();
  if (profile?.role) return profile.role;
  const fresh = await fetchOwnProfile().catch(() => null);
  return fresh?.role ?? null;
}

// ---------------------------------------------------------------------------
// Storage (private buckets) + signed URL resolution
// ---------------------------------------------------------------------------

function isStorageRef(url: string | undefined | null): url is string {
  return typeof url === 'string' && url.startsWith('storage:');
}

function parseStorageRef(ref: string): { bucket: string; path: string } | null {
  // format: storage:<bucket>/<path>
  const m = ref.match(/^storage:([^/]+)\/(.+)$/);
  if (!m) return null;
  return { bucket: m[1], path: m[2] };
}

async function signStorageRef(ref: string): Promise<string> {
  const supabase = getSupabaseClient();
  const parsed = parseStorageRef(ref);
  if (!supabase || !parsed) return ref;
  const { data, error } = await supabase.storage.from(parsed.bucket).createSignedUrl(parsed.path, 60 * 60);
  if (error || !data?.signedUrl) return ref;
  return data.signedUrl;
}

async function resolveMediaUrl(url: string | undefined | null): Promise<string | undefined> {
  if (!url) return undefined;
  if (url.startsWith('data:') || url.startsWith('blob:')) return url;
  if (isStorageRef(url)) return await signStorageRef(url);
  // legacy public URLs or plain https
  return url;
}

async function resolveProfileMedia<T extends { photoUrl?: string }>(p: T): Promise<T> {
  return { ...p, photoUrl: await resolveMediaUrl(p.photoUrl) };
}

async function resolveQuestionMedia(q: Question): Promise<Question> {
  const [imageUrl, audioUrl] = await Promise.all([
    resolveMediaUrl(q.imageUrl),
    resolveMediaUrl(q.audioUrl),
  ]);
  return { ...q, imageUrl, audioUrl };
}

async function uploadToBucket(
  bucket: 'avatars' | 'exam-media',
  path: string,
  dataUrl: string
): Promise<string> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const { error } = await supabase.storage.from(bucket).upload(path, blob, {
    upsert: true,
    contentType: blob.type || 'application/octet-stream',
  });
  if (error) throw new Error(friendlyError(error, 'Upload failed.'));
  return `storage:${bucket}/${path}`;
}

async function uploadAvatar(dataUrl: string, userId: string): Promise<string> {
  const ext = dataUrl.includes('image/png') ? 'png' : dataUrl.includes('image/webp') ? 'webp' : 'jpg';
  return uploadToBucket('avatars', `${userId}/avatar_${Date.now()}.${ext}`, dataUrl);
}

export async function uploadMediaDataUrl(
  dataUrl: string,
  folder: 'photos' | 'audio' | 'images',
  fileExt = 'jpg'
): Promise<string> {
  if (!dataUrl.startsWith('data:')) return dataUrl;
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');
  const { data: userData } = await supabase.auth.getUser();
  const uid = userData.user?.id ?? 'anon';
  if (folder === 'photos') {
    return uploadAvatar(dataUrl, uid);
  }
  const bucket = 'exam-media';
  const prefix = folder === 'audio' ? 'audio' : 'images';
  const path = `${prefix}/${uid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
  return uploadToBucket(bucket, path, dataUrl);
}

// ---------------------------------------------------------------------------
// Mapping
// ---------------------------------------------------------------------------

function mapQuestion(row: Record<string, unknown>, includeAnswer: boolean): Question {
  return {
    id: String(row.id),
    examId: String(row.exam_id),
    categoryId: String(row.category_id),
    orderIndex: Number(row.order_index ?? 1),
    passage: (row.passage as string | null) ?? undefined,
    prompt: String(row.prompt ?? ''),
    imageUrl: (row.image_url as string | null) ?? undefined,
    audioUrl: (row.audio_url as string | null) ?? undefined,
    ttsScript: (row.tts_script as string | null) ?? undefined,
    options: (row.options as [string, string, string, string]) ?? ['', '', '', ''],
    correctIndex: includeAnswer ? ((Number(row.correct_index ?? 0) as 0 | 1 | 2 | 3)) : (0 as 0 | 1 | 2 | 3),
    explanation: includeAnswer ? ((row.explanation as string | null) ?? undefined) : undefined,
  };
}

function mapExam(row: Record<string, unknown>, questions: Question[]): Exam {
  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    format: (row.format as Exam['format']) ?? 'NAT-TEST',
    level: String(row.level ?? '5Q (N5相当)'),
    testMonthYearLabel: String(row.test_month_year_label ?? ''),
    durationMinutesKnowledge: Number(row.duration_minutes_knowledge ?? 65),
    durationMinutesListening: Number(row.duration_minutes_listening ?? 30),
    maxScoreKnowledge: Number(row.max_score_knowledge ?? 120),
    passMarkKnowledge: Number(row.pass_mark_knowledge ?? 38),
    maxScoreListening: Number(row.max_score_listening ?? 60),
    passMarkListening: Number(row.pass_mark_listening ?? 19),
    overallPassMark: Number(row.overall_pass_mark ?? 80),
    accessType: (row.access_type as Exam['accessType']) ?? 'free',
    priceTaka: Number(row.price_taka ?? 0),
    published: Boolean(row.published ?? true),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    questions,
  };
}

function mapAttempt(row: Record<string, unknown>): ExamAttempt {
  return {
    id: String(row.id),
    examId: String(row.exam_id),
    examTitle: String(row.exam_title ?? ''),
    examFormat: (row.exam_format as ExamAttempt['examFormat']) ?? 'NAT-TEST',
    examLevel: String(row.exam_level ?? ''),
    testMonthYearLabel: String(row.test_month_year_label ?? ''),
    studentId: String(row.student_id),
    studentName: String(row.student_name ?? ''),
    studentEmail: String(row.student_email ?? ''),
    studentPhone: String(row.student_phone ?? ''),
    examineeNumber: String(row.examinee_number ?? ''),
    studentPhotoUrl: (row.student_photo_url as string | null) ?? undefined,
    answers: (row.answers as Record<string, number>) ?? {},
    knowledgeScore: Number(row.knowledge_score ?? 0),
    knowledgeMax: Number(row.knowledge_max ?? 0),
    knowledgePassMark: Number(row.knowledge_pass_mark ?? 0),
    listeningScore: Number(row.listening_score ?? 0),
    listeningMax: Number(row.listening_max ?? 0),
    listeningPassMark: Number(row.listening_pass_mark ?? 0),
    totalScore: Number(row.total_score ?? 0),
    totalMax: Number(row.total_max ?? 0),
    overallPassMark: Number(row.overall_pass_mark ?? 0),
    passed: Boolean(row.passed),
    breakdown: (row.breakdown as ExamAttempt['breakdown']) ?? [],
    issueDateIso: String(row.issue_date_iso ?? new Date().toISOString()),
    submittedAt: String(row.submitted_at ?? new Date().toISOString()),
    durationSpentSeconds: Number(row.duration_spent_seconds ?? 0),
  };
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export async function fetchAllStudents(): Promise<StudentProfile[]> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw new Error(friendlyError(error, 'Could not load students.'));
  const list = await Promise.all(
    (data ?? []).map((row) => resolveProfileMedia(mapProfile(row as Record<string, unknown>)))
  );
  return list;
}

export async function fetchAllExams(): Promise<Exam[]> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');

  const role = await getMyRole();
  const isStaff = role === 'host' || role === 'admin';

  const questionSource = isStaff ? 'questions' : 'exam_questions_public';
  const questionSelect = isStaff ? '*' : '*';

  const [{ data: examRows, error: examErr }, { data: qRows, error: qErr }] =
    await Promise.all([
      supabase.from('exams').select('*').order('created_at', { ascending: false }),
      supabase.from(questionSource).select(questionSelect).order('order_index', { ascending: true }),
    ]);
  if (examErr) throw new Error(friendlyError(examErr, 'Could not load exams.'));
  if (qErr) throw new Error(friendlyError(qErr, 'Could not load questions.'));

  const questionsByExam = new Map<string, Question[]>();
  for (const q of qRows ?? []) {
    const row = q as Record<string, unknown>;
    const mapped = mapQuestion(row, isStaff);
    const list = questionsByExam.get(mapped.examId) ?? [];
    list.push(mapped);
    questionsByExam.set(mapped.examId, list);
  }

  // Resolve signed URLs for media
  for (const [examId, list] of questionsByExam) {
    questionsByExam.set(examId, await Promise.all(list.map(resolveQuestionMedia)));
  }

  return (examRows ?? []).map((row) => {
    const record = row as Record<string, unknown>;
    return mapExam(record, questionsByExam.get(String(record.id)) ?? []);
  });
}

export async function fetchAllAttempts(): Promise<ExamAttempt[]> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');
  const { data, error } = await supabase
    .from('exam_attempts')
    .select('*')
    .order('submitted_at', { ascending: false });
  if (error) throw new Error(friendlyError(error, 'Could not load results.'));
  const list = (data ?? []).map((row) => mapAttempt(row as Record<string, unknown>));
  return Promise.all(list.map((a) => resolveProfileMedia({ ...a, photoUrl: a.studentPhotoUrl }).then((r) => ({ ...a, studentPhotoUrl: r.photoUrl }))));
}

// ---------------------------------------------------------------------------
// Writes (staff only where enforced by RLS)
// ---------------------------------------------------------------------------

export async function saveExam(exam: Exam): Promise<void> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');

  const { error } = await supabase.from('exams').upsert({
    id: exam.id,
    title: exam.title,
    format: exam.format,
    level: exam.level,
    test_month_year_label: exam.testMonthYearLabel,
    duration_minutes_knowledge: exam.durationMinutesKnowledge,
    duration_minutes_listening: exam.durationMinutesListening,
    max_score_knowledge: exam.maxScoreKnowledge,
    pass_mark_knowledge: exam.passMarkKnowledge,
    max_score_listening: exam.maxScoreListening,
    pass_mark_listening: exam.passMarkListening,
    overall_pass_mark: exam.overallPassMark,
    access_type: exam.accessType === 'premium' ? 'premium' : 'free',
    price_taka: exam.accessType === 'premium' ? (exam.priceTaka ?? 20) : 0,
    published: exam.published,
  });
  if (error) throw new Error(friendlyError(error, 'Could not save exam.'));

  for (const q of exam.questions) {
    await saveQuestion(q);
  }
}

export async function deleteExam(examId: string): Promise<void> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');
  const { error } = await supabase.from('exams').delete().eq('id', examId);
  if (error) throw new Error(friendlyError(error, 'Could not delete exam.'));
}

export async function saveQuestion(question: Question): Promise<void> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');

  let imageUrl = question.imageUrl;
  let audioUrl = question.audioUrl;
  if (imageUrl?.startsWith('data:')) imageUrl = await uploadMediaDataUrl(imageUrl, 'images', 'jpg');
  if (audioUrl?.startsWith('data:')) audioUrl = await uploadMediaDataUrl(audioUrl, 'audio', 'mp3');

  const { error } = await supabase.from('questions').upsert({
    id: question.id,
    exam_id: question.examId,
    category_id: question.categoryId,
    order_index: question.orderIndex,
    passage: question.passage ?? null,
    prompt: question.prompt,
    image_url: imageUrl ?? null,
    audio_url: audioUrl ?? null,
    tts_script: question.ttsScript ?? null,
    options: question.options,
    correct_index: question.correctIndex,
    explanation: question.explanation ?? null,
  });
  if (error) throw new Error(friendlyError(error, 'Could not save question.'));
}

export async function deleteQuestion(_examId: string, questionId: string): Promise<void> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');
  const { error } = await supabase.from('questions').delete().eq('id', questionId);
  if (error) throw new Error(friendlyError(error, 'Could not delete question.'));
}

export async function submitExamAttempt(input: {
  examId: string;
  answers: Record<string, number>;
  durationSpentSeconds: number;
}): Promise<ExamAttempt> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');

  const { data, error } = await supabase.rpc('submit_exam_attempt', {
    p_exam_id: input.examId,
    p_answers: input.answers,
    p_duration_seconds: Math.max(0, Math.floor(input.durationSpentSeconds)),
  });

  if (error) throw new Error(friendlyError(error, 'Could not submit exam. Please try again.'));
  if (!data) throw new Error('No result returned from server.');

  const attempt = mapAttempt(data as Record<string, unknown>);
  const resolvedPhoto = await resolveMediaUrl(attempt.studentPhotoUrl);
  return { ...attempt, studentPhotoUrl: resolvedPhoto };
}

// ---------------------------------------------------------------------------
// Premium mocks + payments (bKash / Nagad, ৳20 per premium exam)
// ---------------------------------------------------------------------------

/** IDs of premium exams the current user has unlocked with verified payment. */
export async function fetchMyAccessibleExamIds(): Promise<string[]> {
  const supabase = getSupabaseClient();
  if (!supabase || !isOnline()) return [];
  const { data: userData } = await supabase.auth.getUser();
  const uid = userData.user?.id;
  if (!uid) return [];
  const { data, error } = await supabase
    .from('exam_access')
    .select('exam_id')
    .eq('user_id', uid);
  if (error) return [];
  return (data ?? []).map((r) => String((r as Record<string, unknown>).exam_id));
}

export async function checkExamAccess(examId: string): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (!supabase || !isOnline()) return false;
  const { data, error } = await supabase.rpc('has_exam_access', { p_exam_id: examId });
  if (error) return false;
  return Boolean(data);
}

export async function submitPayment(input: {
  examId: string;
  provider: PaymentProvider;
  senderPhone: string;
  transactionId: string;
  amount?: number;
}): Promise<{ id?: string; status: PaymentStatus | 'verified' | 'pending' | 'rejected'; access?: boolean; message?: string }> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');

  const { data, error } = await supabase.rpc('submit_payment', {
    p_exam_id: input.examId,
    p_provider: input.provider,
    p_sender_phone: input.senderPhone.trim(),
    p_transaction_id: input.transactionId.trim(),
    p_amount: input.amount ?? 20,
  });
  if (error) throw new Error(friendlyError(error, 'Could not submit payment.'));
  const row = (data ?? {}) as Record<string, unknown>;
  return {
    id: row.id ? String(row.id) : undefined,
    status: (String(row.status ?? 'pending')) as PaymentStatus,
    access: Boolean(row.access),
    message: row.reason ? String(row.reason) : undefined,
  };
}

function mapPayment(row: Record<string, unknown>): PaymentRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id ?? ''),
    examId: String(row.exam_id ?? ''),
    provider: (String(row.provider ?? 'bkash')) as PaymentProvider,
    senderPhone: String(row.sender_phone ?? ''),
    transactionId: String(row.transaction_id ?? ''),
    amountTaka: Number(row.amount_taka ?? 0),
    status: (String(row.status ?? 'pending')) as PaymentStatus,
    providerRef: (row.provider_ref as string | null) ?? undefined,
    verifiedAt: (row.verified_at as string | null) ?? undefined,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export async function fetchMyPayments(examId?: string): Promise<PaymentRecord[]> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');
  let query = supabase.from('payments').select('*').order('created_at', { ascending: false }).limit(20);
  if (examId) query = query.eq('exam_id', examId);
  const { data, error } = await query;
  if (error) throw new Error(friendlyError(error, 'Could not load payments.'));
  return (data ?? []).map((r) => mapPayment(r as Record<string, unknown>));
}

/** Host/admin: list all payments, with student name + exam title. */
export async function listPaymentsAdmin(): Promise<PaymentRecord[]> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw new Error(friendlyError(error, 'Could not load payments.'));
  const list = (data ?? []).map((r) => mapPayment(r as Record<string, unknown>));

  const [{ data: profiles }, { data: exams }] = await Promise.all([
    supabase.from('profiles').select('id, full_name, email').limit(1000),
    supabase.from('exams').select('id, title').limit(1000),
  ]);
  const profileMap = new Map((profiles ?? []).map((x) => [String((x as Record<string, unknown>).id), x as Record<string, unknown>]));
  const examMap = new Map((exams ?? []).map((x) => [String((x as Record<string, unknown>).id), x as Record<string, unknown>]));
  return list.map((p) => ({
    ...p,
    studentName: String(profileMap.get(p.userId)?.full_name ?? ''),
    studentEmail: String(profileMap.get(p.userId)?.email ?? ''),
    examTitle: String(examMap.get(p.examId)?.title ?? p.examId),
  }));
}

export async function setPaymentStatus(
  paymentId: string,
  status: PaymentStatus,
  note?: string
): Promise<void> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');
  const { error } = await supabase.rpc('set_payment_status', {
    p_payment_id: paymentId,
    p_status: status,
    p_note: note ?? '',
  });
  if (error) throw new Error(friendlyError(error, 'Could not update payment.'));
}

export async function seedSampleExamsToSupabase(): Promise<number> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');
  for (const exam of INITIAL_EXAMS) {
    await saveExam(exam);
  }
  return INITIAL_EXAMS.length;
}

// ---------------------------------------------------------------------------
// Host settings (cloud)
// ---------------------------------------------------------------------------

export async function fetchHostSettings(): Promise<HostSettings> {
  const local = getHostSettings();
  const supabase = getSupabaseClient();
  if (!supabase || !isOnline()) return local;
  try {
    const { data, error } = await supabase
      .from('host_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    if (error || !data) return local;
    const row = data as Record<string, unknown>;
    const merged: HostSettings = {
      ...local,
      hostOrganizationJp: String(row.host_organization_jp ?? local.hostOrganizationJp),
      hostOrganizationEn: String(row.host_organization_en ?? local.hostOrganizationEn),
      sealText: String(row.seal_text ?? local.sealText),
      websiteUrl: String(row.website_url ?? local.websiteUrl),
      studyGuideUrl: String(row.study_guide_url ?? local.studyGuideUrl),
      paymentBkashNumber: String(row.payment_bkash_number ?? local.paymentBkashNumber ?? ''),
      paymentNagadNumber: String(row.payment_nagad_number ?? local.paymentNagadNumber ?? ''),
      paymentInstructions: String(row.payment_instructions ?? local.paymentInstructions ?? ''),
      paymentWebhookSecret: String(row.payment_webhook_secret ?? local.paymentWebhookSecret ?? ''),
      hostPin: local.hostPin, // no longer used for auth
      cloudDisabled: false,
    };
    saveHostSettingsLocal(merged);
    return merged;
  } catch {
    return local;
  }
}

export async function saveHostSettingsCloud(settings: HostSettings): Promise<void> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');
  const { error } = await supabase.from('host_settings').upsert({
    id: 1,
    host_organization_jp: settings.hostOrganizationJp,
    host_organization_en: settings.hostOrganizationEn,
    seal_text: settings.sealText,
    website_url: settings.websiteUrl,
    study_guide_url: settings.studyGuideUrl,
    payment_bkash_number: settings.paymentBkashNumber ?? '',
    payment_nagad_number: settings.paymentNagadNumber ?? '',
    payment_instructions: settings.paymentInstructions ?? '',
    payment_webhook_secret: settings.paymentWebhookSecret ?? '',
  });
  if (error) throw new Error(friendlyError(error, 'Could not save settings.'));
  saveHostSettingsLocal({ ...settings, cloudDisabled: false });
}

// ---------------------------------------------------------------------------
// App releases / in-app update
// ---------------------------------------------------------------------------

export interface AppRelease {
  id: string;
  versionCode: number;
  versionName: string;
  apkUrl: string;
  releaseNotes: string;
  forceUpdate: boolean;
  publishedAt: string;
}

function mapRelease(row: Record<string, unknown>): AppRelease {
  return {
    id: String(row.id),
    versionCode: Number(row.version_code ?? 0),
    versionName: String(row.version_name ?? ''),
    apkUrl: String(row.apk_url ?? ''),
    releaseNotes: String(row.release_notes ?? ''),
    forceUpdate: Boolean(row.force_update),
    publishedAt: String(row.published_at ?? new Date().toISOString()),
  };
}

export async function fetchLatestRelease(): Promise<AppRelease | null> {
  const supabase = getSupabaseClient();
  if (!supabase || !isOnline()) return null;
  try {
    const { data, error } = await supabase
      .from('app_releases')
      .select('*')
      .eq('is_active', true)
      .order('version_code', { ascending: false })
      .order('published_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    return mapRelease(data as Record<string, unknown>);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Host Panel releases
//
// The host app is published separately from the student app, so it keeps its
// latest release in a small public JSON document instead of the shared
// `app_releases` table (which would otherwise mix student and host versions).
// ---------------------------------------------------------------------------

const HOST_RELEASE_PATH = 'releases/host-latest.json';

export async function fetchLatestHostRelease(): Promise<AppRelease | null> {
  const supabase = getSupabaseClient();
  if (!supabase || !isOnline()) return null;
  try {
    const { data } = supabase.storage.from('app-apk').getPublicUrl(HOST_RELEASE_PATH);
    if (!data?.publicUrl) return null;
    const response = await fetch(`${data.publicUrl}?v=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) return null;
    const row = (await response.json()) as Record<string, unknown>;
    const release = mapRelease({ ...row, id: String(row.id ?? 'host') });
    return release.versionCode > 0 && release.apkUrl ? release : null;
  } catch {
    return null;
  }
}

export async function publishHostRelease(input: {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  releaseNotes: string;
  forceUpdate: boolean;
}): Promise<void> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');
  const payload = {
    id: `host_${Date.now()}`,
    version_code: input.versionCode,
    version_name: input.versionName.trim(),
    apk_url: input.apkUrl.trim(),
    release_notes: input.releaseNotes.trim(),
    force_update: input.forceUpdate,
    published_at: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/octet-stream' });
  const { error } = await supabase.storage.from('app-apk').upload(HOST_RELEASE_PATH, blob, {
    contentType: 'application/octet-stream',
    cacheControl: '30',
    upsert: true,
  });
  if (error) throw new Error(friendlyError(error, 'Could not publish the Host update.'));
}

/**
 * Uploads an APK to the public "app-apk" storage bucket and returns its public URL.
 * Host/Admin only (enforced by storage policies).
 */
export async function uploadAppApk(file: File): Promise<string> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_') || 'update.apk';
  const path = `${Date.now()}-${safeName}`;
  const { error } = await supabase.storage.from('app-apk').upload(path, file, {
    upsert: true,
    cacheControl: '3600',
    contentType: 'application/vnd.android.package-archive',
  });
  if (error) throw new Error(friendlyError(error, 'APK upload failed.'));
  const { data } = supabase.storage.from('app-apk').getPublicUrl(path);
  if (!data?.publicUrl) throw new Error('Could not create the APK download link.');
  return data.publicUrl;
}

export async function publishAppRelease(input: {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  releaseNotes: string;
  forceUpdate: boolean;
}): Promise<void> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');
  const { error } = await supabase.from('app_releases').insert({
    version_code: input.versionCode,
    version_name: input.versionName.trim(),
    apk_url: input.apkUrl.trim(),
    release_notes: input.releaseNotes.trim(),
    force_update: input.forceUpdate,
    is_active: true,
  });
  if (error) throw new Error(friendlyError(error, 'Could not publish release.'));
}

export async function listAppReleases(): Promise<AppRelease[]> {
  requireOnline();
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud is not configured.');
  const { data, error } = await supabase
    .from('app_releases')
    .select('*')
    .order('version_code', { ascending: false })
    .order('published_at', { ascending: false })
    .limit(10);
  if (error) throw new Error(friendlyError(error, 'Could not load releases.'));
  return (data ?? []).map((r) => mapRelease(r as Record<string, unknown>));
}

// ---------------------------------------------------------------------------
// Realtime content updates
// ---------------------------------------------------------------------------

export function subscribeToContentChanges(onChange: () => void): () => void {
  const supabase = getSupabaseClient();
  if (!supabase) return () => {};
  let timer: number | undefined;
  const debounced = () => {
    if (timer) window.clearTimeout(timer);
    timer = window.setTimeout(onChange, 700);
  };
  const channel = supabase
    .channel(`nmt-content-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'exams' }, debounced)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'questions' }, debounced)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'app_releases' }, debounced)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'exam_access' }, debounced)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, debounced)
    .subscribe();
  return () => {
    if (timer) window.clearTimeout(timer);
    void supabase.removeChannel(channel);
  };
}
