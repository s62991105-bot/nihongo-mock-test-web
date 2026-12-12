import type { ChatMessage } from '../types/exam';
import type { ChatGroupKey } from './chatService';

/**
 * Per-device unread/seen bookkeeping for the level group chats.
 *
 * - `lastReadAt` is the point up to which the member has seen a group.
 * - `seenIds` prevents duplicate notifications when realtime and the polling
 *   fallback deliver the same message twice.
 */
interface ChatUnreadState {
  counts: Partial<Record<ChatGroupKey, number>>;
  lastReadAt: Partial<Record<ChatGroupKey, string>>;
  initialized: Partial<Record<ChatGroupKey, boolean>>;
  seenIds: string[];
}

const STORAGE_PREFIX = 'nmt_chat_unread_v1_';
const MAX_SEEN = 400;

const listeners = new Set<() => void>();

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

function emptyState(): ChatUnreadState {
  return { counts: {}, lastReadAt: {}, initialized: {}, seenIds: [] };
}

function readState(userId: string): ChatUnreadState {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<ChatUnreadState>;
    return {
      counts: parsed.counts && typeof parsed.counts === 'object' ? parsed.counts : {},
      lastReadAt: parsed.lastReadAt && typeof parsed.lastReadAt === 'object' ? parsed.lastReadAt : {},
      initialized:
        parsed.initialized && typeof parsed.initialized === 'object' ? parsed.initialized : {},
      seenIds: Array.isArray(parsed.seenIds) ? parsed.seenIds.filter((id) => typeof id === 'string') : [],
    };
  } catch {
    return emptyState();
  }
}

function writeState(userId: string, state: ChatUnreadState): void {
  try {
    state.seenIds = state.seenIds.slice(-MAX_SEEN);
    localStorage.setItem(storageKey(userId), JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeChatUnread(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getChatUnreadCounts(userId: string | undefined): Partial<Record<ChatGroupKey, number>> {
  if (!userId) return {};
  return readState(userId).counts;
}

export function getChatUnreadTotal(
  userId: string | undefined,
  groups?: ChatGroupKey[]
): number {
  if (!userId) return 0;
  const counts = readState(userId).counts;
  const keys = groups ?? (Object.keys(counts) as ChatGroupKey[]);
  return keys.reduce((total, key) => total + (counts[key] ?? 0), 0);
}

/**
 * Feeds a bundle of messages into the unread tracker.
 *
 * The first call for a group only establishes a baseline (so old history does
 * not fire a burst of notifications). Every later call returns the messages
 * that are new for this member and should raise a toast/notification.
 */
export function recordChatMessages(
  userId: string,
  group: ChatGroupKey,
  messages: ChatMessage[]
): ChatMessage[] {
  const state = readState(userId);
  const sorted = [...messages].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const latestIso = sorted.length ? sorted[sorted.length - 1].createdAt : new Date().toISOString();

  if (!state.initialized[group]) {
    state.initialized[group] = true;
    state.lastReadAt[group] = latestIso;
    for (const message of sorted) {
      if (!state.seenIds.includes(message.id)) state.seenIds.push(message.id);
    }
    writeState(userId, state);
    emit();
    return [];
  }

  const lastRead = Date.parse(state.lastReadAt[group] ?? '') || 0;
  const fresh: ChatMessage[] = [];

  for (const message of sorted) {
    if (message.senderId === userId) continue;
    if (state.seenIds.includes(message.id)) continue;
    const created = Date.parse(message.createdAt) || 0;
    if (created <= lastRead) continue;
    state.seenIds.push(message.id);
    fresh.push(message);
  }

  if (fresh.length) {
    state.counts[group] = (state.counts[group] ?? 0) + fresh.length;
    writeState(userId, state);
    emit();
  }

  return fresh;
}

/** Clears the red badge for a group and moves its read cursor forward. */
export function markChatGroupRead(
  userId: string,
  group: ChatGroupKey,
  atIso?: string
): void {
  const state = readState(userId);
  const current = Date.parse(state.lastReadAt[group] ?? '') || 0;
  const next = Math.max(current, Date.parse(atIso ?? '') || Date.now());
  state.lastReadAt[group] = new Date(next).toISOString();
  state.initialized[group] = true;
  if (state.counts[group]) state.counts[group] = 0;
  writeState(userId, state);
  emit();
}
