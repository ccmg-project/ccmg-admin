import { randomUUID } from 'crypto';

const BULK_ACTION_JOB_TTL_MS = 60 * 60 * 1000;

const bulkActionJobStore = new Map();

export const BULK_ACTION_JOB_STATUS = Object.freeze({
  PENDING: 'pending',
  RUNNING: 'running',
  COMPLETED: 'completed',
  FAILED: 'failed',
});

// Dọn dẹp job hết hạn để tránh giữ dữ liệu tạm trong bộ nhớ quá lâu.
const cleanupExpiredBulkActionJobs = () => {
  const now = Date.now();
  for (const [jobId, item] of bulkActionJobStore.entries()) {
    if (!item) {
      bulkActionJobStore.delete(jobId);
      continue;
    }

    // Giữ lại job đang chạy để frontend có thể tiếp tục polling trạng thái.
    if (item.status === BULK_ACTION_JOB_STATUS.RUNNING) continue;
    if (!item.expiresAt || item.expiresAt > now) continue;

    bulkActionJobStore.delete(jobId);
  }
};

export const createBulkActionJob = ({
  module = '',
  action = '',
  metadata = null,
} = {}) => {
  cleanupExpiredBulkActionJobs();

  const createdAt = Date.now();
  const jobId = randomUUID();
  const job = {
    jobId,
    module: String(module || '').trim(),
    action: String(action || '').trim(),
    metadata: metadata || null,
    status: BULK_ACTION_JOB_STATUS.PENDING,
    createdAt,
    startedAt: null,
    finishedAt: null,
    expiresAt: createdAt + BULK_ACTION_JOB_TTL_MS,
    result: null,
    error: null,
  };

  bulkActionJobStore.set(jobId, job);
  return job;
};

export const findBulkActionJob = (jobId) => {
  cleanupExpiredBulkActionJobs();
  const normalizedJobId = String(jobId || '').trim();
  if (!normalizedJobId) return null;
  return bulkActionJobStore.get(normalizedJobId) || null;
};

export const markBulkActionJobRunning = (jobId) => {
  const job = findBulkActionJob(jobId);
  if (!job) return null;

  const startedAt = Date.now();
  job.status = BULK_ACTION_JOB_STATUS.RUNNING;
  job.startedAt = startedAt;
  job.expiresAt = startedAt + BULK_ACTION_JOB_TTL_MS;
  return job;
};

export const markBulkActionJobCompleted = (jobId, result = null) => {
  const job = findBulkActionJob(jobId);
  if (!job) return null;

  const finishedAt = Date.now();
  job.status = BULK_ACTION_JOB_STATUS.COMPLETED;
  job.finishedAt = finishedAt;
  job.expiresAt = finishedAt + BULK_ACTION_JOB_TTL_MS;
  job.result = result;
  job.error = null;
  return job;
};

export const markBulkActionJobFailed = (jobId, errorPayload = null) => {
  const job = findBulkActionJob(jobId);
  if (!job) return null;

  const finishedAt = Date.now();
  job.status = BULK_ACTION_JOB_STATUS.FAILED;
  job.finishedAt = finishedAt;
  job.expiresAt = finishedAt + BULK_ACTION_JOB_TTL_MS;
  job.error = errorPayload || null;
  return job;
};

export const buildBulkActionJobResponse = (job) => {
  if (!job) return null;

  return {
    jobId: String(job.jobId || '').trim(),
    module: String(job.module || '').trim(),
    action: String(job.action || '').trim(),
    status: String(job.status || '').trim(),
    metadata: job.metadata || null,
    createdAt: job.createdAt || null,
    startedAt: job.startedAt || null,
    finishedAt: job.finishedAt || null,
    expiresAt: job.expiresAt || null,
    result: job.status === BULK_ACTION_JOB_STATUS.COMPLETED ? (job.result || null) : null,
    error: job.status === BULK_ACTION_JOB_STATUS.FAILED ? (job.error || null) : null,
  };
};

export default {
  BULK_ACTION_JOB_STATUS,
  createBulkActionJob,
  findBulkActionJob,
  markBulkActionJobRunning,
  markBulkActionJobCompleted,
  markBulkActionJobFailed,
  buildBulkActionJobResponse,
};
