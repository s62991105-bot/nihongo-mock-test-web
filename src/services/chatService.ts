import type { RealtimeChannel } from '@supabase/supabase-js';
import type { ChatMessage, StudentProfile } from '../types/exam';
import { getSupabaseClient } from './dataService';

export type ChatGroupKey = 'n5' | 'n4';

export interface ChatGroupInfo {
  key: ChatGroupKey;
  label: string;
  jpLabel: string;
  subtitle: string;
}

export const CHAT_GROUPS: ChatGroupInfo[] = [
  {
    key: 'n5',
    label: 'N5 Group',
    jpLabel: 'N5 グループチャット',
    subtitle: 'N5 batch • Host + students',
  },
  {
    key: 'n4',
    label: 'N4 Group',
    jpLabel: 'N4 グループチャット',
    subtitle: 'N4 batch • Host + students',
  },
];

const DEFAULT_GROUP: ChatGroupKey = 'n5';
const CACHE_PREFIX = 'nmt_chat_cache_v2_';
const LEGACY_CACHE_KEY = 'nmt_n5_chat_cache_v1';
const MAX_MESSAGES = 120;
const MAX_CACHE = 240;
const MAX_BODY = 2000;

export function isChatGroupKey(value: string | undefined | null): value is ChatGroupKey {
  return value === 'n5' || value === 'n4';
}

export function chatGroupInfo(group: ChatGroupKey): ChatGroupInfo {
  return CHAT_GROUPS.find((item) => item.key === group) ?? CHAT_GROUPS[0];
}

/** Students see their own level's group; hosts can talk in every group. */
export function chatGroupForStudent(profile: Pick<StudentProfile, 'targetLevel'>): ChatGroupKey {
  return /N4|4Q/i.test(profile.targetLevel ?? '') ? 'n4' : 'n5';
}

export function visibleChatGroups(
  profile: Pick<StudentProfile, 'targetLevel' | 'role'>
): ChatGroupInfo[] {
  if (profile.role === 'host') return CHAT_GROUPS;
  const own = chatGroupForStudent(profile);
  return CHAT_GROUPS.filter((group) => group.key === own);
}

function cacheKey(group: ChatGroupKey): string {
  return `${CACHE_PREFIX}${group}`;
}

function readCache(group: ChatGroupKey): ChatMessage[] {
  try {
    const raw = localStorage.getItem(cacheKey(group));
    if (!raw && group === 'n5') {
      const legacy = localStorage.getItem(LEGACY_CACHE_KEY);
      if (legacy) {
        const parsed = JSON.parse(legacy) as ChatMessage[];
        if (Array.isArray(parsed)) {
          const messages = parsed.filter(isMessage).map((m) => ({ ...m, groupKey: 'n5' }));
          writeCache('n5', messages);
          return messages;
        }
      }
    }
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatMessage[];
    return Array.isArray(parsed) ? parsed.filter(isMessage) : [];
  } catch {
    return [];
  }
}

function writeCache(group: ChatGroupKey, messages: ChatMessage[]): void {
  try {
    localStorage.setItem(cacheKey(group), JSON.stringify(messages.slice(-MAX_CACHE)));
  } catch {
    // ignore storage errors
  }
}

function isMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== 'object') return false;
  const m = value as Partial<ChatMessage>;
  return typeof m.id === 'string' && typeof m.body === 'string' && typeof m.senderName === 'string';
}

function rowToMessage(row: Record<string, unknown>): ChatMessage {
  const rawId = String(row.id ?? '');
  const rawGroup = String(row.group_key ?? DEFAULT_GROUP);
  // Until the N4 migration runs, the DB trigger pins group_key to 'n5'.
  // The id prefix keeps the N4 room separate even in that window.
  const group: ChatGroupKey =
    rawId.startsWith('n4_') || rawGroup === 'n4' ? 'n4' : DEFAULT_GROUP;
  return {
    id: rawId,
    groupKey: group,
    senderId: String(row.sender_id ?? ''),
    senderName: String(row.sender_name ?? 'Member'),
    senderRole: row.sender_role === 'host' ? 'host' : 'student',
    body: String(row.body ?? ''),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export function mergeChatMessages(...groups: ChatMessage[][]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const group of groups) {
    for (const message of group) {
      if (isMessage(message)) byId.set(message.id, message);
    }
  }
  return [...byId.values()].sort((a, b) => {
    const ta = Date.parse(a.createdAt);
    const tb = Date.parse(b.createdAt);
    if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return ta - tb;
    return a.id.localeCompare(b.id);
  });
}

function missingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /relation .* does not exist|could not find the table|schema cache/i.test(error.message ?? '')
  );
}

export interface ChatLoadResult {
  messages: ChatMessage[];
  persistent: boolean;
  error?: string;
}

