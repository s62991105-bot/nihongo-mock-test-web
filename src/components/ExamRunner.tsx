import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Grid,
  Send,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { N5_CATEGORIES } from '../types/exam';
import type { Exam, ExamAttempt, StudentProfile } from '../types/exam';
import { submitExamAttempt } from '../services/dataService';
import { ListeningPlayer } from './ListeningPlayer';
import { FuriganaText } from './FuriganaText';
import { ZoomableImage } from './ZoomableImage';
import { OnceListeningPlayer } from './OnceListeningPlayer';

const MONDAI_NUM: Record<string, string> = {
  '問題1': '１',
  '問題2': '２',
  '問題3': '３',
  '問題4': '４',
  '問題5': '５',
  '問題6': '６',
};

const CATEGORY_INSTRUCTION: Record<string, string> = {
  vocab_1:
    '＿＿＿の ことばは ひらがなで どうかきますか。1・2・3・4から いちばん いいものを ひとつ えらんでください。',
  vocab_2:
    '＿＿＿の ことばは ひらがなで どうかきますか。1・2・3・4から いちばん いいものを ひとつ えらんでください。',
  vocab_3:
    '（　　）に 何[なに]を 入[い]れますか。1・2・3・4から いちばん いいものを ひとつ えらんでください。',
  vocab_4:
    '＿＿＿の ぶんと だいたい 同[おな]じ 意味[いみ]の ぶんが あります。1・2・3・4から いちばん いいものを ひとつ えらんでください。',
  grammar_1:
    '（　　）に 何[なに]を 入[い]れますか。1・2・3・4から いちばん いいものを 一[ひと]つ えらんでください。',
  grammar_2:
    '＿＿＿の ところに 何[なに]を 入[い]れますか。1・2・3・4から いちばん いいものを 一[ひと]つ えらんでください。',
  grammar_3:
    '文章[ぶんしょう]を 読[よ]んで、（　　）に 何[なに]を 入[い]れますか。1・2・3・4から いちばん いいものを 一[ひと]つ えらんでください。',
  reading_4:
    '文章[ぶんしょう]を 読[よ]んで、下[した]の 質問[しつもん]に 答[こた]えてください。答[こた]えは 1・2・3・4から いちばん いいものを 一[ひと]つ えらんでください。',
  reading_5:
    '文章[ぶんしょう]を 読[よ]んで、下[した]の 質問[しつもん]に 答[こた]えてください。答[こた]えは 1・2・3・4から いちばん いいものを 一[ひと]つ えらんでください。',
  reading_6:
    '左[ひだり]の ページを 見[み]て、下[した]の 質問[しつもん]に 答[こた]えてください。答[こた]えは 1・2・3・4から いちばん いいものを 一[ひと]つ えらんでください。',
  listening_1:
    'はじめに しつもんを 聞[き]いてください。それから はなしを 聞[き]いて、1・2・3・4から いちばん いいものを 一[ひと]つ えらんでください。',
  listening_2:
    'はじめに しつもんを 聞[き]いてください。それから はなしを 聞[き]いて、1・2・3・4から いちばん いいものを 一[ひと]つ えらんでください。',
  listening_3:
    'えを 見[み]ながら しつもんを 聞[き]いてください。やじるし（→）の 人[ひと]は 何[なん]と 言[い]いますか。1・2・3から いちばん いいものを 一[ひと]つ えらんでください。',
  listening_4:
    'これから なにか 言[い]います。1・2・3から いちばん いい こたえを 一[ひと]つ えらんでください。',
};

const EXAM_SESSION_KEY = 'nmt_exam_session_v1';

interface SavedExamSession {
  examId: string;
  studentId: string;
  startedAt: number;
  answers: Record<string, number>;
  flagged: Record<string, boolean>;
  currentIdx: number;
}

