import { randomUUID } from 'crypto';
import { sanitizeId } from '../core/questionSharedService.js';

const IMPORT_PREVIEW_TTL_MS = 30 * 60 * 1000;
const IMPORT_CONFIRM_JOB_TTL_MS = 60 * 60 * 1000;

const importPreviewStore = new Map();
const importConfirmJobStore = new Map();
const importConfirmJobByPreviewId = new Map();

export const IMPORT_CONFIRM_JOB_STATUS = Object.freeze({
  PENDING: 'pending',
  RUNNING: 'running',
  COMPLETED: 'completed',
  FAILED: 'failed',
});

const cleanupExpiredImportPreviews = () => {
  const now = Date.now();
  for (const [previewId, item] of importPreviewStore.entries()) {
    if (!item?.expiresAt || item.expiresAt <= now) {
      importPreviewStore.delete(previewId);
    }
  }
};

const cleanupExpiredImportConfirmJobs = () => {
  const now = Date.now();
  for (const [jobId, item] of importConfirmJobStore.entries()) {
    if (!item) {
      importConfirmJobStore.delete(jobId);
      continue;
    }

    // Không xóa job đang chạy để tránh mất trạng thái khi frontend đang polling.
    if (item.status === IMPORT_CONFIRM_JOB_STATUS.RUNNING) continue;
    if (!item.expiresAt || item.expiresAt > now) continue;

    importConfirmJobStore.delete(jobId);
    if (item.previewId && importConfirmJobByPreviewId.get(item.previewId) === jobId) {
      importConfirmJobByPreviewId.delete(item.previewId);
    }
  }
};

export const saveImportPreview = (payload) => {
  cleanupExpiredImportPreviews();
  const previewId = randomUUID();
  const expiresAt = Date.now() + IMPORT_PREVIEW_TTL_MS;

  importPreviewStore.set(previewId, {
    ...payload,
    createdAt: Date.now(),
    expiresAt,
  });

  return { previewId, expiresAt };
};

export const getImportPreview = (previewId) => {
  cleanupExpiredImportPreviews();
  return importPreviewStore.get(previewId) || null;
};

export const removeImportPreview = (previewId) => {
  importPreviewStore.delete(previewId);
};

export const findImportConfirmJob = (jobId) => {
  cleanupExpiredImportConfirmJobs();
  const normalizedJobId = sanitizeId(jobId);
  if (!normalizedJobId) return null;
  return importConfirmJobStore.get(normalizedJobId) || null;
};

export const findActiveImportConfirmJobByPreviewId = (previewId) => {
  cleanupExpiredImportConfirmJobs();
  const normalizedPreviewId = sanitizeId(previewId);
  if (!normalizedPreviewId) return null;

  const existingJobId = importConfirmJobByPreviewId.get(normalizedPreviewId);
  if (!existingJobId) return null;

  const existingJob = importConfirmJobStore.get(existingJobId);
  if (!existingJob) return null;

  if (
    existingJob.status !== IMPORT_CONFIRM_JOB_STATUS.PENDING
    && existingJob.status !== IMPORT_CONFIRM_JOB_STATUS.RUNNING
  ) {
    return null;
  }

  return existingJob;
};

export const createImportConfirmJob = ({ category, previewId, batch = null }) => {
  const createdAt = Date.now();
  const jobId = randomUUID();
  const jobRecord = {
    jobId,
    category: sanitizeId(category),
    previewId: sanitizeId(previewId),
    status: IMPORT_CONFIRM_JOB_STATUS.PENDING,
    createdAt,
    startedAt: null,
    finishedAt: null,
    expiresAt: createdAt + IMPORT_CONFIRM_JOB_TTL_MS,
    batch: batch || null,
    result: null,
    error: null,
  };

  importConfirmJobStore.set(jobId, jobRecord);
  importConfirmJobByPreviewId.set(jobRecord.previewId, jobId);
  return jobRecord;
};

export const markImportConfirmJobRunning = (jobId) => {
  const job = importConfirmJobStore.get(sanitizeId(jobId));
  if (!job) return null;

  const startedAt = Date.now();
  job.status = IMPORT_CONFIRM_JOB_STATUS.RUNNING;
  job.startedAt = startedAt;
  job.expiresAt = startedAt + IMPORT_CONFIRM_JOB_TTL_MS;
  return job;
};

export const markImportConfirmJobCompleted = (jobId, result) => {
  const job = importConfirmJobStore.get(sanitizeId(jobId));
  if (!job) return null;

  const finishedAt = Date.now();
  job.status = IMPORT_CONFIRM_JOB_STATUS.COMPLETED;
  job.finishedAt = finishedAt;
  job.expiresAt = finishedAt + IMPORT_CONFIRM_JOB_TTL_MS;
  job.result = result || null;
  job.error = null;
  return job;
};

export const markImportConfirmJobFailed = (jobId, errorPayload) => {
  const job = importConfirmJobStore.get(sanitizeId(jobId));
  if (!job) return null;

  const finishedAt = Date.now();
  job.status = IMPORT_CONFIRM_JOB_STATUS.FAILED;
  job.finishedAt = finishedAt;
  job.expiresAt = finishedAt + IMPORT_CONFIRM_JOB_TTL_MS;
  job.error = errorPayload || null;
  return job;
};

export const buildImportConfirmJobResponse = (job) => {
  if (!job) return null;

  return {
    jobId: sanitizeId(job.jobId),
    category: sanitizeId(job.category),
    previewId: sanitizeId(job.previewId),
    status: sanitizeId(job.status),
    createdAt: job.createdAt || null,
    startedAt: job.startedAt || null,
    finishedAt: job.finishedAt || null,
    expiresAt: job.expiresAt || null,
    batch: job.batch || null,
    result: job.status === IMPORT_CONFIRM_JOB_STATUS.COMPLETED ? (job.result || null) : null,
    error: job.status === IMPORT_CONFIRM_JOB_STATUS.FAILED ? (job.error || null) : null,
  };
};

