export const createApprovalStagingExamService = (deps = {}) => {
    const {
        CHANGE_MODULE,
        getMappedTestTargetId,
        upsertResolvedMap,
        getStagingExamModel,
        getStagingQuestionModel,
        getStagingEssayModel,
        getProductionExamModel,
        createFlexibleRegex,
        sanitizeId,
        normalizeExamType,
        normalizeExamName,
        normalizeExamTime,
        normalizeExamQuestions,
        decodeTextWithAnnotationMarkup,
        normalizeComparableContent,
    } = deps;

    const findExamTestIdByIdentity = async ({ category, type, name, excludeId = '' }) => {
        const normalizedCategory = sanitizeId(category);
        const normalizedType = normalizeExamType(type, 'multiple-choice');
        const normalizedName = normalizeExamName(name);
        if (!normalizedCategory || !normalizedName) return '';

        const ExamModel = getStagingExamModel();
        const query = {
            category: normalizedCategory,
            type: normalizedType,
            name: { $regex: createFlexibleRegex(normalizedName) },
        };

        const normalizedExcludeId = sanitizeId(excludeId);
        if (normalizedExcludeId) {
            query._id = { $ne: normalizedExcludeId };
        }

        const matchedDoc = await ExamModel.findOne(query).sort({ updatedAt: -1 });
        return sanitizeId(matchedDoc?._id);
    };

    const ensureNoDuplicateExamNameOnTest = async ({ category, type, name, excludeId = '' }) => {
        const duplicatedId = await findExamTestIdByIdentity({ category, type, name, excludeId });
        if (!duplicatedId) return;

        const error = new Error('Tên bộ đề đã tồn tại trên server test.');
        error.status = 409;
        throw error;
    };

    // Chuẩn hóa nội dung để không cho phép cùng một bộ đề chứa câu trùng ngữ nghĩa.
    const assertUniqueExamQuestionsOnTest = async ({ category, type, questions = [] }) => {
        const normalizedCategory = sanitizeId(category);
        const normalizedType = normalizeExamType(type, 'multiple-choice');
        const normalizedQuestions = normalizeExamQuestions(questions);

        const questionModel = normalizedType === 'essay'
            ? getStagingEssayModel()
            : getStagingQuestionModel();
        const questionIds = normalizedQuestions.map((item) => item.questionId);

        const matchedQuestions = await questionModel.find(
            { _id: { $in: questionIds }, category: normalizedCategory },
            '_id content'
        ).lean();
        if (matchedQuestions.length !== questionIds.length) {
            const error = new Error('Danh sách câu hỏi của bộ đề có phần tử không tồn tại hoặc sai danh mục.');
            error.status = 400;
            throw error;
        }

        const questionMap = new Map(matchedQuestions.map((item) => [sanitizeId(item?._id), item]));
        const usedContent = new Set();
        for (const item of normalizedQuestions) {
            const currentQuestion = questionMap.get(item.questionId);
            if (!currentQuestion) continue;

            const decodedContent = decodeTextWithAnnotationMarkup(currentQuestion.content || '').text;
            const contentKey = normalizeComparableContent(decodedContent);
            if (!contentKey) continue;

            if (usedContent.has(contentKey)) {
                const error = new Error('Danh sách câu hỏi của bộ đề chứa nội dung trùng nhau sau khi chuẩn hóa.');
                error.status = 400;
                throw error;
            }
            usedContent.add(contentKey);
        }

        return normalizedQuestions;
    };

    const resolveExamTestTargetId = async ({ targetId, category = '', payload = null }) => {
        const normalizedTargetId = sanitizeId(targetId);
        if (!normalizedTargetId) {
            const error = new Error('Thiếu targetId khi lưu dữ liệu test cho bộ đề.');
            error.status = 400;
            throw error;
        }

        const ExamModel = getStagingExamModel();
        const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.EXAM, normalizedTargetId));
        if (mappedTargetId) {
            const hasMappedDoc = await ExamModel.exists({ _id: mappedTargetId });
            if (hasMappedDoc) return mappedTargetId;
        }

        const hasDirectDoc = await ExamModel.exists({ _id: normalizedTargetId });
        if (hasDirectDoc) {
            await upsertResolvedMap(CHANGE_MODULE.EXAM, normalizedTargetId, normalizedTargetId);
            return normalizedTargetId;
        }

        const payloadCategory = sanitizeId(category || payload?.category);
        const payloadType = normalizeExamType(payload?.type, 'multiple-choice');
        const payloadName = normalizeExamName(payload?.name);
        if (payloadCategory && payloadName) {
            const foundByPayload = await findExamTestIdByIdentity({
                category: payloadCategory,
                type: payloadType,
                name: payloadName,
            });
            if (foundByPayload) {
                await upsertResolvedMap(CHANGE_MODULE.EXAM, normalizedTargetId, foundByPayload);
                return foundByPayload;
            }
        }

        const ProductionExamModel = getProductionExamModel();
        const productionDoc = await ProductionExamModel.findById(normalizedTargetId, 'name category type');
        if (productionDoc?.name && productionDoc?.category) {
            const foundByProduction = await findExamTestIdByIdentity({
                category: productionDoc.category,
                type: productionDoc.type || 'multiple-choice',
                name: productionDoc.name,
            });
            if (foundByProduction) {
                await upsertResolvedMap(CHANGE_MODULE.EXAM, normalizedTargetId, foundByProduction);
                return foundByProduction;
            }
        }

        return '';
    };

    const stageCreateExam = async ({ category, payload = {} }) => {
        const ExamModel = getStagingExamModel();
        const normalizedCategory = sanitizeId(category || payload?.category);
        const normalizedType = normalizeExamType(payload?.type, 'multiple-choice');
        const normalizedName = normalizeExamName(payload?.name);
        const normalizedTime = normalizeExamTime(payload?.time, 7200);

        if (!normalizedCategory) {
            const error = new Error('Thiếu category khi lưu dữ liệu test cho bộ đề.');
            error.status = 400;
            throw error;
        }
        if (!normalizedName) {
            const error = new Error('Tên bộ đề không được để trống.');
            error.status = 400;
            throw error;
        }

        const normalizedQuestions = await assertUniqueExamQuestionsOnTest({
            category: normalizedCategory,
            type: normalizedType,
            questions: payload?.questions || [],
        });

        await ensureNoDuplicateExamNameOnTest({
            category: normalizedCategory,
            type: normalizedType,
            name: normalizedName,
        });

        return ExamModel.create({
            name: normalizedName,
            category: normalizedCategory,
            type: normalizedType,
            time: normalizedTime,
            questions: normalizedQuestions.map((item) => ({
                order: item.order,
                questionId: item.questionId,
            })),
        });
    };

    const stageUpdateExam = async ({ category = '', targetId, payload = {} }) => {
        const ExamModel = getStagingExamModel();
        const resolvedTestTargetId = await resolveExamTestTargetId({ targetId, category, payload });
        if (!resolvedTestTargetId) {
            const error = new Error('Không tìm thấy bộ đề trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        const beforeDoc = await ExamModel.findById(resolvedTestTargetId).lean();
        if (!beforeDoc) {
            const error = new Error('Không tìm thấy bộ đề trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        const nextType = normalizeExamType(payload?.type, normalizeExamType(beforeDoc?.type, 'multiple-choice'));
        const nextCategory = sanitizeId(category || payload?.category || beforeDoc?.category);
        const nextName = normalizeExamName(payload?.name || beforeDoc?.name);
        const nextTime = normalizeExamTime(payload?.time, beforeDoc?.time || 7200);
        const sourceQuestions = Object.prototype.hasOwnProperty.call(payload || {}, 'questions')
            ? (payload?.questions || [])
            : (beforeDoc?.questions || []);

        if (!nextCategory) {
            const error = new Error('Thiếu category khi cập nhật bộ đề trên server test.');
            error.status = 400;
            throw error;
        }
        if (!nextName) {
            const error = new Error('Tên bộ đề không được để trống.');
            error.status = 400;
            throw error;
        }

        const normalizedQuestions = await assertUniqueExamQuestionsOnTest({
            category: nextCategory,
            type: nextType,
            questions: sourceQuestions,
        });

        await ensureNoDuplicateExamNameOnTest({
            category: nextCategory,
            type: nextType,
            name: nextName,
            excludeId: resolvedTestTargetId,
        });

        const updatedDoc = await ExamModel.findByIdAndUpdate(
            resolvedTestTargetId,
            {
                $set: {
                    name: nextName,
                    category: nextCategory,
                    type: nextType,
                    time: nextTime,
                    questions: normalizedQuestions.map((item) => ({
                        order: item.order,
                        questionId: item.questionId,
                    })),
                },
            },
            { new: true }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy bộ đề trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        return {
            testTargetId: resolvedTestTargetId,
            before: beforeDoc,
            after: updatedDoc,
        };
    };

    const stageDeleteExam = async ({ category = '', targetId, payload = {} }) => {
        const ExamModel = getStagingExamModel();
        const resolvedTestTargetId = await resolveExamTestTargetId({ targetId, category, payload });
        if (!resolvedTestTargetId) {
            const error = new Error('Không tìm thấy bộ đề trên server test để xóa.');
            error.status = 404;
            throw error;
        }

        const deletedDoc = await ExamModel.findByIdAndDelete(resolvedTestTargetId);
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy bộ đề trên server test để xóa.');
            error.status = 404;
            throw error;
        }

        return {
            testTargetId: resolvedTestTargetId,
            before: deletedDoc,
        };
    };

    return {
        stageCreateExam,
        stageUpdateExam,
        stageDeleteExam,
    };
};

export default {
    createApprovalStagingExamService,
};