function readSavedExamSession(): SavedExamSession | null {
  try {
    const raw = localStorage.getItem(EXAM_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedExamSession;
    if (!parsed.examId || typeof parsed.startedAt !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

interface ExamRunnerProps {
  exam: Exam;
  student: StudentProfile;
  onComplete: (attempt: ExamAttempt) => Promise<void>;
  onCancel: () => void;
}

export function ExamRunner({ exam, student, onComplete, onCancel }: ExamRunnerProps) {
  const CATEGORY_ORDER: Record<string, number> = {
    vocab_1: 1, vocab_2: 2, vocab_3: 3, vocab_4: 4,
    grammar_1: 5, grammar_2: 6, grammar_3: 7,
    reading_1: 8, reading_2: 9, reading_3: 10, reading_4: 11, reading_5: 12, reading_6: 13,
    listening_1: 14, listening_2: 15, listening_3: 16, listening_4: 17,
  };
  const orderedQuestions = useMemo(
    () =>
      [...exam.questions].sort((a, b) => {
        const ca = CATEGORY_ORDER[a.categoryId] ?? 999;
        const cb = CATEGORY_ORDER[b.categoryId] ?? 999;
        if (ca !== cb) return ca - cb;
        return (a.orderIndex ?? 0) - (b.orderIndex ?? 0);
      }),
    [exam.questions]
  );

  const totalDurationSec =
    (exam.durationMinutesKnowledge + exam.durationMinutesListening) * 60;

  const savedSession = useMemo(() => {
    const saved = readSavedExamSession();
    return saved && saved.examId === exam.id && saved.studentId === student.id ? saved : null;
  }, [exam.id, student.id]);

  const [startedAt] = useState(() => savedSession?.startedAt ?? Date.now());
  const [currentIdx, setCurrentIdx] = useState(() =>
    Math.min(savedSession?.currentIdx ?? 0, Math.max(0, orderedQuestions.length - 1))
  );
  const [answers, setAnswers] = useState<Record<string, number>>(
    () => savedSession?.answers ?? {}
  );
  const [flagged, setFlagged] = useState<Record<string, boolean>>(
    () => savedSession?.flagged ?? {}
  );
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.ceil((startedAt + totalDurationSec * 1000 - Date.now()) / 1000))
  );
  const [showNavGrid, setShowNavGrid] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const secondsLeftRef = useRef(secondsLeft);
  secondsLeftRef.current = secondsLeft;
  const submittingRef = useRef(false);

  const currentQuestion = orderedQuestions[currentIdx];
  const firstListeningIdx = orderedQuestions.findIndex((q) => q.categoryId.startsWith('listening'));
  const isListeningQuestion = currentQuestion?.categoryId.startsWith('listening') ?? false;
  const listeningAudioUrls = Array.from(
    new Set(
      orderedQuestions
        .filter((q) => q.categoryId.startsWith('listening') && q.audioUrl)
        .map((q) => q.audioUrl as string)
    )
  );
  // Shared full-section listening: all listening questions use one full audio track,
  // or only the first listening question carries the track.
  const listeningAudioUrl = listeningAudioUrls.length === 1 ? listeningAudioUrls[0] : undefined;
  const isListeningSection = firstListeningIdx >= 0 && currentIdx >= firstListeningIdx;

  const categoryMeta = useMemo(
    () => N5_CATEGORIES.find((c) => c.id === currentQuestion?.categoryId),
    [currentQuestion?.categoryId]
  );

  // Keep the attempt on the phone so an accidental exit, a phone call or the
  // Android task switcher does not erase answers or give extra time.
  useEffect(() => {
    try {
      localStorage.setItem(
        EXAM_SESSION_KEY,
        JSON.stringify({
          examId: exam.id,
          studentId: student.id,
          startedAt,
          answers,
          flagged,
          currentIdx,
        } satisfies SavedExamSession)
      );
    } catch {
      // ignore storage errors
    }
  }, [exam.id, student.id, startedAt, answers, flagged, currentIdx]);

  const handleFinalizeSubmit = useCallback(async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const attempt = await submitExamAttempt({
        examId: exam.id,
        answers: answersRef.current,
        durationSpentSeconds: Math.max(1, totalDurationSec - secondsLeftRef.current),
      });
      localStorage.removeItem(EXAM_SESSION_KEY);
      await onComplete(attempt);
    } catch (err) {
      submittingRef.current = false;
      setSubmitting(false);
      alert(err instanceof Error ? err.message : 'Could not submit exam. Please check your internet and try again.');
      return;
    }
  }, [exam.id, onComplete, totalDurationSec]);

  // Wall-clock timer: backgrounding the app no longer pauses the exam.
  useEffect(() => {
    const tick = () => {
      const left = Math.max(
        0,
        Math.ceil((startedAt + totalDurationSec * 1000 - Date.now()) / 1000)
      );
      setSecondsLeft(left);
      if (left <= 0) void handleFinalizeSubmit();
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [startedAt, totalDurationSec, handleFinalizeSubmit]);

  if (!currentQuestion) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
        <h3 className="mt-2 text-lg font-bold text-slate-900">No Questions Found</h3>
        <p className="mt-1 text-sm text-slate-600">
          This exam does not have any questions yet. Ask the Host to add questions.
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
        >
          Back to Dashboard
        </button>
      </div>
    );
  }

  const answeredCount = Object.keys(answers).length;
  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-8">
      {/* Top Sticky Exam Bar */}
      <div className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-md backdrop-blur">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
            title="Exit exam"
          >
            <X className="h-4 w-4" />
          </button>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {exam.format}
              </span>
              <span className="text-xs font-bold text-slate-900 sm:text-sm">{exam.title}</span>
            </div>
            <div className="text-[11px] text-slate-500">
              Question {currentIdx + 1} of {orderedQuestions.length} • Answered {answeredCount}/
              {orderedQuestions.length}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-sm font-bold ${
              secondsLeft < 300 ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-800'
            }`}
          >
            <Clock className="h-4 w-4" />
            {formattedTime}
          </div>

          <button
            type="button"
            onClick={() => setShowNavGrid((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Grid className="h-4 w-4" />
            <span className="hidden sm:inline">Questions</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmSubmit(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-red-700"
          >
            <Send className="h-3.5 w-3.5" />
            Submit
          </button>
        </div>
      </div>

      {/* Question Navigator Grid */}
      {showNavGrid && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>Question Navigator</span>
            <span className="text-slate-500">
              Green = Answered • Amber = Flagged
            </span>
          </div>
          <div className="grid grid-cols-6 gap-2 sm:grid-cols-10">
            {orderedQuestions.map((q, idx) => {
              const isAnswered = answers[q.id] !== undefined;
              const isFlagged = flagged[q.id];
              const isCurrent = idx === currentIdx;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setCurrentIdx(idx);
                    setShowNavGrid(false);
                  }}
                  className={`relative rounded-lg py-2 text-xs font-bold transition ${
                    isCurrent
                      ? 'ring-2 ring-red-600 ring-offset-1 '
                      : ''
                  }${
                    isAnswered
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {idx + 1}
                  {isFlagged && (
                    <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-white" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Submit Confirmation Banner */}
      {confirmSubmit && (
        <div className="rounded-2xl border-2 border-red-200 bg-red-50 p-4 shadow-sm">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h4 className="text-sm font-bold text-red-900">
                Submit Exam &amp; Generate Marksheet?
              </h4>
              <p className="text-xs text-red-700">
                You have answered {answeredCount} out of {orderedQuestions.length} questions.
                {answeredCount < orderedQuestions.length &&
                  ' Unanswered questions will be marked incorrect.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmSubmit(false)}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700"
              >
                Continue Exam
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleFinalizeSubmit()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {submitting ? 'Grading...' : 'Confirm & Finish'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Question Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-jp text-xs font-bold text-white">
              {categoryMeta?.sectionLabelJp ?? '問題'}
            </span>
            <span className="rounded-lg bg-red-50 px-2.5 py-1 font-jp text-xs font-semibold text-red-700">
              {categoryMeta?.questionNoLabel} • {categoryMeta?.questionNameJp}
            </span>
          </div>

          <button
            type="button"
            onClick={() =>
              setFlagged((prev) => ({
                ...prev,
                [currentQuestion.id]: !prev[currentQuestion.id],
              }))
            }
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
              flagged[currentQuestion.id]
                ? 'bg-amber-100 text-amber-800'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Flag className="h-3.5 w-3.5" />
            {flagged[currentQuestion.id] ? 'Flagged' : 'Flag'}
          </button>
        </div>

        {/* Mondai instruction (shown at the start of each mondai segment) */}
        {categoryMeta && (() => {
          const isFirstOfCategory =
            currentIdx === 0 ||
            orderedQuestions[currentIdx - 1]?.categoryId !== currentQuestion.categoryId;
          if (!isFirstOfCategory) return null;
          const mondaiNum = MONDAI_NUM[categoryMeta.questionNoLabel] ?? '';
          const instruction = CATEGORY_INSTRUCTION[currentQuestion.categoryId];
          return (
            <div className="mb-4 rounded-xl border border-red-100 bg-red-50/60 px-4 py-3">
              <div className="font-jp text-sm font-bold text-slate-900">
                もんだい{mondaiNum}（問題{mondaiNum}）
              </div>
              {instruction && (
                <div className="mt-1 whitespace-pre-wrap font-jp text-sm font-bold leading-relaxed text-slate-800">
                  <FuriganaText text={instruction} />
                </div>
              )}
            </div>
          );
        })()}

        {/* Full listening section audio — plays once only; stays mounted across questions */}
        {listeningAudioUrl && <OnceListeningPlayer src={listeningAudioUrl} active={isListeningSection} />}

        {/* Reading Passage if any */}
        {currentQuestion.passage && (
          <div className="mb-4 whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 font-jp text-sm leading-relaxed text-slate-800">
            <FuriganaText text={currentQuestion.passage} />
          </div>
        )}

        {/* Per-question audio only when no shared full listening track exists */}
        {(!isListeningQuestion || !listeningAudioUrl) &&
          (currentQuestion.audioUrl || currentQuestion.ttsScript) && (
            <div className="mb-4">
              <ListeningPlayer
                audioUrl={currentQuestion.audioUrl}
                ttsScript={currentQuestion.ttsScript}
                questionId={currentQuestion.id}
              />
            </div>
          )}

        {/* Illustration image if any — tap to zoom */}
        {currentQuestion.imageUrl && (
          <div className="mb-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
            <ZoomableImage src={currentQuestion.imageUrl} alt="Question visual" />
          </div>
        )}

        {/* Question Prompt (hidden for passage-only items like grammar mondai 3 where no prompt is set) */}
        {currentQuestion.prompt?.trim() && currentQuestion.prompt.trim() !== '（　）' ? (
          <div className="mb-5 whitespace-pre-wrap font-jp text-base font-semibold leading-relaxed text-slate-900 sm:text-lg">
            <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
              {currentIdx + 1}
            </span>
            <FuriganaText text={currentQuestion.prompt} />
          </div>
        ) : null}

        {/* 4 Options */}
        <div className="space-y-2.5">
          {currentQuestion.options.map((opt, idx) => {
            const selected = answers[currentQuestion.id] === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() =>
                  setAnswers((prev) => ({
                    ...prev,
                    [currentQuestion.id]: idx,
                  }))
                }
                className={`flex w-full items-center gap-3 rounded-xl border-2 px-4 py-3.5 text-left font-jp text-sm transition sm:text-base ${
                  selected
                    ? 'border-red-600 bg-red-50/70 font-semibold text-red-950'
                    : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    selected ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {idx + 1}
                </span>
                <span className="flex-1"><FuriganaText text={opt} /></span>
              </button>
            );
          })}
        </div>

        {/* Bottom Prev / Next */}
        <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
          <button
            type="button"
            disabled={currentIdx === 0}
            onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </button>

          {currentIdx < orderedQuestions.length - 1 ? (
            <button
              type="button"
              onClick={() => setCurrentIdx((i) => Math.min(orderedQuestions.length - 1, i + 1))}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmSubmit(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-5 py-2 text-xs font-bold text-white hover:bg-red-700"
            >
              <Send className="h-4 w-4" />
              Finish &amp; Get Marksheet
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
