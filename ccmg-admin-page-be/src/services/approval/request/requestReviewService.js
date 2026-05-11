export const createApprovalRequestReviewService = (deps = {}) => {
    const {
        CHANGE_OPERATION,
        CHANGE_STATUS,
        sanitizeId,
        sanitizeRequester,
        getChangeRequestModel,
        getChangeRequestByRequestId,
        ensureNoBlockingPreviousRequests,
        applyChangeByModule,
        mapChangeRequest,
        rollbackRejectedRequestOnTest,
        syncTargetMapAfterApply,
        getRequestTestTargetId,
    } = deps;

    const saveApplyFailed = async (requestDoc, error, reviewer) => {
        requestDoc.status = CHANGE_STATUS.FAILED;
        requestDoc.apply = {
            ...requestDoc.apply,
            appliedAt: new Date(),
            appliedBy: reviewer,
            applyResult: null,
            lastError: error?.message || 'Không thể áp dụng thay đổi.',
        };
        await requestDoc.save();
        return mapChangeRequest(requestDoc);
    };

    const applyApprovedRequest = async (requestDoc, reviewer) => {
        try {
            await ensureNoBlockingPreviousRequests(requestDoc);
            const applyResult = await applyChangeByModule(requestDoc);
            requestDoc.status = CHANGE_STATUS.APPLIED;
            requestDoc.apply = {
                ...requestDoc.apply,
                appliedAt: new Date(),
                appliedBy: reviewer,
                applyResult: applyResult || null,
                lastError: '',
            };
            await requestDoc.save();

            // Đồng bộ map id được tách thành bước phụ để không làm fail toàn bộ luồng apply.
            try {
                await syncTargetMapAfterApply(requestDoc, applyResult);
            } catch (error) {
                console.warn(`Cảnh báo đồng bộ mapping thất bại cho request ${requestDoc.requestId}: ${error.message}`);
            }

            return mapChangeRequest(requestDoc);
        } catch (error) {
            return saveApplyFailed(requestDoc, error, reviewer);
        }
    };

    const getConflictErrorForReviewAction = async (requestId, expectedStatuses, fallbackMessage) => {
        const existingRequest = await getChangeRequestByRequestId(requestId);
        const error = new Error(
            expectedStatuses.includes(existingRequest.status)
                ? fallbackMessage
                : 'Yêu cầu này không ở trạng thái cho phép thao tác.'
        );
        error.status = 409;
        throw error;
    };

    const resolveRejectedCreateRollbackDependency = async (targetRequestDoc) => {
        const normalizedOperation = sanitizeId(targetRequestDoc?.operation);
        if (![CHANGE_OPERATION.UPDATE, CHANGE_OPERATION.DELETE].includes(normalizedOperation)) {
            return null;
        }

        const testTargetId = getRequestTestTargetId(targetRequestDoc);
        if (!testTargetId) return null;

        const ChangeRequest = getChangeRequestModel();
        return ChangeRequest.findOne({
            module: targetRequestDoc.module,
            operation: CHANGE_OPERATION.CREATE,
            status: CHANGE_STATUS.REJECTED,
            requestId: { $ne: targetRequestDoc.requestId },
            createdAt: { $lt: targetRequestDoc.createdAt },
            'rollback.status': 'SUCCESS',
            $or: [
                { 'staging.testTargetId': testTargetId },
                { targetId: testTargetId },
            ],
        }).sort({ createdAt: -1, _id: -1 });
    };

    // Bỏ qua rollback UPDATE/DELETE khi bản ghi test đã được dọn bởi request CREATE bị từ chối trước đó.
    const buildSkippedRollbackState = (sourceRequestId) => ({
        attemptedAt: new Date(),
        rolledBackAt: new Date(),
        status: 'SUCCESS',
        rollbackResult: {
            skipped: true,
            reason: 'Bỏ qua rollback vì dữ liệu test đã được xóa bởi request CREATE bị từ chối trước đó.',
            sourceRequestId: sanitizeId(sourceRequestId),
        },
        lastError: '',
    });

    const approveChangeRequest = async (requestId, reviewer, reviewNote = '') => {
        const sanitizedReviewer = sanitizeRequester(reviewer);
        const normalizedRequestId = sanitizeId(requestId);
        const ChangeRequest = getChangeRequestModel();
        const reviewedAt = new Date();

        const pendingRequest = await ChangeRequest.findOne({
            requestId: normalizedRequestId,
            status: CHANGE_STATUS.PENDING,
        });
        if (!pendingRequest) {
            return getConflictErrorForReviewAction(
                requestId,
                [CHANGE_STATUS.PENDING],
                'Không thể duyệt yêu cầu do có xung đột cập nhật.'
            );
        }

        await ensureNoBlockingPreviousRequests(pendingRequest);

        const requestDoc = await ChangeRequest.findOneAndUpdate(
            {
                requestId: normalizedRequestId,
                status: CHANGE_STATUS.PENDING,
            },
            {
                $set: {
                    status: CHANGE_STATUS.APPROVED,
                    'review.reviewedBy': sanitizedReviewer,
                    'review.reviewedAt': reviewedAt,
                    'review.reviewNote': sanitizeId(reviewNote),
                },
            },
            { returnDocument: 'after' }
        );

        if (!requestDoc) {
            return getConflictErrorForReviewAction(
                requestId,
                [CHANGE_STATUS.PENDING],
                'Không thể duyệt yêu cầu do có xung đột cập nhật.'
            );
        }

        return applyApprovedRequest(requestDoc, sanitizedReviewer);
    };

    const rejectChangeRequest = async (requestId, reviewer, reviewNote = '') => {
        const sanitizedReviewer = sanitizeRequester(reviewer);
        const normalizedRequestId = sanitizeId(requestId);
        const ChangeRequest = getChangeRequestModel();

        const requestDoc = await ChangeRequest.findOneAndUpdate(
            {
                requestId: normalizedRequestId,
                status: { $in: [CHANGE_STATUS.PENDING, CHANGE_STATUS.FAILED] },
            },
            {
                $set: {
                    status: CHANGE_STATUS.REJECTED,
                    'review.reviewedBy': sanitizedReviewer,
                    'review.reviewedAt': new Date(),
                    'review.reviewNote': sanitizeId(reviewNote),
                },
            },
            { returnDocument: 'after' }
        );

        if (!requestDoc) {
            const existingRequest = await getChangeRequestByRequestId(requestId);
            const error = new Error(
                existingRequest.status === CHANGE_STATUS.PENDING || existingRequest.status === CHANGE_STATUS.FAILED
                    ? 'Không thể từ chối yêu cầu do có xung đột cập nhật.'
                    : 'Yêu cầu này không thể từ chối ở trạng thái hiện tại.'
            );
            error.status = 409;
            throw error;
        }

        const rejectedCreateDependency = await resolveRejectedCreateRollbackDependency(requestDoc);
        const rollbackState = rejectedCreateDependency
            ? buildSkippedRollbackState(rejectedCreateDependency.requestId)
            : await rollbackRejectedRequestOnTest(requestDoc);
        requestDoc.rollback = {
            attemptedAt: rollbackState.attemptedAt,
            rolledBackAt: rollbackState.rolledBackAt,
            status: rollbackState.status,
            rollbackResult: rollbackState.rollbackResult,
            lastError: rollbackState.lastError,
        };
        await requestDoc.save();

        return mapChangeRequest(requestDoc);
    };

    const retryChangeRequest = async (requestId, reviewer, reviewNote = '') => {
        const sanitizedReviewer = sanitizeRequester(reviewer);
        const normalizedRequestId = sanitizeId(requestId);
        const ChangeRequest = getChangeRequestModel();

        const failedRequest = await ChangeRequest.findOne({
            requestId: normalizedRequestId,
            status: CHANGE_STATUS.FAILED,
        });
        if (!failedRequest) {
            return getConflictErrorForReviewAction(
                requestId,
                [CHANGE_STATUS.FAILED],
                'Không thể thử lại yêu cầu do có xung đột cập nhật.'
            );
        }

        await ensureNoBlockingPreviousRequests(failedRequest);

        const requestDoc = await ChangeRequest.findOneAndUpdate(
            {
                requestId: normalizedRequestId,
                status: CHANGE_STATUS.FAILED,
            },
            {
                $set: {
                    status: CHANGE_STATUS.APPROVED,
                    'review.reviewedBy': sanitizedReviewer,
                    'review.reviewedAt': new Date(),
                    'review.reviewNote': sanitizeId(reviewNote),
                },
            },
            { returnDocument: 'after' }
        );

        if (!requestDoc) {
            return getConflictErrorForReviewAction(
                requestId,
                [CHANGE_STATUS.FAILED],
                'Không thể thử lại yêu cầu do có xung đột cập nhật.'
            );
        }

        return applyApprovedRequest(requestDoc, sanitizedReviewer);
    };

    return {
        approveChangeRequest,
        rejectChangeRequest,
        retryChangeRequest,
    };
};

export default {
    createApprovalRequestReviewService,
};
