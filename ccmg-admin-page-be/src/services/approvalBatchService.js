import { randomUUID } from 'crypto';
import {
    getChangeRequestModel,
    CHANGE_BATCH_TYPE,
    CHANGE_MODULE,
    CHANGE_STATUS,
} from '../models/ChangeRequest.js';
import {
    getImportBatchModel,
    IMPORT_BATCH_STATUS,
} from '../models/ImportBatch.js';
import {
    approveChangeRequest,
    rejectChangeRequest,
    retryChangeRequest,
} from './approvalService.js';

export const ACTION_MODE = {
    STRICT: 'strict',
    BEST_EFFORT: 'best_effort',
};

export const BATCH_ACTION_JOB_STATUS = {
    PENDING: 'pending',
    RUNNING: 'running',
    COMPLETED: 'completed',
    FAILED: 'failed',
};

const BATCH_ACTION_TYPE = {
    APPROVE_ALL: 'approve-all',
    REJECT_ALL: 'reject-all',
    APPROVE_SELECTED: 'approve-selected',
    REJECT_SELECTED: 'reject-selected',
};

const BATCH_ACTION_JOB_TTL_MS = 60 * 60 * 1000;
const batchActionJobStore = new Map();

const sanitizeId = (value) => (
    typeof value === 'string' || typeof value === 'number'
        ? value.toString().trim()
        : ''
);

const toNonNegativeInt = (value, fallback = 0) => {
    const parsed = Number.parseInt(value, 10);
    if (!Number.isInteger(parsed) || parsed < 0) return fallback;
    return parsed;
};

const toPositiveInt = (value, fallback = 1) => {
    const parsed = Number.parseInt(value, 10);
    if (!Number.isInteger(parsed) || parsed < 1) return fallback;
    return parsed;
};

const normalizeActionMode = (value) => (
    value === ACTION_MODE.STRICT ? ACTION_MODE.STRICT : ACTION_MODE.BEST_EFFORT
);

const normalizeBatchActionType = (value) => {
    const normalizedValue = sanitizeId(value);
    if (Object.values(BATCH_ACTION_TYPE).includes(normalizedValue)) return normalizedValue;
    return '';
};

const cleanupExpiredBatchActionJobs = () => {
    const now = Date.now();
    for (const [jobId, job] of batchActionJobStore.entries()) {
        if (!job) {
            batchActionJobStore.delete(jobId);
            continue;
        }

        // Không xóa job đang chạy để FE có thể polling trạng thái.
        if (job.status === BATCH_ACTION_JOB_STATUS.RUNNING) continue;
        if (!job.expiresAt || job.expiresAt > now) continue;

        batchActionJobStore.delete(jobId);
    }
};

const getBatchActionJob = (jobId) => {
    cleanupExpiredBatchActionJobs();
    const normalizedJobId = sanitizeId(jobId);
    if (!normalizedJobId) return null;
    return batchActionJobStore.get(normalizedJobId) || null;
};

const mapBatchActionJob = (job) => ({
    jobId: sanitizeId(job?.jobId),
    batchId: sanitizeId(job?.batchId),
    action: sanitizeId(job?.action),
    mode: sanitizeId(job?.mode),
    requestIds: Array.isArray(job?.requestIds) ? job.requestIds : [],
    status: sanitizeId(job?.status),
    createdAt: job?.createdAt || null,
    startedAt: job?.startedAt || null,
    finishedAt: job?.finishedAt || null,
    expiresAt: job?.expiresAt || null,
    result: job?.status === BATCH_ACTION_JOB_STATUS.COMPLETED ? (job?.result || null) : null,
    error: job?.status === BATCH_ACTION_JOB_STATUS.FAILED ? (job?.error || null) : null,
});

