import { LocalNotifications } from '@capacitor/local-notifications';
import {
  fetchAllAttempts,
  fetchAllExams,
  fetchAllStudents,
  getSupabaseClient,
  isCloudModeEnabled,
  isHostDevice,
  listPaymentsAdmin,
} from './dataService';
import { applyWeightedScoring, applyWeightedScoringToAttempts } from '../utils/scoring';
import { isChatGroupKey } from './chatService';
import type { ChatMessage, Exam, ExamAttempt } from '../types/exam';

export type HostEventType = 'signup' | 'attempt' | 'content' | 'payment';

export interface HostEvent {
  id: string;
  type: HostEventType;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
}

const STORAGE_KEY = 'nmt_host_events_v1';
const KNOWN_STUDENTS_KEY = 'nmt_known_students_v1';
const KNOWN_ATTEMPTS_KEY = 'nmt_known_attempts_v1';
const KNOWN_PAYMENTS_KEY = 'nmt_known_payments_v1';
const MAX_EVENTS = 120;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

let events: HostEvent[] = readJson<HostEvent[]>(STORAGE_KEY, []);
const listeners = new Set<() => void>();

function persist(): void {
  writeJson(STORAGE_KEY, events);
}

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeHostEvents(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getHostEvents(): HostEvent[] {
  return events;
}

export function getUnreadCount(): number {
  return events.reduce((count, event) => (event.read ? count : count + 1), 0);
}

export function markAllHostEventsRead(): void {
  if (events.every((event) => event.read)) return;
  events = events.map((event) => ({ ...event, read: true }));
  persist();
  emit();
}

export function clearHostEvents(): void {
  events = [];
  persist();
  emit();
}

function hashId(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 2147483000 || 1;
}

async function ensureNotificationPermission(): Promise<boolean> {
  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display === 'granted') return true;
    const requested = await LocalNotifications.requestPermissions();
    return requested.display === 'granted';
  } catch {
    return false;
  }
}

let permissionChecked = false;
let chatChannelReady = false;

/** Visible heads-up channel; the plugin's fallback channel is silent. */
async function ensureChatChannel(): Promise<void> {
  if (chatChannelReady) return;
  try {
    await LocalNotifications.createChannel({
      id: 'chat',
      name: 'Group Chat',
      description: 'N5 ও N4 গ্রুপ চ্যাটের নতুন মেসেজ',
      importance: 5,
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: '#DC2626',
    });
    chatChannelReady = true;
  } catch {
    // Older Android versions create channels automatically.
  }
}

/** Current OS-level notification permission (no prompt). */
export async function notificationPermissionGranted(): Promise<boolean> {
  try {
    const status = await LocalNotifications.checkPermissions();
    return status.display === 'granted';
  } catch {
    return false;
  }
}

/** Ask the OS for notification permission at a moment the user is expecting it. */
export async function requestNotificationPermission(): Promise<boolean> {
  const granted = await ensureNotificationPermission();
  permissionChecked = true;
  return granted;
}

export async function pushChatNotification(message: ChatMessage): Promise<void> {
  try {
    const granted = await requestNotificationPermission();
    if (!granted) return;
    await ensureChatChannel();
    const body = message.body.trim().replace(/\s+/g, ' ').slice(0, 240);
    const group = isChatGroupKey(message.groupKey) ? message.groupKey : 'n5';
    const name = message.senderName.trim() || 'Member';
    const groupLabel = group === 'n4' ? 'N4 Group' : 'N5 Group';
    await LocalNotifications.schedule({
      notifications: [
        {
          id: hashId(`chat_${message.id}`),
          title:
            message.senderRole === 'host'
              ? `Host • ${groupLabel}`
              : `${name} • ${groupLabel}`,
          body: body || 'New message',
          channelId: 'chat',
          autoCancel: true,
          schedule: { at: new Date(Date.now() + 400) },
        },
      ],
    });
  } catch {
    // Chat itself must never fail because OS notifications are unavailable.
  }
}

async function showDeviceNotification(event: HostEvent): Promise<void> {
  try {
    if (!permissionChecked) {
      permissionChecked = true;
      const granted = await ensureNotificationPermission();
      if (!granted) return;
    }
    await LocalNotifications.schedule({
      notifications: [
        {
          id: hashId(event.id),
          title: event.title,
          body: event.body,
          schedule: { at: new Date(Date.now() + 400) },
        },
      ],
    });
  } catch {
    // Notifications are a bonus; never break the app if the OS refuses them.
  }
}

