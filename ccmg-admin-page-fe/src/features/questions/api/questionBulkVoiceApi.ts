import { apiFetch, handleResponse } from 'shared/api/apiClient';

export type QuestionBulkVoiceMode = 'missing_only' | 'regenerate';
export type QuestionBulkVoiceTargetType = 'question_content' | 'answer_option';
export type QuestionBulkVoiceJobStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'completed_with_errors'
  | 'cancelled'
  | 'failed';
export type QuestionBulkVoiceItemStatus =
  | 'pending'
  | 'processing'
  | 'succeeded'
  | 'failed'
  | 'skipped'
  | 'cancelled';
export type QuestionBulkVoiceReviewStatus = 'pending' | 'listened' | 'accepted' | 'rejected';

export type CreateQuestionBulkVoiceJobPayload = {
  topicNumber: number;
  category?: string;
  mode?: QuestionBulkVoiceMode;
  languages?: string[];
  targetTypes?: QuestionBulkVoiceTargetType[];
  speedRate?: number;
};

export type QuestionBulkVoiceJob = {
  id: string;
  topicNumber: number;
  category?: string;
  mode: QuestionBulkVoiceMode;
  status: QuestionBulkVoiceJobStatus;
  languages: string[];
  targetTypes: QuestionBulkVoiceTargetType[];
  speedRate: number;
  totalCount: number;
  processedCount: number;
  succeededCount: number;
  failedCount: number;
  skippedCount: number;
  requestedBy?: string;
  errorSummary?: string;
  createdAt?: string;
  updatedAt?: string;
  startedAt?: string | null;
  finishedAt?: string | null;
};

export type QuestionBulkVoiceItem = {
  id: string;
  jobId: string;
  questionId: string;
  topicNumber?: number | null;
  language: string;
  targetType: QuestionBulkVoiceTargetType;
  answerId?: string;
  sourceTextSnapshot?: string;
  status: QuestionBulkVoiceItemStatus;
  audioKey?: string;
  audioUrl?: string;
  reviewStatus: QuestionBulkVoiceReviewStatus;
  reviewedBy?: string;
  reviewedAt?: string | null;
  reviewNote?: string;
  errorSummary?: string;
  retryCount?: number;
  createdAt?: string;
  updatedAt?: string;
};

export type QuestionBulkVoiceItemsMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type ListQuestionBulkVoiceItemsParams = {
  jobId: string;
  page?: number;
  limit?: number;
  status?: string;
  reviewStatus?: string;
};

export type ListQuestionBulkVoiceJobsParams = {
  page?: number;
  limit?: number;
  topicNumber?: number | null;
  category?: string;
};

const buildQueryString = (params: Record<string, unknown>) => {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    const normalizedValue = String(value ?? '').trim();
    if (normalizedValue) {
      query.set(key, normalizedValue);
    }
  });

  return query.toString();
};

const normalizePayloadData = async (response: Response) => {
  const payload = await handleResponse(response);
  return payload?.data || payload;
};

export const createQuestionBulkVoiceJob = async (
  payload: CreateQuestionBulkVoiceJobPayload,
): Promise<QuestionBulkVoiceJob> => {
  const response = await apiFetch('/v1/questions/voice/bulk-jobs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return normalizePayloadData(response);
};

export const getQuestionBulkVoiceJob = async (
  jobId: string,
): Promise<QuestionBulkVoiceJob> => {
  const response = await apiFetch(`/v1/questions/voice/bulk-jobs/${encodeURIComponent(jobId)}`);

  return normalizePayloadData(response);
};

export const listQuestionBulkVoiceJobs = async ({
  page = 1,
  limit = 20,
  topicNumber,
  category = '',
}: ListQuestionBulkVoiceJobsParams = {}): Promise<{
  data: QuestionBulkVoiceJob[];
  meta: QuestionBulkVoiceItemsMeta;
}> => {
  const query = buildQueryString({
    page,
    limit,
    topicNumber: topicNumber || '',
    category,
  });
  const response = await apiFetch(`/v1/questions/voice/bulk-jobs?${query}`);
  const payload = await handleResponse(response);

  return {
    data: Array.isArray(payload?.data) ? payload.data : [],
    meta: payload?.meta || {
      page,
      limit,
      total: 0,
      totalPages: 0,
    },
  };
};

export const listQuestionBulkVoiceJobItems = async ({
  jobId,
  page = 1,
  limit = 20,
  status = '',
  reviewStatus = '',
}: ListQuestionBulkVoiceItemsParams): Promise<{
  data: QuestionBulkVoiceItem[];
  meta: QuestionBulkVoiceItemsMeta;
}> => {
  const query = buildQueryString({ page, limit, status, reviewStatus });
  const response = await apiFetch(
    `/v1/questions/voice/bulk-jobs/${encodeURIComponent(jobId)}/items?${query}`,
  );
  const payload = await handleResponse(response);

  return {
    data: Array.isArray(payload?.data) ? payload.data : [],
    meta: payload?.meta || {
      page,
      limit,
      total: 0,
      totalPages: 0,
    },
  };
};

export const retryQuestionBulkVoiceJob = async (
  jobId: string,
  itemIds?: string[],
): Promise<QuestionBulkVoiceJob> => {
  const response = await apiFetch(
    `/v1/questions/voice/bulk-jobs/${encodeURIComponent(jobId)}/retry`,
    {
      method: 'POST',
      body: JSON.stringify({ itemIds }),
    },
  );

  return normalizePayloadData(response);
};

export const createQuestionBulkVoiceApproval = async (
  jobId: string,
  itemIds?: string[],
): Promise<unknown> => {
  const response = await apiFetch(
    `/v1/questions/voice/bulk-jobs/${encodeURIComponent(jobId)}/approval`,
    {
      method: 'POST',
      body: JSON.stringify({ itemIds }),
    },
  );

  return normalizePayloadData(response);
};

export const cancelQuestionBulkVoiceJob = async (
  jobId: string,
  reason = '',
): Promise<QuestionBulkVoiceJob> => {
  const response = await apiFetch(
    `/v1/questions/voice/bulk-jobs/${encodeURIComponent(jobId)}/cancel`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    },
  );

  return normalizePayloadData(response);
};

export const updateQuestionBulkVoiceItemReview = async (
  itemId: string,
  reviewStatus: QuestionBulkVoiceReviewStatus,
  note = '',
): Promise<QuestionBulkVoiceItem> => {
  const response = await apiFetch(
    `/v1/questions/voice/bulk-job-items/${encodeURIComponent(itemId)}/review`,
    {
      method: 'PATCH',
      body: JSON.stringify({ reviewStatus, note }),
    },
  );

  return normalizePayloadData(response);
};