const sanitizeRequester = (requester = {}) => {
    const id = sanitizeId(requester.id);
    const username = sanitizeId(requester.username);
    if (!id || !username) {
        const error = new Error('Người tạo lô duyệt không hợp lệ.');
        error.status = 400;
        throw error;
    }

    return {
        id,
        username,
        displayName: sanitizeId(requester.displayName) || username,
        roles: Array.isArray(requester.roles)
            ? requester.roles.map((role) => sanitizeId(role)).filter(Boolean)
            : [],
    };
};

const mapBatchSummary = (summary = {}) => ({
    total: toNonNegativeInt(summary.total, 0),
    createCount: toNonNegativeInt(summary.createCount, 0),
    updateCount: toNonNegativeInt(summary.updateCount, 0),
    warningCount: toNonNegativeInt(summary.warningCount, 0),
    errorCount: toNonNegativeInt(summary.errorCount, 0),
    skippedCount: toNonNegativeInt(summary.skippedCount, 0),
    pendingCount: toNonNegativeInt(summary.pendingCount, 0),
    appliedCount: toNonNegativeInt(summary.appliedCount, 0),
    rejectedCount: toNonNegativeInt(summary.rejectedCount, 0),
    failedCount: toNonNegativeInt(summary.failedCount, 0),
});

const mapBatchItem = (doc) => ({
    id: doc.id,
    batchId: doc.batchId,
    module: doc.module,
    batchType: doc.batchType,
    category: doc.category || '',
    fileName: doc.fileName || '',
    sheetName: doc.sheetName || '',
    createdBy: doc.createdBy || null,
    status: doc.status,
    summary: mapBatchSummary(doc.summary),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
});

const mapRequestItem = (doc) => ({
    id: doc.id,
    requestId: doc.requestId,
    module: doc.module,
    operation: doc.operation,
    status: doc.status,
    category: doc.category || '',
    targetId: doc.targetId || '',
    targetLabel: doc.targetLabel || '',
    summary: doc.summary || '',
    batchId: doc.batchId || '',
    batchType: doc.batchType || '',
    batchOrder: Number.isInteger(doc.batchOrder) ? doc.batchOrder : 0,
    batchStt: sanitizeId(doc.batchStt),
    requestedBy: doc.requestedBy || null,
    apply: doc.apply || {},
    rollback: doc.rollback || {},
    review: doc.review || {},
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
});

const deriveBatchStatus = ({ totalRequests, pendingCount, appliedCount, rejectedCount }) => {
    if (totalRequests <= 0) return IMPORT_BATCH_STATUS.PENDING_ALL;

    if (pendingCount > 0) {
        return pendingCount === totalRequests
            ? IMPORT_BATCH_STATUS.PENDING_ALL
            : IMPORT_BATCH_STATUS.PENDING_PARTIAL;
    }

    if (appliedCount === totalRequests) return IMPORT_BATCH_STATUS.APPLIED_ALL;
    if (rejectedCount === totalRequests) return IMPORT_BATCH_STATUS.REJECTED_ALL;
    return IMPORT_BATCH_STATUS.PARTIAL_DONE;
};

const getBatchByBatchIdDoc = async (batchId) => {
    const normalizedBatchId = sanitizeId(batchId);
    if (!normalizedBatchId) {
        const error = new Error('Thiếu mã lô duyệt.');
        error.status = 400;
        throw error;
    }

    const ImportBatch = getImportBatchModel();
    const batchDoc = await ImportBatch.findOne({ batchId: normalizedBatchId });
    if (!batchDoc) {
        const error = new Error('Không tìm thấy lô duyệt.');
        error.status = 404;
        throw error;
    }
    return batchDoc;
};

const getBatchRequests = async (batchId) => {
    const ChangeRequest = getChangeRequestModel();
    return ChangeRequest.find({ batchId: sanitizeId(batchId) }).sort({ batchOrder: 1, createdAt: 1 });
};

