import httpStatus from 'http-status';
import {
    listChangeRequests,
    getChangeRequestByRequestId,
    approveChangeRequest,
    rejectChangeRequest,
    retryChangeRequest,
} from '../services/approvalService.js';
import { findAdminById } from '../services/authService.js';
import { approvalListQuerySchema } from '../validators/approvalValidator.js';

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
                details: error.details?.map((item) => ({
                    message: item.message,
                    path: item.path.join('.'),
                })),
            });
        }
        return next(error);
    }
};

export const getApprovalRequestDetail = async (req, res, next) => {
    try {
        const requestDoc = await getChangeRequestByRequestId(req.params.requestId);
        return res.status(httpStatus.OK).json({
            data: {
                id: requestDoc.id,
                requestId: requestDoc.requestId,
                module: requestDoc.module,
                operation: requestDoc.operation,
                status: requestDoc.status,
                category: requestDoc.category || '',
                targetId: requestDoc.targetId || '',
                payload: requestDoc.payload || null,
                requestedBy: requestDoc.requestedBy || null,
                review: requestDoc.review || {},
                apply: requestDoc.apply || {},
                createdAt: requestDoc.createdAt,
                updatedAt: requestDoc.updatedAt,
            },
        });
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

        return res.status(httpStatus.OK).json({
            message: 'Đã từ chối yêu cầu thay đổi.',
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

export default {
    getApprovalRequests,
    getApprovalRequestDetail,
    approveApprovalRequest,
    rejectApprovalRequest,
    retryApprovalRequest,
};
