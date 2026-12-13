import { CheckCircle2, ChevronRight, Image as ImageIcon, Loader2, X, XCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  currentTherapyIndex,
  loadPictureTherapy,
  loadTherapyAnswers,
  saveTherapyAnswer,
  type PictureTherapyData,
  type TherapyAnswerRecord,
} from '../services/pictureTherapyService';
import { getSessionUser } from '../services/dataService';

export function PictureTherapyCard() {
  const [data, setData] = useState<PictureTherapyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [zoom, setZoom] = useState(false);
  const [myAnswers, setMyAnswers] = useState<Record<string, number>>({});

  const student = getSessionUser();
  const studentId = student?.id ?? '';

  // Load + poll so the host's changes reach students without a reload.
  useEffect(() => {
    let active = true;
    const load = async () => {
      const next = await loadPictureTherapy().catch(() => null);
      if (!active) return;
      setData(next);
      setLoading(false);
    };
    void load();
    const poll = window.setInterval(() => void load(), 20000);
    return () => {
      active = false;
      window.clearInterval(poll);
    };
  }, []);

  // Load this student's previous answers so each question can be answered only once.
  useEffect(() => {
    let active = true;
    (async () => {
      if (!studentId) return;
      const answers = await loadTherapyAnswers(studentId).catch(() => ({}));
      if (!active) return;
      const indexes: Record<string, number> = {};
      for (const [qid, rec] of Object.entries(answers as Record<string, TherapyAnswerRecord>)) {
        indexes[qid] = rec.answerIndex;
      }
      setMyAnswers(indexes);
    })();
    return () => {
      active = false;
    };
  }, [studentId]);

  // Tick while automatic rotation is enabled.
  useEffect(() => {
    if (!data || data.autoAdvanceSeconds <= 0) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [data]);

  const baseIndex = useMemo(
    () => (data ? currentTherapyIndex(data, now) : -1),
    [data, now]
  );
  const count = data?.questions.length ?? 0;
  const index = count > 0 ? (baseIndex + offset + count) % count : -1;
  const question = index >= 0 && data ? data.questions[index] : null;

  // Reset browsing offset when the pinned question changes.
  useEffect(() => {
    setOffset(0);
  }, [data?.activeQuestionId, data?.activeSince]);

  // Restore previous answer when returning to an already-answered question.
  useEffect(() => {
    if (question && myAnswers[question.id] !== undefined) {
      setSelected(myAnswers[question.id]);
    } else if (question) {
      setSelected(null);
    }
  }, [question?.id, myAnswers]);

  const alreadyAnswered = question ? myAnswers[question.id] !== undefined : false;
  const correct = Math.min(2, Math.max(0, question?.correctIndex ?? 0));
  const answered = selected !== null || alreadyAnswered;

  // Save the answer when the student picks an option (only if not already answered).
  const handleSelect = async (optionIndex: number) => {
    if (alreadyAnswered) return;
    setSelected(optionIndex);
    if (studentId && question) {
      void saveTherapyAnswer(studentId, question.id, optionIndex);
      setMyAnswers((prev) => ({ ...prev, [question.id]: optionIndex }));
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-500 shadow-sm">
        <Loader2 className="h-4 w-4 animate-spin text-red-600" />
        Picture Therapy লোড হচ্ছে…
      </div>
    );
  }

  if (!data || count === 0) {
    return (
      <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center shadow-sm">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-red-50 text-red-600">
          <ImageIcon className="h-5 w-5" />
        </div>
        <div className="mt-2 text-sm font-extrabold text-slate-900">
          JFT A2 Basic • Picture Therapy
        </div>
        <div className="mt-1 text-xs text-slate-500">
          এখনো কোনো ছবি যোগ করা হয়নি। Host Panel থেকে ছবি ও তিনটি অপশন যোগ করুন।
        </div>
      </section>
    );
  }

  if (!question) return null;

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-xl bg-red-50 p-2 text-red-600">
            <ImageIcon className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">{data.title}</h3>
            <p className="text-[11px] text-slate-500">ছবি দেখে সঠিক উত্তরটি বেছে নিন</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
          <span className="rounded-lg bg-slate-100 px-2 py-0.5">
            {index + 1} / {count}
          </span>
          {data.autoAdvanceSeconds > 0 && (
            <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-emerald-700">
              প্রতি {data.autoAdvanceSeconds}s এ পরিবর্তন
            </span>
          )}
        </div>
      </div>

      <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
        {question.imageUrl ? (
          <button
            type="button"
            onClick={() => setZoom(true)}
            className="block w-full"
            title="ছবিটি বড় করে দেখুন"
          >
            <img
              src={question.imageUrl}
              alt={question.prompt || 'Picture therapy'}
              className="mx-auto max-h-72 w-full object-contain"
              loading="lazy"
            />
          </button>
        ) : (
          <div className="flex h-40 items-center justify-center text-xs text-slate-400">
            ছবি যোগ করা হয়নি
          </div>
        )}
      </div>

      {question.prompt && (
        <div className="mt-3 font-jp text-sm font-bold text-slate-900">{question.prompt}</div>
      )}

      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {question.options.map((option, optionIndex) => {
          const isCorrect = optionIndex === correct;
          const isPicked = selected === optionIndex;
          let tone =
            'border-slate-200 bg-white text-slate-800 hover:border-red-300 hover:bg-red-50';
          if (answered) {
            if (isCorrect) tone = 'border-emerald-300 bg-emerald-50 text-emerald-800';
            else if (isPicked) tone = 'border-red-300 bg-red-50 text-red-700';
            else tone = 'border-slate-200 bg-white text-slate-500';
          }
          return (
            <button
              key={`${question.id}-${optionIndex}`}
              type="button"
              disabled={answered}
              onClick={() => handleSelect(optionIndex)}
              className={`flex items-center gap-2 rounded-xl border px-3 py-3 text-left text-xs font-semibold transition ${tone} disabled:cursor-default`}
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[11px] font-extrabold text-slate-700">
                {optionIndex + 1}
              </span>
              <span className="min-w-0 flex-1 break-words font-jp">{option || '—'}</span>
              {answered && isCorrect && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
              {answered && isPicked && !isCorrect && <XCircle className="h-4 w-4 shrink-0 text-red-600" />}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] font-semibold">
          {answered ? (
            selected === correct ? (
              <span className="text-emerald-700">সঠিক হয়েছে ✓</span>
            ) : (
              <span className="text-red-600">ভুল হয়েছে — সঠিক উত্তর নম্বর {correct + 1}</span>
            )
          ) : (
            <span className="text-slate-500">একটি অপশন বেছে নিন</span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setOffset((value) => value + 1)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700"
        >
          পরবর্তী ছবি
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {zoom && question.imageUrl && (
        <div
          className="fixed inset-0 z-[8500] flex items-center justify-center bg-black/85 p-4"
          onClick={() => setZoom(false)}
        >
          <button
            type="button"
            onClick={() => setZoom(false)}
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
            aria-label="বন্ধ করুন"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={question.imageUrl}
            alt={question.prompt || 'Picture therapy'}
            className="max-h-[88vh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}
    </section>
  );
}