const getStatusCountsByBatchId = async (batchId) => {
    const ChangeRequest = getChangeRequestModel();
    const normalizedBatchId = sanitizeId(batchId);

    const [totalRequests, groupedStatus] = await Promise.all([
        ChangeRequest.countDocuments({ batchId: normalizedBatchId }),
        ChangeRequest.aggregate([
            { $match: { batchId: normalizedBatchId } },
            { $group: { _id: '$status', count: { $sum: 1 } } },
        ]),
    ]);

    const groupedMap = new Map(
        groupedStatus.map((item) => [sanitizeId(item._id), toNonNegativeInt(item.count, 0)])
    );

    return {
        totalRequests,
        pendingCount:
            (groupedMap.get(CHANGE_STATUS.PENDING) || 0)
            + (groupedMap.get(CHANGE_STATUS.APPROVED) || 0),
        appliedCount: groupedMap.get(CHANGE_STATUS.APPLIED) || 0,
        rejectedCount: groupedMap.get(CHANGE_STATUS.REJECTED) || 0,
        failedCount: groupedMap.get(CHANGE_STATUS.FAILED) || 0,
    };
};

const refreshBatchStatusByDoc = async (batchDoc) => {
    const statusCounts = await getStatusCountsByBatchId(batchDoc.batchId);
    const nextStatus = deriveBatchStatus(statusCounts);

    batchDoc.summary = {
        ...mapBatchSummary(batchDoc.summary),
        pendingCount: statusCounts.pendingCount,
        appliedCount: statusCounts.appliedCount,
        rejectedCount: statusCounts.rejectedCount,
        failedCount: statusCounts.failedCount,
    };
    batchDoc.status = nextStatus;
    await batchDoc.save();
    return mapBatchItem(batchDoc);
};

const executeActionOnRequest = async ({ action, requestDoc, reviewer, reviewNote }) => {
    if (action === 'approve') {
        if (requestDoc.status === CHANGE_STATUS.FAILED) {
            return retryChangeRequest(requestDoc.requestId, reviewer, reviewNote);
        }
        return approveChangeRequest(requestDoc.requestId, reviewer, reviewNote);
    }
    return rejectChangeRequest(requestDoc.requestId, reviewer, reviewNote);
};

const isActionableStatus = (status) => (
    [CHANGE_STATUS.PENDING, CHANGE_STATUS.FAILED].includes(status)
);

const buildOperationResult = (
    resultRows = [],
    mode = ACTION_MODE.BEST_EFFORT,
    shouldHaltOnError = false
) => {
    const applied = resultRows.filter((item) => item.status === 'success').length;
    const failed = resultRows.filter((item) => item.status === 'failed').length;
    const skipped = resultRows.filter((item) => item.status === 'skipped').length;
    const halted = shouldHaltOnError && failed > 0;

    return {
        mode,
        halted,
        applied,
        failed,
        skipped,
        total: resultRows.length,
        results: resultRows,
    };
};

