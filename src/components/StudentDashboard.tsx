import {
  Award,
  BookOpen,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  FileCheck2,
  KeyRound,
  LogOut,
  Mail,
  MessageCircle,
  MoreVertical,
  Play,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import {
  changePasswordWithVerificationCode,
  sendPasswordChangeVerificationCode,
  updateStudentProfile,
} from '../services/dataService';
import { PREMIUM_PRICE_TAKA, type Exam, type ExamAttempt, type StudentProfile } from '../types/exam';
import { compressImageFile } from '../utils/scoring';
import { ChatModal } from './ChatView';
import { PictureTherapyCard } from './PictureTherapy';
import {
  getChatUnreadTotal,
  subscribeChatUnread,
} from '../services/chatUnread';
import { visibleChatGroups } from '../services/chatService';
import {
  loadDailyExam,
  loadDailyStudy,
  todayKey,
  type DailyExam,
  type DailyLevel,
  type DailyStudy,
} from '../services/dailyService';

function LiveDateTime() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const time = now.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
  const date = now.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="relative w-full shrink-0 overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-950 via-slate-900 to-red-950 px-4 py-4 text-white shadow-lg sm:w-auto sm:min-w-[19rem]">
      <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-red-500/30 blur-2xl" />
      <div className="relative flex items-center gap-3">
        <div className="shrink-0 rounded-2xl bg-white/10 p-2.5 shadow-inner">
          <Clock className="h-5 w-5 text-red-200" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-300">
            <CalendarDays className="h-3 w-3 shrink-0" />
            <span className="truncate">{date}</span>
          </div>
          <div className="mt-0.5 whitespace-nowrap font-mono text-2xl font-extrabold leading-tight tracking-wider sm:text-[1.6rem]">
            {time}
          </div>
          <div className="mt-1 whitespace-nowrap font-jp text-[10px] font-semibold text-slate-300">
            がんばってください
          </div>
        </div>
      </div>
    </div>
  );
}

function AccountModal({
  title,
  icon,
  onClose,
  children,
}: {
  title: string;
  icon: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[8000] flex items-center justify-center bg-black/55 p-4">
      <div
        className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="rounded-xl bg-red-50 p-2 text-red-600">{icon}</span>
            <h3 className="text-base font-extrabold text-slate-900">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</div>
      <div className="mt-1 break-words text-sm font-semibold text-slate-900">{value || '—'}</div>
    </div>
  );
}

