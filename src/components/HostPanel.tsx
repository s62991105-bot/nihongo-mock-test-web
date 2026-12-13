import {
  ArrowDown,
  ArrowUp,
  Award,
  Bell,
  BookOpen,
  CheckCheck,
  CheckCircle2,
  Copy,
  CreditCard,
  CalendarDays,
  Database,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Lock,
  MessageCircle,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  Smartphone,
  Trash2,
  Upload,
  Users,
  Volume2,
  Wifi,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  deleteExam,
  deleteQuestion,
  encodeCloudCode,
  fetchLatestRelease,
  getLastSyncAt,
  isCloudModeEnabled,
  saveExam,
  saveHostSettingsLocal,
  saveQuestion,
  seedSampleExamsToSupabase,
  testCloudConnection,
  getAppVersion,
  listAppReleases,
  listPaymentsAdmin,
  publishAppRelease,
  publishHostRelease,
  setPaymentStatus,
  uploadAppApk,
  saveHostSettingsCloud,
  type AppRelease,
} from '../services/dataService';
import {
  ensureSmsPermission,
  hasSmsPermission,
  isSmsScanSupported,
  scanRecentSms,
  type SmsMessage,
} from '../services/smsReader';
import { type PaymentRecord, type PaymentStatus } from '../types/exam';
import { FuriganaText } from './FuriganaText';
import { ChatView } from './ChatView';
import {
  clearDailyExam,
  clearDailyStudy,
  loadDailyExam,
  loadDailyStudy,
  saveDailyExam,
  saveDailyStudy,
  todayKey,
  type DailyLevel,
} from '../services/dailyService';
import {
  emptyTherapyData,
  loadPictureTherapy,
  newTherapyQuestion,
  savePictureTherapy,
  uploadTherapyImage,
  countAnswersPerQuestion,
  loadAllTherapyAnswers,
  type PictureTherapyData,
  type TherapyQuestion,
} from '../services/pictureTherapyService';
import {
  clearHostEvents,
  getHostEvents,
  getUnreadCount,
  markAllHostEventsRead,
  pushHostEvent,
  subscribeHostEvents,
} from '../services/notifications';
import { subscribePresence, subscribePresenceTimes } from '../services/presenceService';
import { N5_CATEGORIES } from '../types/exam';
import type {
  Exam,
  ExamAttempt,
  ExamFormat,
  HostSettings,
  Question,
  StudentProfile,
} from '../types/exam';
import { compressImageFile, fileToDataUrl } from '../utils/scoring';
import { saveOrShareCsv } from '../utils/saveCsv';

function formatLastSeen(ts: number): string {
  const sec = Math.floor((Date.now() - ts) / 1000);
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.floor(h / 24);
  return `${d} day ago`;
}

interface HostPanelProps {
  me: StudentProfile;
  students: StudentProfile[];
  exams: Exam[];
  attempts: ExamAttempt[];
  hostSettings: HostSettings;
  online: boolean;
  pendingCount: number;
  hostDevice: boolean;
  onHostDeviceChange: (value: boolean) => void;
  onSyncNow: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onSettingsChange: (next: HostSettings) => void;
  onViewMarksheet: (attempt: ExamAttempt) => void;
  onExitHost: () => void;
}

type HostTab = 'overview' | 'students' | 'results' | 'exams' | 'daily' | 'therapy' | 'payments' | 'notifications' | 'chat' | 'settings';

