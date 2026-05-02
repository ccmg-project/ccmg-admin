import httpStatus from 'http-status';
import {
    listChangeRequests,
    getChangeRequestDetailByRequestId,
    approveChangeRequest,
    rejectChangeRequest,
    retryChangeRequest,
    runApproveAllRequestsOperation,
    startApproveAllRequestsJob,
    getRequestApproveAllJobStatus,
} from '../services/approval/approvalService.js';
import {
    listImportBatches,
    getImportBatchDetailByBatchId,
    approveAllImportBatchRequests,
    rejectAllImportBatchRequests,
    approveSelectedImportBatchRequests,
    rejectSelectedImportBatchRequests,
    startImportBatchActionJob,
    getImportBatchActionJobStatus,
} from '../services/approval/approvalBatchService.js';
import { findAdminById } from '../services/auth/authService.js';
import {
    approvalListQuerySchema,
    approvalBatchListQuerySchema,
} from '../validators/approvalValidator.js';

const buildReviewerInfo = async (req) => {
    const userId = req.user?.id;
    const roles = Array.isArray(req.user?.roles) ? req.user.roles : [];
    if (!userId) return null;

    const admin = await findAdminById(userId);
    const username = admin?.username || req.user?.username || '';
    const displayName = admin?.displayName || username;

    return {
        id: userId,
        username,
        displayName,
        roles,
    };
};

const mapValidationDetails = (error) => (
    error.details?.map((item) => ({
        message: item.message,
        path: item.path.join('.'),
    })) || []
);

// Parse cờ boolean linh hoạt từ body/query.
const parseBooleanFlag = (value, defaultValue = false) => {
    if (value === undefined || value === null || value === '') return defaultValue;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    if (typeof value === 'string') {
        const normalizedValue = value.trim().toLowerCase();
        if (['1', 'true', 'yes', 'y', 'on'].includes(normalizedValue)) return true;
        if (['0', 'false', 'no', 'n', 'off'].includes(normalizedValue)) return false;
    }
    return defaultValue;
};

const BATCH_ACTION = {
    APPROVE_ALL: 'approve-all',
    REJECT_ALL: 'reject-all',
    APPROVE_SELECTED: 'approve-selected',
    REJECT_SELECTED: 'reject-selected',
};

const buildBatchActionPayload = ({ req, reviewer }) => ({
    batchId: req.params.batchId,
    reviewer,
    reviewNote: req.validatedBody?.reviewNote || '',
    mode: req.validatedBody?.mode || 'best_effort',
    requestIds: req.validatedBody?.requestIds || [],
});

const buildRequestApproveAllPayload = ({ req, reviewer }) => ({
    reviewer,
    reviewNote: req.validatedBody?.reviewNote || '',
    mode: req.validatedBody?.mode || 'strict',
    filter: {
        status: req.validatedBody?.status,
        module: req.validatedBody?.module,
        operation: req.validatedBody?.operation,
        search: req.validatedBody?.search,
    },
});

const executeBatchActionSync = async (action, payload) => {
    if (action === BATCH_ACTION.APPROVE_ALL) return approveAllImportBatchRequests(payload);
    if (action === BATCH_ACTION.REJECT_ALL) return rejectAllImportBatchRequests(payload);
    if (action === BATCH_ACTION.APPROVE_SELECTED) return approveSelectedImportBatchRequests(payload);
    if (action === BATCH_ACTION.REJECT_SELECTED) return rejectSelectedImportBatchRequests(payload);

    const error = new Error('Hành động xử lý lô duyệt không hợp lệ.');
    error.status = 400;
    throw error;
};

const buildBatchActionSuccessMessage = (action) => {
    if (action === BATCH_ACTION.APPROVE_ALL) return 'Đã xử lý duyệt toàn bộ request trong lô.';
    if (action === BATCH_ACTION.REJECT_ALL) return 'Đã xử lý từ chối toàn bộ request trong lô.';
    if (action === BATCH_ACTION.APPROVE_SELECTED) return 'Đã xử lý duyệt các request đã chọn trong lô.';
    if (action === BATCH_ACTION.REJECT_SELECTED) return 'Đã xử lý từ chối các request đã chọn trong lô.';
    return 'Đã xử lý lô duyệt thành công.';
};

