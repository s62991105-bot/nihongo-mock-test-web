import { N5_CATEGORIES } from '../types/exam';
import type {
  CategoryBreakdown,
  Exam,
  ExamAttempt,
  GradeLetter,
  StudentProfile,
} from '../types/exam';

export function getGradeFromPercentage(pct: number): GradeLetter {
  if (pct >= 80) return 'A';
  if (pct >= 60) return 'B';
  if (pct >= 40) return 'C';
  if (pct >= 20) return 'D';
  return 'E';
}

export function generateExamineeNumber(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const randomDigits = Array.from({ length: 10 }, () => Math.floor(Math.random() * 10)).join('');
  return `${yy}${mm}${randomDigits}`;
}

export function formatScoreReportDate(isoDate: string): { jp: string; en: string } {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) {
    return { jp: '2026 年 12 月 8 日', en: 'December 8, 2026' };
  }
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const monthEn = d.toLocaleString('en-US', { month: 'long' });
  return {
    jp: `${year} 年 ${month} 月 ${day} 日`,
    en: `${monthEn} ${day}, ${year}`,
  };
}

export function evaluateExamAttempt(params: {
  exam: Exam;
  student: StudentProfile;
  answers: Record<string, number>;
  durationSpentSeconds: number;
}): ExamAttempt {
  const { exam, student, answers, durationSpentSeconds } = params;

  let knowledgeCorrect = 0;
  let knowledgeTotal = 0;
  let listeningCorrect = 0;
  let listeningTotal = 0;

  const breakdown: CategoryBreakdown[] = N5_CATEGORIES.map((cat) => {
    const catQuestions = exam.questions.filter((q) => q.categoryId === cat.id);
    const totalCount = catQuestions.length;
    let correctCount = 0;

    for (const q of catQuestions) {
      if (answers[q.id] === q.correctIndex) {
        correctCount += 1;
      }
    }

    if (cat.sectionGroup === 'knowledge_reading') {
      knowledgeCorrect += correctCount;
      knowledgeTotal += totalCount;
    } else {
      listeningCorrect += correctCount;
      listeningTotal += totalCount;
    }

    const percentage = totalCount > 0 ? Number(((correctCount / totalCount) * 100).toFixed(1)) : 0;
    return {
      categoryId: cat.id,
      sectionLabelJp: cat.sectionLabelJp,
      questionNoLabel: cat.questionNoLabel,
      questionNameJp: cat.questionNameJp,
      correctCount,
      totalCount,
      percentage,
      grade: getGradeFromPercentage(percentage),
    };
  }).filter((row) => row.totalCount > 0);

  const knowledgeScore =
    knowledgeTotal > 0
      ? Math.round((knowledgeCorrect / knowledgeTotal) * exam.maxScoreKnowledge)
      : 0;
  const listeningScore =
    listeningTotal > 0
      ? Math.round((listeningCorrect / listeningTotal) * exam.maxScoreListening)
      : 0;

  const totalScore = knowledgeScore + listeningScore;
  const totalMax = exam.maxScoreKnowledge + exam.maxScoreListening;

  const passed =
    totalScore >= exam.overallPassMark &&
    knowledgeScore >= exam.passMarkKnowledge &&
    listeningScore >= exam.passMarkListening;

  const nowIso = new Date().toISOString();

  return {
    id: `attempt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    examId: exam.id,
    examTitle: exam.title,
    examFormat: exam.format,
    examLevel: exam.level,
    testMonthYearLabel: exam.testMonthYearLabel,
    studentId: student.id,
    studentName: student.fullName.toUpperCase(),
    studentEmail: student.email,
    studentPhone: student.phone,
    examineeNumber: student.examineeNumber,
    studentPhotoUrl: student.photoUrl,
    answers,
    knowledgeScore,
    knowledgeMax: exam.maxScoreKnowledge,
    knowledgePassMark: exam.passMarkKnowledge,
    listeningScore,
    listeningMax: exam.maxScoreListening,
    listeningPassMark: exam.passMarkListening,
    totalScore,
    totalMax,
    overallPassMark: exam.overallPassMark,
    passed,
    breakdown,
    issueDateIso: nowIso,
    submittedAt: nowIso,
    durationSpentSeconds,
  };
}

/**
 * Hidden per-question marks.
 *
 * Each question carries a hidden point value; a correct answer earns it,
 * an incorrect or unanswered question simply earns nothing. Section marks
 * are the earned share of each section rescaled to the exam's maximum.
 * The weighting rule is intentionally kept out of the UI and reports.
 */
function questionWeight(categoryId: string): number {
  if (categoryId === 'reading_4' || categoryId === 'reading_5') return 10;
  if (categoryId === 'reading_6') return 30;
  return 3;
}

export function applyWeightedScoring(
  attempt: ExamAttempt,
  exam: Exam | undefined
): ExamAttempt {
  if (attempt.scoringApplied || !exam) return attempt;
  if (!attempt.breakdown.length) return attempt;

  let knowledgeWeightEarned = 0;
  let knowledgeWeightTotal = 0;
  let listeningWeightEarned = 0;
  let listeningWeightTotal = 0;

  for (const row of attempt.breakdown) {
    const listening = row.categoryId.startsWith('listening');
    const weight = questionWeight(row.categoryId);
    const earned = row.correctCount * weight;
    const total = row.totalCount * weight;

    if (listening) {
      listeningWeightEarned += earned;
      listeningWeightTotal += total;
    } else {
      knowledgeWeightEarned += earned;
      knowledgeWeightTotal += total;
    }
  }

  const knowledgeScore =
    knowledgeWeightTotal > 0
      ? Math.round((knowledgeWeightEarned / knowledgeWeightTotal) * attempt.knowledgeMax)
      : 0;
  const listeningScore =
    listeningWeightTotal > 0
      ? Math.round((listeningWeightEarned / listeningWeightTotal) * attempt.listeningMax)
      : 0;
  const totalScore = knowledgeScore + listeningScore;
  const passed =
    totalScore >= attempt.overallPassMark &&
    knowledgeScore >= attempt.knowledgePassMark &&
    listeningScore >= attempt.listeningPassMark;

  return {
    ...attempt,
    knowledgeScore,
    listeningScore,
    totalScore,
    passed,
    scoringApplied: true,
  };
}

export function applyWeightedScoringToAttempts(
  attempts: ExamAttempt[],
  exams: Exam[]
): ExamAttempt[] {
  const examById = new Map(exams.map((exam) => [exam.id, exam]));
  return attempts.map((attempt) => applyWeightedScoring(attempt, examById.get(attempt.examId)));
}

export async function compressImageFile(file: File, maxWidth = 360, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}
