export const createApprovalRequestCrudService = ({
    CHANGE_MODULE,
    CHANGE_OPERATION,
    CHANGE_BATCH_TYPE,
    CHANGE_STATUS,
    randomUUID,
    sanitizeId,
    sanitizeRequester,
    normalizePreview,
    buildTargetLabel,
    buildRequestSummary,
    stageChangeOnTestBeforeApproval,
    getChangeRequestModel,
    parseListQuery,
    buildListFilter,
    getRequestDependencyState,
}) => {
    const mapChangeRequest = (doc) => {
        if (!doc) return null;
        return {
            id: doc.id,
            requestId: doc.requestId,
            module: doc.module,
            operation: doc.operation,
            status: doc.status,
            category: doc.category || '',
            targetId: doc.targetId || '',
            batchId: doc.batchId || '',
            batchType: doc.batchType || '',
            batchOrder: Number.isInteger(doc.batchOrder) ? doc.batchOrder : 0,
            batchStt: sanitizeId(doc.batchStt),
            targetLabel: doc.targetLabel || '',
            summary: doc.summary || '',
            payload: doc.payload || null,
            preview: normalizePreview(doc.preview || {}),
            requestedBy: doc.requestedBy || null,
            staging: doc.staging || {},
            review: doc.review || {},
            apply: doc.apply || {},
            rollback: doc.rollback || {},
            createdAt: doc.createdAt,
            updatedAt: doc.updatedAt,
        };
    };

    const mapChangeRequestSummary = (doc) => {
        if (!doc) return null;
        return {
            id: doc.id,
            requestId: doc.requestId,
            module: doc.module,
            operation: doc.operation,
            status: doc.status,
            category: doc.category || '',
            targetId: doc.targetId || '',
            batchId: doc.batchId || '',
            batchType: doc.batchType || '',
            batchOrder: Number.isInteger(doc.batchOrder) ? doc.batchOrder : 0,
            batchStt: sanitizeId(doc.batchStt),
            targetLabel: doc.targetLabel || '',
            summary: doc.summary || '',
            requestedBy: doc.requestedBy || null,
            staging: doc.staging || {},
            review: doc.review || {},
            apply: doc.apply || {},
            rollback: doc.rollback || {},
            createdAt: doc.createdAt,
            updatedAt: doc.updatedAt,
        };
    };

    const enrichChangeRequestSummary = async (doc) => {
        const mappedDoc = mapChangeRequestSummary(doc);
        if (!mappedDoc) return null;

        const dependencyState = [CHANGE_STATUS.PENDING, CHANGE_STATUS.FAILED].includes(mappedDoc.status)
            ? await getRequestDependencyState(doc)
            : { isBlocked: false, blockingRequestId: '', reason: '' };

        return {
            ...mappedDoc,
            dependency: dependencyState,
        };
    };

    const enrichChangeRequestDetail = async (doc) => {
        const mappedDoc = mapChangeRequest(doc);
        if (!mappedDoc) return null;
        const dependencyState = await getRequestDependencyState(doc);
        return {
            ...mappedDoc,
            dependency: dependencyState,
        };
    };

    const inferBatchTypeByModule = (moduleName) => {
        if (moduleName === CHANGE_MODULE.QUESTION) return CHANGE_BATCH_TYPE.IMPORT_QUESTION || '';
        if (moduleName === CHANGE_MODULE.DICTIONARY) return CHANGE_BATCH_TYPE.IMPORT_DICTIONARY || '';
        return '';
    };

    const createChangeRequest = async ({
        module,
        operation,
        category = '',
        topicId = '',
        targetId = '',
        batchId = '',
        batchType = '',
        batchOrder = 0,
        batchStt = '',
        payload = null,
        requester,
        stageOptions = null,
    }) => {
        if (!Object.values(CHANGE_MODULE).includes(module)) {
            const error = new Error('Module thay đổi không hợp lệ.');
            error.status = 400;
            throw error;
        }

        if (!Object.values(CHANGE_OPERATION).includes(operation)) {
            const error = new Error('Loại thao tác không hợp lệ.');
            error.status = 400;
            throw error;
        }

        const normalizedBatchId = sanitizeId(batchId);
        let normalizedBatchType = sanitizeId(batchType);
        const parsedBatchOrder = Number.parseInt(batchOrder, 10);
        const normalizedBatchStt = sanitizeId(batchStt);
        const normalizedBatchOrder = Number.isInteger(parsedBatchOrder) && parsedBatchOrder >= 0
            ? parsedBatchOrder
            : 0;
        const validBatchTypes = Object.values(CHANGE_BATCH_TYPE);

        // Suy luận batchType theo module để tương thích ngược khi client chưa gửi.
        if (normalizedBatchId && !normalizedBatchType) {
            normalizedBatchType = inferBatchTypeByModule(module);
        }

        if (normalizedBatchType && !validBatchTypes.includes(normalizedBatchType)) {
            normalizedBatchType = inferBatchTypeByModule(module);
        }

        // Nếu sau khi suy luận vẫn không có batchType hợp lệ thì giữ batchType rỗng.
        // Mục tiêu là không làm fail toàn bộ lô import chỉ vì metadata batch.
        if (normalizedBatchType && !validBatchTypes.includes(normalizedBatchType)) {
            normalizedBatchType = '';
        }

        if (!normalizedBatchId && normalizedBatchType) {
            const error = new Error('Thiếu thông tin lô duyệt import.');
            error.status = 400;
            throw error;
        }

        const sanitizedRequester = sanitizeRequester(requester);

        // Luôn thao tác trước trên server test, sau đó mới tạo request chờ duyệt.
        const normalizedPayload = payload && typeof payload === 'object' ? payload : null;
        const normalizedTopicId = sanitizeId(topicId);
        const payloadForStage = (
            module === CHANGE_MODULE.LESSON
            && normalizedPayload
            && !sanitizeId(normalizedPayload.topicId)
            && normalizedTopicId
        )
            ? { ...normalizedPayload, topicId: normalizedTopicId }
            : normalizedPayload;

        const stageResult = await stageChangeOnTestBeforeApproval({
            module,
            operation,
            category,
            topicId: normalizedTopicId,
            targetId,
            payload: payloadForStage,
            requester: sanitizedRequester,
            stageOptions,
        });
        const resolvedOperation = sanitizeId(stageResult?.resolvedOperation) || operation;
        const resolvedTargetId = sanitizeId(
            resolvedOperation === CHANGE_OPERATION.UPDATE
                ? (targetId || stageResult?.testTargetId || '')
                : targetId
        );
        const normalizedPreview = normalizePreview(stageResult?.preview || {});
        const targetLabel = buildTargetLabel({
            module,
            operation: resolvedOperation,
            category: sanitizeId(category),
            targetId: resolvedTargetId,
            testTargetId: sanitizeId(stageResult?.testTargetId),
            payload: payloadForStage,
            preview: normalizedPreview,
        });
        const summary = buildRequestSummary({
            module,
            operation: resolvedOperation,
            targetLabel,
        });

        const ChangeRequest = getChangeRequestModel();
        const requestDoc = await ChangeRequest.create({
            requestId: randomUUID(),
            idempotencyKey: randomUUID(),
            module,
            operation: resolvedOperation,
            category: sanitizeId(category),
            targetId: resolvedTargetId,
            batchId: normalizedBatchId,
            batchType: normalizedBatchId ? normalizedBatchType : '',
            batchOrder: normalizedBatchId ? normalizedBatchOrder : 0,
            // Chỉ lưu STT khi request thuộc lô import để giữ dữ liệu rõ nghĩa.
            batchStt: normalizedBatchId ? normalizedBatchStt : '',
            targetLabel,
            summary,
            payload: payloadForStage,
            preview: normalizedPreview,
            requestedBy: sanitizedRequester,
            staging: {
                testTargetId: sanitizeId(stageResult?.testTargetId),
                stagedAt: stageResult?.staged ? new Date() : null,
            },
            status: CHANGE_STATUS.PENDING,
        });

        return {
            ...mapChangeRequest(requestDoc),
            stagingData: stageResult?.stagedData || null,
        };
    };

    const listChangeRequests = async (query = {}) => {
        const ChangeRequest = getChangeRequestModel();
        const parsedQuery = parseListQuery(query);
        const filter = buildListFilter(parsedQuery);
        const skip = (parsedQuery.page - 1) * parsedQuery.limit;

        const [items, total] = await Promise.all([
            ChangeRequest.find(filter).sort({ createdAt: -1 }).skip(skip).limit(parsedQuery.limit),
            ChangeRequest.countDocuments(filter),
        ]);
        const mappedItems = await Promise.all(items.map((item) => enrichChangeRequestSummary(item)));

        return {
            items: mappedItems,
            page: parsedQuery.page,
            limit: parsedQuery.limit,
            total,
            totalPages: Math.max(1, Math.ceil(total / parsedQuery.limit)),
        };
    };

    const getChangeRequestByRequestId = async (requestId) => {
        const normalizedRequestId = sanitizeId(requestId);
        if (!normalizedRequestId) {
            const error = new Error('Thiếu mã yêu cầu.');
            error.status = 400;
            throw error;
        }

        const ChangeRequest = getChangeRequestModel();
        const requestDoc = await ChangeRequest.findOne({ requestId: normalizedRequestId });
        if (!requestDoc) {
            const error = new Error('Không tìm thấy yêu cầu duyệt.');
            error.status = 404;
            throw error;
        }

        return requestDoc;
    };

    const getChangeRequestDetailByRequestId = async (requestId) => {
        const requestDoc = await getChangeRequestByRequestId(requestId);
        return enrichChangeRequestDetail(requestDoc);
    };

    return {
        mapChangeRequest,
        createChangeRequest,
        listChangeRequests,
        getChangeRequestByRequestId,
        getChangeRequestDetailByRequestId,
    };
};
