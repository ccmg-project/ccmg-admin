export const createApprovalApplyLessonService = (deps = {}) => {
    const {
        CHANGE_OPERATION,
        getProductionLessonModel,
        sanitizePayloadObject,
        sanitizeId,
        normalizeLessonName,
        toObjectIdIfValid,
        getRequestTestTargetId,
        resolveProductionTargetIdForApply,
        parseLessonOrder,
        checkDuplicateLessonNameOnProduction,
        checkDuplicateLessonOrderOnProduction,
        normalizeHtmlContent,
        findProductionTopicIdByTestTopicId,
    } = deps;

    const applyLessonChange = async (changeRequest) => {
        const ProductionLessonModel = getProductionLessonModel();
        const payload = sanitizePayloadObject(changeRequest.payload);
        const requestCategory = sanitizeId(changeRequest.category || payload.category);
        const testTargetId = getRequestTestTargetId(changeRequest);

        if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
            const lessonName = normalizeLessonName(payload.lessonName);
            const productionTopicId = await findProductionTopicIdByTestTopicId(payload.topicId);

            if (!requestCategory || !productionTopicId) {
                const error = new Error('Thiếu category hoặc topicId để tạo bài học trên production.');
                error.status = 400;
                throw error;
            }
            if (!lessonName) {
                const error = new Error('Tên bài học không được để trống.');
                error.status = 400;
                throw error;
            }

            const duplicatedName = await checkDuplicateLessonNameOnProduction(
                ProductionLessonModel,
                productionTopicId,
                lessonName
            );
            if (duplicatedName) {
                const error = new Error(`Tên bài học "${lessonName}" đã tồn tại.`);
                error.status = 400;
                throw error;
            }

            const normalizedOrder = parseLessonOrder(payload.order);
            let finalOrder = normalizedOrder;
            if (finalOrder === null) {
                const lastLesson = await ProductionLessonModel.findOne({ topicId: productionTopicId }).sort({ order: -1 });
                finalOrder = Number.isInteger(lastLesson?.order) ? lastLesson.order + 1 : 1;
            }

            const duplicatedOrder = await checkDuplicateLessonOrderOnProduction(
                ProductionLessonModel,
                productionTopicId,
                finalOrder
            );
            if (duplicatedOrder) {
                const error = new Error(`Thứ tự ${finalOrder} đã được sử dụng bởi bài học khác.`);
                error.status = 400;
                throw error;
            }

            const createData = {
                lessonName,
                order: finalOrder,
                topicId: productionTopicId,
                category: requestCategory,
                description: payload.description || '',
                content: normalizeHtmlContent(payload.content || ''),
                imageUrl: payload.imageUrl || '',
            };

            const forcedId = toObjectIdIfValid(testTargetId);
            if (forcedId) {
                createData._id = forcedId;
                const existed = await ProductionLessonModel.findById(forcedId);
                if (existed) {
                    return { id: sanitizeId(existed._id) };
                }
            }

            const createdDoc = await ProductionLessonModel.create(createData);
            return { id: sanitizeId(createdDoc._id) };
        }

        const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
        changeRequest.targetId = productionTargetId;

        if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
            const beforeDoc = await ProductionLessonModel.findById(
                toObjectIdIfValid(productionTargetId),
                'topicId category'
            );
            if (!beforeDoc) {
                const error = new Error('Không tìm thấy bài học trên production để cập nhật.');
                error.status = 404;
                throw error;
            }

            const updateData = {};

            const nextTopicTestId = sanitizeId(payload.topicId || beforeDoc.topicId);
            const nextTopicId = await findProductionTopicIdByTestTopicId(nextTopicTestId);
            if (!nextTopicId) {
                const error = new Error('Không tìm thấy chủ đề trên production để cập nhật bài học.');
                error.status = 404;
                throw error;
            }
            updateData.topicId = nextTopicId;

            if (Object.prototype.hasOwnProperty.call(payload, 'lessonName')) {
                const lessonName = normalizeLessonName(payload.lessonName);
                if (!lessonName) {
                    const error = new Error('Tên bài học không được để trống.');
                    error.status = 400;
                    throw error;
                }

                const duplicatedName = await checkDuplicateLessonNameOnProduction(
                    ProductionLessonModel,
                    nextTopicId,
                    lessonName,
                    productionTargetId
                );
                if (duplicatedName) {
                    const error = new Error(`Tên bài học "${lessonName}" đã tồn tại.`);
                    error.status = 400;
                    throw error;
                }
                updateData.lessonName = lessonName;
            }

            if (Object.prototype.hasOwnProperty.call(payload, 'description')) {
                updateData.description = payload.description || '';
            }
            if (Object.prototype.hasOwnProperty.call(payload, 'content')) {
                updateData.content = normalizeHtmlContent(payload.content || '');
            }
            if (Object.prototype.hasOwnProperty.call(payload, 'imageUrl')) {
                updateData.imageUrl = payload.imageUrl || '';
            }

            if (Object.prototype.hasOwnProperty.call(payload, 'order')) {
                const normalizedOrder = parseLessonOrder(payload.order);
                if (normalizedOrder === null) {
                    const error = new Error('Thứ tự bài học không hợp lệ.');
                    error.status = 400;
                    throw error;
                }

                const duplicatedOrder = await checkDuplicateLessonOrderOnProduction(
                    ProductionLessonModel,
                    nextTopicId,
                    normalizedOrder,
                    productionTargetId
                );
                if (duplicatedOrder) {
                    const error = new Error(`Thứ tự ${normalizedOrder} đã được sử dụng bởi bài học khác.`);
                    error.status = 400;
                    throw error;
                }
                updateData.order = normalizedOrder;
            }

            const category = sanitizeId(payload.category || changeRequest.category || beforeDoc.category);
            if (category) {
                updateData.category = category;
            }

            const updatedDoc = await ProductionLessonModel.findByIdAndUpdate(
                toObjectIdIfValid(productionTargetId),
                updateData,
                { returnDocument: 'after' }
            );
            if (!updatedDoc) {
                const error = new Error('Không tìm thấy bài học trên production để cập nhật.');
                error.status = 404;
                throw error;
            }

            return { id: sanitizeId(updatedDoc._id) };
        }

        if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
            const deletedDoc = await ProductionLessonModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
            if (!deletedDoc) {
                const error = new Error('Không tìm thấy bài học trên production để xóa.');
                error.status = 404;
                throw error;
            }

            return { id: sanitizeId(deletedDoc._id) };
        }

        const error = new Error('Loại thao tác bài học không được hỗ trợ.');
        error.status = 400;
        throw error;
    };

    return { applyLessonChange };
};

export default {
    createApprovalApplyLessonService,
};

