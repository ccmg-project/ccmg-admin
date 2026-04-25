export const createApprovalApplyQuestionService = (deps = {}) => {
    const {
        CHANGE_OPERATION,
        getProductionQuestionModel,
        getQuestionCategory,
        normalizeQuestionPayloadForSave,
        sanitizePayloadObject,
        buildStoredQuestionPayloadWithMarkup,
        getRequestTestTargetId,
        checkDuplicateQuestionOnProduction,
        DUPLICATE_ACTION,
        toObjectIdIfValid,
        sanitizeId,
        resolveProductionTargetIdForApply,
    } = deps;

    const applyQuestionChange = async (changeRequest) => {
        const ProductionQuestionModel = getProductionQuestionModel();
        const category = getQuestionCategory(changeRequest);
        const payload = normalizeQuestionPayloadForSave(sanitizePayloadObject(changeRequest.payload));
        const storedPayload = buildStoredQuestionPayloadWithMarkup({
            content: payload.content,
            explanation: payload.explanation,
            options: payload.options,
            annotations: payload.annotations,
        });
        const requesterInfo = changeRequest.requestedBy || null;
        const testTargetId = getRequestTestTargetId(changeRequest);

        if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
            const duplicateDecision = await checkDuplicateQuestionOnProduction(
                ProductionQuestionModel,
                category,
                payload.content,
                payload.options
            );

            if (duplicateDecision.action !== DUPLICATE_ACTION.CREATE) {
                const updateData = {
                    ...payload,
                    ...storedPayload,
                    category,
                    ...(requesterInfo ? { lastEditedBy: requesterInfo } : {}),
                };
                delete updateData.id;
                delete updateData._id;

                const updatedDoc = await ProductionQuestionModel.findByIdAndUpdate(
                    toObjectIdIfValid(duplicateDecision.targetId),
                    updateData,
                    { new: true }
                );
                if (!updatedDoc) {
                    const error = new Error('Không tìm thấy câu hỏi trên production để cập nhật.');
                    error.status = 404;
                    throw error;
                }
                return { id: sanitizeId(updatedDoc._id) };
            }

            const createData = {
                ...payload,
                ...storedPayload,
                category,
                ...(requesterInfo ? { lastEditedBy: requesterInfo } : {}),
            };
            delete createData.id;

            const forcedId = toObjectIdIfValid(testTargetId);
            if (forcedId) {
                createData._id = forcedId;
                const existed = await ProductionQuestionModel.findById(forcedId);
                if (existed) {
                    return { id: sanitizeId(existed._id) };
                }
            }

            const createdDoc = await ProductionQuestionModel.create(createData);
            return { id: sanitizeId(createdDoc._id) };
        }

        const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
        if (productionTargetId) {
            changeRequest.targetId = productionTargetId;
        }

        if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
            const duplicateDecision = await checkDuplicateQuestionOnProduction(
                ProductionQuestionModel,
                category,
                payload.content,
                payload.options,
                productionTargetId
            );
            if (duplicateDecision.action !== DUPLICATE_ACTION.CREATE) {
                const error = new Error('Câu hỏi trắc nghiệm đã tồn tại theo nội dung và đáp án.');
                error.status = 409;
                throw error;
            }

            const updateData = {
                ...payload,
                ...storedPayload,
                category,
                ...(requesterInfo ? { lastEditedBy: requesterInfo } : {}),
            };
            delete updateData.id;
            delete updateData._id;

            const updatedDoc = await ProductionQuestionModel.findByIdAndUpdate(
                toObjectIdIfValid(productionTargetId),
                updateData,
                { new: true }
            );

            if (!updatedDoc) {
                const error = new Error('Không tìm thấy câu hỏi trên production để cập nhật.');
                error.status = 404;
                throw error;
            }

            return { id: sanitizeId(updatedDoc._id) };
        }

        if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
            const deletedDoc = await ProductionQuestionModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
            if (!deletedDoc) {
                const error = new Error('Không tìm thấy câu hỏi trên production để xóa.');
                error.status = 404;
                throw error;
            }

            return { id: sanitizeId(deletedDoc._id) };
        }

        const error = new Error('Loại thao tác câu hỏi không được hỗ trợ.');
        error.status = 400;
        throw error;
    };

    return { applyQuestionChange };
};

export default {
    createApprovalApplyQuestionService,
};

