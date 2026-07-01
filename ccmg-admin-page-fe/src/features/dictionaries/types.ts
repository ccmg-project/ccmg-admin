import type { ApiResponse, AsyncJobProgress, AsyncJobResult } from '../../shared/types/api';
import type { DataActionItem } from '../../shared/types/ui';

export type DictionaryStatus = 'ok' | 'warning' | 'error' | 'skip';

export type { ApiResponse, AsyncJobProgress, AsyncJobResult, DataActionItem };

export type DictionaryTranslation = {
  term: string;
  definition: string;
};

export type DictionaryItem = {
  id: string;
  translations?: Record<string, DictionaryTranslation>;
  autoAnnotateEnabled?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type DictionaryPayload = {
  translations: Record<string, DictionaryTranslation>;
};

export type DictionaryImportSummary = {
  total?: number;
  valid?: number;
  savable?: number;
  queued?: number;
  imported?: number;
  created?: number;
  updated?: number;
  warnings?: number;
  skipped?: number;
  errors?: number;
};

export type DictionaryImportRowResult = {
  stt?: string;
  rowIndex?: number;
  status?: DictionaryStatus;
  message?: string;
};

export type DictionaryImportPreviewResult = {
  previewId?: string;
  selectedSheet?: string;
  availableSheets?: string[];
  summary?: DictionaryImportSummary;
  results?: DictionaryImportRowResult[];
};

export type DictionaryImportConfirmResult = {
  selectedSheet?: string;
  summary?: DictionaryImportSummary;
  results?: DictionaryImportRowResult[];
  batch?: unknown;
};

export type DictionaryBulkAutoAnnotateResult = {
  enabled?: boolean;
  totalTargets?: number;
  resolvedTargets?: number;
  changedCount?: number;
  skippedCount?: number;
  autoAnnotationSync?: unknown;
};

export type DictionaryBulkAutoAnnotateProgressHandler = (
  progress: AsyncJobProgress | null,
  job: AsyncJobResult<DictionaryBulkAutoAnnotateResult> | null
) => void;

export type TtsAbbreviationItem = {
  id: string;
  abbreviation: string;
  expansion?: string;
  definition?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type TtsAbbreviationPayload = {
  abbreviation: string;
  expansion: string;
};

export type TtsAbbreviationViewRow = {
  id: string;
  abbreviation: string;
  definition: string;
  updatedAt?: string | null;
};
