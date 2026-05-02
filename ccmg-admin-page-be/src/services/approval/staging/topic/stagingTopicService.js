export const createApprovalStagingTopicService = (deps = {}) => {
    const {
        CHANGE_MODULE,
        getMappedTestTargetId,
        upsertResolvedMap,
        getStagingTopicModel,
        getStagingLessonModel,
        getProductionTopicModel,
        createFlexibleRegex,
        normalizeTopicName,
        sanitizeId,
    } = deps;

    const checkDuplicateTopicName = async (TopicModel, category, topicName, excludeId = '') => {
        const normalizedCategory = sanitizeId(category);
        const normalizedTopicName = normalizeTopicName(topicName);
        if (!normalizedCategory || !normalizedTopicName) return false;

        const query = {
            category: normalizedCategory,
            topicName: { $regex: createFlexibleRegex(normalizedTopicName) },
        };

        const normalizedExcludeId = sanitizeId(excludeId);
        if (normalizedExcludeId) {
            query._id = { $ne: normalizedExcludeId };
        }

        return Boolean(await TopicModel.exists(query));
    };

    const findTopicTestIdByName = async (category, topicName) => {
        const normalizedCategory = sanitizeId(category);
        const normalizedTopicName = normalizeTopicName(topicName);
        if (!normalizedCategory || !normalizedTopicName) return '';

        const TopicModel = getStagingTopicModel();
        const foundDoc = await TopicModel.findOne({
            category: normalizedCategory,
            topicName: { $regex: createFlexibleRegex(normalizedTopicName) },
        }).sort({ updatedAt: -1 });

        return sanitizeId(foundDoc?._id);
    };

    const resolveTopicTestTargetId = async ({ targetId, category = '', payload = null }) => {
        const normalizedTargetId = sanitizeId(targetId);
        if (!normalizedTargetId) {
            const error = new Error('Thiếu targetId khi lưu dữ liệu test.');
            error.status = 400;
            throw error;
        }

        const TopicModel = getStagingTopicModel();
        const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.TOPIC, normalizedTargetId));
        if (mappedTargetId) {
            const hasMappedDoc = await TopicModel.exists({ _id: mappedTargetId });
            if (hasMappedDoc) return mappedTargetId;
        }

        const hasDirectDoc = await TopicModel.exists({ _id: normalizedTargetId });
        if (hasDirectDoc) {
            await upsertResolvedMap(CHANGE_MODULE.TOPIC, normalizedTargetId, normalizedTargetId);
            return normalizedTargetId;
        }

        const payloadTopicName = sanitizeId(payload?.topicName);
        const payloadCategory = sanitizeId(category || payload?.category);
        if (payloadTopicName && payloadCategory) {
            const foundByPayload = await findTopicTestIdByName(payloadCategory, payloadTopicName);
            if (foundByPayload) {
                await upsertResolvedMap(CHANGE_MODULE.TOPIC, normalizedTargetId, foundByPayload);
                return foundByPayload;
            }
        }

        const ProductionTopicModel = getProductionTopicModel();
        const productionDoc = await ProductionTopicModel.findById(normalizedTargetId, 'category topicName');
        if (productionDoc?.topicName && productionDoc?.category) {
            const foundByProduction = await findTopicTestIdByName(productionDoc.category, productionDoc.topicName);
            if (foundByProduction) {
                await upsertResolvedMap(CHANGE_MODULE.TOPIC, normalizedTargetId, foundByProduction);
                return foundByProduction;
            }
        }

        return '';
    };

    const stageCreateTopic = async ({ category, payload }) => {
        const TopicModel = getStagingTopicModel();
        const normalizedCategory = sanitizeId(category || payload?.category);
        if (!normalizedCategory) {
            const error = new Error('Thiếu category khi lưu dữ liệu test cho topic.');
            error.status = 400;
            throw error;
        }

        const normalizedTopicName = normalizeTopicName(payload?.topicName);
        if (!normalizedTopicName) {
            const error = new Error('Tên chủ đề không được để trống.');
            error.status = 400;
            throw error;
        }

        const duplicated = await checkDuplicateTopicName(TopicModel, normalizedCategory, normalizedTopicName);
        if (duplicated) {
            const error = new Error(`Tên chủ đề "${normalizedTopicName}" đã tồn tại.`);
            error.status = 400;
            throw error;
        }

        return TopicModel.create({
            topicName: normalizedTopicName,
            category: normalizedCategory,
            description: payload?.description || '',
        });
    };

    const stageUpdateTopic = async ({ category, targetId, payload }) => {
        const TopicModel = getStagingTopicModel();
        const resolvedTestTargetId = await resolveTopicTestTargetId({ targetId, category, payload });
        if (!resolvedTestTargetId) {
            const error = new Error('Không tìm thấy chủ đề trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        const beforeDoc = await TopicModel.findById(resolvedTestTargetId).lean();
        if (!beforeDoc) {
            const error = new Error('Không tìm thấy chủ đề trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        const updateData = {};
        if (Object.prototype.hasOwnProperty.call(payload || {}, 'topicName')) {
            const normalizedTopicName = normalizeTopicName(payload?.topicName);
            if (!normalizedTopicName) {
                const error = new Error('Tên chủ đề không được để trống.');
                error.status = 400;
                throw error;
            }

            const topicCategory = sanitizeId(category || payload?.category || beforeDoc.category);
            const duplicated = await checkDuplicateTopicName(
                TopicModel,
                topicCategory,
                normalizedTopicName,
                resolvedTestTargetId
            );
            if (duplicated) {
                const error = new Error(`Tên chủ đề "${normalizedTopicName}" đã tồn tại.`);
                error.status = 400;
                throw error;
            }
            updateData.topicName = normalizedTopicName;
        }

        if (Object.prototype.hasOwnProperty.call(payload || {}, 'description')) {
            updateData.description = payload?.description || '';
        }

        const normalizedCategory = sanitizeId(category || payload?.category || beforeDoc.category);
        if (normalizedCategory) {
            updateData.category = normalizedCategory;
        }

        const updatedDoc = await TopicModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { returnDocument: 'after' });
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy chủ đề trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        return {
            testTargetId: resolvedTestTargetId,
            before: beforeDoc,
            after: updatedDoc,
        };
    };

    const stageDeleteTopic = async ({ targetId }) => {
        const TopicModel = getStagingTopicModel();
        const LessonModel = getStagingLessonModel();
        const resolvedTestTargetId = await resolveTopicTestTargetId({ targetId });
        if (!resolvedTestTargetId) {
            const error = new Error('Không tìm thấy chủ đề trên server test để xóa.');
            error.status = 404;
            throw error;
        }

        // Lưu danh sách bài học đã xóa để rollback có thể khôi phục đúng ngữ cảnh.
        const deletedLessons = await LessonModel.find({ topicId: resolvedTestTargetId }).lean();
        await LessonModel.deleteMany({ topicId: resolvedTestTargetId });

        const deletedDoc = await TopicModel.findByIdAndDelete(resolvedTestTargetId);
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy chủ đề trên server test để xóa.');
            error.status = 404;
            throw error;
        }

        return {
            testTargetId: resolvedTestTargetId,
            before: deletedDoc,
            deletedLessons,
        };
    };

    return {
        stageCreateTopic,
        stageUpdateTopic,
        stageDeleteTopic,
    };
};

export default {
    createApprovalStagingTopicService,
};