const processBatchAction = async ({
    batchDoc,
    requests,
    action,
    reviewer,
    reviewNote,
    mode,
    selectedRequestIds = null,
}) => {
    const normalizedMode = normalizeActionMode(mode);
    const selectedSet = Array.isArray(selectedRequestIds)
        ? new Set(selectedRequestIds.map((item) => sanitizeId(item)).filter(Boolean))
        : null;
    /**
     * Chuẩn hóa requestId trước khi lọc để tránh lệch kiểu dữ liệu
     * (ví dụ String object, dữ liệu có khoảng trắng...).
     */
    const actionableRequests = requests.filter((item) => {
        const normalizedRequestId = sanitizeId(item?.requestId);
        if (!normalizedRequestId) return false;
        if (!isActionableStatus(item?.status)) return false;
        if (selectedSet && !selectedSet.has(normalizedRequestId)) return false;
        return true;
    });
    const actionableRequestIds = actionableRequests.map((item) => sanitizeId(item.requestId));
    /**
     * Chỉ cho phép dừng sớm ở nhánh duyệt.
     * Với nhánh từ chối, luôn chạy hết để tránh người dùng phải bấm nhiều lần.
     */
    const shouldHaltOnError = normalizedMode === ACTION_MODE.STRICT && action === 'approve';

    const results = [];
    for (const requestDoc of actionableRequests) {
        try {
            const requestId = sanitizeId(requestDoc?.requestId);
            const response = await executeActionOnRequest({
                action,
                requestDoc,
                reviewer,
                reviewNote,
            });
            results.push({
                requestId,
                status: 'success',
                nextStatus: response?.status || '',
                message: response?.status === CHANGE_STATUS.APPLIED
                    ? 'Đã áp dụng thành công.'
                    : 'Đã xử lý thành công.',
            });
        } catch (error) {
            results.push({
                requestId: sanitizeId(requestDoc?.requestId),
                status: 'failed',
                message: error?.message || 'Xử lý request thất bại.',
            });
            if (shouldHaltOnError) break;
        }
    }

    const processedSet = new Set(results.map((item) => item.requestId));
    if (shouldHaltOnError) {
        actionableRequestIds
            .filter((requestId) => !processedSet.has(requestId))
            .forEach((requestId) => {
                results.push({
                    requestId,
                    status: 'skipped',
                    message: 'Bị bỏ qua do dừng theo chế độ strict.',
                });
            });
    }

    const refreshedBatch = await refreshBatchStatusByDoc(batchDoc);
    return {
        batch: refreshedBatch,
        operation: buildOperationResult(results, normalizedMode, shouldHaltOnError),
    };
};

export const createImportQuestionBatch = async ({
    module = CHANGE_MODULE.QUESTION,
    category = '',
    fileName = '',
    sheetName = '',
    createdBy,
    summary = {},
}) => {
    if (module !== CHANGE_MODULE.QUESTION) {
        const error = new Error('Hiện tại chỉ hỗ trợ tạo lô import cho module câu hỏi.');
        error.status = 400;
        throw error;
    }

    const normalizedRequester = sanitizeRequester(createdBy);
    const ImportBatch = getImportBatchModel();
    const normalizedSummary = mapBatchSummary(summary);

    const createdDoc = await ImportBatch.create({
        batchId: randomUUID(),
        module,
        batchType: CHANGE_BATCH_TYPE.IMPORT_QUESTION,
        category: sanitizeId(category),
        fileName: sanitizeId(fileName),
        sheetName: sanitizeId(sheetName),
        createdBy: normalizedRequester,
        summary: normalizedSummary,
        status: IMPORT_BATCH_STATUS.PENDING_ALL,
    });

    return mapBatchItem(createdDoc);
};

export const createImportDictionaryBatch = async ({
    module = CHANGE_MODULE.DICTIONARY,
    category = '',
    fileName = '',
    sheetName = '',
    createdBy,
    summary = {},
}) => {
    if (module !== CHANGE_MODULE.DICTIONARY) {
        const error = new Error('Hiện tại chỉ hỗ trợ tạo lô import cho module từ điển.');
        error.status = 400;
        throw error;
    }

    const normalizedRequester = sanitizeRequester(createdBy);
    const ImportBatch = getImportBatchModel();
    const normalizedSummary = mapBatchSummary(summary);

    const createdDoc = await ImportBatch.create({
        batchId: randomUUID(),
        module,
        batchType: CHANGE_BATCH_TYPE.IMPORT_DICTIONARY,
        category: sanitizeId(category),
        fileName: sanitizeId(fileName),
        sheetName: sanitizeId(sheetName),
        createdBy: normalizedRequester,
        summary: normalizedSummary,
        status: IMPORT_BATCH_STATUS.PENDING_ALL,
    });

    return mapBatchItem(createdDoc);
};

export const setImportBatchSummary = async (batchId, summary = {}) => {
    const batchDoc = await getBatchByBatchIdDoc(batchId);
    batchDoc.summary = {
        ...mapBatchSummary(batchDoc.summary),
        ...mapBatchSummary(summary),
    };
    await batchDoc.save();
    return refreshBatchStatusByDoc(batchDoc);
};

