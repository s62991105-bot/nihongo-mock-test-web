import { Bell, Loader2, MessageCircle, Send, Users, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  chatGroupForStudent,
  chatGroupInfo,
  loadChatMessages,
  mergeChatMessages,
  sendChatMessage,
  subscribeChatMessages,
  visibleChatGroups,
  type ChatGroupKey,
} from '../services/chatService';
import {
  getChatUnreadCounts,
  markChatGroupRead,
  subscribeChatUnread,
} from '../services/chatUnread';
import {
  notificationPermissionGranted,
  requestNotificationPermission,
} from '../services/notifications';
import type { ChatMessage, StudentProfile } from '../types/exam';

interface ChatViewProps {
  me: StudentProfile;
  className?: string;
}

function timeLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function initials(name: string): string {
  return name.trim().slice(0, 2).toUpperCase() || 'CH';
}

function UnreadPill({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="ml-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-extrabold leading-none text-white">
      {count > 99 ? '99+' : count}
    </span>
  );
}

export function ChatView({ me, className = '' }: ChatViewProps) {
  const groups = useMemo(() => visibleChatGroups(me), [me]);
  const [activeGroup, setActiveGroup] = useState<ChatGroupKey>(() => {
    const own = chatGroupForStudent(me);
    return groups.some((group) => group.key === own) ? own : groups[0].key;
  });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [persistent, setPersistent] = useState(false);
  const [error, setError] = useState('');
  const [unread, setUnread] = useState(() => getChatUnreadCounts(me.id));
  const [notifAllowed, setNotifAllowed] = useState(true);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const info = chatGroupInfo(activeGroup);

  useEffect(() => {
    const sync = () => setUnread(getChatUnreadCounts(me.id));
    sync();
    return subscribeChatUnread(sync);
  }, [me.id]);

  useEffect(() => {
    let active = true;
    void notificationPermissionGranted().then((granted) => {
      if (active) setNotifAllowed(granted);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    let timer: number | undefined;

    setLoading(true);
    setMessages([]);
    setError('');

    (async () => {
      const result = await loadChatMessages(activeGroup);
      if (!active) return;
      setMessages(result.messages);
      setPersistent(result.persistent);
      if (result.error) setError(result.error);
      setLoading(false);
      markChatGroupRead(me.id, activeGroup, result.messages.at(-1)?.createdAt);

      unsubscribe = subscribeChatMessages(
        activeGroup,
        (message) => {
          setMessages((previous) => mergeChatMessages(previous, [message]));
          markChatGroupRead(me.id, activeGroup, message.createdAt);
        },
        { persistent: result.persistent }
      );

      if (result.persistent) {
        timer = window.setInterval(async () => {
          const latest = await loadChatMessages(activeGroup);
          if (!active) return;
          setMessages((previous) => mergeChatMessages(previous, latest.messages));
          markChatGroupRead(me.id, activeGroup, latest.messages.at(-1)?.createdAt);
        }, 8000);
      }
    })();

    return () => {
      active = false;
      unsubscribe?.();
      if (timer) window.clearInterval(timer);
    };
  }, [activeGroup, me.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, activeGroup]);

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setError('');
    setDraft('');
    try {
      const result = await sendChatMessage(me, text, activeGroup);
      setMessages((previous) => mergeChatMessages(previous, [result.message]));
      if (result.persistent) setPersistent(true);
      if (result.error) setError(result.error);
    } catch (err) {
      setDraft(text);
      setError(err instanceof Error ? err.message : 'Could not send the message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={`flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 ${className}`}>
      <div className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-red-600 text-white">
          <Users className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <div className="truncate text-sm font-extrabold text-slate-900">{info.jpLabel}</div>
          <div className="text-[11px] text-slate-500">{info.subtitle}</div>
        </div>
        <span
          className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
            persistent ? 'bg-emerald-100 text-emerald-700' : 'bg-sky-100 text-sky-700'
          }`}
        >
          {persistent ? 'Group' : 'Live'}
        </span>
      </div>

      {groups.length > 1 && (
        <div className="flex gap-1.5 border-b border-slate-200 bg-white px-3 py-2">
          {groups.map((group) => {
            const selected = group.key === activeGroup;
            return (
              <button
                key={group.key}
                type="button"
                onClick={() => setActiveGroup(group.key)}
                className={`inline-flex items-center rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                  selected
                    ? 'bg-red-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {group.label}
                <UnreadPill count={unread[group.key] ?? 0} />
              </button>
            );
          })}
        </div>
      )}

      {!notifAllowed && (
        <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
          <Bell className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 flex-1">ফোনে নোটিফিকেশন বন্ধ আছে — নতুন মেসেজের নোটিফিকেশন পেতে চালু করুন।</span>
          <button
            type="button"
            onClick={async () => {
              const granted = await requestNotificationPermission();
              setNotifAllowed(granted);
            }}
            className="shrink-0 rounded-lg bg-amber-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-amber-700"
          >
            চালু করুন
          </button>
        </div>
      )}

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4 sm:px-4">
        {loading ? (
          <div className="flex h-full min-h-[180px] items-center justify-center text-xs font-semibold text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading chat…
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full min-h-[180px] flex-col items-center justify-center gap-2 text-center text-xs text-slate-500">
            <MessageCircle className="h-8 w-8 text-slate-300" />
            <div className="font-semibold text-slate-600">এখনো কোনো মেসেজ নেই</div>
            <div>প্রথম মেসেজ দিয়ে {info.label} চ্যাট শুরু করুন।</div>
          </div>
        ) : (
          messages.map((message) => {
            const mine = message.senderId === me.id;
            const host = message.senderRole === 'host';
            return (
              <div key={message.id} className={`flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'}`}>
                {!mine && (
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-extrabold text-slate-700">
                    {initials(message.senderName)}
                  </div>
                )}
                <div className={`max-w-[82%] ${mine ? 'items-end text-right' : 'items-start text-left'}`}>
                  <div className={`mb-0.5 flex items-center gap-1.5 text-[10px] ${mine ? 'justify-end' : ''}`}>
                    <span className="font-bold text-slate-600">{mine ? 'You' : message.senderName}</span>
                    {host && !mine && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                        HOST
                      </span>
                    )}
                    <span className="text-slate-400">{timeLabel(message.createdAt)}</span>
                  </div>
                  <div
                    className={`whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-xs leading-relaxed shadow-sm ${
                      mine
                        ? 'rounded-br-md bg-red-600 text-white'
                        : host
                          ? 'rounded-bl-md border border-amber-200 bg-amber-50 text-slate-800'
                          : 'rounded-bl-md border border-slate-200 bg-white text-slate-800'
                    }`}
                  >
                    {message.body}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div className="mx-3 mb-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-800">
          {error}
        </div>
      )}

      <form
        className="flex items-center gap-2 border-t border-slate-200 bg-white p-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSend();
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={2000}
          placeholder={`${info.label}-এ মেসেজ লিখুন…`}
          className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-900 outline-none focus:border-red-400 focus:bg-white"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-red-600 px-3 text-xs font-bold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          Send
        </button>
      </form>
    </div>
  );
}

export function ChatModal({ me, onClose }: { me: StudentProfile; onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[8000] flex items-center justify-center bg-black/55 p-3">
      <div
        className="flex h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Group Chat"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="rounded-xl bg-red-50 p-2 text-red-600">
              <MessageCircle className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Group Chat</h3>
              <p className="text-[11px] text-slate-500">N5 ও N4 batch • Host + students</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Close chat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <ChatView me={me} className="min-h-0 flex-1 rounded-none border-0" />
      </div>
    </div>
  );
}