const runBatchActionController = async (req, res, next, action) => {
    try {
        const reviewer = await buildReviewerInfo(req);
        const payload = buildBatchActionPayload({ req, reviewer });
        const shouldRunAsync = parseBooleanFlag(req.validatedBody?.async, false);

        if (shouldRunAsync) {
            const job = await startImportBatchActionJob({
                ...payload,
                action,
            });
            const {
                mode: actionMode,
                ...jobWithoutMode
            } = job;

            return res.status(httpStatus.ACCEPTED).json({
                message: 'Đã nhận yêu cầu xử lý lô duyệt. Hệ thống đang xử lý nền.',
                data: {
                    ...jobWithoutMode,
                    /**
                     * mode dùng để FE nhận biết đây là luồng async.
                     * actionMode lưu chế độ xử lý nghiệp vụ (best_effort/strict) của job.
                     */
                    mode: 'async',
                    actionMode: actionMode || '',
                },
            });
        }

        const result = await executeBatchActionSync(action, payload);
        return res.status(httpStatus.OK).json({
            message: buildBatchActionSuccessMessage(action),
            data: result,
        });
    } catch (error) {
        return next(error);
    }
};

export const getApprovalRequests = async (req, res, next) => {
    try {
        const query = await approvalListQuerySchema.validateAsync(req.query, {
            abortEarly: false,
            stripUnknown: true,
        });

        const result = await listChangeRequests(query);
        return res.status(httpStatus.OK).json({ data: result });
    } catch (error) {
        if (error.isJoi) {
            return next({
                status: 400,
                message: 'Tham số truy vấn không hợp lệ.',
                details: mapValidationDetails(error),
            });
        }
        return next(error);
    }
};

export const getApprovalRequestDetail = async (req, res, next) => {
    try {
        const requestDetail = await getChangeRequestDetailByRequestId(req.params.requestId);
        return res.status(httpStatus.OK).json({ data: requestDetail });
    } catch (error) {
        return next(error);
    }
};

export const approveApprovalRequest = async (req, res, next) => {
    try {
        const reviewer = await buildReviewerInfo(req);
        const result = await approveChangeRequest(
            req.params.requestId,
            reviewer,
            req.validatedBody?.reviewNote || ''
        );

        return res.status(httpStatus.OK).json({
            message: result.status === 'APPLIED'
                ? 'Đã duyệt và áp dụng thay đổi thành công.'
                : 'Đã duyệt nhưng áp dụng thay đổi thất bại.',
            data: result,
        });
    } catch (error) {
        return next(error);
    }
};

export const rejectApprovalRequest = async (req, res, next) => {
    try {
        const reviewer = await buildReviewerInfo(req);
        const result = await rejectChangeRequest(
            req.params.requestId,
            reviewer,
            req.validatedBody?.reviewNote || ''
        );

        const rollbackStatus = result?.rollback?.status || '';
        const message = rollbackStatus === 'SUCCESS'
            ? 'Đã từ chối yêu cầu và rollback dữ liệu test thành công.'
            : rollbackStatus === 'FAILED'
                ? 'Đã từ chối yêu cầu nhưng rollback dữ liệu test thất bại.'
                : 'Đã từ chối yêu cầu thay đổi.';

        return res.status(httpStatus.OK).json({
            message,
            data: result,
        });
    } catch (error) {
        return next(error);
    }
};

export const retryApprovalRequest = async (req, res, next) => {
    try {
        const reviewer = await buildReviewerInfo(req);
        const result = await retryChangeRequest(
            req.params.requestId,
            reviewer,
            req.validatedBody?.reviewNote || ''
        );

        return res.status(httpStatus.OK).json({
            message: result.status === 'APPLIED'
                ? 'Đã thử lại và áp dụng thay đổi thành công.'
                : 'Đã thử lại nhưng áp dụng thay đổi thất bại.',
            data: result,
        });
    } catch (error) {
        return next(error);
    }
};

