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

const getActionableRequestIds = (requests = []) => (
    requests
        .filter((item) => [CHANGE_STATUS.PENDING, CHANGE_STATUS.FAILED].includes(item.status))
        .map((item) => item.requestId)
);

const isActionableStatus = (status) => (
    [CHANGE_STATUS.PENDING, CHANGE_STATUS.FAILED].includes(status)
);

const buildOperationResult = (resultRows = [], mode = ACTION_MODE.BEST_EFFORT) => {
    const applied = resultRows.filter((item) => item.status === 'success').length;
    const failed = resultRows.filter((item) => item.status === 'failed').length;
    const skipped = resultRows.filter((item) => item.status === 'skipped').length;
    const halted = mode === ACTION_MODE.STRICT && failed > 0;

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

    const actionableRequestIds = selectedSet
        ? requests
            .filter((item) => selectedSet.has(item.requestId) && isActionableStatus(item.status))
            .map((item) => item.requestId)
        : getActionableRequestIds(requests);

    const results = [];
    for (const requestDoc of requests) {
        if (!actionableRequestIds.includes(requestDoc.requestId)) continue;

        try {
            const response = await executeActionOnRequest({
                action,
                requestDoc,
                reviewer,
                reviewNote,
            });
            results.push({
                requestId: requestDoc.requestId,
                status: 'success',
                nextStatus: response?.status || '',
                message: response?.status === CHANGE_STATUS.APPLIED
                    ? 'Đã áp dụng thành công.'
                    : 'Đã xử lý thành công.',
            });
        } catch (error) {
            results.push({
                requestId: requestDoc.requestId,
                status: 'failed',
                message: error?.message || 'Xử lý request thất bại.',
            });
            if (normalizedMode === ACTION_MODE.STRICT) break;
        }
    }

    const processedSet = new Set(results.map((item) => item.requestId));
    actionableRequestIds
        .filter((requestId) => !processedSet.has(requestId))
        .forEach((requestId) => {
            results.push({
                requestId,
                status: 'skipped',
                message: 'Bị bỏ qua do dừng theo chế độ strict.',
            });
        });

    const refreshedBatch = await refreshBatchStatusByDoc(batchDoc);
    return {
        batch: refreshedBatch,
        operation: buildOperationResult(results, normalizedMode),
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

export default {
    ACTION_MODE,
    createImportQuestionBatch,
    setImportBatchSummary,
    refreshImportBatchStatus,
    listImportBatches,
    getImportBatchDetailByBatchId,
    approveAllImportBatchRequests,
    rejectAllImportBatchRequests,
    approveSelectedImportBatchRequests,
    rejectSelectedImportBatchRequests,
};
