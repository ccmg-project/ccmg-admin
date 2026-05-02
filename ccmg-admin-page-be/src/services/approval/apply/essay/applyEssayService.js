export const createApprovalApplyEssayService = (deps = {}) => {
    const {
        CHANGE_OPERATION,
        getProductionEssayModel,
        normalizeEssayPayloadForSave,
        sanitizePayloadObject,
        buildStoredEssayPayloadWithMarkup,
        getRequestTestTargetId,
        toObjectIdIfValid,
        sanitizeId,
        resolveProductionTargetIdForApply,
    } = deps;

    const applyEssayChange = async (changeRequest) => {
        const ProductionEssayModel = getProductionEssayModel();
        const payload = normalizeEssayPayloadForSave(sanitizePayloadObject(changeRequest.payload));
        const storedPayload = buildStoredEssayPayloadWithMarkup({
            content: payload.content,
            annotations: payload.annotations,
        });
        const requesterInfo = changeRequest.requestedBy || null;
        const testTargetId = getRequestTestTargetId(changeRequest);

        if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
            const category = sanitizeId(payload.category);
            if (!category) {
                const error = new Error('Yêu cầu cho tự luận thiếu category.');
                error.status = 400;
                throw error;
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
                const existed = await ProductionEssayModel.findById(forcedId);
                if (existed) {
                    return { id: sanitizeId(existed._id) };
                }
            }

            const createdDoc = await ProductionEssayModel.create(createData);
            return { id: sanitizeId(createdDoc._id) };
        }

        const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
        changeRequest.targetId = productionTargetId;

        if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
            const updateData = {
                ...payload,
                ...storedPayload,
                ...(requesterInfo ? { lastEditedBy: requesterInfo } : {}),
            };
            delete updateData.id;
            delete updateData._id;

            const updatedDoc = await ProductionEssayModel.findByIdAndUpdate(
                toObjectIdIfValid(productionTargetId),
                updateData,
                { returnDocument: 'after' }
            );
            if (!updatedDoc) {
                const error = new Error('Không tìm thấy tự luận trên production để cập nhật.');
                error.status = 404;
                throw error;
            }

            return { id: sanitizeId(updatedDoc._id) };
        }

        if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
            const deletedDoc = await ProductionEssayModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
            if (!deletedDoc) {
                const error = new Error('Không tìm thấy tự luận trên production để xóa.');
                error.status = 404;
                throw error;
            }

            return { id: sanitizeId(deletedDoc._id) };
        }

        const error = new Error('Loại thao tác tự luận không được hỗ trợ.');
        error.status = 400;
        throw error;
    };

    return { applyEssayChange };
};

export default {
    createApprovalApplyEssayService,
};