export const refreshImportBatchStatus = async (batchId) => {
    const batchDoc = await getBatchByBatchIdDoc(batchId);
    return refreshBatchStatusByDoc(batchDoc);
};

export const listImportBatches = async (query = {}) => {
    const page = toPositiveInt(query.page, 1);
    const limit = Math.min(toPositiveInt(query.limit, 20), 100);
    const status = sanitizeId(query.status);
    const module = sanitizeId(query.module);
    const batchType = sanitizeId(query.batchType);
    const search = sanitizeId(query.search);

    const filter = {};
    if (status && Object.values(IMPORT_BATCH_STATUS).includes(status)) {
        filter.status = status;
    }
    if (module && Object.values(CHANGE_MODULE).includes(module)) {
        filter.module = module;
    }
    if (batchType && Object.values(CHANGE_BATCH_TYPE).includes(batchType)) {
        filter.batchType = batchType;
    }
    if (search) {
        const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [
            { batchId: { $regex: regex } },
            { fileName: { $regex: regex } },
            { sheetName: { $regex: regex } },
            { category: { $regex: regex } },
            { 'createdBy.username': { $regex: regex } },
            { 'createdBy.displayName': { $regex: regex } },
        ];
    }

    const skip = (page - 1) * limit;
    const ImportBatch = getImportBatchModel();
    const [items, total] = await Promise.all([
        ImportBatch.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
        ImportBatch.countDocuments(filter),
    ]);

    return {
        items: items.map((item) => mapBatchItem(item)),
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
    };
};

export const getImportBatchDetailByBatchId = async (batchId) => {
    const batchDoc = await getBatchByBatchIdDoc(batchId);
    const requests = await getBatchRequests(batchDoc.batchId);
    const refreshedBatch = await refreshBatchStatusByDoc(batchDoc);

    return {
        ...refreshedBatch,
        requests: requests.map((item) => mapRequestItem(item)),
    };
};

export const approveAllImportBatchRequests = async ({
    batchId,
    reviewer,
    reviewNote = '',
    mode = ACTION_MODE.BEST_EFFORT,
}) => {
    const normalizedReviewer = sanitizeRequester(reviewer);
    const batchDoc = await getBatchByBatchIdDoc(batchId);
    const requests = await getBatchRequests(batchDoc.batchId);

    return processBatchAction({
        batchDoc,
        requests,
        action: 'approve',
        reviewer: normalizedReviewer,
        reviewNote: sanitizeId(reviewNote),
        mode,
    });
};

export const rejectAllImportBatchRequests = async ({
    batchId,
    reviewer,
    reviewNote = '',
    mode = ACTION_MODE.BEST_EFFORT,
}) => {
    const normalizedReviewer = sanitizeRequester(reviewer);
    const batchDoc = await getBatchByBatchIdDoc(batchId);
    const requests = await getBatchRequests(batchDoc.batchId);

    return processBatchAction({
        batchDoc,
        requests,
        action: 'reject',
        reviewer: normalizedReviewer,
        reviewNote: sanitizeId(reviewNote),
        mode,
    });
};

const normalizeSelectedRequestIds = (requestIds = []) => (
    Array.from(new Set(
        (Array.isArray(requestIds) ? requestIds : [])
            .map((item) => sanitizeId(item))
            .filter(Boolean)
    ))
);

const validateSelectedRequestIds = (requests = [], selectedRequestIds = []) => {
    if (!selectedRequestIds.length) {
        const error = new Error('Danh sách request đang trống.');
        error.status = 400;
        throw error;
    }

    const requestMap = new Map(requests.map((item) => [item.requestId, item]));
    const invalidRequestId = selectedRequestIds.find((requestId) => !requestMap.has(requestId));
    if (invalidRequestId) {
        const error = new Error(`Request ${invalidRequestId} không thuộc lô duyệt này.`);
        error.status = 400;
        throw error;
    }

    const notActionableRequestId = selectedRequestIds.find((requestId) => {
        const requestDoc = requestMap.get(requestId);
        return !isActionableStatus(requestDoc?.status);
    });
    if (notActionableRequestId) {
        const error = new Error(`Request ${notActionableRequestId} đã được xử lý trước đó, không thể thao tác lại.`);
        error.status = 400;
        throw error;
    }
};

