export const createApprovalApplyTopicService = (deps = {}) => {
    const {
        CHANGE_OPERATION,
        getProductionTopicModel,
        getProductionLessonModel,
        sanitizePayloadObject,
        sanitizeId,
        normalizeTopicName,
        toObjectIdIfValid,
        getRequestTestTargetId,
        checkDuplicateTopicNameOnProduction,
        resolveProductionTargetIdForApply,
    } = deps;

    const applyTopicChange = async (changeRequest) => {
        const ProductionTopicModel = getProductionTopicModel();
        const ProductionLessonModel = getProductionLessonModel();
        const payload = sanitizePayloadObject(changeRequest.payload);
        const requestCategory = sanitizeId(changeRequest.category || payload.category);
        const testTargetId = getRequestTestTargetId(changeRequest);

        if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
            const topicName = normalizeTopicName(payload.topicName);
            if (!requestCategory) {
                const error = new Error('Yêu cầu cho chủ đề thiếu category.');
                error.status = 400;
                throw error;
            }
            if (!topicName) {
                const error = new Error('Tên chủ đề không được để trống.');
                error.status = 400;
                throw error;
            }

            const duplicated = await checkDuplicateTopicNameOnProduction(
                ProductionTopicModel,
                requestCategory,
                topicName
            );
            if (duplicated) {
                const error = new Error(`Tên chủ đề "${topicName}" đã tồn tại.`);
                error.status = 400;
                throw error;
            }

            const createData = {
                topicName,
                category: requestCategory,
                description: payload.description || '',
            };

            const forcedId = toObjectIdIfValid(testTargetId);
            if (forcedId) {
                createData._id = forcedId;
                const existed = await ProductionTopicModel.findById(forcedId);
                if (existed) {
                    return { id: sanitizeId(existed._id) };
                }
            }

            const createdDoc = await ProductionTopicModel.create(createData);
            return { id: sanitizeId(createdDoc._id) };
        }

        const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
        changeRequest.targetId = productionTargetId;

        if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
            const beforeDoc = await ProductionTopicModel.findById(toObjectIdIfValid(productionTargetId), 'category topicName');
            if (!beforeDoc) {
                const error = new Error('Không tìm thấy chủ đề trên production để cập nhật.');
                error.status = 404;
                throw error;
            }

            const updateData = {};
            if (Object.prototype.hasOwnProperty.call(payload, 'topicName')) {
                const topicName = normalizeTopicName(payload.topicName);
                if (!topicName) {
                    const error = new Error('Tên chủ đề không được để trống.');
                    error.status = 400;
                    throw error;
                }

                const category = sanitizeId(payload.category || changeRequest.category || beforeDoc.category);
                const duplicated = await checkDuplicateTopicNameOnProduction(
                    ProductionTopicModel,
                    category,
                    topicName,
                    productionTargetId
                );
                if (duplicated) {
                    const error = new Error(`Tên chủ đề "${topicName}" đã tồn tại.`);
                    error.status = 400;
                    throw error;
                }
                updateData.topicName = topicName;
            }

            if (Object.prototype.hasOwnProperty.call(payload, 'description')) {
                updateData.description = payload.description || '';
            }

            const category = sanitizeId(payload.category || changeRequest.category || beforeDoc.category);
            if (category) {
                updateData.category = category;
            }

            const updatedDoc = await ProductionTopicModel.findByIdAndUpdate(
                toObjectIdIfValid(productionTargetId),
                updateData,
                { returnDocument: 'after' }
            );
            if (!updatedDoc) {
                const error = new Error('Không tìm thấy chủ đề trên production để cập nhật.');
                error.status = 404;
                throw error;
            }

            return { id: sanitizeId(updatedDoc._id) };
        }

        if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
            const productionTopicObjectId = toObjectIdIfValid(productionTargetId);
            if (!productionTopicObjectId) {
                const error = new Error('ID chủ đề trên production không hợp lệ.');
                error.status = 400;
                throw error;
            }

            const topicDoc = await ProductionTopicModel.findById(productionTopicObjectId, '_id');
            if (!topicDoc) {
                const error = new Error('Không tìm thấy chủ đề trên production để xóa.');
                error.status = 404;
                throw error;
            }

            // Xóa bài học theo topic trước để tránh tạo dữ liệu mồ côi.
            const deletedLessonResult = await ProductionLessonModel.deleteMany({ topicId: productionTopicObjectId });
            const deletedDoc = await ProductionTopicModel.findByIdAndDelete(productionTopicObjectId);
            if (!deletedDoc) {
                const error = new Error('Không tìm thấy chủ đề trên production để xóa.');
                error.status = 404;
                throw error;
            }

            return {
                id: sanitizeId(deletedDoc._id),
                deletedLessonCount: Number(deletedLessonResult?.deletedCount || 0),
            };
        }

        const error = new Error('Loại thao tác chủ đề không được hỗ trợ.');
        error.status = 400;
        throw error;
    };

    return { applyTopicChange };
};

export default {
    createApprovalApplyTopicService,
};

