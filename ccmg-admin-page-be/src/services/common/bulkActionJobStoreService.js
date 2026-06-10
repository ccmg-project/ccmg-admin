import { randomUUID } from 'crypto';

const BULK_ACTION_JOB_TTL_MS = 60 * 60 * 1000;

const bulkActionJobStore = new Map();

const clampProgressPercent = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  if (parsed < 0) return 0;
  if (parsed > 100) return 100;
  return Math.round(parsed);
};

const buildProgressSnapshot = (progress = {}) => ({
  total: Number.isInteger(progress?.total) && progress.total >= 0 ? progress.total : 0,
  processed: Number.isInteger(progress?.processed) && progress.processed >= 0 ? progress.processed : 0,
  percent: clampProgressPercent(progress?.percent),
  stage: String(progress?.stage || '').trim(),
  detail: progress?.detail && typeof progress.detail === 'object' ? progress.detail : null,
  updatedAt: Date.now(),
});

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
    progress: buildProgressSnapshot(),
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

// Tìm job đang chờ hoặc đang chạy theo module/action và metadata để tránh tạo trùng tác vụ nền.
export const findActiveBulkActionJob = ({
  module = '',
  action = '',
  metadata = null,
} = {}) => {
  cleanupExpiredBulkActionJobs();

  const normalizedModule = String(module || '').trim();
  const normalizedAction = String(action || '').trim();
  const metadataEntries = metadata && typeof metadata === 'object'
    ? Object.entries(metadata)
    : [];

  for (const job of bulkActionJobStore.values()) {
    if (!job) continue;
    if (![BULK_ACTION_JOB_STATUS.PENDING, BULK_ACTION_JOB_STATUS.RUNNING].includes(job.status)) continue;
    if (normalizedModule && job.module !== normalizedModule) continue;
    if (normalizedAction && job.action !== normalizedAction) continue;

    // Metadata được so theo các khóa truyền vào để dùng chung cho nhiều loại job khác nhau.
    const isMatchedMetadata = metadataEntries.every(([key, value]) => (
      String(job.metadata?.[key] || '').trim() === String(value || '').trim()
    ));
    if (isMatchedMetadata) return job;
  }

  return null;
};

export const markBulkActionJobRunning = (jobId) => {
  const job = findBulkActionJob(jobId);
  if (!job) return null;

  const startedAt = Date.now();
  job.status = BULK_ACTION_JOB_STATUS.RUNNING;
  job.startedAt = startedAt;
  job.expiresAt = startedAt + BULK_ACTION_JOB_TTL_MS;
  job.progress = buildProgressSnapshot({
    ...job.progress,
    stage: job.progress?.stage || 'running',
    detail: job.progress?.detail || null,
  });
  return job;
};

// Cập nhật tiến độ xử lý để frontend polling hiển thị theo thời gian thực.
export const updateBulkActionJobProgress = (jobId, progress = {}) => {
  const job = findBulkActionJob(jobId);
  if (!job || job.status !== BULK_ACTION_JOB_STATUS.RUNNING) return null;

  const currentProgress = job.progress || buildProgressSnapshot();
  job.progress = buildProgressSnapshot({
    total: Number.isInteger(progress?.total) ? progress.total : currentProgress.total,
    processed: Number.isInteger(progress?.processed) ? progress.processed : currentProgress.processed,
    percent: progress?.percent ?? currentProgress.percent,
    stage: progress?.stage || currentProgress.stage,
    detail: progress?.detail ?? currentProgress.detail,
  });

  return job;
};

export const markBulkActionJobCompleted = (jobId, result = null) => {
  const job = findBulkActionJob(jobId);
  if (!job) return null;

  const finishedAt = Date.now();
  job.status = BULK_ACTION_JOB_STATUS.COMPLETED;
  job.finishedAt = finishedAt;
  job.expiresAt = finishedAt + BULK_ACTION_JOB_TTL_MS;
  job.progress = buildProgressSnapshot({
    ...job.progress,
    processed: Math.max(Number(job?.progress?.processed || 0), Number(job?.progress?.total || 0)),
    percent: 100,
    stage: 'completed',
  });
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
  job.progress = buildProgressSnapshot({
    ...job.progress,
    stage: 'failed',
  });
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
    progress: job.progress || null,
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
  findActiveBulkActionJob,
  markBulkActionJobRunning,
  updateBulkActionJobProgress,
  markBulkActionJobCompleted,
  markBulkActionJobFailed,
  buildBulkActionJobResponse,
};
