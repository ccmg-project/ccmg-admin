export const createApprovalStagingLessonService = (deps = {}) => {
    const {
        CHANGE_MODULE,
        getMappedTestTargetId,
        upsertResolvedMap,
        getStagingTopicModel,
        getStagingLessonModel,
        getProductionLessonModel,
        createFlexibleRegex,
        normalizeLessonName,
        parseLessonOrder,
        sanitizeId,
        normalizeHtmlContent,
    } = deps;

    const resolveTopicTestIdByAnySource = async (topicId) => {
        const normalizedTopicId = sanitizeId(topicId);
        if (!normalizedTopicId) return '';

        const TopicModel = getStagingTopicModel();
        const hasDirectDoc = await TopicModel.exists({ _id: normalizedTopicId });
        if (hasDirectDoc) return normalizedTopicId;

        const mappedTestId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.TOPIC, normalizedTopicId));
        if (mappedTestId) {
            const hasMappedDoc = await TopicModel.exists({ _id: mappedTestId });
            if (hasMappedDoc) return mappedTestId;
        }

        return '';
    };

    const checkDuplicateLessonName = async (LessonModel, topicId, lessonName, excludeId = '') => {
        const normalizedTopicId = sanitizeId(topicId);
        const normalizedLessonName = normalizeLessonName(lessonName);
        if (!normalizedTopicId || !normalizedLessonName) return false;

        const query = {
            topicId: normalizedTopicId,
            lessonName: { $regex: createFlexibleRegex(normalizedLessonName) },
        };

        const normalizedExcludeId = sanitizeId(excludeId);
        if (normalizedExcludeId) {
            query._id = { $ne: normalizedExcludeId };
        }

        return Boolean(await LessonModel.exists(query));
    };

    const checkDuplicateLessonOrder = async (LessonModel, topicId, order, excludeId = '') => {
        const normalizedTopicId = sanitizeId(topicId);
        const normalizedOrder = parseLessonOrder(order);
        if (!normalizedTopicId || normalizedOrder === null) return false;

        const query = {
            topicId: normalizedTopicId,
            order: normalizedOrder,
        };

        const normalizedExcludeId = sanitizeId(excludeId);
        if (normalizedExcludeId) {
            query._id = { $ne: normalizedExcludeId };
        }

        return Boolean(await LessonModel.exists(query));
    };

    const findLessonTestId = async ({ topicId, lessonName = '', order = null }) => {
        const normalizedTopicId = sanitizeId(topicId);
        if (!normalizedTopicId) return '';

        const LessonModel = getStagingLessonModel();
        const normalizedLessonName = normalizeLessonName(lessonName);
        if (normalizedLessonName) {
            const foundByName = await LessonModel.findOne({
                topicId: normalizedTopicId,
                lessonName: { $regex: createFlexibleRegex(normalizedLessonName) },
            }).sort({ updatedAt: -1 });
            if (foundByName) return sanitizeId(foundByName._id);
        }

        const normalizedOrder = parseLessonOrder(order);
        if (normalizedOrder !== null) {
            const foundByOrder = await LessonModel.findOne({
                topicId: normalizedTopicId,
                order: normalizedOrder,
            }).sort({ updatedAt: -1 });
            if (foundByOrder) return sanitizeId(foundByOrder._id);
        }

        return '';
    };

    const resolveLessonTestTargetId = async ({ targetId, payload = null }) => {
        const normalizedTargetId = sanitizeId(targetId);
        if (!normalizedTargetId) {
            const error = new Error('Thiếu targetId khi lưu dữ liệu test.');
            error.status = 400;
            throw error;
        }

        const LessonModel = getStagingLessonModel();
        const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.LESSON, normalizedTargetId));
        if (mappedTargetId) {
            const hasMappedDoc = await LessonModel.exists({ _id: mappedTargetId });
            if (hasMappedDoc) return mappedTargetId;
        }

        const hasDirectDoc = await LessonModel.exists({ _id: normalizedTargetId });
        if (hasDirectDoc) {
            await upsertResolvedMap(CHANGE_MODULE.LESSON, normalizedTargetId, normalizedTargetId);
            return normalizedTargetId;
        }

        const payloadTopicId = await resolveTopicTestIdByAnySource(payload?.topicId);
        if (payloadTopicId) {
            const foundByPayload = await findLessonTestId({
                topicId: payloadTopicId,
                lessonName: payload?.lessonName,
                order: payload?.order,
            });
            if (foundByPayload) {
                await upsertResolvedMap(CHANGE_MODULE.LESSON, normalizedTargetId, foundByPayload);
                return foundByPayload;
            }
        }

        const ProductionLessonModel = getProductionLessonModel();
        const productionDoc = await ProductionLessonModel.findById(normalizedTargetId, 'topicId lessonName order');
        if (productionDoc) {
            const mappedTopicId = await resolveTopicTestIdByAnySource(productionDoc.topicId);
            if (mappedTopicId) {
                const foundByProduction = await findLessonTestId({
                    topicId: mappedTopicId,
                    lessonName: productionDoc.lessonName || '',
                    order: productionDoc.order,
                });
                if (foundByProduction) {
                    await upsertResolvedMap(CHANGE_MODULE.LESSON, normalizedTargetId, foundByProduction);
                    return foundByProduction;
                }
            }
        }

        return '';
    };

    const stageCreateLesson = async ({ category, topicId, payload }) => {
        const LessonModel = getStagingLessonModel();
        const normalizedCategory = sanitizeId(category || payload?.category);
        const resolvedTopicId = await resolveTopicTestIdByAnySource(topicId || payload?.topicId);
        if (!normalizedCategory || !resolvedTopicId) {
            const error = new Error('Thiếu category hoặc topicId khi lưu dữ liệu test cho lesson.');
            error.status = 400;
            throw error;
        }

        const normalizedLessonName = normalizeLessonName(payload?.lessonName);
        if (!normalizedLessonName) {
            const error = new Error('Tên bài học không được để trống.');
            error.status = 400;
            throw error;
        }

        const duplicatedName = await checkDuplicateLessonName(
            LessonModel,
            resolvedTopicId,
            normalizedLessonName
        );
        if (duplicatedName) {
            const error = new Error(`Tên bài học "${normalizedLessonName}" đã tồn tại.`);
            error.status = 400;
            throw error;
        }

        const normalizedOrder = parseLessonOrder(payload?.order);
        let finalOrder = normalizedOrder;
        if (finalOrder === null) {
            const lastLesson = await LessonModel.findOne({ topicId: resolvedTopicId }).sort({ order: -1 });
            finalOrder = Number.isInteger(lastLesson?.order) ? lastLesson.order + 1 : 1;
        }

        const duplicatedOrder = await checkDuplicateLessonOrder(
            LessonModel,
            resolvedTopicId,
            finalOrder
        );
        if (duplicatedOrder) {
            const error = new Error(`Thứ tự ${finalOrder} đã được sử dụng bởi bài học khác.`);
            error.status = 400;
            throw error;
        }

        return LessonModel.create({
            lessonName: normalizedLessonName,
            order: finalOrder,
            topicId: resolvedTopicId,
            category: normalizedCategory,
            description: payload?.description || '',
            content: normalizeHtmlContent(payload?.content || ''),
            imageUrl: payload?.imageUrl || '',
        });
    };

    const stageUpdateLesson = async ({ category, topicId, targetId, payload }) => {
        const LessonModel = getStagingLessonModel();
        const resolvedTestTargetId = await resolveLessonTestTargetId({ targetId, payload: { ...payload, topicId } });
        if (!resolvedTestTargetId) {
            const error = new Error('Không tìm thấy bài học trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        const beforeDoc = await LessonModel.findById(resolvedTestTargetId).lean();
        if (!beforeDoc) {
            const error = new Error('Không tìm thấy bài học trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        const candidateTopicId = sanitizeId(payload?.topicId || topicId || beforeDoc.topicId);
        const resolvedTopicId = await resolveTopicTestIdByAnySource(candidateTopicId);
        if (!resolvedTopicId) {
            const error = new Error('Không tìm thấy chủ đề trên server test để cập nhật bài học.');
            error.status = 404;
            throw error;
        }

        const updateData = { topicId: resolvedTopicId };
        if (Object.prototype.hasOwnProperty.call(payload || {}, 'lessonName')) {
            const normalizedLessonName = normalizeLessonName(payload?.lessonName);
            if (!normalizedLessonName) {
                const error = new Error('Tên bài học không được để trống.');
                error.status = 400;
                throw error;
            }

            const duplicatedName = await checkDuplicateLessonName(
                LessonModel,
                resolvedTopicId,
                normalizedLessonName,
                resolvedTestTargetId
            );
            if (duplicatedName) {
                const error = new Error(`Tên bài học "${normalizedLessonName}" đã tồn tại.`);
                error.status = 400;
                throw error;
            }
            updateData.lessonName = normalizedLessonName;
        }

        if (Object.prototype.hasOwnProperty.call(payload || {}, 'description')) {
            updateData.description = payload?.description || '';
        }
        if (Object.prototype.hasOwnProperty.call(payload || {}, 'content')) {
            updateData.content = normalizeHtmlContent(payload?.content || '');
        }
        if (Object.prototype.hasOwnProperty.call(payload || {}, 'imageUrl')) {
            updateData.imageUrl = payload?.imageUrl || '';
        }

        if (Object.prototype.hasOwnProperty.call(payload || {}, 'order')) {
            const normalizedOrder = parseLessonOrder(payload?.order);
            if (normalizedOrder === null) {
                const error = new Error('Thứ tự bài học không hợp lệ.');
                error.status = 400;
                throw error;
            }

            const duplicatedOrder = await checkDuplicateLessonOrder(
                LessonModel,
                resolvedTopicId,
                normalizedOrder,
                resolvedTestTargetId
            );
            if (duplicatedOrder) {
                const error = new Error(`Thứ tự ${normalizedOrder} đã được sử dụng bởi bài học khác.`);
                error.status = 400;
                throw error;
            }

            updateData.order = normalizedOrder;
        }

        const normalizedCategory = sanitizeId(category || payload?.category || beforeDoc.category);
        if (normalizedCategory) {
            updateData.category = normalizedCategory;
        }

        const updatedDoc = await LessonModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { returnDocument: 'after' });
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy bài học trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        return {
            testTargetId: resolvedTestTargetId,
            before: beforeDoc,
            after: updatedDoc,
        };
    };

    const stageDeleteLesson = async ({ topicId, targetId, payload = null }) => {
        const LessonModel = getStagingLessonModel();
        const resolvedTestTargetId = await resolveLessonTestTargetId({ targetId, payload: { ...payload, topicId } });
        if (!resolvedTestTargetId) {
            const error = new Error('Không tìm thấy bài học trên server test để xóa.');
            error.status = 404;
            throw error;
        }

        const deletedDoc = await LessonModel.findByIdAndDelete(resolvedTestTargetId);
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy bài học trên server test để xóa.');
            error.status = 404;
            throw error;
        }

        return {
            testTargetId: resolvedTestTargetId,
            before: deletedDoc,
        };
    };

    return {
        stageCreateLesson,
        stageUpdateLesson,
        stageDeleteLesson,
    };
};

export default {
    createApprovalStagingLessonService,
};