export function pushHostEvent(
  input: Omit<HostEvent, 'read' | 'createdAt'> & { createdAt?: string }
): void {
  if (events.some((event) => event.id === input.id)) return;

  const event: HostEvent = {
    ...input,
    createdAt: input.createdAt ?? new Date().toISOString(),
    read: false,
  };

  events = [event, ...events].slice(0, MAX_EVENTS);
  persist();
  emit();
  void showDeviceNotification(event);
}

function readKnownIds(key: string): string[] {
  return readJson<string[]>(key, []);
}

function writeKnownIds(key: string, ids: string[]): void {
  writeJson(key, Array.from(new Set(ids)).slice(-500));
}

let monitorCleanup: (() => void) | null = null;

/**
 * Watches for new sign-ups and exam submissions while this phone is the host device.
 * Uses Supabase Realtime when available, with a polling fallback.
 */
export function startHostMonitoring(onNewEvent?: () => void): () => void {
  if (!isHostDevice() || !isCloudModeEnabled()) {
    return () => {};
  }
  if (monitorCleanup) return monitorCleanup;

  const supabase = getSupabaseClient();
  let pollTimer: number | undefined;
  let stopped = false;
  let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;

  const notify = () => {
    if (stopped) return;
    onNewEvent?.();
  };

  const poll = async () => {
    if (stopped) return;
    try {
      const [students, rawAttempts, payments, exams] = await Promise.all([
        fetchAllStudents(),
        fetchAllAttempts(),
        listPaymentsAdmin().catch(() => []),
        fetchAllExams().catch(() => [] as Exam[]),
      ]);
      if (stopped) return;
      const attempts = applyWeightedScoringToAttempts(rawAttempts, exams);

      const hasStudentSeed = localStorage.getItem(KNOWN_STUDENTS_KEY) !== null;
      const knownStudents = new Set(readKnownIds(KNOWN_STUDENTS_KEY));
      const knownAttempts = new Set(readKnownIds(KNOWN_ATTEMPTS_KEY));
      const knownPayments = new Set(readKnownIds(KNOWN_PAYMENTS_KEY));

      if (!hasStudentSeed) {
        // First run on this phone: remember existing sign-ups / attempts so we
        // don't spam old records. BUT pending payments must still alert the
        // host for approval, so only seed non-pending payments.
        for (const student of students) knownStudents.add(student.id);
        for (const attempt of attempts) knownAttempts.add(attempt.id);
        for (const p of payments) {
          if (p.status !== 'pending') knownPayments.add(`${p.id}:${p.status}`);
        }
        writeKnownIds(KNOWN_STUDENTS_KEY, Array.from(knownStudents));
        writeKnownIds(KNOWN_ATTEMPTS_KEY, Array.from(knownAttempts));
        writeKnownIds(KNOWN_PAYMENTS_KEY, Array.from(knownPayments));
        // Do not return: pending payments below still need an approval alert.
      }

      let added = false;
      for (const student of students) {
        if (knownStudents.has(student.id) || student.role === 'host') continue;
        knownStudents.add(student.id);
        pushHostEvent({
          id: `signup_${student.id}`,
          type: 'signup',
          title: 'New student sign-up',
          body: `${student.fullName} • ${student.email} • ${student.targetLevel}`,
          createdAt: student.createdAt,
        });
        added = true;
      }
      for (const attempt of attempts) {
        if (knownAttempts.has(attempt.id)) continue;
        knownAttempts.add(attempt.id);
        pushHostEvent({
          id: `attempt_${attempt.id}`,
          type: 'attempt',
          title: attempt.passed ? 'Exam submitted — PASS' : 'Exam submitted — FAIL',
          body: `${attempt.studentName} — ${attempt.examTitle}: ${attempt.totalScore}/${attempt.totalMax}`,
          createdAt: attempt.submittedAt,
        });
        added = true;
      }

      for (const p of payments) {
        const key = `${p.id}:${p.status}`;
        if (knownPayments.has(key)) continue;
        // If we haven't seen this payment at all, alert for pending; also alert on status change.
        const seenAny = Array.from(knownPayments).some((k) => k.startsWith(`${p.id}:`));
        knownPayments.add(key);
        if (p.status === 'pending' && !seenAny) {
          pushHostEvent({
            id: `payment_${p.id}`,
            type: 'payment',
            title: '💳 নতুন Payment Approve করুন',
            body: `${p.studentName || p.studentEmail || 'Student'} ৳${p.amountTaka} (${p.provider.toUpperCase()}) পাঠিয়েছেন • TrxID: ${p.transactionId} • ${p.examTitle}। Host Panel → Settings-এ গিয়ে Approve করুন।`,
            createdAt: p.createdAt,
          });
          added = true;
        } else if (seenAny && p.status === 'verified') {
          pushHostEvent({
            id: `payment_verified_${p.id}`,
            type: 'payment',
            title: '✅ Payment verified',
            body: `${p.studentName || 'Student'} • ${p.examTitle} • ৳${p.amountTaka} verified.`,
            createdAt: p.verifiedAt || new Date().toISOString(),
          });
          added = true;
        }
      }

      writeKnownIds(KNOWN_STUDENTS_KEY, Array.from(knownStudents));
      writeKnownIds(KNOWN_ATTEMPTS_KEY, Array.from(knownAttempts));
      writeKnownIds(KNOWN_PAYMENTS_KEY, Array.from(knownPayments));
      if (added) notify();
    } catch {
      // Offline or a temporary error; the next poll will try again.
    }
  };

  if (supabase) {
    channel = supabase
      .channel(`nmt-host-monitor-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'profiles' },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          if (row.role === 'host') return;
          pushHostEvent({
            id: `signup_${String(row.id)}`,
            type: 'signup',
            title: 'New student sign-up',
            body: `${String(row.full_name ?? '')} • ${String(row.email ?? '')} • ${String(
              row.target_level ?? ''
            )}`,
            createdAt: String(row.created_at ?? new Date().toISOString()),
          });
          notify();
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'exam_attempts' },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          // Recompute hidden per-question marks from the stored breakdown.
          const attempt = applyWeightedScoring(
            {
              breakdown: (row.breakdown as ExamAttempt['breakdown']) ?? [],
              knowledgeMax: Number(row.knowledge_max ?? 0),
              knowledgeScore: Number(row.knowledge_score ?? 0),
              knowledgePassMark: Number(row.knowledge_pass_mark ?? 0),
              listeningMax: Number(row.listening_max ?? 0),
              listeningScore: Number(row.listening_score ?? 0),
              listeningPassMark: Number(row.listening_pass_mark ?? 0),
              totalScore: Number(row.total_score ?? 0),
              totalMax: Number(row.total_max ?? 0),
              overallPassMark: Number(row.overall_pass_mark ?? 0),
              passed: Boolean(row.passed),
            } as ExamAttempt,
            {} as Exam
          );
          pushHostEvent({
            id: `attempt_${String(row.id)}`,
            type: 'attempt',
            title: attempt.passed ? 'Exam submitted — PASS' : 'Exam submitted — FAIL',
            body: `${String(row.student_name ?? '')} — ${String(row.exam_title ?? '')}: ${String(
              attempt.totalScore
            )}/${String(attempt.totalMax ?? Number(row.total_max ?? 0))}`,
            createdAt: String(row.submitted_at ?? new Date().toISOString()),
          });
          notify();
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'exams' },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          pushHostEvent({
            id: `content_${String(row.id)}_${Date.now()}`,
            type: 'content',
            title: 'New exam published',
            body: `${String(row.title ?? '')} • ${String(row.format ?? '')} ${String(
              row.level ?? ''
            )}`,
            createdAt: String(row.created_at ?? new Date().toISOString()),
          });
          notify();
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'payments' },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          if (row.status !== 'pending') return;
          const txn = String(row.transaction_id ?? '');
          const body = `নতুন payment approval চাচ্ছে • ${String(row.provider ?? '').toUpperCase()} • TrxID: ${txn} • ৳${String(row.amount_taka ?? 20)}। Host Panel → Settings-এ গিয়ে Approve করুন।`;
          pushHostEvent({
            id: `payment_${String(row.id)}`,
            type: 'payment',
            title: '💳 নতুন Payment Approve করুন',
            body,
            createdAt: String(row.created_at ?? new Date().toISOString()),
          });
          // Remember this payment so the polling fallback doesn't double-alert.
          const known = new Set(readKnownIds(KNOWN_PAYMENTS_KEY));
          known.add(`${String(row.id)}:pending`);
          writeKnownIds(KNOWN_PAYMENTS_KEY, Array.from(known));
          notify();
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'payments' },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          const status = String(row.status ?? '');
          if (status !== 'verified') return;
          pushHostEvent({
            id: `payment_verified_${String(row.id)}`,
            type: 'payment',
            title: '✅ Payment Verified',
            body: `${String(row.transaction_id ?? '')} • ৳${String(row.amount_taka ?? 20)} verified — student exam unlock হয়ে গেছে।`,
            createdAt: String(row.verified_at ?? new Date().toISOString()),
          });
          notify();
        }
      )
      .subscribe();
  }

  void poll();
  pollTimer = window.setInterval(() => void poll(), 60_000);

  monitorCleanup = () => {
    stopped = true;
    if (pollTimer) window.clearInterval(pollTimer);
    if (channel && supabase) void supabase.removeChannel(channel);
    monitorCleanup = null;
  };

  return monitorCleanup;
}

export function stopHostMonitoring(): void {
  monitorCleanup?.();
}
