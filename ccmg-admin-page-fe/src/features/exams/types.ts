import type { ExamStatus } from './constants';

export type ExamDynamicValue = ReturnType<typeof JSON.parse>;
export type ExamRecord = Record<string, ExamDynamicValue>;

export type ExamQuestionItem = {
  id?: string;
  questionId?: string | { _id?: string; id?: string };
  content?: string;
  topicNumber?: string | number;
  status?: string;
  order?: number;
  isPriority?: boolean;
  [key: string]: unknown;
};

export type ExamItem = {
  id: string;
  name: string;
  category: string;
  type: string;
  status: ExamStatus;
  time?: number;
  durationMinutes?: number;
  createdAt?: string | number | Date;
  questions?: ExamQuestionItem[];
  [key: string]: unknown;
};

export type ExamSavePayload = {
  id?: string;
  category?: string;
  name?: string;
  time?: number;
  durationMinutes?: number;
  questions?: ExamQuestionItem[];
  type?: string;
  status?: string;
};

export type ExamMutationResponse = {
  queued?: boolean;
  message?: string;
  data?: unknown;
  [key: string]: unknown;
};

export type DuplicateNameResult = {
  exists?: boolean;
  message?: string;
  [key: string]: unknown;
};

export type RandomQuestionResult = {
  questionIds?: string[];
  compositionFormula?: string;
  total?: number;
  [key: string]: unknown;
};

export type ExamBulkStatusSummary = {
  updated?: number;
  queued?: number;
  skipped?: number;
  failed?: number;
};

export type ExamBulkStatusResponse = {
  message?: string;
  data?: {
    summary?: ExamBulkStatusSummary;
  } | ExamBulkStatusSummary | null;
  summary?: ExamBulkStatusSummary;
};
