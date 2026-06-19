export type QuestionOption = {
  id: string;
  text: string;
  isCorrect: boolean;
  label: string | null;
};

export type QuestionDraft = {
  id?: string;
  type?: string;
  content?: string;
  options?: QuestionOption[];
  category?: string;
  topicNumber?: string | number;
  keywords?: string[];
  isVerified?: boolean;
  explanation?: string;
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
