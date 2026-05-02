export const createApprovalStagingEssayService = (deps = {}) => {
    const {
        CHANGE_MODULE,
        getMappedTestTargetId,
        upsertResolvedMap,
        getStagingEssayModel,
        getProductionEssayModel,
        normalizeEssayPayloadForSave,
        buildStoredEssayPayloadWithMarkup,
        sanitizeId,
        normalizeQuestionContent,
        decodeTextWithAnnotationMarkup,
    } = deps;

    const normalizeComparableContent = (value) => normalizeQuestionContent(value).toLowerCase();
    const toEditorInfo = (requester = {}) => ({
        id: sanitizeId(requester.id),
        username: sanitizeId(requester.username),
        displayName: sanitizeId(requester.displayName) || sanitizeId(requester.username),
    });

    const findEssayTestIdByContent = async (category, content) => {
        const normalizedContent = normalizeComparableContent(content);
        if (!normalizedContent) return '';

        const EssayModel = getStagingEssayModel();
        const filter = {};
        const normalizedCategory = sanitizeId(category);
        if (normalizedCategory) {
            filter.category = normalizedCategory;
        }

        const candidates = await EssayModel.find(filter, '_id content updatedAt')
            .sort({ updatedAt: -1 })
            .lean();
        const matched = candidates.find((item) => {
            const decodedContent = decodeTextWithAnnotationMarkup(item?.content || '').text;
            return normalizeComparableContent(decodedContent) === normalizedContent;
        });

        return sanitizeId(matched?._id);
    };

    const resolveEssayTestTargetId = async ({ targetId, payload = null }) => {
        const normalizedTargetId = sanitizeId(targetId);
        if (!normalizedTargetId) {
            const error = new Error('Thiếu targetId khi lưu dữ liệu test.');
            error.status = 400;
            throw error;
        }

        const EssayModel = getStagingEssayModel();
        const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.ESSAY, normalizedTargetId));
        if (mappedTargetId) {
            const hasMappedDoc = await EssayModel.exists({ _id: mappedTargetId });
            if (hasMappedDoc) return mappedTargetId;
        }

        const hasDirectDoc = await EssayModel.exists({ _id: normalizedTargetId });
        if (hasDirectDoc) {
            await upsertResolvedMap(CHANGE_MODULE.ESSAY, normalizedTargetId, normalizedTargetId);
            return normalizedTargetId;
        }

        const payloadContent = sanitizeId(payload?.content);
        if (payloadContent) {
            const foundByPayloadContentId = await findEssayTestIdByContent(payload?.category, payloadContent);
            if (foundByPayloadContentId) {
                await upsertResolvedMap(CHANGE_MODULE.ESSAY, normalizedTargetId, foundByPayloadContentId);
                return foundByPayloadContentId;
            }
        }

        const ProductionEssayModel = getProductionEssayModel();
        const productionDoc = await ProductionEssayModel.findById(normalizedTargetId, 'category content');
        if (productionDoc) {
            const foundByProductionContentId = await findEssayTestIdByContent(
                productionDoc.category || '',
                productionDoc.content || ''
            );
            if (foundByProductionContentId) {
                await upsertResolvedMap(CHANGE_MODULE.ESSAY, normalizedTargetId, foundByProductionContentId);
                return foundByProductionContentId;
            }
        }

        return '';
    };

    const stageCreateEssay = async ({ payload, requester }) => {
        const normalizedCategory = sanitizeId(payload?.category);
        if (!normalizedCategory) {
            const error = new Error('Thiếu category khi lưu dữ liệu test cho essay.');
            error.status = 400;
            throw error;
        }

        const EssayModel = getStagingEssayModel();
        const editorInfo = toEditorInfo(requester);
        const sanitizedPayload = normalizeEssayPayloadForSave(payload);
        const storedPayload = buildStoredEssayPayloadWithMarkup({
            content: sanitizedPayload.content,
            annotations: sanitizedPayload.annotations,
        });

        return EssayModel.create({
            ...sanitizedPayload,
            ...storedPayload,
            category: normalizedCategory,
            lastEditedBy: editorInfo,
        });
    };

    const stageUpdateEssay = async ({ targetId, payload, requester }) => {
        const EssayModel = getStagingEssayModel();
        const editorInfo = toEditorInfo(requester);
        const resolvedTestTargetId = await resolveEssayTestTargetId({ targetId, payload });
        if (!resolvedTestTargetId) {
            const error = new Error('Không tìm thấy essay trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        const sanitizedPayload = normalizeEssayPayloadForSave(payload);
        const storedPayload = buildStoredEssayPayloadWithMarkup({
            content: sanitizedPayload.content,
            annotations: sanitizedPayload.annotations,
        });
        const updateData = {
            ...sanitizedPayload,
            ...storedPayload,
            lastEditedBy: editorInfo,
        };

        const beforeDoc = await EssayModel.findById(resolvedTestTargetId).lean();
        const updatedDoc = await EssayModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { returnDocument: 'after' });
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy essay trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        return {
            testTargetId: resolvedTestTargetId,
            before: beforeDoc,
            after: updatedDoc,
        };
    };

    const stageDeleteEssay = async ({ targetId }) => {
        const EssayModel = getStagingEssayModel();
        const resolvedTestTargetId = await resolveEssayTestTargetId({ targetId });
        if (!resolvedTestTargetId) {
            const error = new Error('Không tìm thấy essay trên server test để xóa.');
            error.status = 404;
            throw error;
        }

        const deletedDoc = await EssayModel.findByIdAndDelete(resolvedTestTargetId);
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy essay trên server test để xóa.');
            error.status = 404;
            throw error;
        }

        return {
            testTargetId: resolvedTestTargetId,
            before: deletedDoc,
        };
    };

    return {
        stageCreateEssay,
        stageUpdateEssay,
        stageDeleteEssay,
    };
};

export default {
    createApprovalStagingEssayService,
};
