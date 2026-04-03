import httpStatus from 'http-status';
import {
    listChangeRequests,
    getChangeRequestDetailByRequestId,
    approveChangeRequest,
    rejectChangeRequest,
    retryChangeRequest,
} from '../services/approvalService.js';
import {
    listImportBatches,
    getImportBatchDetailByBatchId,
    approveAllImportBatchRequests,
    rejectAllImportBatchRequests,
    approveSelectedImportBatchRequests,
    rejectSelectedImportBatchRequests,
} from '../services/approvalBatchService.js';
import { findAdminById } from '../services/authService.js';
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
    try {
        const reviewer = await buildReviewerInfo(req);
        const result = await approveAllImportBatchRequests({
            batchId: req.params.batchId,
            reviewer,
            reviewNote: req.validatedBody?.reviewNote || '',
            mode: req.validatedBody?.mode || 'best_effort',
        });
        return res.status(httpStatus.OK).json({
            message: 'Đã xử lý duyệt toàn bộ request trong lô.',
            data: result,
        });
    } catch (error) {
        return next(error);
    }
};

export const rejectAllApprovalBatchRequests = async (req, res, next) => {
    try {
        const reviewer = await buildReviewerInfo(req);
        const result = await rejectAllImportBatchRequests({
            batchId: req.params.batchId,
            reviewer,
            reviewNote: req.validatedBody?.reviewNote || '',
            mode: req.validatedBody?.mode || 'best_effort',
        });
        return res.status(httpStatus.OK).json({
            message: 'Đã xử lý từ chối toàn bộ request trong lô.',
            data: result,
        });
    } catch (error) {
        return next(error);
    }
};

export const approveSelectedApprovalBatchRequests = async (req, res, next) => {
    try {
        const reviewer = await buildReviewerInfo(req);
        const result = await approveSelectedImportBatchRequests({
            batchId: req.params.batchId,
            requestIds: req.validatedBody?.requestIds || [],
            reviewer,
            reviewNote: req.validatedBody?.reviewNote || '',
            mode: req.validatedBody?.mode || 'best_effort',
        });
        return res.status(httpStatus.OK).json({
            message: 'Đã xử lý duyệt các request đã chọn trong lô.',
            data: result,
        });
    } catch (error) {
        return next(error);
    }
};

export const rejectSelectedApprovalBatchRequests = async (req, res, next) => {
    try {
        const reviewer = await buildReviewerInfo(req);
        const result = await rejectSelectedImportBatchRequests({
            batchId: req.params.batchId,
            requestIds: req.validatedBody?.requestIds || [],
            reviewer,
            reviewNote: req.validatedBody?.reviewNote || '',
            mode: req.validatedBody?.mode || 'best_effort',
        });
        return res.status(httpStatus.OK).json({
            message: 'Đã xử lý từ chối các request đã chọn trong lô.',
            data: result,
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
    getApprovalBatches,
    getApprovalBatchDetail,
    approveAllApprovalBatchRequests,
    rejectAllApprovalBatchRequests,
    approveSelectedApprovalBatchRequests,
    rejectSelectedApprovalBatchRequests,
};
