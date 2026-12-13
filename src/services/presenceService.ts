import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabaseClient } from './dataService';

export type PresenceInfo = {
  userId: string;
  role?: string;
  name?: string;
  at: number;
};

type Listener = (onlineIds: Set<string>) => void;
type TimeListener = (userTimes: Map<string, number>) => void;

let channel: RealtimeChannel | null = null;
let trackedUserId: string | null = null;
let onlineIds = new Set<string>();
let onlineUserTimes = new Map<string, number>();
const listeners = new Set<Listener>();
const timeListeners = new Set<TimeListener>();
let heartbeat: number | null = null;

function emit() {
  const snap = new Set(onlineIds);
  for (const fn of listeners) fn(snap);
}

function emitTimes() {
  const snap = new Map(onlineUserTimes);
  for (const fn of timeListeners) fn(snap);
}

function syncFromState() {
  const next = new Set<string>();
  const nextTimes = new Map<string, number>();
  if (!channel) {
    onlineIds = next;
    onlineUserTimes = nextTimes;
    emit();
    emitTimes();
    return;
  }
  const state = channel.presenceState() as Record<string, Array<Record<string, unknown>>>;
  for (const key of Object.keys(state)) {
    const entries = state[key] || [];
    for (const e of entries) {
      const id = typeof e.userId === 'string' ? e.userId : typeof e.user_id === 'string' ? e.user_id : '';
      if (id) {
        next.add(id);
        const at = typeof e.at === 'number' ? e.at : Date.now();
        nextTimes.set(id, at);
      }
    }
    // some setups key by presence key
    if (key) next.add(String(key));
  }
  onlineIds = next;
  onlineUserTimes = nextTimes;
  emit();
  emitTimes();
}

export function getOnlineUserIds(): Set<string> {
  return new Set(onlineIds);
}

export function getOnlineUserTimes(): Map<string, number> {
  return new Map(onlineUserTimes);
}

export function subscribePresence(listener: Listener): () => void {
  listeners.add(listener);
  listener(getOnlineUserIds());
  return () => {
    listeners.delete(listener);
  };
}

export function subscribePresenceTimes(listener: TimeListener): () => void {
  timeListeners.add(listener);
  listener(getOnlineUserTimes());
  return () => {
    timeListeners.delete(listener);
  };
}

async function ensureChannel(): Promise<RealtimeChannel | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  if (channel) return channel;
  channel = client.channel('nmt-online-users', {
    config: { presence: { key: trackedUserId ?? undefined } },
  });
  channel
    .on('presence', { event: 'sync' }, () => syncFromState())
    .on('presence', { event: 'join' }, () => syncFromState())
    .on('presence', { event: 'leave' }, () => syncFromState());
  await new Promise<void>((resolve) => {
    channel!.subscribe((status) => {
      if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        resolve();
      }
    });
    // don't hang forever
    window.setTimeout(resolve, 4000);
  });
  return channel;
}

export async function startPresence(user: { id: string; role?: string; name?: string }): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !user.id) return;

  // If user changed, reset channel.
  if (channel && trackedUserId && trackedUserId !== user.id) {
    await stopPresence();
  }
  trackedUserId = user.id;

  const ch = await ensureChannel();
  if (!ch) return;

  const payload: PresenceInfo = {
    userId: user.id,
    role: user.role,
    name: user.name,
    at: Date.now(),
  };

  try {
    await ch.track(payload);
  } catch {
    // ignore
  }

  if (heartbeat) window.clearInterval(heartbeat);
  heartbeat = window.setInterval(() => {
    if (!channel || !trackedUserId) return;
    void channel.track({ ...payload, at: Date.now() }).catch(() => {});
  }, 30000);

  // Re-sync when tab becomes visible again.
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }
  window.addEventListener('beforeunload', handleUnload);
}

function handleVisibility() {
  if (document.visibilityState === 'visible' && channel && trackedUserId) {
    void channel.track({ userId: trackedUserId, at: Date.now() }).catch(() => {});
  }
}

function handleUnload() {
  // best-effort; supabase will also clean up on disconnect
  if (channel && trackedUserId) {
    void channel.untrack().catch(() => {});
  }
}

export async function stopPresence(): Promise<void> {
  if (heartbeat) {
    window.clearInterval(heartbeat);
    heartbeat = null;
  }
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', handleVisibility);
  }
  window.removeEventListener('beforeunload', handleUnload);
  const client = getSupabaseClient();
  if (channel) {
    try {
      await channel.untrack();
    } catch {
      // ignore
    }
    try {
      await client?.removeChannel(channel);
    } catch {
      // ignore
    }
  }
  channel = null;
  trackedUserId = null;
  onlineIds = new Set();
  emit();
}
