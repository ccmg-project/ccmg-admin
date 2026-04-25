export const createApprovalApplyTopicLessonResolverService = (deps = {}) => {
    const {
        CHANGE_MODULE,
        CHANGE_OPERATION,
        CHANGE_STATUS,
        sanitizeId,
        normalizeTopicName,
        createFlexibleRegex,
        getProductionTopicModel,
        existsById,
        getMappedProductionTargetId,
        getStagingTopicModel,
        toObjectIdIfValid,
        upsertChangeTargetMap,
        getChangeRequestModel,
        normalizeLessonName,
        parseLessonOrder,
    } = deps;

    const checkDuplicateTopicNameOnProduction = async (TopicModel, category, topicName, excludeId = '') => {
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

        const exists = await TopicModel.exists(query);
        return Boolean(exists);
    };

    const findProductionTopicIdByTestTopicId = async (testTopicId) => {
        const normalizedTestTopicId = sanitizeId(testTopicId);
        if (!normalizedTestTopicId) return '';

        const ProductionTopicModel = getProductionTopicModel();
        if (await existsById(ProductionTopicModel, normalizedTestTopicId)) {
            return normalizedTestTopicId;
        }

        const mappedProductionTopicId = sanitizeId(
            await getMappedProductionTargetId(CHANGE_MODULE.TOPIC, normalizedTestTopicId)
        );
        if (mappedProductionTopicId && await existsById(ProductionTopicModel, mappedProductionTopicId)) {
            return mappedProductionTopicId;
        }

        const StagingTopicModel = getStagingTopicModel();
        const stagingTopicDoc = await StagingTopicModel.findById(
            toObjectIdIfValid(normalizedTestTopicId),
            'topicName category'
        ).lean();

        if (stagingTopicDoc?.topicName && stagingTopicDoc?.category) {
            const productionTopicDoc = await ProductionTopicModel.findOne({
                category: sanitizeId(stagingTopicDoc.category),
                topicName: { $regex: createFlexibleRegex(sanitizeId(stagingTopicDoc.topicName)) },
            }).sort({ updatedAt: -1 });

            const foundProductionTopicId = sanitizeId(productionTopicDoc?._id);
            if (foundProductionTopicId) {
                await upsertChangeTargetMap({
                    module: CHANGE_MODULE.TOPIC,
                    productionTargetId: foundProductionTopicId,
                    testTargetId: normalizedTestTopicId,
                });
                return foundProductionTopicId;
            }
        }

        const ChangeRequest = getChangeRequestModel();
        const blockingCreateRequest = await ChangeRequest.findOne({
            module: CHANGE_MODULE.TOPIC,
            operation: CHANGE_OPERATION.CREATE,
            $or: [
                { 'staging.testTargetId': normalizedTestTopicId },
                { targetId: normalizedTestTopicId },
            ],
            status: { $in: [CHANGE_STATUS.PENDING, CHANGE_STATUS.APPROVED, CHANGE_STATUS.FAILED] },
        }).sort({ createdAt: -1 });

        if (blockingCreateRequest) {
            const error = new Error(
                `Chủ đề trên production chưa sẵn sàng. Hãy xử lý xong request CREATE (${blockingCreateRequest.requestId}) trước.`
            );
            error.status = 409;
            throw error;
        }

        const rejectedCreateRequest = await ChangeRequest.findOne({
            module: CHANGE_MODULE.TOPIC,
            operation: CHANGE_OPERATION.CREATE,
            $or: [
                { 'staging.testTargetId': normalizedTestTopicId },
                { targetId: normalizedTestTopicId },
            ],
            status: CHANGE_STATUS.REJECTED,
        }).sort({ createdAt: -1 });

        if (rejectedCreateRequest) {
            const error = new Error(
                'Không thể áp dụng bài học vì chủ đề liên quan đã bị từ chối đồng bộ production.'
            );
            error.status = 409;
            throw error;
        }

        return '';
    };

    const checkDuplicateLessonNameOnProduction = async (LessonModel, topicId, lessonName, excludeId = '') => {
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

        const exists = await LessonModel.exists(query);
        return Boolean(exists);
    };

    const checkDuplicateLessonOrderOnProduction = async (LessonModel, topicId, order, excludeId = '') => {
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

        const exists = await LessonModel.exists(query);
        return Boolean(exists);
    };

    return {
        checkDuplicateTopicNameOnProduction,
        findProductionTopicIdByTestTopicId,
        checkDuplicateLessonNameOnProduction,
        checkDuplicateLessonOrderOnProduction,
    };
};

export default {
    createApprovalApplyTopicLessonResolverService,
};