export const approveAllApprovalRequests = async (req, res, next) => {
    try {
        const reviewer = await buildReviewerInfo(req);
        const payload = buildRequestApproveAllPayload({ req, reviewer });
        const shouldRunAsync = parseBooleanFlag(req.validatedBody?.async, false);

        if (shouldRunAsync) {
            const job = await startApproveAllRequestsJob(payload);
            const {
                mode: actionMode,
                ...jobWithoutMode
            } = job;

            return res.status(httpStatus.ACCEPTED).json({
                message: 'Đã nhận yêu cầu duyệt tất cả request. Hệ thống đang xử lý nền.',
                data: {
                    ...jobWithoutMode,
                    mode: 'async',
                    actionMode: actionMode || '',
                },
            });
        }

        const result = await runApproveAllRequestsOperation(payload);
        return res.status(httpStatus.OK).json({
            message: 'Đã xử lý duyệt tất cả request theo bộ lọc hiện tại.',
            data: result,
        });
    } catch (error) {
        return next(error);
    }
};

export const getApprovalBatches = async (req, res, next) => {
    try {
        const query = await approvalBatchListQuerySchema.validateAsync(req.query, {
            abortEarly: false,
            stripUnknown: true,
        });
        const result = await listImportBatches(query);
        return res.status(httpStatus.OK).json({ data: result });
    } catch (error) {
        if (error.isJoi) {
            return next({
                status: 400,
                message: 'Tham số truy vấn lô duyệt không hợp lệ.',
                details: mapValidationDetails(error),
            });
        }
        return next(error);
    }
};

export const getApprovalBatchDetail = async (req, res, next) => {
    try {
        const data = await getImportBatchDetailByBatchId(req.params.batchId);
        return res.status(httpStatus.OK).json({ data });
    } catch (error) {
        return next(error);
    }
};

export const approveAllApprovalBatchRequests = async (req, res, next) => {
    return runBatchActionController(req, res, next, BATCH_ACTION.APPROVE_ALL);
};

export const rejectAllApprovalBatchRequests = async (req, res, next) => {
    return runBatchActionController(req, res, next, BATCH_ACTION.REJECT_ALL);
};

export const approveSelectedApprovalBatchRequests = async (req, res, next) => {
    return runBatchActionController(req, res, next, BATCH_ACTION.APPROVE_SELECTED);
};

export const rejectSelectedApprovalBatchRequests = async (req, res, next) => {
    return runBatchActionController(req, res, next, BATCH_ACTION.REJECT_SELECTED);
};


// Trả về trạng thái job duyệt/từ chối lô import để frontend polling.
export const getApprovalBatchActionJobStatusController = async (req, res, next) => {
    try {
        const data = await getImportBatchActionJobStatus(req.params.batchId, req.params.jobId);
        return res.status(httpStatus.OK).json({
            message: 'Đã lấy trạng thái job xử lý lô duyệt.',
            data,
        });
    } catch (error) {
        return next(error);
    }
};

// Trả về trạng thái job duyệt tất cả request để frontend polling.
export const getApprovalRequestActionJobStatusController = async (req, res, next) => {
    try {
        const data = await getRequestApproveAllJobStatus(req.params.jobId);
        return res.status(httpStatus.OK).json({
            message: 'Đã lấy trạng thái job duyệt tất cả request.',
            data,
        });
    } catch (error) {
        return next(error);
    }
};
export default {
    getApprovalRequests,
    getApprovalRequestDetail,
    approveApprovalRequest,
    rejectApprovalRequest,
    retryApprovalRequest,
    approveAllApprovalRequests,
    getApprovalBatches,
    getApprovalBatchDetail,
    approveAllApprovalBatchRequests,
    rejectAllApprovalBatchRequests,
    approveSelectedApprovalBatchRequests,
    rejectSelectedApprovalBatchRequests,
    getApprovalBatchActionJobStatusController,
    getApprovalRequestActionJobStatusController,
};