/** Loads persisted history when the chat table exists, otherwise local cache. */
export async function loadChatMessages(
  group: ChatGroupKey = DEFAULT_GROUP
): Promise<ChatLoadResult> {
  const cached = readCache(group);
  const supabase = getSupabaseClient();
  if (!supabase) return { messages: cached, persistent: false };

  const { data, error } = await supabase
    .from('chat_messages')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(MAX_MESSAGES * 2);

  if (error) {
    const merged = mergeChatMessages(cached);
    return {
      messages: merged,
      persistent: false,
      error: missingTable(error) ? undefined : error.message,
    };
  }

  const persisted = (data ?? [])
    .map((row) => rowToMessage(row as Record<string, unknown>))
    .filter((message) => !message.id.startsWith('daily_') && message.groupKey === group)
    .reverse();
  const merged = mergeChatMessages(cached, persisted).slice(-MAX_CACHE);
  writeCache(group, merged);
  return { messages: merged, persistent: true };
}

export interface ChatSendResult {
  message: ChatMessage;
  persistent: boolean;
  error?: string;
}

/** Sends a message live and, when available, stores it for later readers. */
export async function sendChatMessage(
  me: Pick<StudentProfile, 'id' | 'fullName' | 'role' | 'targetLevel'>,
  rawBody: string,
  group: ChatGroupKey = DEFAULT_GROUP
): Promise<ChatSendResult> {
  const body = rawBody.trim().slice(0, MAX_BODY);
  if (!body) throw new Error('Message is empty.');

  const message: ChatMessage = {
    id:
      group === 'n4'
        ? `n4_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
        : `msg_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    groupKey: group,
    senderId: me.id,
    senderName: me.fullName,
    senderRole: me.role === 'student' ? 'student' : 'host',
    body,
    createdAt: new Date().toISOString(),
  };

  writeCache(group, mergeChatMessages(readCache(group), [message]).slice(-MAX_CACHE));
  void broadcastChatMessage(message);

  const supabase = getSupabaseClient();
  if (!supabase) return { message, persistent: false };

  const { error } = await supabase.from('chat_messages').insert({
    id: message.id,
    group_key: group,
    sender_id: message.senderId,
    sender_name: message.senderName,
    sender_role: message.senderRole,
    body: message.body,
    created_at: message.createdAt,
  });

  if (error) {
    return {
      message,
      persistent: false,
      error: missingTable(error) ? undefined : error.message,
    };
  }
  return { message, persistent: true };
}

// ---------------------------------------------------------------------------
// Realtime transport (one shared channel, routed per group)
// ---------------------------------------------------------------------------

const groupListeners: Record<ChatGroupKey, Set<(message: ChatMessage) => void>> = {
  n5: new Set(),
  n4: new Set(),
};
const seen = new Set<string>();

function emit(message: ChatMessage): void {
  if (!isMessage(message) || !isChatGroupKey(message.groupKey)) return;
  if (seen.has(message.id)) return;
  seen.add(message.id);
  if (seen.size > 500) {
    const keep = [...seen].slice(-250);
    seen.clear();
    keep.forEach((id) => seen.add(id));
  }
  writeCache(message.groupKey, mergeChatMessages(readCache(message.groupKey), [message]).slice(-MAX_CACHE));
  groupListeners[message.groupKey].forEach((listener) => listener(message));
}

let sharedChannel: RealtimeChannel | null = null;
let channelPersistent = false;

function ensureChannel(persistent: boolean): RealtimeChannel | null {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  if (sharedChannel && (!persistent || channelPersistent)) return sharedChannel;

  if (sharedChannel) {
    void supabase.removeChannel(sharedChannel);
    sharedChannel = null;
  }

  let channel = supabase
    .channel('nmt-chat-global', { config: { broadcast: { self: true } } })
    .on('broadcast', { event: 'chat' }, (payload) => {
      const message = payload.payload as ChatMessage;
      if (message?.id) emit(message);
    });

  if (persistent) {
    channel = channel.on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'chat_messages' },
      (payload) => {
        const message = rowToMessage(payload.new as Record<string, unknown>);
        if (!message.id.startsWith('daily_')) emit(message);
      }
    );
  }

  channel.subscribe();
  sharedChannel = channel;
  channelPersistent = persistent;
  return channel;
}

async function broadcastChatMessage(message: ChatMessage): Promise<void> {
  const channel = ensureChannel(true);
  if (!channel) return;
  try {
    await channel.send({ type: 'broadcast', event: 'chat', payload: message });
  } catch {
    // The persisted copy still reaches other clients on their next poll.
  }
}

/** Subscribes to live chat messages in one group. Returns an unsubscribe function. */
export function subscribeChatMessages(
  group: ChatGroupKey,
  listener: (message: ChatMessage) => void,
  options?: { persistent?: boolean }
): () => void {
  groupListeners[group].add(listener);
  ensureChannel(Boolean(options?.persistent));
  return () => {
    groupListeners[group].delete(listener);
  };
}