function PasswordChangeSettings({ gmail }: { gmail: string }) {
  const [sending, setSending] = useState(false);
  const [changing, setChanging] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const sendCode = async () => {
    setSending(true);
    setError('');
    setSuccess('');
    try {
      await sendPasswordChangeVerificationCode();
      setCodeSent(true);
      setSuccess(`Verification code sent to ${gmail || 'your Gmail'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send verification code.');
    } finally {
      setSending(false);
    }
  };

  const changePassword = async () => {
    setError('');
    setSuccess('');
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirm password do not match.');
      return;
    }
    if (!verificationCode.trim()) {
      setError('Enter the verification code sent to your Gmail.');
      return;
    }
    setChanging(true);
    try {
      await changePasswordWithVerificationCode(newPassword, verificationCode.trim());
      setSuccess('Password changed successfully.');
      setVerificationCode('');
      setNewPassword('');
      setConfirmPassword('');
      setCodeSent(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change password.');
    } finally {
      setChanging(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
          <Mail className="h-4 w-4 text-red-600" />
          Gmail
        </div>
        <div className="mt-1 break-words text-xs text-slate-600">{gmail || '—'}</div>
      </div>

      <button
        type="button"
        onClick={() => void sendCode()}
        disabled={sending || changing}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
      >
        <Send className="h-4 w-4" />
        {sending ? 'Sending code...' : codeSent ? 'Send code again' : 'Send verification code to Gmail'}
      </button>

      <div className="space-y-3 border-t border-slate-100 pt-4">
        <label className="block">
          <span className="mb-1 block text-[11px] font-semibold text-slate-600">Verification code</span>
          <input
            value={verificationCode}
            onChange={(e) => setVerificationCode(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="Enter code from Gmail"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-red-500"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-semibold text-slate-600">New password</span>
          <input
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            type="password"
            minLength={6}
            autoComplete="new-password"
            placeholder="Minimum 6 characters"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-red-500"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-semibold text-slate-600">Confirm password</span>
          <input
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            type="password"
            minLength={6}
            autoComplete="new-password"
            placeholder="Repeat new password"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-red-500"
          />
        </label>
        <button
          type="button"
          onClick={() => void changePassword()}
          disabled={changing || sending}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
        >
          <KeyRound className="h-4 w-4" />
          {changing ? 'Changing password...' : 'Change password'}
        </button>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
      {success && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{success}</div>}
    </div>
  );
}

interface StudentDashboardProps {
  student: StudentProfile;
  exams: Exam[];
  accessibleExamIds?: string[];
  attempts: ExamAttempt[];
  online: boolean;
  pendingCount: number;
  onSyncNow: () => Promise<void>;
  onStartExam: (exam: Exam) => void;
  onViewMarksheet: (attempt: ExamAttempt) => void;
  onStudentUpdate: (student: StudentProfile) => void;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
  onOpenHostPrompt: () => void;
}

export function StudentDashboard({
  student,
  exams,
  accessibleExamIds = [],
  attempts,
  online: _online,
  pendingCount: _pendingCount,
  onSyncNow: _onSyncNow,
  onStartExam,
  onViewMarksheet,
  onStudentUpdate,
  onRefresh,
  onLogout,
  onOpenHostPrompt,
}: StudentDashboardProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [panel, setPanel] = useState<'profile' | 'settings' | null>(null);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [dailyStudy, setDailyStudy] = useState<DailyStudy | null>(null);
  const [dailyExam, setDailyExam] = useState<DailyExam | null>(null);

  const dailyLevel: DailyLevel = /N4|4Q/i.test(student.targetLevel ?? '') ? 'n4' : 'n5';
  const chatGroups = visibleChatGroups(student).map((group) => group.key);

  useEffect(() => {
    const sync = () => setUnreadTotal(getChatUnreadTotal(student.id, chatGroups));
    sync();
    return subscribeChatUnread(sync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student.id, student.targetLevel]);

  useEffect(() => {
    let active = true;
    const loadDaily = async () => {
      const [study, exam] = await Promise.all([
        loadDailyStudy(dailyLevel, todayKey()).catch(() => null),
        loadDailyExam(dailyLevel, todayKey()).catch(() => null),
      ]);
      if (!active) return;
      setDailyStudy(study);
      setDailyExam(exam);
    };
    void loadDaily();
    const timer = window.setInterval(() => void loadDaily(), 60000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [dailyLevel]);

  const publishedExams = exams.filter((e) => e.published);
  const dailyExamData = dailyExam
    ? publishedExams.find((exam) => exam.id === dailyExam.examId)
    : undefined;
  const myAttempts = attempts.filter((a) => a.studentId === student.id);

  const handlePhotoUpload = async (file: File) => {
    const compressed = await compressImageFile(file, 360, 0.8);
    const updated = await updateStudentProfile({ ...student, photoUrl: compressed });
    onStudentUpdate(updated);
  };

  return (
    <div className="space-y-6 pb-10">

      {/* Home header: live date/time + account menu */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <LiveDateTime />

          <div className="relative flex flex-wrap items-center gap-2 sm:ml-auto">
            <button
              type="button"
              disabled={refreshing}
              onClick={async () => {
                setRefreshing(true);
                try {
                  await onRefresh();
                } finally {
                  setRefreshing(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <button
              type="button"
              onClick={() => setChatOpen(true)}
              className="relative inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-700"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Group Chat
              {unreadTotal > 0 && (
                <span className="absolute -right-1.5 -top-1.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-white bg-white px-1 text-[10px] font-extrabold leading-none text-red-600 shadow">
                  {unreadTotal > 99 ? '99+' : unreadTotal}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenHostPrompt}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-red-600" />
              Host Panel
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((value) => !value)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              aria-label="Open menu"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              title="Menu"
            >
              <MoreVertical className="h-4 w-4" />
            </button>

            {menuOpen && (
              <div
                className="absolute right-0 top-12 z-30 w-48 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl"
                role="menu"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setPanel('profile');
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <User className="h-4 w-4 text-red-600" />
                  Profile
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setPanel('settings');
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Settings className="h-4 w-4 text-red-600" />
                  Settings
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4" />
                  Log out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {panel === 'profile' && (
        <AccountModal
          title="Profile"
          icon={<User className="h-4 w-4" />}
          onClose={() => setPanel(null)}
        >
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <label className="group relative h-24 w-24 shrink-0 cursor-pointer overflow-hidden rounded-3xl border border-slate-300 bg-slate-100">
                {student.photoUrl ? (
                  <img
                    src={student.photoUrl}
                    alt={student.fullName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-400">
                    <Camera className="h-7 w-7" />
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 bg-black/55 py-1 text-center text-[9px] font-semibold text-white">
                  Edit Photo
                </div>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handlePhotoUpload(file);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
              <div className="min-w-0">
                <div className="break-words text-lg font-extrabold text-slate-900">{student.fullName}</div>
                <div className="mt-1 text-xs text-slate-500">{student.targetLevel}</div>
                {student.batchName && <div className="mt-1 text-xs text-slate-500">{student.batchName}</div>}
              </div>
            </div>

            <InfoRow label="Name" value={student.fullName} />
            <InfoRow label="Examinee number" value={student.examineeNumber} />
            <InfoRow label="Phone number" value={student.phone} />
            <InfoRow label="Gmail" value={student.email} />
          </div>
        </AccountModal>
      )}

      {panel === 'settings' && (
        <AccountModal
          title="Settings"
          icon={<Settings className="h-4 w-4" />}
          onClose={() => setPanel(null)}
        >
          <PasswordChangeSettings gmail={student.email} />
        </AccountModal>
      )}

      {chatOpen && <ChatModal me={student} onClose={() => setChatOpen(false)} />}

      {/* JFT A2 Basic — Picture Therapy */}
      <PictureTherapyCard />

      {/* Daily Study & Daily Exam */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-red-600" />
          <h3 className="text-base font-extrabold text-slate-900">Daily Study &amp; Daily Exam</h3>
          <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
            {dailyLevel === 'n4' ? 'N4' : 'N5'} • {todayKey()}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2">
              <span className="rounded-xl bg-sky-50 p-2 text-sky-600">
                <BookOpen className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-extrabold text-slate-900">Daily Study</div>
                <div className="text-[11px] text-slate-500">আজকের পড়া</div>
              </div>
            </div>
            {dailyStudy ? (
              <div className="mt-3 min-h-0">
                <div className="text-sm font-bold text-slate-900">{dailyStudy.title}</div>
                <div className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-700">
                  {dailyStudy.content}
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-5 text-center text-xs text-slate-500">
                আজকের পড়া এখনো দেওয়া হয়নি।
              </div>
            )}
          </div>

          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2">
              <span className="rounded-xl bg-amber-50 p-2 text-amber-600">
                <FileCheck2 className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-extrabold text-slate-900">Daily Exam</div>
                <div className="text-[11px] text-slate-500">আজকের পরীক্ষা</div>
              </div>
            </div>
            {dailyExamData ? (
              <div className="mt-3 flex min-h-0 flex-1 flex-col">
                <div className="text-sm font-bold text-slate-900">{dailyExamData.title}</div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {dailyExamData.format} • {dailyExamData.questions.length} প্রশ্ন
                </div>
                {dailyExam?.note && (
                  <div className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900">
                    {dailyExam.note}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onStartExam(dailyExamData)}
                  className="mt-auto inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-red-700"
                >
                  <Play className="h-4 w-4" />
                  Start Today&apos;s Exam
                </button>
              </div>
            ) : dailyExam ? (
              <div className="mt-4 rounded-xl border border-dashed border-amber-300 bg-amber-50 px-3 py-5 text-center text-xs text-amber-800">
                আজকের জন্য নির্ধারিত পরীক্ষাটি এখন পাওয়া যাচ্ছে না।
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-5 text-center text-xs text-slate-500">
                আজকের পরীক্ষা এখনো দেওয়া হয়নি।
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Available Mock Exams */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-red-600" />
          <h3 className="text-base font-extrabold text-slate-900">Available NAT &amp; JLPT Mock Exams</h3>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {publishedExams.map((exam) => (
            <div
              key={exam.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-red-300"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-lg bg-red-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    {exam.format}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {exam.accessType === 'premium' ? (
                      <span className="rounded-lg bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        Premium ৳{exam.priceTaka && exam.priceTaka > 0 ? exam.priceTaka : PREMIUM_PRICE_TAKA}
                      </span>
                    ) : (
                      <span className="rounded-lg bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        Free
                      </span>
                    )}
                    <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 font-jp text-[11px] font-semibold text-slate-700">
                      {exam.level}
                    </span>
                  </div>
                </div>

                <h4 className="mt-3 text-base font-bold text-slate-900">{exam.title}</h4>
                <p className="mt-1 font-jp text-xs text-slate-500">{exam.testMonthYearLabel}</p>

                <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    {exam.durationMinutesKnowledge + exam.durationMinutesListening} min
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <FileCheck2 className="h-3.5 w-3.5 text-slate-400" />
                    {exam.questions.length} Questions
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Award className="h-3.5 w-3.5 text-slate-400" />
                    Pass: {exam.overallPassMark}/{exam.maxScoreKnowledge + exam.maxScoreListening}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onStartExam(exam)}
                className={`mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold text-white shadow-sm ${
                  exam.accessType === 'premium' && !accessibleExamIds.includes(exam.id)
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                <Play className="h-4 w-4" />
                {exam.accessType === 'premium'
                  ? accessibleExamIds.includes(exam.id)
                    ? 'Start Premium Test'
                    : `Unlock ৳${exam.priceTaka && exam.priceTaka > 0 ? exam.priceTaka : PREMIUM_PRICE_TAKA} →`
                  : 'Start Mock Test'}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* My Score Reports / Marksheets */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-red-600" />
          <h3 className="text-base font-extrabold text-slate-900">
            My Completed Exams &amp; Score Reports ({myAttempts.length})
          </h3>
        </div>

        {myAttempts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
            You haven&apos;t completed a mock test yet. Start an exam above to receive your official-style NAT/JLPT Marksheet!
          </div>
        ) : (
          <div className="space-y-3">
            {myAttempts.map((attempt) => (
              <div
                key={attempt.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {attempt.examFormat}
                    </span>
                    <span className="text-sm font-bold text-slate-900">{attempt.examTitle}</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Submitted: {new Date(attempt.submittedAt).toLocaleString()} • Knowledge{' '}
                    <strong className="text-slate-800">
                      {attempt.knowledgeScore}/{attempt.knowledgeMax}
                    </strong>{' '}
                    • Listening{' '}
                    <strong className="text-slate-800">
                      {attempt.listeningScore}/{attempt.listeningMax}
                    </strong>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="font-mono text-base font-extrabold text-slate-900">
                      {attempt.totalScore} / {attempt.totalMax}
                    </div>
                    {attempt.passed ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        PASS (合格)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600">
                        <XCircle className="h-3.5 w-3.5" />
                        FAIL (不合格)
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onViewMarksheet(attempt)}
                    className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700"
                  >
                    Open Marksheet
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
