export type QuestionDynamicValue = ReturnType<typeof JSON.parse>;
export type QuestionRecord = Record<string, QuestionDynamicValue>;

export type QuestionOption = {
  id: string;
  key?: string;
  text: string;
  isCorrect: boolean;
  label: string | null;
  audioKey?: string;
};

export type QuestionTranslation = {
  content: string;
  explanation: string;
  answers: QuestionOption[];
  audioKey?: string;
};

export type QuestionDraft = {
  id?: string;
  type?: string;
  translations?: Record<string, QuestionTranslation>;
  category?: string;
  topicNumber?: string | number | null;
  keywords?: string[];
  isVerified?: boolean;
  explanationUrl?: string;
  [key: string]: unknown;
};

export type QuestionImportSummary = {
  total?: number;
  valid?: number;
  savable?: number;
  imported?: number;
  created?: number;
  updated?: number;
  queued?: number;
  skipped?: number;
  warnings?: number;
  errors?: number;
};

export type QuestionImportResultItem = {
  stt?: string | number;
  status?: 'ok' | 'error' | 'skip' | 'warning' | string;
  message?: string;
};

export type QuestionImportResult = {
  previewId?: string;
  category?: string;
  selectedSheet?: string;
  availableSheets?: string[];
  summary?: QuestionImportSummary;
  results?: QuestionImportResultItem[];
};

export type BulkTopicPayload = {
  questionIds: string[];
  topicNumber: number;
};

export type BulkStatusPayload = {
  questionIds: string[];
  status: string;
};

export type BulkDeleteByTopicPayload = {
  topicNumber: number;
  questionIds: string[];
};
