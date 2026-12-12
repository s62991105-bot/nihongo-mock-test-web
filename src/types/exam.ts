export type ExamFormat = 'NAT-TEST' | 'JLPT';

export type SectionGroup = 'knowledge_reading' | 'listening';

export type GradeLetter = 'A' | 'B' | 'C' | 'D' | 'E';

export type UserRole = 'student' | 'host';

export interface QuestionCategoryMeta {
  id: string;
  sectionGroup: SectionGroup;
  sectionLabelJp: string;
  sectionLabelEn: string;
  questionNoLabel: string;
  questionNameJp: string;
  questionNameEn: string;
}

export const N5_CATEGORIES: QuestionCategoryMeta[] = [
  {
    id: 'vocab_1',
    sectionGroup: 'knowledge_reading',
    sectionLabelJp: '言語知識（文字・語彙）',
    sectionLabelEn: 'Vocabulary',
    questionNoLabel: '問題1',
    questionNameJp: '漢字読み',
    questionNameEn: 'Kanji Reading',
  },
  {
    id: 'vocab_2',
    sectionGroup: 'knowledge_reading',
    sectionLabelJp: '言語知識（文字・語彙）',
    sectionLabelEn: 'Vocabulary',
    questionNoLabel: '問題2',
    questionNameJp: '表記',
    questionNameEn: 'Orthography',
  },
  {
    id: 'vocab_3',
    sectionGroup: 'knowledge_reading',
    sectionLabelJp: '言語知識（文字・語彙）',
    sectionLabelEn: 'Vocabulary',
    questionNoLabel: '問題3',
    questionNameJp: '文脈規定',
    questionNameEn: 'Contextually Defined Expressions',
  },
  {
    id: 'vocab_4',
    sectionGroup: 'knowledge_reading',
    sectionLabelJp: '言語知識（文字・語彙）',
    sectionLabelEn: 'Vocabulary',
    questionNoLabel: '問題4',
    questionNameJp: '言い換え類義',
    questionNameEn: 'Paraphrases',
  },
  {
    id: 'grammar_1',
    sectionGroup: 'knowledge_reading',
    sectionLabelJp: '言語知識（文法）・読解',
    sectionLabelEn: 'Grammar & Reading',
    questionNoLabel: '問題1',
    questionNameJp: '文の文法1（文法形式の判断）',
    questionNameEn: 'Sentence Grammar 1',
  },
  {
    id: 'grammar_2',
    sectionGroup: 'knowledge_reading',
    sectionLabelJp: '言語知識（文法）・読解',
    sectionLabelEn: 'Grammar & Reading',
    questionNoLabel: '問題2',
    questionNameJp: '文の文法2（文の組み立て）',
    questionNameEn: 'Sentence Grammar 2',
  },
  {
    id: 'grammar_3',
    sectionGroup: 'knowledge_reading',
    sectionLabelJp: '言語知識（文法）・読解',
    sectionLabelEn: 'Grammar & Reading',
    questionNoLabel: '問題3',
    questionNameJp: '文章の文法',
    questionNameEn: 'Text Grammar',
  },
  {
    id: 'reading_4',
    sectionGroup: 'knowledge_reading',
    sectionLabelJp: '言語知識（文法）・読解',
    sectionLabelEn: 'Grammar & Reading',
    questionNoLabel: '問題4',
    questionNameJp: '内容理解（短文）',
    questionNameEn: 'Comprehension (Short Passages)',
  },
  {
    id: 'reading_5',
    sectionGroup: 'knowledge_reading',
    sectionLabelJp: '言語知識（文法）・読解',
    sectionLabelEn: 'Grammar & Reading',
    questionNoLabel: '問題5',
    questionNameJp: '内容理解（中文）',
    questionNameEn: 'Comprehension (Mid-size Passages)',
  },
  {
    id: 'reading_6',
    sectionGroup: 'knowledge_reading',
    sectionLabelJp: '言語知識（文法）・読解',
    sectionLabelEn: 'Grammar & Reading',
    questionNoLabel: '問題6',
    questionNameJp: '情報検索',
    questionNameEn: 'Information Retrieval',
  },
  {
    id: 'listening_1',
    sectionGroup: 'listening',
    sectionLabelJp: '聴解',
    sectionLabelEn: 'Listening',
    questionNoLabel: '問題1',
    questionNameJp: '課題理解',
    questionNameEn: 'Task-based Comprehension',
  },
  {
    id: 'listening_2',
    sectionGroup: 'listening',
    sectionLabelJp: '聴解',
    sectionLabelEn: 'Listening',
    questionNoLabel: '問題2',
    questionNameJp: 'ポイント理解',
    questionNameEn: 'Point Comprehension',
  },
  {
    id: 'listening_3',
    sectionGroup: 'listening',
    sectionLabelJp: '聴解',
    sectionLabelEn: 'Listening',
    questionNoLabel: '問題3',
    questionNameJp: '発話表現',
    questionNameEn: 'Verbal Expressions',
  },
  {
    id: 'listening_4',
    sectionGroup: 'listening',
    sectionLabelJp: '聴解',
    sectionLabelEn: 'Listening',
    questionNoLabel: '問題4',
    questionNameJp: '即時応答',
    questionNameEn: 'Quick Response',
  },
];

