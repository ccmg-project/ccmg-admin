export const createApprovalApplyExamResolverService = (deps = {}) => {
    const {
        CHANGE_MODULE,
        CHANGE_OPERATION,
        CHANGE_STATUS,
        sanitizeId,
        createFlexibleRegex,
        normalizeExamType,
        normalizeExamName,
        getStagingEssayModel,
        getProductionEssayModel,
        decodeTextWithAnnotationMarkup,
        normalizeComparableContent,
        getStagingQuestionModel,
        getProductionQuestionModel,
        checkDuplicateQuestionOnProduction,
        DUPLICATE_ACTION,
        normalizeExamQuestions,
        getMappedProductionTargetId,
        getChangeRequestModel,
        toObjectIdIfValid,
    } = deps;

    const checkDuplicateExamNameOnProduction = async (ExamModel, category, type, name, excludeId = '') => {
        const normalizedCategory = sanitizeId(category);
        const normalizedType = normalizeExamType(type, 'multiple-choice');
        const normalizedName = normalizeExamName(name);
        if (!normalizedCategory || !normalizedName) return false;

        const query = {
            category: normalizedCategory,
            type: normalizedType,
            name: { $regex: createFlexibleRegex(normalizedName) },
        };
        const normalizedExcludeId = sanitizeId(excludeId);
        if (normalizedExcludeId) {
            query._id = { $ne: normalizedExcludeId };
        }

        const exists = await ExamModel.exists(query);
        return Boolean(exists);
    };

    const findProductionQuestionTargetIdByComparableContent = async ({ examType, questionId, category }) => {
        const normalizedExamType = normalizeExamType(examType, 'multiple-choice');
        const normalizedQuestionId = sanitizeId(questionId);
        const normalizedCategory = sanitizeId(category);
        const questionObjectId = toObjectIdIfValid(normalizedQuestionId);
        if (!normalizedQuestionId || !normalizedCategory || !questionObjectId) {
            return '';
        }

        if (normalizedExamType === 'essay') {
            const StagingEssayModel = getStagingEssayModel();
            const ProductionEssayModel = getProductionEssayModel();
            const stagingEssay = await StagingEssayModel.findById(questionObjectId, 'category content').lean();
            if (!stagingEssay) return '';
            if (sanitizeId(stagingEssay?.category) !== normalizedCategory) return '';

            const sourceContent = decodeTextWithAnnotationMarkup(stagingEssay?.content || '').text;
            const sourceContentKey = normalizeComparableContent(sourceContent);
            if (!sourceContentKey) return '';

            const productionCandidates = await ProductionEssayModel.find(
                { category: normalizedCategory },
                '_id content updatedAt'
            ).sort({ updatedAt: -1 }).lean();

            const matchedCandidate = productionCandidates.find((candidate) => {
                const candidateContent = decodeTextWithAnnotationMarkup(candidate?.content || '').text;
                return normalizeComparableContent(candidateContent) === sourceContentKey;
            });

            return sanitizeId(matchedCandidate?._id);
        }

        const StagingQuestionModel = getStagingQuestionModel();
        const ProductionQuestionModel = getProductionQuestionModel();
        const stagingQuestion = await StagingQuestionModel.findById(
            questionObjectId,
            'category content options'
        ).lean();
        if (!stagingQuestion) return '';
        if (sanitizeId(stagingQuestion?.category) !== normalizedCategory) return '';

        const sourceContent = decodeTextWithAnnotationMarkup(stagingQuestion?.content || '').text;
        const duplicateDecision = await checkDuplicateQuestionOnProduction(
            ProductionQuestionModel,
            normalizedCategory,
            sourceContent,
            stagingQuestion?.options || []
        );
        if (duplicateDecision.action === DUPLICATE_ACTION.CREATE) return '';

        return sanitizeId(duplicateDecision.targetId);
    };

    const resolveProductionQuestionTargetIdForExam = async ({ examType, questionId, category }) => {
        const normalizedCategory = sanitizeId(category);
        const normalizedQuestionId = sanitizeId(questionId);
        const normalizedExamType = normalizeExamType(examType, 'multiple-choice');
        if (!normalizedCategory || !normalizedQuestionId) {
            const error = new Error('Thiếu thông tin câu hỏi để đồng bộ bộ đề lên production.');
            error.status = 400;
            throw error;
        }

        const questionModule = normalizedExamType === 'essay' ? CHANGE_MODULE.ESSAY : CHANGE_MODULE.QUESTION;
        const productionQuestionModel = normalizedExamType === 'essay'
            ? getProductionEssayModel()
            : getProductionQuestionModel();

        const findCandidateOnProduction = async (candidateId) => {
            const objectId = toObjectIdIfValid(candidateId);
            if (!objectId) return '';

            const doc = await productionQuestionModel.findById(objectId, 'category');
            if (!doc) return '';
            if (sanitizeId(doc.category) !== normalizedCategory) return '';
            return sanitizeId(doc._id);
        };

        const directId = await findCandidateOnProduction(normalizedQuestionId);
        if (directId) return directId;

        const mappedId = sanitizeId(await getMappedProductionTargetId(questionModule, normalizedQuestionId));
        if (mappedId) {
            const resolvedMappedId = await findCandidateOnProduction(mappedId);
            if (resolvedMappedId) return resolvedMappedId;
        }

        const ChangeRequest = getChangeRequestModel();
        const latestAppliedCreate = await ChangeRequest.findOne({
            module: questionModule,
            operation: CHANGE_OPERATION.CREATE,
            $or: [
                { 'staging.testTargetId': normalizedQuestionId },
                { targetId: normalizedQuestionId },
            ],
            status: CHANGE_STATUS.APPLIED,
        }).sort({ createdAt: -1 });

        const appliedProductionId = sanitizeId(
            latestAppliedCreate?.apply?.applyResult?.id
            || latestAppliedCreate?.apply?.applyResult?._id
        );
        if (appliedProductionId) {
            const resolvedAppliedId = await findCandidateOnProduction(appliedProductionId);
            if (resolvedAppliedId) return resolvedAppliedId;
        }

        // Dùng fallback theo nội dung để hỗ trợ dữ liệu cũ chưa có mapping id.
        const fallbackByComparableContent = await findProductionQuestionTargetIdByComparableContent({
            examType: normalizedExamType,
            questionId: normalizedQuestionId,
            category: normalizedCategory,
        });
        if (fallbackByComparableContent) {
            const resolvedFallbackId = await findCandidateOnProduction(fallbackByComparableContent);
            if (resolvedFallbackId) return resolvedFallbackId;
        }

        const blockingCreateRequest = await ChangeRequest.findOne({
            module: questionModule,
            operation: CHANGE_OPERATION.CREATE,
            $or: [
                { 'staging.testTargetId': normalizedQuestionId },
                { targetId: normalizedQuestionId },
            ],
            status: { $in: [CHANGE_STATUS.PENDING, CHANGE_STATUS.APPROVED, CHANGE_STATUS.FAILED] },
        }).sort({ createdAt: -1 });
        if (blockingCreateRequest) {
            const moduleLabel = questionModule === CHANGE_MODULE.ESSAY ? 'bài tự luận' : 'câu hỏi trắc nghiệm';
            const error = new Error(
                `Không thể đồng bộ bộ đề vì ${moduleLabel} chưa sẵn sàng trên production. Hãy xử lý xong request CREATE (${blockingCreateRequest.requestId}) trước.`
            );
            error.status = 409;
            throw error;
        }

        const rejectedCreateRequest = await ChangeRequest.findOne({
            module: questionModule,
            operation: CHANGE_OPERATION.CREATE,
            $or: [
                { 'staging.testTargetId': normalizedQuestionId },
                { targetId: normalizedQuestionId },
            ],
            status: CHANGE_STATUS.REJECTED,
        }).sort({ createdAt: -1 });
        if (rejectedCreateRequest) {
            const moduleLabel = questionModule === CHANGE_MODULE.ESSAY ? 'bài tự luận' : 'câu hỏi trắc nghiệm';
            const error = new Error(
                `Không thể đồng bộ bộ đề vì ${moduleLabel} đã bị từ chối đồng bộ production trước đó (request ${rejectedCreateRequest.requestId}).`
            );
            error.status = 409;
            throw error;
        }

        const error = new Error('Không tìm thấy câu hỏi tương ứng trên production để đồng bộ bộ đề.');
        error.status = 404;
        throw error;
    };

    const mapExamQuestionsToProduction = async ({ examType, category, questions = [] }) => {
        const normalizedExamType = normalizeExamType(examType, 'multiple-choice');
        const normalizedCategory = sanitizeId(category);
        const normalizedQuestions = normalizeExamQuestions(questions);
        const resolvedIds = new Set();
        const mappedQuestions = [];

        for (const item of normalizedQuestions) {
            const resolvedProductionQuestionId = await resolveProductionQuestionTargetIdForExam({
                examType: normalizedExamType,
                questionId: item.questionId,
                category: normalizedCategory,
            });
            if (resolvedIds.has(resolvedProductionQuestionId)) {
                const error = new Error('Danh sách câu hỏi của bộ đề bị trùng sau khi ánh xạ sang production.');
                error.status = 400;
                throw error;
            }
            resolvedIds.add(resolvedProductionQuestionId);

            const questionObjectId = toObjectIdIfValid(resolvedProductionQuestionId);
            if (!questionObjectId) {
                const error = new Error('Không thể chuẩn hóa questionId production cho bộ đề.');
                error.status = 400;
                throw error;
            }
            mappedQuestions.push({
                order: item.order,
                questionId: questionObjectId,
            });
        }

        const productionQuestionModel = normalizedExamType === 'essay'
            ? getProductionEssayModel()
            : getProductionQuestionModel();
        const mappedQuestionIds = mappedQuestions.map((item) => item.questionId);
        const questionDocs = await productionQuestionModel.find(
            { _id: { $in: mappedQuestionIds }, category: normalizedCategory },
            '_id content'
        ).lean();
        if (questionDocs.length !== mappedQuestions.length) {
            const error = new Error('Danh sách câu hỏi của bộ đề không khớp dữ liệu production.');
            error.status = 400;
            throw error;
        }

        // Duy trì quy tắc kiểm tra trùng nội dung sau chuẩn hóa như luồng hiện tại.
        const usedContent = new Set();
        for (const doc of questionDocs) {
            const decodedContent = decodeTextWithAnnotationMarkup(doc?.content || '').text;
            const contentKey = normalizeComparableContent(decodedContent);
            if (!contentKey) continue;
            if (usedContent.has(contentKey)) {
                const error = new Error('Danh sách câu hỏi của bộ đề chứa nội dung trùng nhau sau khi chuẩn hóa.');
                error.status = 400;
                throw error;
            }
            usedContent.add(contentKey);
        }

        return mappedQuestions;
    };

    return {
        checkDuplicateExamNameOnProduction,
        mapExamQuestionsToProduction,
    };
};

export default {
    createApprovalApplyExamResolverService,
};

