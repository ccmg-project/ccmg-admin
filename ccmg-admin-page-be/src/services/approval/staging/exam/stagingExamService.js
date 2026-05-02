import {
    parseTopicNumber,
    normalizeQuestionCategory,
    assertTopicNumberAllowedForCategory,
    parseQuestionStatus,
    QUESTION_STATUS,
} from '../../../question/core/questionSharedService.js';
import { validateMultipleChoiceExamComposition } from '../../../exam/core/examCompositionRuleService.js';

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
        EXAM_BULK_UPDATE_STATUS_ACTION,
        parseExamBulkUpdateStatusPayload,
        decodeTextWithAnnotationMarkup,
        normalizeComparableContent,
    } = deps;
    const EXAM_STATUS_VALUES = new Set(['active', 'inactive', 'outDate']);
    const isQuestionStatusActive = (value) => (
        parseQuestionStatus(value, { defaultValue: QUESTION_STATUS.ACTIVE }) === QUESTION_STATUS.ACTIVE
    );
    const parseExamStatus = (value, fallback = 'active') => {
        const normalized = sanitizeId(value);
        if (!normalized) return sanitizeId(fallback);
        if (!EXAM_STATUS_VALUES.has(normalized)) return '';
        return normalized;
    };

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
            '_id content topicNumber status'
        ).lean();
        if (matchedQuestions.length !== questionIds.length) {
            const error = new Error('Danh sách câu hỏi của bộ đề có phần tử không tồn tại hoặc sai danh mục.');
            error.status = 400;
            throw error;
        }

        const questionMap = new Map(matchedQuestions.map((item) => [sanitizeId(item?._id), item]));
        const usedContent = new Set();
        const selectedTopicNumbers = [];
        const normalizedQuestionCategory = normalizeQuestionCategory(normalizedCategory);
        for (const item of normalizedQuestions) {
            const currentQuestion = questionMap.get(item.questionId);
            if (!currentQuestion) continue;

            if (normalizedType === 'multiple-choice') {
                // Chỉ cho phép câu hỏi active để đảm bảo bộ đề phát hành không chứa dữ liệu đã ngừng sử dụng.
                if (!isQuestionStatusActive(currentQuestion?.status)) {
                    const error = new Error('Danh sách câu hỏi của bộ đề có phần tử đang inactive/outDate.');
                    error.status = 400;
                    throw error;
                }

                const topicNumber = parseTopicNumber(currentQuestion?.topicNumber);
                if (topicNumber === null) {
                    const error = new Error('Danh sách câu hỏi của bộ đề có phần tử chưa gán chuyên đề.');
                    error.status = 400;
                    throw error;
                }

                assertTopicNumberAllowedForCategory(normalizedQuestionCategory, topicNumber, {
                    prefixMessage: 'Danh sách câu hỏi của bộ đề không phù hợp ràng buộc chuyên đề theo danh mục.',
                });
                selectedTopicNumbers.push(topicNumber);
            }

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

        if (normalizedType === 'multiple-choice') {
            // Bắt buộc đồng bộ công thức phân bổ chuyên đề ở cả luồng staging và luồng chính.
            validateMultipleChoiceExamComposition(normalizedQuestionCategory, selectedTopicNumbers);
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
        const normalizedStatus = parseExamStatus(payload?.status, 'active');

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

        if (!normalizedStatus) {
            const error = new Error('Trạng thái bộ đề không hợp lệ.');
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
            status: normalizedStatus,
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
        const hasStatusInput = !(payload?.status === null || payload?.status === undefined || payload?.status === '');
        const nextStatus = hasStatusInput
            ? parseExamStatus(payload?.status, '')
            : parseExamStatus(beforeDoc?.status, 'active');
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

        if (!nextStatus) {
            const error = new Error('Trạng thái bộ đề không hợp lệ.');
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
                    status: nextStatus,
                    questions: normalizedQuestions.map((item) => ({
                        order: item.order,
                        questionId: item.questionId,
                    })),
                },
            },
            { returnDocument: 'after' }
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

    const mapBulkExamStatusSnapshotItem = (doc = {}) => ({
        id: sanitizeId(doc?._id || doc?.id),
        name: sanitizeId(doc?.name),
        category: sanitizeId(doc?.category),
        type: normalizeExamType(doc?.type, 'multiple-choice'),
        status: sanitizeId(doc?.status) || 'active',
        updatedAt: doc?.updatedAt || null,
    });

    const stageBulkUpdateExamStatus = async ({ payload = {} }) => {
        const parsedPayload = parseExamBulkUpdateStatusPayload(payload);
        if (!parsedPayload) {
            const error = new Error('Payload cập nhật trạng thái bộ đề hàng loạt không hợp lệ.');
            error.status = 400;
            throw error;
        }
        if (!EXAM_STATUS_VALUES.has(sanitizeId(parsedPayload.status))) {
            const error = new Error('Trạng thái cần cập nhật không hợp lệ.');
            error.status = 400;
            throw error;
        }
        if (!parsedPayload.updates.length) {
            const error = new Error('Danh sách bộ đề cần cập nhật trạng thái đang trống.');
            error.status = 400;
            throw error;
        }

        const resolvedTargets = [];
        const unresolvedExamIds = [];
        const resolvedTestTargetIdSet = new Set();
        for (const item of parsedPayload.updates) {
            const sourceExamId = sanitizeId(item?.examId);
            if (!sourceExamId) continue;

            const testTargetId = sanitizeId(await resolveExamTestTargetId({
                targetId: sourceExamId,
                category: item?.category,
                payload: {
                    category: item?.category,
                    type: item?.type,
                    name: item?.name,
                },
            }));
            if (!testTargetId) {
                unresolvedExamIds.push(sourceExamId);
                continue;
            }
            if (resolvedTestTargetIdSet.has(testTargetId)) continue;
            resolvedTestTargetIdSet.add(testTargetId);
            resolvedTargets.push({
                sourceExamId,
                testTargetId,
            });
        }

        if (!resolvedTargets.length) {
            const error = new Error('Không tìm thấy bộ đề nào trên server test để cập nhật trạng thái.');
            error.status = 404;
            throw error;
        }

        const ExamModel = getStagingExamModel();
        const resolvedTestTargetIds = resolvedTargets.map((item) => item.testTargetId);
        const beforeDocs = await ExamModel.find(
            { _id: { $in: resolvedTestTargetIds } },
            '_id name category type status updatedAt'
        ).lean();
        const beforeDocMap = new Map(beforeDocs.map((item) => [sanitizeId(item?._id), item]));

        const changedTargets = resolvedTargets.filter((item) => {
            const currentDoc = beforeDocMap.get(item.testTargetId);
            if (!currentDoc) return false;
            return sanitizeId(currentDoc?.status || 'active') !== parsedPayload.status;
        });
        if (!changedTargets.length) {
            const error = new Error('Không có bộ đề nào cần thay đổi trạng thái.');
            error.status = 409;
            throw error;
        }

        const changedTestTargetIds = changedTargets.map((item) => item.testTargetId);
        await ExamModel.updateMany(
            { _id: { $in: changedTestTargetIds } },
            { $set: { status: parsedPayload.status } }
        );
        const afterDocs = await ExamModel.find(
            { _id: { $in: changedTestTargetIds } },
            '_id name category type status updatedAt'
        ).lean();

        return {
            action: EXAM_BULK_UPDATE_STATUS_ACTION,
            status: parsedPayload.status,
            totalTargets: parsedPayload.totalTargets || parsedPayload.updates.length,
            resolvedTargets: resolvedTargets.length,
            changedCount: changedTargets.length,
            skippedCount: Math.max(0, resolvedTargets.length - changedTargets.length),
            sourceExamIds: parsedPayload.updates.map((item) => sanitizeId(item?.examId)).filter(Boolean),
            unresolvedExamIds,
            changedExamIds: changedTargets.map((item) => sanitizeId(item?.sourceExamId)).filter(Boolean),
            beforeItems: changedTargets
                .map((item) => mapBulkExamStatusSnapshotItem(beforeDocMap.get(item.testTargetId)))
                .filter((item) => item?.id),
            afterItems: afterDocs
                .map((item) => mapBulkExamStatusSnapshotItem(item))
                .filter((item) => item?.id),
        };
    };

    return {
        stageCreateExam,
        stageUpdateExam,
        stageDeleteExam,
        stageBulkUpdateExamStatus,
    };
};

export default {
    createApprovalStagingExamService,
};