export interface Question {
  id: string;
  examId: string;
  categoryId: string;
  orderIndex: number;
  passage?: string;
  prompt: string;
  imageUrl?: string;
  audioUrl?: string;
  ttsScript?: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation?: string;
}

export interface ChatMessage {
  id: string;
  groupKey: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  body: string;
  createdAt: string;
}

export type ExamAccessType = 'free' | 'premium';

export const PREMIUM_PRICE_TAKA = 20;

export interface Exam {
  id: string;
  title: string;
  format: ExamFormat;
  level: string;
  testMonthYearLabel: string;
  durationMinutesKnowledge: number;
  durationMinutesListening: number;
  maxScoreKnowledge: number;
  passMarkKnowledge: number;
  maxScoreListening: number;
  passMarkListening: number;
  overallPassMark: number;
  /** Free mocks are open to all students; premium mocks require payment. */
  accessType?: ExamAccessType;
  /** Price in taka. Premium exams cost ৳20. */
  priceTaka?: number;
  published: boolean;
  createdAt: string;
  questions: Question[];
}

export interface StudentProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  examineeNumber: string;
  photoUrl?: string;
  targetLevel: string;
  batchName?: string;
  role: UserRole;
  createdAt: string;
}

export interface CategoryBreakdown {
  categoryId: string;
  sectionLabelJp: string;
  questionNoLabel: string;
  questionNameJp: string;
  correctCount: number;
  totalCount: number;
  percentage: number;
  grade: GradeLetter;
}

export interface ExamAttempt {
  id: string;
  examId: string;
  examTitle: string;
  examFormat: ExamFormat;
  examLevel: string;
  testMonthYearLabel: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentPhone: string;
  examineeNumber: string;
  studentPhotoUrl?: string;
  answers: Record<string, number>;
  knowledgeScore: number;
  knowledgeMax: number;
  knowledgePassMark: number;
  listeningScore: number;
  listeningMax: number;
  listeningPassMark: number;
  totalScore: number;
  totalMax: number;
  overallPassMark: number;
  passed: boolean;
  breakdown: CategoryBreakdown[];
  issueDateIso: string;
  submittedAt: string;
  durationSpentSeconds: number;
  /** Set by the app after the per-question marks have been applied. */
  scoringApplied?: boolean;
}

export type PaymentProvider = 'bkash' | 'nagad';

export type PaymentStatus = 'pending' | 'verified' | 'rejected';

export interface PaymentRecord {
  id: string;
  userId: string;
  examId: string;
  examTitle?: string;
  provider: PaymentProvider;
  senderPhone: string;
  transactionId: string;
  amountTaka: number;
  status: PaymentStatus;
  providerRef?: string;
  verifiedAt?: string;
  createdAt: string;
  studentName?: string;
  studentEmail?: string;
}

export interface HostSettings {
  hostOrganizationJp: string;
  hostOrganizationEn: string;
  sealText: string;
  websiteUrl: string;
  studyGuideUrl: string;
  /** bKash merchant/send-money number shown to premium students. */
  paymentBkashNumber?: string;
  /** Nagad merchant/send-money number shown to premium students. */
  paymentNagadNumber?: string;
  /** Extra payment instructions shown on the checkout screen. */
  paymentInstructions?: string;
  /** Shared secret for payment provider webhooks. */
  paymentWebhookSecret?: string;
  hostPin: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  /** Set when the user explicitly chooses local-only mode, even if env keys exist. */
  cloudDisabled?: boolean;
}