export const approveSelectedImportBatchRequests = async ({
    batchId,
    requestIds = [],
    reviewer,
    reviewNote = '',
    mode = ACTION_MODE.BEST_EFFORT,
}) => {
    const normalizedReviewer = sanitizeRequester(reviewer);
    const normalizedRequestIds = normalizeSelectedRequestIds(requestIds);
    const batchDoc = await getBatchByBatchIdDoc(batchId);
    const requests = await getBatchRequests(batchDoc.batchId);
    validateSelectedRequestIds(requests, normalizedRequestIds);

    return processBatchAction({
        batchDoc,
        requests,
        action: 'approve',
        reviewer: normalizedReviewer,
        reviewNote: sanitizeId(reviewNote),
        mode,
        selectedRequestIds: normalizedRequestIds,
    });
};

export const rejectSelectedImportBatchRequests = async ({
    batchId,
    requestIds = [],
    reviewer,
    reviewNote = '',
    mode = ACTION_MODE.BEST_EFFORT,
}) => {
    const normalizedReviewer = sanitizeRequester(reviewer);
    const normalizedRequestIds = normalizeSelectedRequestIds(requestIds);
    const batchDoc = await getBatchByBatchIdDoc(batchId);
    const requests = await getBatchRequests(batchDoc.batchId);
    validateSelectedRequestIds(requests, normalizedRequestIds);

    return processBatchAction({
        batchDoc,
        requests,
        action: 'reject',
        reviewer: normalizedReviewer,
        reviewNote: sanitizeId(reviewNote),
        mode,
        selectedRequestIds: normalizedRequestIds,
    });
};

const executeImportBatchAction = async ({
    action,
    batchId,
    reviewer,
    reviewNote,
    mode,
    requestIds,
}) => {
    if (action === BATCH_ACTION_TYPE.APPROVE_ALL) {
        return approveAllImportBatchRequests({
            batchId,
            reviewer,
            reviewNote,
            mode,
        });
    }

    if (action === BATCH_ACTION_TYPE.REJECT_ALL) {
        return rejectAllImportBatchRequests({
            batchId,
            reviewer,
            reviewNote,
            mode,
        });
    }

    if (action === BATCH_ACTION_TYPE.APPROVE_SELECTED) {
        return approveSelectedImportBatchRequests({
            batchId,
            requestIds,
            reviewer,
            reviewNote,
            mode,
        });
    }

    if (action === BATCH_ACTION_TYPE.REJECT_SELECTED) {
        return rejectSelectedImportBatchRequests({
            batchId,
            requestIds,
            reviewer,
            reviewNote,
            mode,
        });
    }

    const error = new Error('Hành động xử lý lô duyệt không hợp lệ.');
    error.status = 400;
    throw error;
};