function DailyPanel({ exams }: { exams: Exam[] }) {
  const [level, setLevel] = useState<DailyLevel>('n5');
  const [date, setDate] = useState(todayKey());
  const [studyTitle, setStudyTitle] = useState('');
  const [studyContent, setStudyContent] = useState('');
  const [examId, setExamId] = useState('');
  const [examNote, setExamNote] = useState('');
  const [saving, setSaving] = useState<'' | 'study' | 'exam'>('');
  const [status, setStatus] = useState('');

  const publishedExams = useMemo(() => exams.filter((exam) => exam.published), [exams]);

  useEffect(() => {
    let active = true;
    (async () => {
      setStatus('');
      const [study, exam] = await Promise.all([
        loadDailyStudy(level, date).catch(() => null),
        loadDailyExam(level, date).catch(() => null),
      ]);
      if (!active) return;
      setStudyTitle(study?.title ?? '');
      setStudyContent(study?.content ?? '');
      setExamId(exam?.examId ?? '');
      setExamNote(exam?.note ?? '');
    })();
    return () => {
      active = false;
    };
  }, [level, date]);

  const handleSaveStudy = async () => {
    if (!studyTitle.trim() && !studyContent.trim()) {
      setStatus('শিরোনাম বা পড়ার বিষয় লিখুন।');
      return;
    }
    setSaving('study');
    setStatus('');
    try {
      const ok = await saveDailyStudy({ level, date, title: studyTitle, content: studyContent });
      setStatus(ok ? 'Daily Study সেভ হয়েছে ✓' : 'সেভ করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setSaving('');
    }
  };

  const handleSaveExam = async () => {
    if (!examId) {
      setStatus('একটি পরীক্ষা নির্বাচন করুন।');
      return;
    }
    setSaving('exam');
    setStatus('');
    try {
      const ok = await saveDailyExam({ level, date, examId, note: examNote });
      setStatus(ok ? 'Daily Exam সেভ হয়েছে ✓' : 'সেভ করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setSaving('');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <CalendarDays className="h-4 w-4 text-red-600" /> Daily Slot
        </span>
        <div className="flex overflow-hidden rounded-xl border border-slate-200">
          {(['n5', 'n4'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setLevel(key)}
              className={`px-3 py-1.5 text-[11px] font-bold ${
                level === key ? 'bg-red-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {key.toUpperCase()}
            </button>
          ))}
        </div>
        <input
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value || todayKey())}
          className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
        />
        <span className="text-[11px] text-slate-500">
          {level.toUpperCase()} শিক্ষার্থীরা এই তারিখের Slot দেখবে
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="rounded-xl bg-sky-50 p-2 text-sky-600">
              <BookOpen className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Daily Study</h3>
              <p className="text-[11px] text-slate-500">{level.toUpperCase()} • {date}</p>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">শিরোনাম</label>
            <input
              value={studyTitle}
              onChange={(event) => setStudyTitle(event.target.value)}
              placeholder="যেমন: আজকের ব্যাকরণ — て形"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">কী পড়তে হবে</label>
            <textarea
              value={studyContent}
              onChange={(event) => setStudyContent(event.target.value)}
              rows={8}
              placeholder="N5/N4 শিক্ষার্থীদের আজকের পড়ার বিস্তারিত লিখুন…"
              className="w-full resize-y rounded-xl border border-slate-200 px-3 py-2 text-xs leading-relaxed"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSaveStudy()}
              disabled={saving === 'study'}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:bg-slate-300"
            >
              <Save className="h-3.5 w-3.5" /> {saving === 'study' ? 'Saving…' : 'Save Study'}
            </button>
            <button
              type="button"
              onClick={async () => {
                await clearDailyStudy(level, date);
                setStudyTitle('');
                setStudyContent('');
                setStatus('Daily Study মুছে ফেলা হয়েছে।');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </button>
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="rounded-xl bg-amber-50 p-2 text-amber-600">
              <FileCheck2 className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Daily Exam</h3>
              <p className="text-[11px] text-slate-500">{level.toUpperCase()} • {date}</p>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">পরীক্ষা নির্বাচন করুন</label>
            <select
              value={examId}
              onChange={(event) => setExamId(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            >
              <option value="">— পরীক্ষা বাছুন —</option>
              {publishedExams.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.title} • {exam.level}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">নোট (ঐচ্ছিক)</label>
            <textarea
              value={examNote}
              onChange={(event) => setExamNote(event.target.value)}
              rows={3}
              placeholder="যেমন: আজ রাত ১০টার মধ্যে শেষ করুন"
              className="w-full resize-y rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSaveExam()}
              disabled={saving === 'exam'}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:bg-slate-300"
            >
              <Save className="h-3.5 w-3.5" /> {saving === 'exam' ? 'Saving…' : 'Save Exam'}
            </button>
            <button
              type="button"
              onClick={async () => {
                await clearDailyExam(level, date);
                setExamId('');
                setExamNote('');
                setStatus('Daily Exam মুছে ফেলা হয়েছে।');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            Student Dashboard-এ {level.toUpperCase()} শিক্ষার্থীরা আজকের এই পরীক্ষাটি সরাসরি শুরু করতে পারবে।
          </p>
        </div>
      </div>

      {status && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          {status}
        </div>
      )}
    </div>
  );
}

function TherapyPanel() {
  const [data, setData] = useState<PictureTherapyData>(() => emptyTherapyData());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<TherapyQuestion | null>(null);
  const [editingIsNew, setEditingIsNew] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [answerCounts, setAnswerCounts] = useState<Record<string, number>>({});
  const [answersLoaded, setAnswersLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const stored = await loadPictureTherapy().catch(() => null);
      if (!active) return;
      setData(stored ?? emptyTherapyData());
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    let timer: number | null = null;
    const refresh = async () => {
      const all = await loadAllTherapyAnswers().catch(() => []);
      if (!active) return;
      const counts = countAnswersPerQuestion(
        all,
        data.questions.map((q) => q.id)
      );
      setAnswerCounts(counts);
      setAnswersLoaded(true);
    };
    void refresh();
    timer = window.setInterval(() => void refresh(), 30000);
    return () => {
      active = false;
      if (timer) window.clearInterval(timer);
    };
  }, [data.questions.map((q) => q.id).join(',')]);

  const persist = async (next: PictureTherapyData, message: string) => {
    setData(next);
    setSaving(true);
    setStatus('');
    try {
      const ok = await savePictureTherapy(next);
      setStatus(ok ? message : 'সেভ করা যায়নি। আবার চেষ্টা করুন।');
      return ok;
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'সেভ করা যায়নি।');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const startNew = () => {
    setEditing(newTherapyQuestion());
    setEditingIsNew(true);
    setStatus('');
  };

  const startEdit = (question: TherapyQuestion) => {
    setEditing({ ...question, options: [...question.options] as [string, string, string] });
    setEditingIsNew(false);
    setStatus('');
  };

  const cancelEdit = () => {
    setEditing(null);
    setEditingIsNew(false);
  };

  const handleImageUpload = async (file: File) => {
    if (!editing) return;
    setUploading(true);
    setStatus('');
    try {
      const compressed = await compressImageFile(file, 1000, 0.82);
      const url = await uploadTherapyImage(compressed);
      setEditing({ ...editing, imageUrl: url });
      setStatus('ছবি আপলোড হয়েছে ✓ এখন নিচের Save Question চাপুন।');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি।');
    } finally {
      setUploading(false);
    }
  };

  const saveEditing = async () => {
    if (!editing) return;
    const cleanOptions = editing.options.map((option) => option.trim()) as [string, string, string];
    if (!cleanOptions[0] || !cleanOptions[1] || !cleanOptions[2]) {
      setStatus('তিনটি অপশনই পূরণ করুন।');
      return;
    }
    const nextQuestion: TherapyQuestion = {
      ...editing,
      prompt: editing.prompt.trim(),
      options: cleanOptions,
      correctIndex: Math.min(2, Math.max(0, editing.correctIndex)),
    };
    const questions = editingIsNew
      ? [...data.questions, nextQuestion]
      : data.questions.map((q) => (q.id === nextQuestion.id ? nextQuestion : q));
    const next: PictureTherapyData = {
      ...data,
      questions,
      activeQuestionId:
        data.activeQuestionId ?? (editingIsNew ? nextQuestion.id : data.activeQuestionId),
      activeSince: editingIsNew && !data.activeQuestionId ? new Date().toISOString() : data.activeSince,
    };
    const ok = await persist(next, editingIsNew ? 'নতুন প্রশ্ন যোগ হয়েছে ✓' : 'প্রশ্ন আপডেট হয়েছে ✓');
    if (ok) cancelEdit();
  };

  const removeQuestion = async (id: string) => {
    if (!window.confirm('এই প্রশ্নটি মুছে ফেলবেন?')) return;
    const questions = data.questions.filter((q) => q.id !== id);
    await persist(
      {
        ...data,
        questions,
        activeQuestionId: data.activeQuestionId === id ? (questions[0]?.id ?? null) : data.activeQuestionId,
        activeSince: data.activeQuestionId === id ? new Date().toISOString() : data.activeSince,
      },
      'প্রশ্ন মুছে ফেলা হয়েছে।'
    );
  };

  const moveQuestion = async (id: string, direction: -1 | 1) => {
    const index = data.questions.findIndex((q) => q.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= data.questions.length) return;
    const questions = [...data.questions];
    [questions[index], questions[target]] = [questions[target], questions[index]];
    await persist({ ...data, questions }, 'ক্রম পরিবর্তন হয়েছে ✓');
  };

  const showNow = async (id: string) => {
    await persist(
      { ...data, activeQuestionId: id, activeSince: new Date().toISOString() },
      'এখন এই প্রশ্নটি শিক্ষার্থীরা দেখবে ✓'
    );
  };

  const saveSettings = async () => {
    await persist(data, 'Picture Therapy সেভ হয়েছে ✓');
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500 shadow-sm">
        Picture Therapy লোড হচ্ছে…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <span className="rounded-xl bg-red-50 p-2 text-red-600">
          <ImageIcon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-extrabold text-slate-900">JFT A2 Basic • Picture Therapy</h3>
          <p className="text-[11px] text-slate-500">
            Student Home-এ ছবি + ৩টি অপশন দেখাবে। নির্দিষ্ট সময় পর পর প্রশ্ন নিজে থেকেই পরিবর্তন হবে।
          </p>
        </div>
        <button
          type="button"
          onClick={startNew}
          className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700"
        >
          <Plus className="h-3.5 w-3.5" /> নতুন প্রশ্ন
        </button>
        <button
          type="button"
          onClick={() => {
            setAnswersLoaded(false);
            void loadAllTherapyAnswers().then((all) => {
              const counts = countAnswersPerQuestion(
                all,
                data.questions.map((q) => q.id)
              );
              setAnswerCounts(counts);
              setAnswersLoaded(true);
            });
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" /> জবাব রিফ্রেশ
        </button>
      </div>

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3">
        <label className="block sm:col-span-2">
          <span className="mb-1 block text-[11px] font-semibold text-slate-700">শিরোনাম</span>
          <input
            value={data.title}
            onChange={(event) => setData({ ...data, title: event.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-semibold text-slate-700">
            কত সেকেন্ড পর পর প্রশ্ন পরিবর্তন হবে
          </span>
          <input
            type="number"
            min={0}
            max={600}
            value={data.autoAdvanceSeconds}
            onChange={(event) =>
              setData({ ...data, autoAdvanceSeconds: Math.max(0, Number(event.target.value) || 0) })
            }
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <span className="mt-1 block text-[10px] text-slate-500">০ দিলে নিজে থেকে পরিবর্তন হবে না।</span>
        </label>
        <div className="sm:col-span-3">
          <button
            type="button"
            onClick={() => void saveSettings()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:bg-slate-300"
          >
            <Save className="h-3.5 w-3.5" /> {saving ? 'Saving…' : 'Save Settings'}
          </button>
        </div>
      </div>

      {editing && (
        <div className="space-y-3 rounded-2xl border-2 border-red-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-extrabold text-slate-900">
              {editingIsNew ? 'নতুন প্রশ্ন' : 'প্রশ্ন এডিট'}
            </h4>
            <button
              type="button"
              onClick={cancelEdit}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <span className="mb-1 block text-[11px] font-semibold text-slate-700">ছবি</span>
              <div className="flex h-36 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50">
                {editing.imageUrl ? (
                  <img src={editing.imageUrl} alt="preview" className="max-h-36 w-full object-contain" />
                ) : (
                  <span className="text-[11px] text-slate-400">কোনো ছবি নেই</span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? 'Uploading…' : 'Upload Image'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploading}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void handleImageUpload(file);
                      event.currentTarget.value = '';
                    }}
                  />
                </label>
                {editing.imageUrl && (
                  <button
                    type="button"
                    onClick={() => setEditing({ ...editing, imageUrl: '' })}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Remove
                  </button>
                )}
              </div>
              <input
                value={editing.imageUrl}
                onChange={(event) => setEditing({ ...editing, imageUrl: event.target.value })}
                placeholder="অথবা ছবির URL পেস্ট করুন"
                className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-[11px]"
              />
            </div>

            <div className="space-y-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold text-slate-700">
                  প্রশ্ন / নির্দেশনা (ঐচ্ছিক)
                </span>
                <input
                  value={editing.prompt}
                  onChange={(event) => setEditing({ ...editing, prompt: event.target.value })}
                  placeholder="যেমন: これは何ですか。"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-jp text-xs"
                />
              </label>
              {editing.options.map((option, optionIndex) => (
                <div key={optionIndex} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="therapy-correct"
                    checked={editing.correctIndex === optionIndex}
                    onChange={() => setEditing({ ...editing, correctIndex: optionIndex })}
                    title="সঠিক উত্তর"
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <input
                    value={option}
                    onChange={(event) => {
                      const options = [...editing.options] as [string, string, string];
                      options[optionIndex] = event.target.value;
                      setEditing({ ...editing, options });
                    }}
                    placeholder={`অপশন ${optionIndex + 1}`}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-jp text-xs"
                  />
                </div>
              ))}
              <p className="text-[10px] text-slate-500">
                সবচেয়ে বামের রেডিও বাটনে সঠিক উত্তরটি বেছে নিন।
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void saveEditing()}
              disabled={saving || uploading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:bg-slate-300"
            >
              <Save className="h-3.5 w-3.5" /> Save Question
            </button>
            <button
              type="button"
              onClick={cancelEdit}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {data.questions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
          এখনো কোনো প্রশ্ন নেই। উপরের “নতুন প্রশ্ন” বাটনে চাপ দিয়ে ছবি + ৩টি অপশন যোগ করুন।
        </div>
      ) : (
        <div className="space-y-3">
          {data.questions.map((question, questionIndex) => {
            const isCurrent =
              (data.activeQuestionId ?? data.questions[0]?.id) === question.id;
            return (
              <div
                key={question.id}
                className={`rounded-2xl border bg-white p-4 shadow-sm ${
                  isCurrent ? 'border-emerald-300 ring-1 ring-emerald-200' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-start gap-3">
                  <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                    {question.imageUrl ? (
                      <img
                        src={question.imageUrl}
                        alt={question.prompt || 'therapy'}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-300">
                        <ImageIcon className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        #{questionIndex + 1}
                      </span>
                      {answersLoaded && answerCounts[question.id] > 0 && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700"
                        >
                          <Users className="h-3 w-3" /> উত্তর দিয়েছে {answerCounts[question.id]}
                        </span>
                      )}
                      {isCurrent && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          <Eye className="h-3 w-3" /> এখন দেখাচ্ছে
                        </span>
                      )}
                    </div>
                    <div className="mt-1 font-jp text-xs font-bold text-slate-900">
                      {question.prompt || '—'}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {question.options.map((option, optionIndex) => (
                        <span
                          key={optionIndex}
                          className={`rounded px-1.5 py-0.5 font-jp text-[11px] ${
                            optionIndex === question.correctIndex
                              ? 'bg-emerald-50 font-bold text-emerald-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {optionIndex + 1}. {option}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={questionIndex === 0}
                      onClick={() => void moveQuestion(question.id, -1)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-30"
                      title="উপরে"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={questionIndex === data.questions.length - 1}
                      onClick={() => void moveQuestion(question.id, 1)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-30"
                      title="নিচে"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void showNow(question.id)}
                      disabled={isCurrent || saving}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-40"
                    >
                      <Eye className="h-3.5 w-3.5" /> এখন দেখাও
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(question)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeQuestion(question.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1.5 text-[11px] font-semibold text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {status && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          {status}
        </div>
      )}
    </div>
  );
}

export function HostPanel({
  me,
  students,
  exams,
  attempts,
  hostSettings,
  online,
  pendingCount,
  hostDevice,
  onHostDeviceChange,
  onSyncNow,
  onRefresh,
  onSettingsChange,
  onViewMarksheet,
  onExitHost,
}: HostPanelProps) {
  const [tab, setTab] = useState<HostTab>('overview');
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState('');
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [onlineUserTimes, setOnlineUserTimes] = useState<Map<string, number>>(new Map());

  useEffect(() => subscribePresence(setOnlineUserIds), []);
  useEffect(() => subscribePresenceTimes(setOnlineUserTimes), []);

  // Students filters
  const [studentQuery, setStudentQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<StudentProfile | null>(null);

  // Results filters
  const [resultQuery, setResultQuery] = useState('');
  const [resultStatusFilter, setResultStatusFilter] = useState<'all' | 'pass' | 'fail'>('all');

  // Exams & Question builder state
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [activeExamId, setActiveExamId] = useState<string>(exams[0]?.id ?? '');
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [qCategoryFilter, setQCategoryFilter] = useState<string>('all');
  const promptRef = useRef<HTMLTextAreaElement | null>(null);

  // Settings local draft
  const [settingsDraft, setSettingsDraft] = useState<HostSettings>(hostSettings);

  const [releases, setReleases] = useState<AppRelease[]>([]);
  const [relTarget, setRelTarget] = useState<'student' | 'host'>('student');
  const [relVersionCode, setRelVersionCode] = useState(String(getAppVersion().code + 1));
  const [relVersionName, setRelVersionName] = useState('');
  const [relApkUrl, setRelApkUrl] = useState('');
  const [relNotes, setRelNotes] = useState('');
  const [relForce, setRelForce] = useState(false);
  const [publishingRelease, setPublishingRelease] = useState(false);
  const [uploadingApk, setUploadingApk] = useState(false);

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [smsScanBusy, setSmsScanBusy] = useState(false);
  const [paymentsError, setPaymentsError] = useState<string | null>(null);
  const pendingPaymentsCount = payments.filter((p) => p.status === 'pending').length;

  useEffect(() => {
    if (tab === 'settings') {
      void listAppReleases().then(setReleases).catch(() => {});
    }
  }, [tab]);

  // Keep the "next version code" sensible for the selected app target.
  useEffect(() => {
    if (tab !== 'settings') return;
    if (relTarget === 'host') {
      setRelVersionCode(String(getAppVersion().code + 1));
      return;
    }
    void (async () => {
      const latest = await fetchLatestRelease().catch(() => null);
      setRelVersionCode(String((latest?.versionCode ?? getAppVersion().code) + 1));
    })();
  }, [tab, relTarget]);

  // Always poll payments while Host Panel is open (so approvals show even without opening Settings).
  useEffect(() => {
    void refreshPayments();
    const id = window.setInterval(() => {
      void refreshPayments();
      void scanSmsAndVerify({ requestPermission: false, silent: true });
    }, 10000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When a new pending payment arrives, surface it as an in-app alert.
  useEffect(() => {
    const seen = new Set<string>();
    for (const p of payments) {
      if (p.status !== 'pending') continue;
      const key = `pay_seen_${p.id}`;
      if (sessionStorage.getItem(key)) { seen.add(key); continue; }
      sessionStorage.setItem(key, '1');
      pushHostEvent({
        id: `payment_${p.id}`,
        type: 'payment',
        title: '💳 নতুন Payment Approve করুন',
        body: `${p.studentName || p.studentEmail || 'Student'} ৳${p.amountTaka} (${p.provider.toUpperCase()}) • TrxID: ${p.transactionId} • ${p.examTitle}`,
        createdAt: p.createdAt,
      });
    }
  }, [payments]);

  const refreshPayments = async () => {
    setPaymentsLoading(true);
    setPaymentsError(null);
    try {
      setPayments(await listPaymentsAdmin());
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load payments.';
      setPaymentsError(msg);
      notify('পেমেন্ট লোড করুনতে সমস্যা: ' + msg);
    } finally {
      setPaymentsLoading(false);
    }
  };

  const smsMatchesPayment = (msg: SmsMessage, payment: PaymentRecord): boolean => {
    const body = (msg.body || '').toLowerCase();
    const trx = payment.transactionId.trim().toLowerCase();
    if (!trx) return false;
    return body.includes(trx);
  };

  /**
   * Auto-verify pending payments by matching recent incoming bKash/Nagad SMS
   * (payment confirmation messages) against pending transaction IDs.
   * No merchant account needed — checks the host phone's own inbox.
   */
  const scanSmsAndVerify = async (options?: { requestPermission?: boolean; silent?: boolean }) => {
    if (!isSmsScanSupported()) {
      if (!options?.silent) notify('SMS scan শুধু Host Android APK-তে কাজ করে।');
      return;
    }
    if (smsScanBusy) return;
    setSmsScanBusy(true);
    try {
      let currentPayments: PaymentRecord[] = [];
      try {
        currentPayments = await listPaymentsAdmin();
      } catch {
        currentPayments = payments;
      }
      const pending = currentPayments.filter((p) => p.status === 'pending' && p.transactionId.trim());
      if (pending.length === 0) {
        if (!options?.silent) notify('No pending payments to check.');
        return;
      }

      const granted = options?.requestPermission ? await ensureSmsPermission() : await hasSmsPermission();
      if (!granted) {
        if (!options?.silent) notify('SMS permission allow করুন (read incoming bKash/Nagad messages)।');
        return;
      }

      const msgs = await scanRecentSms(150);
      let verifiedCount = 0;
      for (const pay of pending) {
        if (msgs.some((m) => smsMatchesPayment(m, pay))) {
          await setPaymentStatus(pay.id, 'verified', 'SMS auto-verify');
          verifiedCount++;
        }
      }

      await refreshPayments();
      await onRefresh();
      if (!options?.silent) {
        notify(verifiedCount > 0 ? `${verifiedCount} payment SMS-এ match পেয়ে verified!` : 'No matching payment SMS found.');
      }
    } catch (err) {
      if (!options?.silent) notify(err instanceof Error ? err.message : 'SMS scan failed.');
    } finally {
      setSmsScanBusy(false);
    }
  };

  const handlePaymentStatus = async (paymentId: string, status: PaymentStatus) => {
    try {
      await setPaymentStatus(paymentId, status);
      await refreshPayments();
      await onRefresh();
      notify(
        status === 'verified'
          ? '✅ Payment approved — premium exam unlock হয়েছে।'
          : '❌ Payment rejected — access দেওয়া হয়নি।'
      );
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not update payment.');
    }
  };

  const handleUploadApkFile = async (file: File | null) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.apk')) {
      alert('Please choose an .apk file.');
      return;
    }
    setUploadingApk(true);
    try {
      const publicUrl = await uploadAppApk(file);
      setRelApkUrl(publicUrl);
      alert('APK uploaded. The download link has been filled automatically.');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'APK upload failed.');
    } finally {
      setUploadingApk(false);
    }
  };

  const handlePublishRelease = async () => {
    const versionCode = Number(relVersionCode);
    if (!Number.isFinite(versionCode) || versionCode <= 0) { alert('Version code must be a positive number.'); return; }
    if (!relVersionName.trim()) { alert('Version name is required.'); return; }
    if (!relApkUrl.trim()) { alert('APK download URL is required.'); return; }
    setPublishingRelease(true);
    try {
      if (relTarget === 'host') {
        await publishHostRelease({
          versionCode,
          versionName: relVersionName.trim(),
          apkUrl: relApkUrl.trim(),
          releaseNotes: relNotes.trim(),
          forceUpdate: relForce,
        });
        setRelNotes('');
        setRelVersionCode(String(versionCode + 1));
        alert('Host update published. The Host Panel app will show the update message on next open.');
        return;
      }
      await publishAppRelease({
        versionCode,
        versionName: relVersionName.trim(),
        apkUrl: relApkUrl.trim(),
        releaseNotes: relNotes.trim(),
        forceUpdate: relForce,
      });
      setRelNotes('');
      setRelVersionCode(String(versionCode + 1));
      const next = await listAppReleases().catch(() => []);
      setReleases(next);
      alert('Update published. Students will see the update message in the app.');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not publish update.');
    } finally {
      setPublishingRelease(false);
    }
  };

  const [copiedCode, setCopiedCode] = useState(false);
  const [testingCloud, setTestingCloud] = useState(false);
  const [cloudTest, setCloudTest] = useState<{ ok: boolean; message: string } | null>(null);

  const hostEvents = useSyncExternalStore(subscribeHostEvents, getHostEvents);
  const unreadEvents = getUnreadCount();

  const cloudEnabled = isCloudModeEnabled();
  const setupCode = cloudEnabled
    ? encodeCloudCode(hostSettings.supabaseUrl, hostSettings.supabaseAnonKey)
    : '';
  const lastSyncAt = getLastSyncAt();

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const handleCopySetupCode = async () => {
    if (!setupCode) {
      notify('Connect to the cloud first.');
      return;
    }
    try {
      await navigator.clipboard.writeText(setupCode);
    } catch {
      const area = document.createElement('textarea');
      area.value = setupCode;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
    notify('Setup code copied. Send it to your students.');
  };

  const handleTestCloud = async () => {
    setTestingCloud(true);
    setCloudTest(null);
    const result = await testCloudConnection(
      settingsDraft.supabaseUrl,
      settingsDraft.supabaseAnonKey
    );
    setCloudTest(result);
    setTestingCloud(false);
  };

  const handleConnectCloud = async () => {
    const next: HostSettings = {
      ...settingsDraft,
      cloudDisabled: false,
      supabaseUrl: settingsDraft.supabaseUrl.trim(),
      supabaseAnonKey: settingsDraft.supabaseAnonKey.trim(),
    };
    setTestingCloud(true);
    setCloudTest(null);
    const result = await testCloudConnection(next.supabaseUrl, next.supabaseAnonKey);
    setCloudTest(result);
    setTestingCloud(false);
    if (!result.ok) {
      notify(result.message);
      return;
    }
    saveHostSettingsLocal(next);
    setSettingsDraft(next);
    onSettingsChange(next);
    await onSyncNow();
    await onRefresh();
    notify('Cloud connected. New sign-ups and exam results will appear here.');
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onSyncNow();
      notify('Synced latest data.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Refresh failed.');
    } finally {
      setRefreshing(false);
    }
  };

  // KPIs
  const totalStudents = students.filter((s) => s.role === 'student').length;
  const totalAttempts = attempts.length;
  const passedAttempts = attempts.filter((a) => a.passed).length;
  const passRate = totalAttempts > 0 ? Math.round((passedAttempts / totalAttempts) * 100) : 0;
  const avgScore =
    totalAttempts > 0
      ? Math.round(attempts.reduce((sum, a) => sum + a.totalScore, 0) / totalAttempts)
      : 0;

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return students
      .filter((s) => s.role === 'student')
      .filter((s) => {
        if (!q) return true;
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          s.phone.toLowerCase().includes(q) ||
          s.examineeNumber.toLowerCase().includes(q) ||
          (s.batchName ?? '').toLowerCase().includes(q)
        );
      });
  }, [students, studentQuery]);

  const filteredAttempts = useMemo(() => {
    const q = resultQuery.trim().toLowerCase();
    return attempts.filter((a) => {
      if (resultStatusFilter === 'pass' && !a.passed) return false;
      if (resultStatusFilter === 'fail' && a.passed) return false;
      if (!q) return true;
      return (
        a.studentName.toLowerCase().includes(q) ||
        a.studentEmail.toLowerCase().includes(q) ||
        a.examineeNumber.toLowerCase().includes(q) ||
        a.examTitle.toLowerCase().includes(q)
      );
    });
  }, [attempts, resultQuery, resultStatusFilter]);

  const activeExam = exams.find((e) => e.id === activeExamId) ?? exams[0] ?? null;

  const handleExportCsv = async () => {
    const headers = [
      'Examinee Number',
      'Student Name',
      'Email',
      'Phone',
      'Exam Title',
      'Format',
      'Level',
      'Knowledge Score',
      'Listening Score',
      'Total Score',
      'Result',
      'Submitted At',
    ];
    const rows = filteredAttempts.map((a) => [
      a.examineeNumber,
      `"${a.studentName.replace(/"/g, '""')}"`,
      a.studentEmail,
      a.studentPhone,
      `"${a.examTitle.replace(/"/g, '""')}"`,
      a.examFormat,
      a.examLevel,
      `${a.knowledgeScore}/${a.knowledgeMax}`,
      `${a.listeningScore}/${a.listeningMax}`,
      `${a.totalScore}/${a.totalMax}`,
      a.passed ? 'PASS' : 'FAIL',
      a.submittedAt,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nihongo_mock_results_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify('Exported CSV results.');
  };

  const handleCreateBlankExam = () => {
    const now = new Date();
    const monthName = now.toLocaleString('en-US', { month: 'long' });
    setEditingExam({
      id: `exam_${Date.now()}`,
      title: 'New NAT-TEST 5Q Mock Exam',
      format: 'NAT-TEST',
      level: '5Q (N5相当)',
      testMonthYearLabel: `${now.getFullYear()}年${now.getMonth() + 1}月  ${monthName} ${now.getFullYear()}`,
      durationMinutesKnowledge: 65,
      durationMinutesListening: 30,
      maxScoreKnowledge: 120,
      passMarkKnowledge: 38,
      maxScoreListening: 60,
      passMarkListening: 19,
      overallPassMark: 80,
      published: true,
      createdAt: now.toISOString(),
      questions: [],
    });
  };

  const handleSaveExamForm = async () => {
    if (!editingExam) return;
    if (!editingExam.title.trim()) {
      notify('Exam title is required.');
      return;
    }
    await saveExam(editingExam);
    await onRefresh();
    setActiveExamId(editingExam.id);
    setEditingExam(null);
    notify('Exam saved.');
  };

  /**
   * Insert furigana markup into the question prompt at the cursor / selection.
   * Select kanji first, tap "Furigana", type the reading -> {漢字|かんじ}.
   */
  const insertFurigana = () => {
    if (!editingQuestion) return;
    const el = promptRef.current;
    const current = editingQuestion.prompt ?? '';
    const selStart = el?.selectionStart ?? current.length;
    const selEnd = el?.selectionEnd ?? current.length;
    let base = current.slice(selStart, selEnd).trim();
    if (!base) {
      const typed = window.prompt('Furigana — kanji/base text (e.g. 学生):', '');
      if (!typed || !typed.trim()) return;
      base = typed.trim();
    }
    const reading = window.prompt(`「${base}」の読み方 (hiragana/katakana):`, '');
    if (!reading || !reading.trim()) return;

    const markup = `{${base}|${reading.trim()}}`;
    const start = selStart;
    const end = selEnd;
    const next = current.slice(0, start) + markup + current.slice(end);
    setEditingQuestion((prev) => (prev ? { ...prev, prompt: next } : prev));

    window.setTimeout(() => {
      const box = promptRef.current;
      if (box) {
        box.focus();
        const pos = start + markup.length;
        box.setSelectionRange(pos, pos);
      }
    }, 0);
  };

  const handleCreateBlankQuestion = (exam: Exam) => {
    const nextCat = getNextCategoryForExam(exam);
    const nextCount = exam.questions.filter((q) => q.categoryId === nextCat).length;
    const limit = NAT_N5_LIMITS.find((x) => x.categoryId === nextCat)?.limit ?? 99;
    if (nextCount >= limit) {
      notify(`This category (${nextCat}) is full (${limit}).`);
    }
    setEditingQuestion({
      id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      examId: exam.id,
      categoryId: nextCat,
      orderIndex: exam.questions.length + 1,
      passage: '',
      prompt: '',
      imageUrl: '',
      audioUrl: '',
      ttsScript: '',
      options: ['', '', '', ''],
      correctIndex: 0,
      explanation: '',
    });
  };

  const handleSaveQuestionForm = async () => {
    if (!editingQuestion) return;
    // Grammar mondai 3 (文章の文法) can be passage + options only (no prompt).
    const promptOptional = editingQuestion.categoryId === 'grammar_3';
    if (!editingQuestion.prompt.trim() && !promptOptional) {
      notify('Question prompt is required.');
      return;
    }
    if (!editingQuestion.prompt.trim() && promptOptional && !editingQuestion.passage?.trim()) {
      notify('Passage বা prompt কমপক্ষে একটি দিন (mondai 3)।');
      return;
    }
    const exam = exams.find((e) => e.id === editingQuestion.examId);
    const limit = NAT_N5_LIMITS.find((x) => x.categoryId === editingQuestion.categoryId)?.limit;
    if (exam && limit) {
      const existing = exam.questions.filter((q) => q.categoryId === editingQuestion.categoryId && q.id !== editingQuestion.id).length;
      if (existing >= limit) {
        notify(`Category limit reached (${limit}). Move this question to the next category.`);
        return;
      }
    }
    await saveQuestion(editingQuestion);
    await onRefresh();
    setEditingQuestion(null);
    notify('Question saved.');
  };

  const downloadCsvTemplate = async () => {
    const fileName = 'nmt-questions-template-nat-n5-67.csv';
    const publicUrl =
      'https://sbreyyxtlsnpxswjecsw.supabase.co/storage/v1/object/public/app-apk/nmt-questions-template-nat-n5-67.csv';

    // Most reliable on Android: open the hosted CSV in the browser/download manager.
    // (The in-app WebView / share sheet can fail silently on some devices.)
    try {
      const opened = window.open(publicUrl, '_blank');
      if (opened) {
        notify('CSV template খুলেছি — browser থেকে Download/Save করুন।');
        return;
      }
    } catch {
      // fall through
    }

    // Fallback: generate locally (web download / native share).
    const header =
      'categoryId,orderIndex,passage,prompt,option1,option2,option3,option4,correctIndex,explanation,ttsScript,audioUrl,imageUrl';
    // Furigana format: 漢字(かんじ) — also accepts 漢字（かんじ）, 漢字[かんじ] and {漢字|かんじ}.
    // The reading renders as small ruby above the kanji on the host preview and student exam.
    const sample = [
      'vocab_1,1,,（　）に 何(なに)を 入(い)れますか。「学校(がっこう)」の 読(よ)み方(かた)はどれですか。,がくこう,がっこう,がこう,かっこう,2,もんだい1 漢字(かんじ)読(よ)み,,',
      'vocab_1,2,,「来週(らいしゅう)」の 読(よ)み方(かた)はどれですか。,こんしゅう,せんしゅう,らいしゅう,まいしゅう,3,もんだい1 漢字(かんじ)読(よ)み,,',
      'vocab_2,1,,わたしの へやは 広(ひろ)いです。,広(ひろ)い,高(たか)い,安(やす)い,近(ちか)い,1,もんだい2 表記(ひょうき),,',
      'vocab_3,1,,ここに 名前(なまえ)を（　　　）ください。,よんで,かいて,きいて,はしって,2,もんだい3 文脈(ぶんみゃく)規定(きてい),,',
      'vocab_4,1,,この もんだいは 簡単(かんたん)です。,易(やさ)しい,難(むずか)しい,高(たか)い,重(おも)い,1,もんだい4 言(い)い換(か)え類義(るいぎ),,',
      'grammar_1,1,,わたし（　）日本人(にほんじん)です。,は,を,に,で,1,もんだい1 文法(ぶんぽう)形式(けいしき),,',
      'grammar_2,1,,わたしは（　★　）（　　　）（　　　）（　　　）です。,毎日(まいにち),日本語(にほんご),を,勉強(べんきょう)します,1,もんだい2 文(ぶん)の組(く)み立(た)て,,',
      'grammar_3,1,きのうは 雨(あめ)が ふりました。だから 公園(こうえん)へ（　　　）。,,行(い)きました,行(い)きませんでした,行(い)きます,行(い)きましょう,2,もんだい3 文章(ぶんしょう)の文法(ぶんぽう)（passageあり・promptなし）,,',
      'reading_4,1,田中(たなか)さんは 毎朝(まいあさ) 6時(じ)に 起(お)きます。朝(あさ)ごはんを 食(た)べて、7時(じ)に 家(いえ)を 出(で)ます。,田中(たなか)さんは 何時(なんじ)に 家(いえ)を 出(で)ますか。,6時(じ),7時(じ),8時(じ),9時(じ),2,もんだい4 内容(ないよう)理解(りかい)（短文(たんぶん)）,,',
      'reading_5,1,来月(らいげつ)の 旅行(りょこう)について お知(し)らせします。行(い)き先(さき)は 京都(きょうと)です。バスで 行(い)きます。,旅行(りょこう)は どこへ 行(い)きますか。,大阪(おおさか),東京(とうきょう),京都(きょうと),奈良(なら),3,もんだい5 内容(ないよう)理解(りかい)（中文(ちゅうぶん)）,,',
      'reading_6,1,図書館(としょかん)からのお知(し)らせ：月曜日(げつようび)は 休(やす)みです。火曜日(かようび)から 日曜日(にちようび)は 9時(じ)から 5時(じ)までです。,図書館(としょかん)は いつ 休(やす)みですか。,月曜日(げつようび),火曜日(かようび),土曜日(どようび),日曜日(にちようび),1,もんだい6 情報(じょうほう)検索(けんさく),,',
      'listening_1,1,,女(おんな)の人(ひと)は 何(なに)を 飲(の)みますか。,ジュース,コーヒー,おちゃ,みず,3,もんだい1 課題(かだい)理解(りかい),おんなのひとは なにを のみますか,/audio/nat01-listening.mp3,',
      'listening_2,1,,男(おとこ)の人(ひと)は どこへ 行(い)きますか。,ぎんこう,スーパー,えき,びょういん,2,もんだい2 ポイント理解(りかい),おとこのひとは どこへ いきますか,/audio/nat01-listening.mp3,',
      'listening_3,1,,いちばん いいものは どれですか。,1,2,3,4,1,もんだい3 発話(はつわ)表現(ひょうげん),,/audio/nat01-listening.mp3,',
      'listening_4,1,,いちばん いいものは どれですか。,1,2,3,4,1,もんだい4 即時(そくじ)応答(おうとう),,/audio/nat01-listening.mp3,'
    ];
    const csv = [header, ...sample].join('\n');
    try {
      const msg = await saveOrShareCsv(fileName, csv);
      notify(msg);
    } catch (err) {
      notify(err instanceof Error ? err.message : `Template link: ${publicUrl}`);
    }
  };

  const NAT_N5_LIMITS: { categoryId: string; limit: number }[] = [
    { categoryId: 'vocab_1', limit: 7 },
    { categoryId: 'vocab_2', limit: 5 },
    { categoryId: 'vocab_3', limit: 6 },
    { categoryId: 'vocab_4', limit: 3 },
    { categoryId: 'grammar_1', limit: 9 },
    { categoryId: 'grammar_2', limit: 4 },
    { categoryId: 'grammar_3', limit: 4 },
    { categoryId: 'reading_4', limit: 2 },
    { categoryId: 'reading_5', limit: 2 },
    { categoryId: 'reading_6', limit: 1 },
    { categoryId: 'listening_1', limit: 7 },
    { categoryId: 'listening_2', limit: 6 },
    { categoryId: 'listening_3', limit: 5 },
    { categoryId: 'listening_4', limit: 6 },
  ];

  const getNextCategoryForExam = (exam: Exam): string => {
    for (const item of NAT_N5_LIMITS) {
      const count = exam.questions.filter((q) => q.categoryId === item.categoryId).length;
      if (count < item.limit) return item.categoryId;
    }
    return NAT_N5_LIMITS[NAT_N5_LIMITS.length - 1].categoryId;
  };

  /** Full CSV document parser: handles quoted fields, embedded commas and multi-line cells. */
  const parseCsvDocument = (text: string): string[][] => {
    let src = text;
    if (src.charCodeAt(0) === 0xfeff) src = src.slice(1); // strip BOM
    const rows: string[][] = [];
    let row: string[] = [];
    let cur = '';
    let inQuotes = false;

    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (inQuotes) {
        if (ch === '"') {
          if (src[i + 1] === '"') { cur += '"'; i++; }
          else inQuotes = false;
        } else {
          cur += ch;
        }
        continue;
      }
      if (ch === '"') { inQuotes = true; continue; }
      if (ch === ',') { row.push(cur); cur = ''; continue; }
      if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && src[i + 1] === '\n') i++;
        row.push(cur); cur = '';
        rows.push(row); row = [];
        continue;
      }
      cur += ch;
    }
    if (cur !== '' || row.length > 0) { row.push(cur); rows.push(row); }

    return rows
      .map((r) => r.map((v) => v.trim()))
      .filter((r) => r.some((v) => v.length > 0));
  };

  const handleImportCsv = async (exam: Exam, file: File) => {
    try {
      const text = await file.text();
      const rows = parseCsvDocument(text);
      if (rows.length < 2) { notify('CSV is empty.'); return; }
      const header = rows[0].map((h) => h.toLowerCase());
      const idx = (name: string) => header.indexOf(name.toLowerCase());
      const get = (cols: string[], name: string) => {
        const i = idx(name);
        return i >= 0 ? (cols[i] ?? '') : '';
      };
      const imported: Question[] = [];
      // Track counts per category including existing exam questions
      const catCounts: Record<string, number> = {};
      for (const item of NAT_N5_LIMITS) {
        catCounts[item.categoryId] = exam.questions.filter((q) => q.categoryId === item.categoryId).length;
      }
      const pickCategory = (preferred: string): string => {
        // if preferred has space, use it
        const pref = preferred && preferred !== 'auto' ? preferred : '';
        if (pref) {
          const lim = NAT_N5_LIMITS.find((x) => x.categoryId === pref)?.limit ?? 999;
          if ((catCounts[pref] ?? 0) < lim) return pref;
        }
        // otherwise find next category in structure order that has room
        for (const item of NAT_N5_LIMITS) {
          if ((catCounts[item.categoryId] ?? 0) < item.limit) return item.categoryId;
        }
        // all full: put in last category
        return NAT_N5_LIMITS[NAT_N5_LIMITS.length - 1].categoryId;
      };

      for (let li = 1; li < rows.length; li++) {
        const cols = rows[li];
        if (cols.every((c) => !c)) continue;
        const prompt = get(cols, 'prompt');
        const passage = get(cols, 'passage');
        const rawCatForCheck = get(cols, 'categoryid');
        // Grammar mondai 3 (文章の文法) can be passage + options only (no prompt).
        const promptOptional = rawCatForCheck === 'grammar_3';
        if (!prompt) {
          if (!(promptOptional && passage.trim())) continue;
        }
        const options: [string, string, string, string] = [
          get(cols, 'option1') || '1',
          get(cols, 'option2') || '2',
          get(cols, 'option3') || '3',
          get(cols, 'option4') || '4',
        ];
        let correctIndex = Number(get(cols, 'correctindex') || '1') - 1;
        if (Number.isNaN(correctIndex) || correctIndex < 0 || correctIndex > 3) correctIndex = 0;
        const globalOrder = exam.questions.length + imported.length + 1;
        const orderIndex = Number(get(cols, 'orderindex') || String(globalOrder));
        const rawCat = rawCatForCheck;
        const categoryId = pickCategory(rawCat);
        catCounts[categoryId] = (catCounts[categoryId] ?? 0) + 1;
        imported.push({
          id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${li}`,
          examId: exam.id,
          categoryId,
          orderIndex: Number.isFinite(orderIndex) ? orderIndex : li,
          passage: passage || undefined,
          prompt,
          imageUrl: get(cols, 'imageurl') || undefined,
          audioUrl: get(cols, 'audiourl') || undefined,
          ttsScript: get(cols, 'ttsscript') || undefined,
          options,
          correctIndex: correctIndex as 0 | 1 | 2 | 3,
          explanation: get(cols, 'explanation') || undefined,
        });
      }
      if (imported.length === 0) { notify('No valid questions found in CSV.'); return; }
      for (const question of imported) {
        await saveQuestion(question);
      }
      await onRefresh();
      notify(`Imported ${imported.length} questions.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'CSV import failed.');
    }
  };

  return (
    <div className="space-y-5 pb-12">
      {/* Host Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-900 p-4 text-white shadow-sm sm:p-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
              Host Panel
            </span>
            <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-200">
              v{getAppVersion().name} (code {getAppVersion().code})
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                !cloudEnabled
                  ? 'bg-amber-500/20 text-amber-300'
                  : !online
                    ? 'bg-orange-500/20 text-orange-300'
                    : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {!cloudEnabled ? (
                <HardDrive className="h-3 w-3" />
              ) : !online ? (
                <WifiOff className="h-3 w-3" />
              ) : (
                <Wifi className="h-3 w-3" />
              )}
              {!cloudEnabled
                ? 'Local Storage'
                : !online
                  ? `Cloud • Offline${pendingCount > 0 ? ` • ${pendingCount} waiting` : ''}`
                  : pendingCount > 0
                    ? `Cloud • ${pendingCount} waiting`
                    : 'Cloud • Online'}
            </span>
          </div>
          <h2 className="mt-1 text-lg font-bold sm:text-xl">
            Nihongo Mock Test — Admin Console
          </h2>
          <p className="text-xs text-slate-300">
            Monitor student sign-ups, exam attempts, marksheets, and manage NAT/JLPT questions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Sync
          </button>
          <button
            type="button"
            onClick={onExitHost}
            className="rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            Student View
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 shadow-sm">
          {toast}
        </div>
      )}

      {pendingPaymentsCount > 0 && tab !== 'payments' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-3 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
            <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-amber-500 px-1 text-[11px] font-bold text-white">
              {pendingPaymentsCount}
            </span>
            নতুন premium payment approval-এর অপেক্ষায় আছে — Approve করলেই exam unlock হবে।
          </div>
          <button
            type="button"
            onClick={() => setTab('payments')}
            className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700"
          >
            Approve করুন →
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
        {(
          [
            { id: 'overview', label: 'Overview', icon: Layers },
            { id: 'students', label: `Students (${totalStudents})`, icon: Users },
            { id: 'results', label: `Exam Results (${totalAttempts})`, icon: Award },
            { id: 'exams', label: `Exams & Questions (${exams.length})`, icon: BookOpen },
            { id: 'daily', label: 'Daily Study & Exam', icon: CalendarDays },
            { id: 'therapy', label: 'Picture Therapy (JFT A2)', icon: ImageIcon },
            {
              id: 'payments',
              label: `Payments${pendingPaymentsCount > 0 ? ` (${pendingPaymentsCount})` : ''}`,
              icon: CreditCard,
            },
            {
              id: 'notifications',
              label: `Alerts${unreadEvents > 0 ? ` (${unreadEvents})` : ''}`,
              icon: Bell,
            },
            { id: 'chat', label: 'Group Chat (N5/N4)', icon: MessageCircle },
            { id: 'settings', label: 'Settings & Cloud', icon: Settings },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Signed-up Students</div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">{totalStudents}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Exams Submitted</div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">{totalAttempts}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Pass Rate</div>
              <div className="mt-1 text-2xl font-extrabold text-emerald-600">{passRate}%</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Average Score</div>
              <div className="mt-1 text-2xl font-extrabold text-red-600">{avgScore} / 180</div>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            {/* Recent Sign-ups */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Recent Sign-ups</h3>
                <button
                  type="button"
                  onClick={() => setTab('students')}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  View all
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {students
                  .filter((s) => s.role === 'student')
                  .slice(0, 5)
                  .map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="flex items-center gap-3">
                        {s.photoUrl ? (
                          <img
                            src={s.photoUrl}
                            alt={s.fullName}
                            className="h-10 w-10 rounded-full border border-slate-200 object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">
                            {s.fullName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div className="text-xs font-bold text-slate-900">{s.fullName}</div>
                          <div className="text-[11px] text-slate-500">
                            {s.email} • {s.phone}
                          </div>
                        </div>
                      </div>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                        {s.examineeNumber}
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            {/* Recent Exam Results */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Recent Exam Submissions</h3>
                <button
                  type="button"
                  onClick={() => setTab('results')}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  View all
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {attempts.slice(0, 5).map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-2 py-2.5"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">{a.studentName}</div>
                      <div className="text-[11px] text-slate-500">{a.examTitle}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {a.totalScore}/{a.totalMax}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          a.passed
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {a.passed ? 'PASS' : 'FAIL'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onViewMarksheet(a)}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Marksheet
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: STUDENTS DIRECTORY */}
      {tab === 'students' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="relative min-w-[240px] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder="Search by name, email, phone, examinee number, batch..."
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs focus:border-red-500 focus:outline-none"
              />
            </div>
            <div className="text-xs font-semibold text-slate-600">
              Showing {filteredStudents.length} registered students
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredStudents.map((stu) => {
              const stuAttempts = attempts.filter((a) => a.studentId === stu.id);
              const bestScore =
                stuAttempts.length > 0
                  ? Math.max(...stuAttempts.map((a) => a.totalScore))
                  : null;
              const isActiveNow = onlineUserIds.has(stu.id);
              const lastSeenMs = onlineUserTimes.get(stu.id);
              const lastActiveText = isActiveNow
                ? 'Active now'
                : lastSeenMs
                  ? `Last seen ${formatLastSeen(lastSeenMs)}`
                  : 'Never seen';
              return (
                <div
                  key={stu.id}
                  onClick={() => setSelectedStudent(stu)}
                  className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-red-300 hover:shadow-md"
                >
                  <div className="flex items-start gap-3">
                    <div className="relative shrink-0">
                      {stu.photoUrl ? (
                        <img
                          src={stu.photoUrl}
                          alt={stu.fullName}
                          className="h-14 w-12 rounded-lg border border-slate-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-14 w-12 items-center justify-center rounded-lg bg-slate-100 text-sm font-bold text-slate-500">
                          {stu.fullName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span
                        className={`absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full border-2 border-white ${isActiveNow ? 'bg-emerald-500' : 'bg-red-500'}`}
                        title={isActiveNow ? 'Active now' : 'Offline'}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <div className="truncate text-sm font-bold text-slate-900">
                          {stu.fullName}
                        </div>
                        <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${isActiveNow ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${isActiveNow ? 'bg-emerald-500' : 'bg-red-500'}`} />
                          {isActiveNow ? 'Active now' : lastActiveText}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] font-semibold text-red-600">
                        ID: {stu.examineeNumber}
                      </div>
                      <div className="mt-1 truncate text-xs text-slate-600">{stu.email}</div>
                      <div className="text-xs text-slate-600">{stu.phone}</div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px]">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                      {stu.targetLevel}
                      {stu.batchName ? ` • ${stu.batchName}` : ''}
                    </span>
                    <span className="font-semibold text-slate-700">
                      Exams: {stuAttempts.length}
                      {bestScore !== null ? ` • Best: ${bestScore}/180` : ''}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Student Detail Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="relative">
                  {selectedStudent.photoUrl ? (
                    <img
                      src={selectedStudent.photoUrl}
                      alt={selectedStudent.fullName}
                      className="h-16 w-14 rounded-lg border border-slate-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-14 items-center justify-center rounded-lg bg-slate-100 font-bold text-slate-500">
                      {selectedStudent.fullName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <span
                    className={`absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full border-2 border-white ${onlineUserIds.has(selectedStudent.id) ? 'bg-emerald-500' : 'bg-red-500'}`}
                    title={onlineUserIds.has(selectedStudent.id) ? 'Active now' : 'Offline'}
                  />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      {selectedStudent.fullName}
                    </h3>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${onlineUserIds.has(selectedStudent.id) ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${onlineUserIds.has(selectedStudent.id) ? 'bg-emerald-500' : 'bg-red-500'}`} />
                      {onlineUserIds.has(selectedStudent.id) ? 'Active now' : 'Offline'}
                    </span>
                  </div>
                  <div className="font-mono text-xs font-semibold text-red-600">
                    Examinee No: {selectedStudent.examineeNumber}
                  </div>
                  <div className="text-xs text-slate-500">
                    Joined {new Date(selectedStudent.createdAt).toLocaleString()}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
              <div>
                <span className="text-slate-500">Email:</span>{' '}
                <span className="font-semibold text-slate-900">{selectedStudent.email}</span>
              </div>
              <div>
                <span className="text-slate-500">Phone:</span>{' '}
                <span className="font-semibold text-slate-900">{selectedStudent.phone}</span>
              </div>
              <div>
                <span className="text-slate-500">Target Level:</span>{' '}
                <span className="font-semibold text-slate-900">{selectedStudent.targetLevel}</span>
              </div>
              <div>
                <span className="text-slate-500">Batch:</span>{' '}
                <span className="font-semibold text-slate-900">
                  {selectedStudent.batchName || '—'}
                </span>
              </div>
            </div>

            <div className="mt-4">
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                Exam History
              </h4>
              <div className="space-y-2">
                {attempts.filter((a) => a.studentId === selectedStudent.id).length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                    This student has not taken any exams yet.
                  </p>
                ) : (
                  attempts
                    .filter((a) => a.studentId === selectedStudent.id)
                    .map((a) => (
                      <div
                        key={a.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3"
                      >
                        <div>
                          <div className="text-xs font-bold text-slate-900">{a.examTitle}</div>
                          <div className="text-[11px] text-slate-500">
                            {new Date(a.submittedAt).toLocaleString()} • Knowledge{' '}
                            {a.knowledgeScore}/{a.knowledgeMax} • Listening {a.listeningScore}/
                            {a.listeningMax}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-slate-900">
                            {a.totalScore}/{a.totalMax}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              a.passed
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {a.passed ? 'PASS' : 'FAIL'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStudent(null);
                              onViewMarksheet(a);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Marksheet
                          </button>
                        </div>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: EXAM RESULTS */}
      {tab === 'results' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="relative min-w-[220px] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={resultQuery}
                onChange={(e) => setResultQuery(e.target.value)}
                placeholder="Search student, examinee#, exam title..."
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs focus:border-red-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={resultStatusFilter}
                onChange={(e) => setResultStatusFilter(e.target.value as 'all' | 'pass' | 'fail')}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700"
              >
                <option value="all">All Results</option>
                <option value="pass">Passed Only</option>
                <option value="fail">Failed Only</option>
              </select>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Export CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Exam</th>
                  <th className="px-4 py-3 text-center">Knowledge</th>
                  <th className="px-4 py-3 text-center">Listening</th>
                  <th className="px-4 py-3 text-center">Total</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3">Submitted</th>
                  <th className="px-4 py-3 text-right">Marksheet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAttempts.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{a.studentName}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {a.examineeNumber} • {a.studentPhone}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800">{a.examTitle}</div>
                      <div className="text-[11px] text-slate-500">
                        {a.examFormat} • {a.examLevel}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center font-mono font-semibold text-slate-800">
                      {a.knowledgeScore}/{a.knowledgeMax}
                    </td>
                    <td className="px-4 py-3 text-center font-mono font-semibold text-slate-800">
                      {a.listeningScore}/{a.listeningMax}
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-sm font-extrabold text-slate-900">
                      {a.totalScore}/{a.totalMax}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {a.passed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          PASS
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
                          <XCircle className="h-3 w-3" />
                          FAIL
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-500">
                      {new Date(a.submittedAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onViewMarksheet(a)}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                      >
                        <Download className="h-3.5 w-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: EXAMS & QUESTIONS BUILDER */}
      {tab === 'exams' && (
        <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
          {/* Left Exam List */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Mock Exams</h3>
              <button
                type="button"
                onClick={handleCreateBlankExam}
                className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
              >
                <Plus className="h-3.5 w-3.5" />
                New Exam
              </button>
            </div>

            <div className="space-y-2">
              {exams.map((exam) => {
                const selected = activeExam?.id === exam.id;
                return (
                  <div
                    key={exam.id}
                    onClick={() => setActiveExamId(exam.id)}
                    className={`cursor-pointer rounded-xl border p-3 transition ${
                      selected
                        ? 'border-red-500 bg-red-50/50'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {exam.format}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              exam.published
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {exam.published ? 'Published' : 'Draft'}
                          </span>
                        </div>
                        <div className="mt-1 text-xs font-bold text-slate-900">{exam.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {exam.level} • {exam.questions.length} Questions
                        </div>
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingExam(exam);
                          }}
                          className="rounded p-1 text-slate-500 hover:bg-white hover:text-slate-900"
                          title="Edit exam"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            await deleteExam(exam.id);
                            await onRefresh();
                            notify('Deleted exam.');
                          }}
                          className="rounded p-1 text-slate-400 hover:bg-white hover:text-red-600"
                          title="Delete exam"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Question Manager for Selected Exam */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            {activeExam ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Questions: {activeExam.title}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Pass Marks: {activeExam.overallPassMark}/{activeExam.maxScoreKnowledge + activeExam.maxScoreListening} (Knowledge {activeExam.passMarkKnowledge}, Listening {activeExam.passMarkListening})
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={qCategoryFilter}
                      onChange={(e) => setQCategoryFilter(e.target.value)}
                      className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                    >
                      <option value="all">All Categories ({activeExam.questions.length})</option>
                      {N5_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.questionNoLabel} {c.questionNameJp}
                        </option>
                      ))}
                    </select>
                    <a
                      href="https://sbreyyxtlsnpxswjecsw.supabase.co/storage/v1/object/public/app-apk/nmt-questions-template-nat-n5-67.csv"
                      target="_blank"
                      rel="noopener noreferrer"
                      download="nmt-questions-template-nat-n5-67.csv"
                      onClick={(e) => {
                        // Keep local generation as a best-effort; the direct link is the reliable path.
                        e.preventDefault();
                        void downloadCsvTemplate();
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      CSV Template
                    </a>
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">
                      <Upload className="h-3.5 w-3.5" />
                      Import CSV
                      <input type="file" accept=".csv,text/csv" className="hidden" onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) await handleImportCsv(activeExam, f);
                        e.currentTarget.value = '';
                      }} />
                    </label>
                    <button
                      type="button"
                      onClick={() => handleCreateBlankQuestion(activeExam)}
                      className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Question
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                  <span className="font-bold">Furigana:</span> type{' '}
                  <code className="rounded bg-white px-1">{'{漢字|かんじ}'}</code>,{' '}
                  <code className="rounded bg-white px-1">漢字[かんじ]</code> or{' '}
                  <code className="rounded bg-white px-1">漢字(かんじ)</code> in any question,
                  option or passage field. The reading is shown small above the kanji.
                </div>

                <div className="space-y-2.5">
                  {activeExam.questions
                    .filter((q) => qCategoryFilter === 'all' || q.categoryId === qCategoryFilter)
                    .sort((a, b) => a.orderIndex - b.orderIndex)
                    .map((q, idx) => {
                      const cat = N5_CATEGORIES.find((c) => c.id === q.categoryId);
                      return (
                        <div
                          key={q.id}
                          className="rounded-xl border border-slate-200 p-3.5 hover:border-slate-300"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  #{idx + 1}
                                </span>
                                <span className="rounded bg-red-50 px-2 py-0.5 font-jp text-[10px] font-semibold text-red-700">
                                  {cat?.questionNoLabel} {cat?.questionNameJp}
                                </span>
                                {(q.audioUrl || q.ttsScript) && (
                                  <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                                    <Volume2 className="h-3 w-3" />
                                    {q.audioUrl ? 'MP3/Audio' : 'JP Voice'}
                                  </span>
                                )}
                                {q.imageUrl && (
                                  <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                                    <ImageIcon className="h-3 w-3" />
                                    Image
                                  </span>
                                )}
                              </div>
                              <div className="font-jp text-xs font-semibold text-slate-900">
                                <FuriganaText text={q.prompt} />
                              </div>
                              <div className="flex flex-wrap gap-2 pt-1 font-jp text-[11px] text-slate-600">
                                {q.options.map((o, oi) => (
                                  <span
                                    key={oi}
                                    className={`rounded px-1.5 py-0.5 ${
                                      oi === q.correctIndex
                                        ? 'bg-emerald-100 font-bold text-emerald-800'
                                        : 'bg-slate-100'
                                    }`}
                                  >
                                    {oi + 1}. <FuriganaText text={o} />
                                  </span>
                                ))}
                              </div>
                            </div>

                            <div className="flex shrink-0 gap-1">
                              <button
                                type="button"
                                onClick={() => setEditingQuestion(q)}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteQuestion(activeExam.id, q.id);
                                  await onRefresh();
                                  notify('Deleted question.');
                                }}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </>
            ) : (
              <div className="py-12 text-center text-xs text-slate-500">
                Select or create an exam on the left.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Exam Modal */}
      {editingExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Exam Configuration</h3>
              <button
                type="button"
                onClick={() => setEditingExam(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Exam Title</label>
                <input
                  type="text"
                  value={editingExam.title}
                  onChange={(e) => setEditingExam({ ...editingExam, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Format</label>
                  <select
                    value={editingExam.format}
                    onChange={(e) =>
                      setEditingExam({
                        ...editingExam,
                        format: e.target.value as ExamFormat,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option value="NAT-TEST">NAT-TEST</option>
                    <option value="JLPT">JLPT</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Level</label>
                  <input
                    type="text"
                    value={editingExam.level}
                    onChange={(e) => setEditingExam({ ...editingExam, level: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Test Month &amp; Year (Shown on Marksheet)
                </label>
                <input
                  type="text"
                  value={editingExam.testMonthYearLabel}
                  onChange={(e) =>
                    setEditingExam({ ...editingExam, testMonthYearLabel: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Knowledge Duration (min)
                  </label>
                  <input
                    type="number"
                    value={editingExam.durationMinutesKnowledge}
                    onChange={(e) =>
                      setEditingExam({
                        ...editingExam,
                        durationMinutesKnowledge: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Listening Duration (min)
                  </label>
                  <input
                    type="number"
                    value={editingExam.durationMinutesListening}
                    onChange={(e) =>
                      setEditingExam({
                        ...editingExam,
                        durationMinutesListening: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Overall Pass</label>
                  <input
                    type="number"
                    value={editingExam.overallPassMark}
                    onChange={(e) =>
                      setEditingExam({ ...editingExam, overallPassMark: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Knowledge Pass</label>
                  <input
                    type="number"
                    value={editingExam.passMarkKnowledge}
                    onChange={(e) =>
                      setEditingExam({
                        ...editingExam,
                        passMarkKnowledge: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Listening Pass</label>
                  <input
                    type="number"
                    value={editingExam.passMarkListening}
                    onChange={(e) =>
                      setEditingExam({
                        ...editingExam,
                        passMarkListening: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Access</label>
                  <select
                    value={editingExam.accessType === 'premium' ? 'premium' : 'free'}
                    onChange={(e) => {
                      const accessType = e.target.value === 'premium' ? 'premium' : 'free';
                      setEditingExam({
                        ...editingExam,
                        accessType,
                        priceTaka: accessType === 'premium' ? (editingExam.priceTaka && editingExam.priceTaka > 0 ? editingExam.priceTaka : 20) : 0,
                      });
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option value="free">Free Mock Test (সবাই দিতে পারবে)</option>
                    <option value="premium">Premium Mock Test (৳20)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Price (Taka)</label>
                  <input
                    type="number"
                    min={0}
                    value={editingExam.accessType === 'premium' ? (editingExam.priceTaka ?? 20) : 0}
                    disabled={editingExam.accessType !== 'premium'}
                    onChange={(e) =>
                      setEditingExam({ ...editingExam, priceTaka: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 disabled:bg-slate-100"
                  />
                </div>
                <p className="col-span-2 text-[10px] text-slate-500">
                  Premium mock tests-এর মূল্য ৳20। Payment বিকাশ (bKash) বা নগদ (Nagad) দিয়ে; verified হলেই
                  access অটো আনলক হবে।
                </p>
              </div>

              <label className="flex items-center gap-2 pt-1 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={editingExam.published}
                  onChange={(e) =>
                    setEditingExam({ ...editingExam, published: e.target.checked })
                  }
                />
                Publish exam so students can take it
              </label>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingExam(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveExamForm()}
                  className="rounded-xl bg-red-600 px-5 py-2 font-semibold text-white hover:bg-red-700"
                >
                  Save Exam
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Question Editor Modal */}
      {editingQuestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Question Editor</h3>
              <button
                type="button"
                onClick={() => setEditingQuestion(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-[1fr_90px] gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    NAT/JLPT Category (Maps to Marksheet Row)
                  </label>
                  <select
                    value={editingQuestion.categoryId}
                    onChange={(e) =>
                      setEditingQuestion({ ...editingQuestion, categoryId: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-jp"
                  >
                    {N5_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.sectionLabelJp} — {c.questionNoLabel} {c.questionNameJp}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Order #</label>
                  <input
                    type="number"
                    value={editingQuestion.orderIndex}
                    onChange={(e) =>
                      setEditingQuestion({
                        ...editingQuestion,
                        orderIndex: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Reading Passage / Context (Optional)
                </label>
                <textarea
                  rows={3}
                  value={editingQuestion.passage ?? ''}
                  onChange={(e) =>
                    setEditingQuestion({ ...editingQuestion, passage: e.target.value })
                  }
                  placeholder="Passage এখানে লিখুন। Furigana: 父(ちち) / {父|ちち} / 父[ちち]"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-jp"
                />
                <p className="mt-1 text-[10px] text-slate-500">
                  Passage-এও furigana কাজ করে: <code className="rounded bg-slate-100 px-1">漢字(かんじ)</code>
                </p>
                {editingQuestion.passage?.trim() && (
                  <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Passage Furigana Preview
                    </div>
                    <div className="whitespace-pre-wrap font-jp text-sm leading-relaxed text-slate-800">
                      <FuriganaText text={editingQuestion.passage} />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block font-semibold text-slate-700">Question Prompt *</label>
                  <button
                    type="button"
                    onClick={insertFurigana}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2 py-1 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100"
                    title="Select kanji in the prompt, then tap to add its reading above it"
                  >
                    ふ Furigana
                  </button>
                </div>
                <textarea
                  ref={promptRef}
                  rows={3}
                  value={editingQuestion.prompt}
                  onChange={(e) =>
                    setEditingQuestion({ ...editingQuestion, prompt: e.target.value })
                  }
                  placeholder="きょうは 天気(てんき) が いいです。  (または 天気（てんき）)"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-jp"
                />
                <p className="mt-1 text-[10px] text-slate-500">
                  কান্জির উপর ফুরিগানা: কান্জি সিলেক্ট করে <b>ふ Furigana</b> চাপুন, অথবা সরাসরি{' '}
                  <code className="rounded bg-slate-100 px-1">漢字(かんじ)</code>,{' '}
                  <code className="rounded bg-slate-100 px-1">漢字（かんじ）</code> বা{' '}
                  <code className="rounded bg-slate-100 px-1">{'{漢字|かんじ}'}</code> লিখুন।
                </p>
                {editingQuestion.prompt.trim() && (
                  <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Furigana Preview
                    </div>
                    <div className="whitespace-pre-wrap font-jp text-sm font-semibold leading-relaxed text-slate-900">
                      <FuriganaText text={editingQuestion.prompt} />
                    </div>
                  </div>
                )}
              </div>

              {/* Audio & Image Upload */}
              <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Listening Audio (MP3/WAV/M4A)
                  </label>
                  <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    <Upload className="h-3.5 w-3.5" />
                    {editingQuestion.audioUrl ? 'Replace Audio' : 'Upload Audio File'}
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const dataUrl = await fileToDataUrl(file);
                        setEditingQuestion({ ...editingQuestion, audioUrl: dataUrl });
                      }}
                    />
                  </label>
                  {editingQuestion.audioUrl && (
                    <div className="mt-1 flex items-center justify-between text-[11px] text-emerald-700">
                      <span>Audio attached</span>
                      <button
                        type="button"
                        onClick={() => setEditingQuestion({ ...editingQuestion, audioUrl: '' })}
                        className="text-red-600 underline"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Question Image (Optional — Listening/Visual)
                  </label>
                  <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    <ImageIcon className="h-3.5 w-3.5" />
                    {editingQuestion.imageUrl ? 'Replace Image' : 'Upload Image'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const compressed = await compressImageFile(file, 640, 0.8);
                        setEditingQuestion({ ...editingQuestion, imageUrl: compressed });
                      }}
                    />
                  </label>
                  {editingQuestion.imageUrl && (
                    <div className="mt-1 flex items-center justify-between text-[11px] text-emerald-700">
                      <span>Image attached</span>
                      <button
                        type="button"
                        onClick={() => setEditingQuestion({ ...editingQuestion, imageUrl: '' })}
                        className="text-red-600 underline"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Japanese TTS Script (Used if no audio file is uploaded)
                </label>
                <textarea
                  rows={2}
                  value={editingQuestion.ttsScript ?? ''}
                  onChange={(e) =>
                    setEditingQuestion({ ...editingQuestion, ttsScript: e.target.value })
                  }
                  placeholder="Optional Japanese dialogue to speak aloud automatically..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-jp"
                />
              </div>

              <div className="space-y-2">
                <label className="block font-semibold text-slate-700">
                  Options (Select the radio button for the correct answer)
                </label>
                {[0, 1, 2, 3].map((optIdx) => (
                  <div key={optIdx} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="correctOpt"
                      checked={editingQuestion.correctIndex === optIdx}
                      onChange={() =>
                        setEditingQuestion({
                          ...editingQuestion,
                          correctIndex: optIdx as 0 | 1 | 2 | 3,
                        })
                      }
                    />
                    <span className="w-4 font-bold text-slate-500">{optIdx + 1}.</span>
                    <input
                      type="text"
                      value={editingQuestion.options[optIdx]}
                      onChange={(e) => {
                        const nextOpts = [...editingQuestion.options] as [
                          string,
                          string,
                          string,
                          string,
                        ];
                        nextOpts[optIdx] = e.target.value;
                        setEditingQuestion({ ...editingQuestion, options: nextOpts });
                      }}
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 font-jp"
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingQuestion(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveQuestionForm()}
                  className="rounded-xl bg-red-600 px-5 py-2 font-semibold text-white hover:bg-red-700"
                >
                  Save Question
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: PAYMENTS (approve / reject premium mock payments) */}
      {tab === 'payments' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div>
              <h3 className="text-sm font-bold text-slate-900">💳 Premium Payment Approvals</h3>
              <p className="text-[11px] text-slate-500">
                Student bKash/Nagad Send Money করার পর এখানে payment আসবে। <b>Approve</b> চাপলেই premium exam সাথে সাথে unlock হয়ে যাবে।
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {pendingPaymentsCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold text-amber-800">
                  ⏳ {pendingPaymentsCount} approval অপেক্ষारत
                </span>
              )}
              <button
                type="button"
                onClick={() => void scanSmsAndVerify({ requestPermission: true })}
                className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                {smsScanBusy ? 'Scanning…' : '🔍 Check SMS'}
              </button>
              <button
                type="button"
                onClick={() => void refreshPayments()}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
              >
                {paymentsLoading ? 'Refreshing…' : 'Refresh'}
              </button>
            </div>
          </div>

          {paymentsError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
              {paymentsError}
            </div>
          )}

          {payments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
              এখনো কোনো payment আসেনি। Student premium exam-এ Send Money করে TrxID submit করলে এখানে দেখাবে।
            </div>
          ) : (
            <div className="space-y-2.5">
              {payments.map((pay) => (
                <div
                  key={pay.id}
                  className={`rounded-2xl border p-3.5 shadow-sm ${
                    pay.status === 'pending'
                      ? 'border-amber-300 bg-amber-50/40'
                      : pay.status === 'verified'
                        ? 'border-emerald-200 bg-white'
                        : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">
                        {pay.studentName || pay.studentEmail || 'Student'}
                        <span className="ml-1 font-normal text-slate-500">({pay.studentEmail})</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-600">{pay.examTitle}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700">
                          {pay.provider === 'bkash' ? 'bKash' : 'Nagad'}
                        </span>
                        <span>Sender: <b className="font-mono">{pay.senderPhone}</b></span>
                        <span>TrxID: <b className="font-mono">{pay.transactionId}</b></span>
                        <span>৳{pay.amountTaka}</span>
                        <span>{new Date(pay.createdAt).toLocaleString()}</span>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                        pay.status === 'verified'
                          ? 'bg-emerald-100 text-emerald-800'
                          : pay.status === 'rejected'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {pay.status}
                    </span>
                  </div>

                  {pay.status === 'pending' && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handlePaymentStatus(pay.id, 'verified')}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Approve &amp; Unlock
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePaymentStatus(pay.id, 'rejected')}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-300 px-4 py-2 text-xs font-bold text-red-600 hover:bg-red-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </div>
                  )}
                  {pay.status === 'verified' && (
                    <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approved — student exam access unlocked
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: LIVE HOST ALERTS */}
      {tab === 'notifications' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-red-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Live Host Alerts</h3>
                <p className="text-[11px] text-slate-500">
                  {online
                    ? 'Listening for new sign-ups, exam submissions and exam updates.'
                    : 'Offline — alerts will catch up when the internet returns.'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={markAllHostEventsRead}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
              <button
                type="button"
                onClick={clearHostEvents}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {hostEvents.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No alerts yet. When a student signs up or submits an exam on any connected phone,
                it will appear here.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {hostEvents.map((event) => (
                  <div
                    key={event.id}
                    className={`flex items-start gap-3 px-4 py-3 ${
                      event.read ? '' : 'bg-red-50/40'
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                        event.type === 'signup'
                          ? 'bg-sky-100 text-sky-700'
                          : event.type === 'attempt'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {event.type === 'signup' ? (
                        <Users className="h-4 w-4" />
                      ) : event.type === 'attempt' ? (
                        <Award className="h-4 w-4" />
                      ) : (
                        <BookOpen className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">{event.title}</span>
                        {!event.read && <span className="h-1.5 w-1.5 rounded-full bg-red-600" />}
                        <span className="ml-auto text-[10px] text-slate-400">
                          {new Date(event.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-600">{event.body}</div>
                      {event.type === 'payment' && event.id.startsWith('payment_') && (
                        (() => {
                          const pid = event.id.replace(/^payment_/, '');
                          const pay = payments.find((p) => p.id === pid);
                          if (!pay || pay.status !== 'pending') return null;
                          return (
                            <div className="mt-2 flex gap-2">
                              <button
                                type="button"
                                onClick={() => void handlePaymentStatus(pay.id, 'verified')}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                              >
                                <CheckCheck className="h-3 w-3" /> Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => void handlePaymentStatus(pay.id, 'rejected')}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-300 px-3 py-1.5 text-[11px] font-bold text-red-600 hover:bg-red-50"
                              >
                                <XCircle className="h-3 w-3" /> Reject
                              </button>
                            </div>
                          );
                        })()
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5b: DAILY STUDY & DAILY EXAM */}
      {tab === 'daily' && <DailyPanel exams={exams} />}
      {tab === 'therapy' && <TherapyPanel />}

      {/* TAB 6: GROUP CHAT */}
      {tab === 'chat' && (
        <div className="mx-auto max-w-3xl">
          <ChatView me={me} className="h-[68vh] min-h-[460px]" />
        </div>
      )}

      {/* TAB 7: SETTINGS & CLOUD SETUP */}
      {tab === 'settings' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
            <h3 className="text-sm font-bold text-slate-900">📢 App Update (In-App)</h3>
            <p className="text-[11px] text-slate-500">
              Publish a new APK version. The selected app will show an update message and can
              download + install it from inside the app.
            </p>
            <div className="flex overflow-hidden rounded-xl border border-slate-200">
              {(['student', 'host'] as const).map((target) => (
                <button
                  key={target}
                  type="button"
                  onClick={() => setRelTarget(target)}
                  className={`flex-1 px-3 py-2 text-[11px] font-bold ${
                    relTarget === target
                      ? 'bg-red-600 text-white'
                      : 'bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {target === 'student' ? 'Student App' : 'Host Panel App'}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Version code</label>
                <input type="number" value={relVersionCode} onChange={(e) => setRelVersionCode(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Version name</label>
                <input type="text" value={relVersionName} onChange={(e) => setRelVersionName(e.target.value)} placeholder="e.g. 2.4" className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">APK Download URL</label>
              <input type="text" value={relApkUrl} onChange={(e) => setRelApkUrl(e.target.value)} placeholder="Upload an APK below or paste a public link" className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-[11px]" />
              <label className={`mt-2 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-red-300 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700 hover:bg-red-100 ${uploadingApk ? 'opacity-60 pointer-events-none' : ''}`}>
                <input
                  type="file"
                  accept=".apk,application/vnd.android.package-archive"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    void handleUploadApkFile(f);
                    e.currentTarget.value = '';
                  }}
                />
                {uploadingApk ? 'Uploading APK…' : '📤 Upload APK file from phone'}
              </label>
              <p className="mt-1 text-[10px] text-slate-500">
                Uploaded APK is stored in Supabase Storage and the public link is filled automatically.
              </p>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Release notes</label>
              <textarea rows={3} value={relNotes} onChange={(e) => setRelNotes(e.target.value)} placeholder="What's new..." className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <label className="flex items-center gap-2 font-medium text-slate-700">
              <input type="checkbox" checked={relForce} onChange={(e) => setRelForce(e.target.checked)} />
              Force update (block app until updated)
            </label>
            <button type="button" disabled={publishingRelease} onClick={() => void handlePublishRelease()} className="w-full rounded-xl bg-red-600 px-4 py-2.5 font-bold text-white hover:bg-red-700 disabled:opacity-50">
              {publishingRelease
                ? 'Publishing...'
                : relTarget === 'host'
                  ? 'Publish Host Update'
                  : 'Publish Update'}
            </button>
            {relTarget === 'student' && releases.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <div className="mb-1 font-semibold text-slate-700">Recent student releases</div>
                <div className="space-y-1">
                  {releases.slice(0,3).map((r) => (
                    <div key={r.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-2 py-1.5 text-[11px]">
                      <span className="font-medium text-slate-800">v{r.versionName} (code {r.versionCode}) {r.forceUpdate ? '• forced' : ''}</span>
                      <span className="text-slate-400">{new Date(r.publishedAt).toLocaleDateString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
            <h3 className="text-sm font-bold text-slate-900">💳 Premium Payments (৳20 • bKash / Nagad)</h3>
            <p className="text-[11px] text-slate-500">
              Premium mock tests cost ৳20. Students pay by bKash/Nagad and get automatic access when
              the payment is verified. Without a merchant account, <b>SMS auto-verify</b> reads your
              phone's incoming bKash/Nagad payment SMS and matches TrxID + payment → verified.
              Merchant webhook + manual verify also supported.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">bKash (বিকাশ) Number</label>
                <input
                  type="text"
                  value={settingsDraft.paymentBkashNumber ?? ''}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, paymentBkashNumber: e.target.value })
                  }
                  placeholder="01XXXXXXXXX"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Nagad (নগদ) Number</label>
                <input
                  type="text"
                  value={settingsDraft.paymentNagadNumber ?? ''}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, paymentNagadNumber: e.target.value })
                  }
                  placeholder="01XXXXXXXXX"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Payment instructions (shown to students)</label>
              <textarea
                rows={2}
                value={settingsDraft.paymentInstructions ?? ''}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, paymentInstructions: e.target.value })
                }
                placeholder="Send Money করে Transaction ID দিন। Reference-এ exam name লিখুন।"
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Payment webhook secret (auto-verification)</label>
              <input
                type="text"
                value={settingsDraft.paymentWebhookSecret ?? ''}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, paymentWebhookSecret: e.target.value })
                }
                placeholder="Shared secret for bKash/Nagad webhook"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-[11px]"
              />
              <p className="mt-1 text-[10px] text-slate-500">
                bKash/Nagad merchant webhook-এ <code>payment_webhook</code> RPC-তে এই secret পাঠাবেন।
                Verified payment → automatic access।
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  await saveHostSettingsCloud(settingsDraft);
                  onSettingsChange(settingsDraft);
                  notify('Payment settings saved.');
                } catch (err) {
                  alert(err instanceof Error ? err.message : 'Could not save settings.');
                }
              }}
              className="rounded-xl bg-amber-600 px-4 py-2 font-semibold text-white hover:bg-amber-700"
            >
              Save Payment Settings
            </button>

            <div className="space-y-1.5 border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-slate-700">Payments received</div>
                {pendingPaymentsCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    ⏳ {pendingPaymentsCount} অপেক্ষारत
                  </span>
                )}
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => void scanSmsAndVerify({ requestPermission: true })} className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-100">
                    {smsScanBusy ? 'Scanning…' : '🔍 Check SMS'}
                  </button>
                  <button type="button" onClick={() => void refreshPayments()} className="rounded-lg border border-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-50">
                    {paymentsLoading ? 'Refreshing…' : 'Refresh'}
                  </button>
                </div>
              </div>
              {payments.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  {paymentsError ? paymentsError : 'No payments yet.'}
                </p>
              ) : (
                payments.slice(0, 30).map((pay) => (
                  <div key={pay.id} className="rounded-xl border border-slate-100 bg-slate-50 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate font-bold text-slate-800">{pay.studentName || pay.studentEmail || 'Student'} • {pay.examTitle}</div>
                        <div className="text-[10px] text-slate-500">
                          {pay.provider === 'bkash' ? 'bKash' : 'Nagad'} • {pay.senderPhone} • TrxID:{' '}
                          <span className="font-mono">{pay.transactionId}</span> • ৳{pay.amountTaka}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          pay.status === 'verified'
                            ? 'bg-emerald-100 text-emerald-800'
                            : pay.status === 'rejected'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {pay.status}
                      </span>
                    </div>
                    {pay.status === 'pending' && (
                      <div className="mt-1.5 flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handlePaymentStatus(pay.id, 'verified')}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-emerald-700"
                        >
                          Verify &amp; Grant Access
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePaymentStatus(pay.id, 'rejected')}
                          className="rounded-lg border border-red-300 px-2.5 py-1 text-[10px] font-bold text-red-600 hover:bg-red-50"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
            <h3 className="text-sm font-bold text-slate-900">
              Marksheet Organization &amp; Security
            </h3>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Host Organization (Japanese)
              </label>
              <input
                type="text"
                value={settingsDraft.hostOrganizationJp}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, hostOrganizationJp: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-jp"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Host Organization (English)
              </label>
              <input
                type="text"
                value={settingsDraft.hostOrganizationEn}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, hostOrganizationEn: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Red Square Hanko Stamp Text (Up to 9 chars)
              </label>
              <input
                type="text"
                value={settingsDraft.sealText}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, sealText: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-jp"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Website QR URL</label>
                <input
                  type="text"
                  value={settingsDraft.websiteUrl}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, websiteUrl: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Study Guide QR URL
                </label>
                <input
                  type="text"
                  value={settingsDraft.studyGuideUrl}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, studyGuideUrl: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 font-semibold text-slate-700">
                <Lock className="h-3.5 w-3.5" />
                Host Panel PIN (Default: 2026)
              </label>
              <input
                type="text"
                value={settingsDraft.hostPin}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, hostPin: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
              />
            </div>

            <button
              type="button"
              onClick={async () => {
                try {
                  await saveHostSettingsCloud(settingsDraft);
                  onSettingsChange(settingsDraft);
                  notify('Host settings saved to cloud.');
                } catch (err) {
                  alert(err instanceof Error ? err.message : 'Could not save settings.');
                }
              }}
              className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800"
            >
              Save Marksheet Settings
            </button>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">Cloud Sync &amp; Host Alerts</h3>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                  !cloudEnabled
                    ? 'bg-slate-100 text-slate-600'
                    : online
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-amber-100 text-amber-700'
                }`}
              >
                {!cloudEnabled ? (
                  <HardDrive className="h-3 w-3" />
                ) : online ? (
                  <Wifi className="h-3 w-3" />
                ) : (
                  <WifiOff className="h-3 w-3" />
                )}
                {!cloudEnabled ? 'Local storage' : online ? 'Online' : 'Offline'}
              </span>
            </div>

            <p className="leading-relaxed text-slate-600">
              Connect one free Supabase project so every phone sees the same students, exams and
              results. New sign-ups and submissions appear here automatically — even while you are
              on the Student View.
            </p>

            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <input
                type="checkbox"
                checked={hostDevice}
                onChange={(e) => onHostDeviceChange(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <span className="flex items-center gap-1 font-semibold text-slate-800">
                  <Smartphone className="h-3.5 w-3.5" />
                  Receive live alerts on this phone
                </span>
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  This marks the phone as the host device and enables notifications for new
                  sign-ups and exam results.
                </span>
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
              <div>
                <div className="font-semibold text-slate-800">
                  {pendingCount > 0
                    ? `${pendingCount} change${pendingCount === 1 ? '' : 's'} waiting to sync`
                    : 'Everything on this phone is synced'}
                </div>
                <div className="text-[11px] text-slate-500">
                  {lastSyncAt
                    ? `Last sync: ${new Date(lastSyncAt).toLocaleString()}`
                    : 'No sync yet'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onSyncNow()}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Sync now
              </button>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">Supabase Project URL</label>
              <input
                type="text"
                placeholder="https://xxxxx.supabase.co"
                value={settingsDraft.supabaseUrl}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, supabaseUrl: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">Supabase Anon Key</label>
              <input
                type="password"
                placeholder="eyJhbGciOiJI..."
                value={settingsDraft.supabaseAnonKey}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, supabaseAnonKey: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={testingCloud}
                onClick={() => void handleTestCloud()}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {testingCloud ? 'Testing...' : 'Test connection'}
              </button>
              <button
                type="button"
                onClick={() => void handleConnectCloud()}
                className="rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700"
              >
                Connect &amp; Sync
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const count = await seedSampleExamsToSupabase();
                    await onRefresh();
                    notify(`Uploaded ${count} sample exams to Supabase!`);
                  } catch (err) {
                    notify(err instanceof Error ? err.message : 'Seed failed.');
                  }
                }}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50"
              >
                Seed sample exams
              </button>
            </div>

            {cloudTest && (
              <div
                className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${
                  cloudTest.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {cloudTest.message}
              </div>
            )}

            {cloudEnabled && setupCode && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-emerald-900">Student setup code</div>
                  <button
                    type="button"
                    onClick={() => void handleCopySetupCode()}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-emerald-700"
                  >
                    <Copy className="h-3 w-3" />
                    {copiedCode ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-emerald-800">
                  Send this to students. On their phone: Sign In → Connect to Center → paste the
                  code. They will then see the same exams and send results to your panel.
                </p>
                <textarea
                  readOnly
                  rows={2}
                  value={setupCode}
                  onFocus={(e) => e.currentTarget.select()}
                  className="mt-2 w-full rounded-lg border border-emerald-200 bg-white px-2 py-1.5 font-mono text-[10px] text-slate-600"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