// Tạo job xử lý duyệt/từ chối lô import chạy nền để tránh timeout 504.
export const startImportBatchActionJob = async ({
    batchId,
    action,
    reviewer,
    reviewNote = '',
    mode = ACTION_MODE.BEST_EFFORT,
    requestIds = [],
}) => {
    const normalizedBatchId = sanitizeId(batchId);
    if (!normalizedBatchId) {
        const error = new Error('Thiếu mã lô duyệt.');
        error.status = 400;
        throw error;
    }

    const normalizedAction = normalizeBatchActionType(action);
    if (!normalizedAction) {
        const error = new Error('Hành động xử lý lô duyệt không hợp lệ.');
        error.status = 400;
        throw error;
    }

    // Validate batch tồn tại sớm để phản hồi lỗi ngay.
    await getBatchByBatchIdDoc(normalizedBatchId);

    const normalizedReviewer = sanitizeRequester(reviewer);
    const normalizedMode = normalizeActionMode(mode);
    const normalizedReviewNote = sanitizeId(reviewNote);
    const normalizedRequestIds = normalizeSelectedRequestIds(requestIds);

    cleanupExpiredBatchActionJobs();

    const createdAt = Date.now();
    const jobId = randomUUID();
    const jobRecord = {
        jobId,
        batchId: normalizedBatchId,
        action: normalizedAction,
        mode: normalizedMode,
        requestIds: normalizedRequestIds,
        status: BATCH_ACTION_JOB_STATUS.PENDING,
        createdAt,
        startedAt: null,
        finishedAt: null,
        expiresAt: createdAt + BATCH_ACTION_JOB_TTL_MS,
        result: null,
        error: null,
    };
    batchActionJobStore.set(jobId, jobRecord);

    setImmediate(async () => {
        const runningJob = batchActionJobStore.get(jobId);
        if (!runningJob) return;

        runningJob.status = BATCH_ACTION_JOB_STATUS.RUNNING;
        runningJob.startedAt = Date.now();
        runningJob.expiresAt = runningJob.startedAt + BATCH_ACTION_JOB_TTL_MS;

        try {
            const result = await executeImportBatchAction({
                action: normalizedAction,
                batchId: normalizedBatchId,
                reviewer: normalizedReviewer,
                reviewNote: normalizedReviewNote,
                mode: normalizedMode,
                requestIds: normalizedRequestIds,
            });

            const completedAt = Date.now();
            runningJob.status = BATCH_ACTION_JOB_STATUS.COMPLETED;
            runningJob.finishedAt = completedAt;
            runningJob.expiresAt = completedAt + BATCH_ACTION_JOB_TTL_MS;
            runningJob.result = result;
            runningJob.error = null;
        } catch (error) {
            const failedAt = Date.now();
            runningJob.status = BATCH_ACTION_JOB_STATUS.FAILED;
            runningJob.finishedAt = failedAt;
            runningJob.expiresAt = failedAt + BATCH_ACTION_JOB_TTL_MS;
            runningJob.error = {
                message: error?.message || 'Xử lý lô duyệt thất bại.',
                status: Number.isInteger(error?.status) ? error.status : 500,
            };
        }
    });

    return mapBatchActionJob(jobRecord);
};

// Lấy trạng thái job xử lý lô import để frontend polling.
export const getImportBatchActionJobStatus = async (batchId, jobId) => {
    const normalizedBatchId = sanitizeId(batchId);
    if (!normalizedBatchId) {
        const error = new Error('Thiếu mã lô duyệt.');
        error.status = 400;
        throw error;
    }

    const normalizedJobId = sanitizeId(jobId);
    if (!normalizedJobId) {
        const error = new Error('Thiếu mã job xử lý lô duyệt.');
        error.status = 400;
        throw error;
    }

    const job = getBatchActionJob(normalizedJobId);
    if (!job) {
        const error = new Error('Không tìm thấy job xử lý lô duyệt hoặc job đã hết hạn.');
        error.status = 404;
        throw error;
    }

    if (sanitizeId(job.batchId) !== normalizedBatchId) {
        const error = new Error('Mã lô duyệt không khớp với job.');
        error.status = 400;
        throw error;
    }

    return mapBatchActionJob(job);
};

export default {
    ACTION_MODE,
    BATCH_ACTION_JOB_STATUS,
    createImportQuestionBatch,
    createImportDictionaryBatch,
    setImportBatchSummary,
    refreshImportBatchStatus,
    listImportBatches,
    getImportBatchDetailByBatchId,
    approveAllImportBatchRequests,
    rejectAllImportBatchRequests,
    approveSelectedImportBatchRequests,
    rejectSelectedImportBatchRequests,
    startImportBatchActionJob,
    getImportBatchActionJobStatus,
};
