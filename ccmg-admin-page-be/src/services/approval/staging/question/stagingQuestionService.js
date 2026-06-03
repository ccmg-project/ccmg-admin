import mongoose from 'mongoose';

export const createApprovalStagingQuestionService = (deps = {}) => {
    const {
        CHANGE_MODULE,
        CHANGE_OPERATION,
        getMappedTestTargetId,
        upsertResolvedMap,
        getStagingQuestionModel,
        getProductionQuestionModel,
        normalizeQuestionPayloadForSave,
        buildStoredQuestionPayloadWithMarkup,
        sanitizeId,
        normalizeQuestionContent,
        decodeTextWithAnnotationMarkup,
        buildMultipleChoiceContentKey,
        sanitizeMultipleChoiceOptionsForCompare,
        buildMultipleChoiceOptionState,
        pickBestCompatibleOptionCandidate,
        QUESTION_BULK_UPDATE_TOPIC_ACTION,
        parseQuestionBulkUpdateTopicPayload,
        QUESTION_BULK_UPDATE_STATUS_ACTION,
        parseQuestionBulkUpdateStatusPayload,
        QUESTION_BULK_DELETE_ACTION,
        parseQuestionBulkDeletePayload,
        QUESTION_SYNC_EXAM_HISTORY_ACTION,
        parseQuestionSyncExamHistoryPayload,
        getStagingExamHistoryModel,
        mergeMissingQuestionAudioKeys,
        extractS3KeyFromUrl,
        debugLog,
    } = deps;

    const DUPLICATE_ACTION = Object.freeze({
        CREATE: 'create',
        UPDATE: 'update',
        EXACT: 'exact',
    });

    const normalizeComparableCategory = (value) => sanitizeId(value).toUpperCase();
    const normalizeComparableContent = (value) => normalizeQuestionContent(value).toLowerCase();
    const QUESTION_STATUS_VALUES = new Set(['active', 'inactive', 'outDate']);
    const logger = typeof debugLog === 'function' ? debugLog : () => {};

    const buildQuestionCompareCandidate = (doc = {}) => {
        const id = sanitizeId(doc?._id || doc?.id);
        const content = decodeTextWithAnnotationMarkup(doc?.content || '').text;
        const contentKey = buildMultipleChoiceContentKey(content);
        if (!id || !contentKey) return null;

        const options = sanitizeMultipleChoiceOptionsForCompare(doc?.options || []);
        return {
            id,
            contentKey,
            optionState: buildMultipleChoiceOptionState(options),
            updatedAt: doc?.updatedAt || null,
        };
    };

    // So khớp theo danh mục + nội dung chuẩn hóa + tập đáp án để đồng bộ preview/confirm.
    const classifyQuestionDuplicateOnStaging = async ({
        category,
        content,
        options = [],
        excludeId = '',
    }) => {
        const normalizedCategory = normalizeComparableCategory(category);
        const normalizedContent = normalizeQuestionContent(content);
        const contentKey = buildMultipleChoiceContentKey(normalizedContent);
        const normalizedExcludeId = sanitizeId(excludeId);
        if (!normalizedCategory || !contentKey) {
            return {
                action: DUPLICATE_ACTION.CREATE,
                targetId: '',
                matchedCandidate: null,
            };
        }

        const QuestionModel = getStagingQuestionModel();
        const candidates = await QuestionModel.find(
            // Luồng so trùng trên server test bỏ qua bản ghi inactive để không chặn tạo/chỉnh sửa.
            { category: normalizedCategory, status: { $ne: 'inactive' } },
            '_id content options updatedAt status'
        )
            .sort({ updatedAt: -1 })
            .lean();
        const sameContentCandidates = candidates
            .map((item) => buildQuestionCompareCandidate(item))
            .filter((item) => item?.contentKey === contentKey && item.id !== normalizedExcludeId);

        if (!sameContentCandidates.length) {
            return {
                action: DUPLICATE_ACTION.CREATE,
                targetId: '',
                matchedCandidate: null,
            };
        }

        const incomingOptionState = buildMultipleChoiceOptionState(
            sanitizeMultipleChoiceOptionsForCompare(options)
        );
        const picked = pickBestCompatibleOptionCandidate(incomingOptionState, sameContentCandidates);
        if (!picked) {
            return {
                action: DUPLICATE_ACTION.CREATE,
                targetId: '',
                matchedCandidate: null,
            };
        }

        const isExact = picked.comparison.isEqualOptionSet && picked.comparison.isEqualCorrectSet;
        return {
            action: isExact ? DUPLICATE_ACTION.EXACT : DUPLICATE_ACTION.UPDATE,
            targetId: sanitizeId(picked.candidate?.id),
            matchedCandidate: picked.candidate || null,
        };
    };

    const toEditorInfo = (requester = {}) => ({
        id: sanitizeId(requester.id),
        username: sanitizeId(requester.username),
        displayName: sanitizeId(requester.displayName) || sanitizeId(requester.username),
    });

    const mapBulkTopicSnapshotItem = (doc = {}) => ({
        id: sanitizeId(doc?._id || doc?.id),
        category: sanitizeId(doc?.category),
        topicNumber: Number.isInteger(doc?.topicNumber) ? doc.topicNumber : null,
        content: decodeTextWithAnnotationMarkup(doc?.content || '').text,
        updatedAt: doc?.updatedAt || null,
    });
    const mapBulkStatusSnapshotItem = (doc = {}) => ({
        id: sanitizeId(doc?._id || doc?.id),
        category: sanitizeId(doc?.category),
        status: sanitizeId(doc?.status) || 'active',
        content: decodeTextWithAnnotationMarkup(doc?.content || '').text,
        updatedAt: doc?.updatedAt || null,
    });
    const buildExamHistoryQuestionIdCandidates = (questionId) => {
        const normalizedQuestionId = sanitizeId(questionId);
        if (!normalizedQuestionId) return [];

        const candidates = [normalizedQuestionId];
        if (mongoose.Types.ObjectId.isValid(normalizedQuestionId)) {
            candidates.push(new mongoose.Types.ObjectId(normalizedQuestionId));
        }
        return candidates;
    };
    const buildQuestionSnapshotForExamHistory = (questionDoc = {}) => ({
        content: decodeTextWithAnnotationMarkup(questionDoc?.content || '').text,
        options: Array.isArray(questionDoc?.options)
            ? questionDoc.options.map((option, index) => ({
                key: sanitizeId(option?.key || String.fromCharCode(65 + index)).toUpperCase(),
                text: decodeTextWithAnnotationMarkup(option?.text || '').text,
                isCorrect: Boolean(option?.isCorrect),
            }))
            : [],
        explanation: decodeTextWithAnnotationMarkup(questionDoc?.explanation || '').text,
        questionStatus: sanitizeId(questionDoc?.status) || 'active',
    });

    const findQuestionTestId = async ({ category, content }) => {
        const normalizedCategory = normalizeComparableCategory(category);
        const normalizedContent = normalizeComparableContent(content);
        if (!normalizedCategory || !normalizedContent) return '';

        const QuestionModel = getStagingQuestionModel();
        const candidates = await QuestionModel.find(
            { category: normalizedCategory },
            '_id category content options updatedAt'
        )
            .sort({ updatedAt: -1 })
            .lean();

        const contentMatched = candidates.filter((item) => {
            const decoded = decodeTextWithAnnotationMarkup(item?.content || '').text;
            return normalizeComparableContent(decoded) === normalizedContent;
        });
        logger('findQuestionTestId', {
            category: normalizedCategory,
            candidates: candidates.length,
            contentMatched: contentMatched.length,
        });

        if (!contentMatched.length) return '';
        logger('findQuestionTestId contentMatched', contentMatched[0]?._id?.toString());
        return sanitizeId(contentMatched[0]?._id);
    };

    const resolveQuestionTestTargetId = async ({ targetId, category, payload = null }) => {
        const normalizedTargetId = sanitizeId(targetId);
        if (!normalizedTargetId) {
            const error = new Error('Thiếu targetId khi lưu dữ liệu test.');
            error.status = 400;
            throw error;
        }

        const QuestionModel = getStagingQuestionModel();
        const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.QUESTION, normalizedTargetId));
        logger('resolveQuestionTestTargetId input', {
            normalizedTargetId,
            category: normalizeComparableCategory(category || payload?.category),
            hasPayload: Boolean(payload),
            mappedTargetId,
        });
        if (mappedTargetId) {
            const hasMappedDoc = await QuestionModel.exists({ _id: mappedTargetId });
            if (hasMappedDoc) return mappedTargetId;
        }

        const hasDirectDoc = await QuestionModel.exists({ _id: normalizedTargetId });
        if (hasDirectDoc) {
            await upsertResolvedMap(CHANGE_MODULE.QUESTION, normalizedTargetId, normalizedTargetId);
            return normalizedTargetId;
        }

        const payloadContent = sanitizeId(payload?.content);
        if (payloadContent) {
            const foundByPayloadFingerprintId = await findQuestionTestId({
                category: category || payload?.category,
                content: payloadContent,
            });
            if (foundByPayloadFingerprintId) {
                await upsertResolvedMap(CHANGE_MODULE.QUESTION, normalizedTargetId, foundByPayloadFingerprintId);
                return foundByPayloadFingerprintId;
            }
        }

        const ProductionQuestionModel = getProductionQuestionModel();
        const productionDoc = await ProductionQuestionModel.findById(normalizedTargetId, 'category content');
        if (productionDoc) {
            const productionContent = decodeTextWithAnnotationMarkup(productionDoc.content || '').text;
            const foundByProductionFingerprintId = await findQuestionTestId({
                category: productionDoc.category || '',
                content: productionContent,
            });
            if (foundByProductionFingerprintId) {
                await upsertResolvedMap(CHANGE_MODULE.QUESTION, normalizedTargetId, foundByProductionFingerprintId);
                return foundByProductionFingerprintId;
            }
        }

        return '';
    };

    const stageUpdateQuestion = async ({ category, targetId, payload, requester, options = {} }) => {
        const QuestionModel = getStagingQuestionModel();
        const editorInfo = toEditorInfo(requester);
        const resolvedTestTargetId = await resolveQuestionTestTargetId({ category, targetId, payload });
        const normalizedCategory = sanitizeId(category || payload?.category);
        if (!resolvedTestTargetId) {
            const error = new Error('Không tìm thấy question trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        const beforeDoc = await QuestionModel.findById(resolvedTestTargetId).lean();
        if (!beforeDoc) {
            const error = new Error('Không tìm thấy question trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        // Giữ audio hiện có khi payload duyệt không mang đủ audioKey của câu hỏi hoặc đáp án.
        const payloadWithPreservedAudio = typeof mergeMissingQuestionAudioKeys === 'function'
            ? mergeMissingQuestionAudioKeys(payload, beforeDoc, { extractS3KeyFromUrl })
            : payload;
        const sanitizedPayload = normalizeQuestionPayloadForSave(payloadWithPreservedAudio);
        if (!options?.skipDuplicateValidation) {
            const duplicateDecision = await classifyQuestionDuplicateOnStaging({
                category: normalizedCategory,
                content: sanitizedPayload.content,
                options: sanitizedPayload.options,
                excludeId: resolvedTestTargetId,
            });
            if (duplicateDecision.action !== DUPLICATE_ACTION.CREATE) {
                const error = new Error('Câu hỏi trắc nghiệm đã tồn tại theo nội dung và đáp án.');
                error.status = 409;
                throw error;
            }
        }

        const storedPayload = buildStoredQuestionPayloadWithMarkup({
            content: sanitizedPayload.content,
            explanation: sanitizedPayload.explanation,
            options: sanitizedPayload.options,
            annotations: sanitizedPayload.annotations,
        });
        const updateData = {
            ...sanitizedPayload,
            ...storedPayload,
            lastEditedBy: editorInfo,
        };
        if (normalizedCategory) {
            updateData.category = normalizedCategory;
        }

        const updatedDoc = await QuestionModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { returnDocument: 'after' });
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy question trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        return {
            testTargetId: resolvedTestTargetId,
            before: beforeDoc,
            after: updatedDoc,
        };
    };

    const stageCreateQuestion = async ({ category, payload, requester }) => {
        const normalizedCategory = sanitizeId(category || payload?.category);
        if (!normalizedCategory) {
            const error = new Error('Thiếu category khi lưu dữ liệu test cho question.');
            error.status = 400;
            throw error;
        }

        const QuestionModel = getStagingQuestionModel();
        const editorInfo = toEditorInfo(requester);
        const sanitizedPayload = normalizeQuestionPayloadForSave(payload);
        const duplicateDecision = await classifyQuestionDuplicateOnStaging({
            category: normalizedCategory,
            content: sanitizedPayload.content,
            options: sanitizedPayload.options,
        });

        // Nếu đã tồn tại bản ghi tương đương thì chuyển sang cập nhật để tránh tạo trùng.
        if (duplicateDecision.action !== DUPLICATE_ACTION.CREATE) {
            const stagedUpdated = await stageUpdateQuestion({
                category: normalizedCategory,
                targetId: duplicateDecision.targetId,
                payload: sanitizedPayload,
                requester,
                options: { skipDuplicateValidation: true },
            });

            return {
                resolvedOperation: CHANGE_OPERATION.UPDATE,
                testTargetId: stagedUpdated.testTargetId,
                before: stagedUpdated.before,
                after: stagedUpdated.after,
            };
        }

        const storedPayload = buildStoredQuestionPayloadWithMarkup({
            content: sanitizedPayload.content,
            explanation: sanitizedPayload.explanation,
            options: sanitizedPayload.options,
            annotations: sanitizedPayload.annotations,
        });
        const createdDoc = await QuestionModel.create({
            ...sanitizedPayload,
            ...storedPayload,
            category: normalizedCategory,
            lastEditedBy: editorInfo,
        });

        return {
            resolvedOperation: CHANGE_OPERATION.CREATE,
            testTargetId: sanitizeId(createdDoc?.id || createdDoc?._id),
            before: null,
            after: createdDoc,
        };
    };

    const stageDeleteQuestion = async ({ targetId }) => {
        const QuestionModel = getStagingQuestionModel();
        const resolvedTestTargetId = await resolveQuestionTestTargetId({ targetId });
        if (!resolvedTestTargetId) {
            const error = new Error('Không tìm thấy question trên server test để xóa.');
            error.status = 404;
            throw error;
        }

        const deletedDoc = await QuestionModel.findByIdAndDelete(resolvedTestTargetId);
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy question trên server test để xóa.');
            error.status = 404;
            throw error;
        }

        return {
            testTargetId: resolvedTestTargetId,
            before: deletedDoc,
        };
    };

    const stageBulkUpdateQuestionTopicNumber = async ({ payload = {} }) => {
        const parsedPayload = parseQuestionBulkUpdateTopicPayload(payload);
        if (!parsedPayload) {
            const error = new Error('Payload cập nhật chuyên đề hàng loạt không hợp lệ.');
            error.status = 400;
            throw error;
        }

        if (!Number.isInteger(parsedPayload.topicNumber) || parsedPayload.topicNumber < 1 || parsedPayload.topicNumber > 14) {
            const error = new Error('Chuyên đề cần cập nhật phải nằm trong khoảng 1-14.');
            error.status = 400;
            throw error;
        }

        if (!parsedPayload.updates.length) {
            const error = new Error('Danh sách câu hỏi cần cập nhật chuyên đề đang trống.');
            error.status = 400;
            throw error;
        }

        const resolvedTargets = [];
        const unresolvedQuestionIds = [];
        const resolvedTestTargetIdSet = new Set();

        for (const item of parsedPayload.updates) {
            const sourceQuestionId = sanitizeId(item?.questionId);
            if (!sourceQuestionId) continue;

            const testTargetId = sanitizeId(await resolveQuestionTestTargetId({
                targetId: sourceQuestionId,
                category: item?.category,
                payload: null,
            }));
            if (!testTargetId) {
                unresolvedQuestionIds.push(sourceQuestionId);
                continue;
            }
            if (resolvedTestTargetIdSet.has(testTargetId)) continue;
            resolvedTestTargetIdSet.add(testTargetId);
            resolvedTargets.push({
                sourceQuestionId,
                testTargetId,
            });
        }

        if (!resolvedTargets.length) {
            const error = new Error('Không tìm thấy câu hỏi nào trên server test để cập nhật chuyên đề.');
            error.status = 404;
            throw error;
        }

        const QuestionModel = getStagingQuestionModel();
        const resolvedTestTargetIds = resolvedTargets.map((item) => item.testTargetId);
        const beforeDocs = await QuestionModel.find(
            { _id: { $in: resolvedTestTargetIds } },
            '_id category topicNumber content updatedAt'
        ).lean();
        const beforeDocMap = new Map(
            beforeDocs.map((item) => [sanitizeId(item?._id), item])
        );

        const changedTargets = resolvedTargets.filter((item) => {
            const currentDoc = beforeDocMap.get(item.testTargetId);
            if (!currentDoc) return false;
            return Number.parseInt(currentDoc.topicNumber, 10) !== parsedPayload.topicNumber;
        });

        if (!changedTargets.length) {
            const error = new Error('Không có câu hỏi nào cần thay đổi chuyên đề.');
            error.status = 409;
            throw error;
        }

        const changedTestTargetIds = changedTargets.map((item) => item.testTargetId);
        await QuestionModel.updateMany(
            { _id: { $in: changedTestTargetIds } },
            { $set: { topicNumber: parsedPayload.topicNumber } }
        );
        const afterDocs = await QuestionModel.find(
            { _id: { $in: changedTestTargetIds } },
            '_id category topicNumber content updatedAt'
        ).lean();

        return {
            action: QUESTION_BULK_UPDATE_TOPIC_ACTION,
            topicNumber: parsedPayload.topicNumber,
            totalTargets: parsedPayload.totalTargets || parsedPayload.updates.length,
            resolvedTargets: resolvedTargets.length,
            changedCount: changedTargets.length,
            skippedCount: Math.max(0, resolvedTargets.length - changedTargets.length),
            sourceQuestionIds: parsedPayload.updates.map((item) => sanitizeId(item?.questionId)).filter(Boolean),
            unresolvedQuestionIds,
            changedQuestionIds: changedTargets.map((item) => sanitizeId(item?.sourceQuestionId)).filter(Boolean),
            beforeItems: changedTargets
                .map((item) => mapBulkTopicSnapshotItem(beforeDocMap.get(item.testTargetId)))
                .filter((item) => item?.id),
            afterItems: afterDocs
                .map((item) => mapBulkTopicSnapshotItem(item))
                .filter((item) => item?.id),
        };
    };

    const stageBulkUpdateQuestionStatus = async ({ payload = {} }) => {
        const parsedPayload = parseQuestionBulkUpdateStatusPayload(payload);
        if (!parsedPayload) {
            const error = new Error('Payload cập nhật trạng thái hàng loạt không hợp lệ.');
            error.status = 400;
            throw error;
        }

        if (!QUESTION_STATUS_VALUES.has(sanitizeId(parsedPayload.status))) {
            const error = new Error('Trạng thái cần cập nhật không hợp lệ.');
            error.status = 400;
            throw error;
        }

        if (!parsedPayload.updates.length) {
            const error = new Error('Danh sách câu hỏi cần cập nhật trạng thái đang trống.');
            error.status = 400;
            throw error;
        }

        const resolvedTargets = [];
        const unresolvedQuestionIds = [];
        const resolvedTestTargetIdSet = new Set();

        for (const item of parsedPayload.updates) {
            const sourceQuestionId = sanitizeId(item?.questionId);
            if (!sourceQuestionId) continue;

            const testTargetId = sanitizeId(await resolveQuestionTestTargetId({
                targetId: sourceQuestionId,
                category: item?.category,
                payload: null,
            }));
            if (!testTargetId) {
                unresolvedQuestionIds.push(sourceQuestionId);
                continue;
            }
            if (resolvedTestTargetIdSet.has(testTargetId)) continue;
            resolvedTestTargetIdSet.add(testTargetId);
            resolvedTargets.push({
                sourceQuestionId,
                testTargetId,
            });
        }

        if (!resolvedTargets.length) {
            const error = new Error('Không tìm thấy câu hỏi nào trên server test để cập nhật trạng thái.');
            error.status = 404;
            throw error;
        }

        const QuestionModel = getStagingQuestionModel();
        const resolvedTestTargetIds = resolvedTargets.map((item) => item.testTargetId);
        const beforeDocs = await QuestionModel.find(
            { _id: { $in: resolvedTestTargetIds } },
            '_id category status content updatedAt'
        ).lean();
        const beforeDocMap = new Map(
            beforeDocs.map((item) => [sanitizeId(item?._id), item])
        );

        const changedTargets = resolvedTargets.filter((item) => {
            const currentDoc = beforeDocMap.get(item.testTargetId);
            if (!currentDoc) return false;
            return sanitizeId(currentDoc?.status || 'active') !== parsedPayload.status;
        });

        if (!changedTargets.length) {
            const error = new Error('Không có câu hỏi nào cần thay đổi trạng thái.');
            error.status = 409;
            throw error;
        }

        const changedTestTargetIds = changedTargets.map((item) => item.testTargetId);
        await QuestionModel.updateMany(
            { _id: { $in: changedTestTargetIds } },
            { $set: { status: parsedPayload.status } }
        );
        const afterDocs = await QuestionModel.find(
            { _id: { $in: changedTestTargetIds } },
            '_id category status content updatedAt'
        ).lean();

        return {
            action: QUESTION_BULK_UPDATE_STATUS_ACTION,
            status: parsedPayload.status,
            totalTargets: parsedPayload.totalTargets || parsedPayload.updates.length,
            resolvedTargets: resolvedTargets.length,
            changedCount: changedTargets.length,
            skippedCount: Math.max(0, resolvedTargets.length - changedTargets.length),
            sourceQuestionIds: parsedPayload.updates.map((item) => sanitizeId(item?.questionId)).filter(Boolean),
            unresolvedQuestionIds,
            changedQuestionIds: changedTargets.map((item) => sanitizeId(item?.sourceQuestionId)).filter(Boolean),
            beforeItems: changedTargets
                .map((item) => mapBulkStatusSnapshotItem(beforeDocMap.get(item.testTargetId)))
                .filter((item) => item?.id),
            afterItems: afterDocs
                .map((item) => mapBulkStatusSnapshotItem(item))
                .filter((item) => item?.id),
        };
    };

    const stageBulkDeleteQuestion = async ({ payload = {} }) => {
        const parsedPayload = parseQuestionBulkDeletePayload(payload);
        if (!parsedPayload) {
            const error = new Error('Payload xóa câu hỏi hàng loạt không hợp lệ.');
            error.status = 400;
            throw error;
        }

        if (!parsedPayload.deletes.length) {
            const error = new Error('Danh sách câu hỏi cần xóa đang trống.');
            error.status = 400;
            throw error;
        }

        const resolvedTargets = [];
        const unresolvedQuestionIds = [];
        const resolvedTestTargetIdSet = new Set();

        for (const item of parsedPayload.deletes) {
            const sourceQuestionId = sanitizeId(item?.questionId);
            if (!sourceQuestionId) continue;

            const testTargetId = sanitizeId(await resolveQuestionTestTargetId({
                targetId: sourceQuestionId,
                category: item?.category,
                payload: null,
            }));
            if (!testTargetId) {
                unresolvedQuestionIds.push(sourceQuestionId);
                continue;
            }
            if (resolvedTestTargetIdSet.has(testTargetId)) continue;
            resolvedTestTargetIdSet.add(testTargetId);
            resolvedTargets.push({
                sourceQuestionId,
                testTargetId,
            });
        }

        if (!resolvedTargets.length) {
            const error = new Error('Không tìm thấy câu hỏi nào trên server test để xóa.');
            error.status = 404;
            throw error;
        }

        const QuestionModel = getStagingQuestionModel();
        const resolvedTestTargetIds = resolvedTargets.map((item) => item.testTargetId);
        const beforeDocs = await QuestionModel.find({ _id: { $in: resolvedTestTargetIds } }).lean();
        const beforeDocMap = new Map(
            beforeDocs.map((item) => [sanitizeId(item?._id), item])
        );

        const deletableTargets = resolvedTargets.filter((item) => Boolean(beforeDocMap.get(item.testTargetId)));
        if (!deletableTargets.length) {
            const error = new Error('Không có câu hỏi hợp lệ để xóa trên server test.');
            error.status = 404;
            throw error;
        }

        const deletedTestTargetIds = deletableTargets.map((item) => item.testTargetId);
        await QuestionModel.deleteMany({ _id: { $in: deletedTestTargetIds } });

        return {
            action: QUESTION_BULK_DELETE_ACTION,
            totalTargets: parsedPayload.totalTargets || parsedPayload.deletes.length,
            resolvedTargets: resolvedTargets.length,
            deletedCount: deletedTestTargetIds.length,
            skippedCount: Math.max(0, resolvedTargets.length - deletedTestTargetIds.length),
            sourceQuestionIds: parsedPayload.deletes.map((item) => sanitizeId(item?.questionId)).filter(Boolean),
            unresolvedQuestionIds,
            deletedQuestionIds: deletableTargets.map((item) => sanitizeId(item?.sourceQuestionId)).filter(Boolean),
            beforeItems: deletableTargets
                .map((item) => beforeDocMap.get(item.testTargetId))
                .filter(Boolean),
            afterItems: [],
        };
    };

    // Chỉ dựng preview đồng bộ trên server test để người duyệt biết phạm vi ảnh hưởng trước khi áp dụng production.
    const stageSyncQuestionExamHistories = async ({ category, targetId, payload = {} }) => {
        const parsedPayload = parseQuestionSyncExamHistoryPayload(payload);
        if (!parsedPayload) {
            const error = new Error('Payload đồng bộ lịch sử thi không hợp lệ.');
            error.status = 400;
            throw error;
        }

        const sourceQuestionId = sanitizeId(parsedPayload.questionId || targetId);
        if (!sourceQuestionId) {
            const error = new Error('Thiếu questionId để đồng bộ lịch sử thi.');
            error.status = 400;
            throw error;
        }

        const resolvedTestTargetId = await resolveQuestionTestTargetId({
            targetId: sourceQuestionId,
            category: parsedPayload.category || category,
            payload: null,
        });
        if (!resolvedTestTargetId) {
            const error = new Error('Không tìm thấy question trên server test để kiểm tra đồng bộ lịch sử thi.');
            error.status = 404;
            throw error;
        }

        const QuestionModel = getStagingQuestionModel();
        const questionDoc = await QuestionModel.findById(
            resolvedTestTargetId,
            '_id content options explanation status'
        ).lean();
        if (!questionDoc) {
            const error = new Error('Không tìm thấy question trên server test để kiểm tra đồng bộ lịch sử thi.');
            error.status = 404;
            throw error;
        }

        const ExamHistoryModel = getStagingExamHistoryModel();
        const questionIdCandidates = buildExamHistoryQuestionIdCandidates(resolvedTestTargetId);
        const snapshot = buildQuestionSnapshotForExamHistory(questionDoc);
        const baseFilter = { 'answers.questionId': { $in: questionIdCandidates } };

        const [historyDocCount, answerAgg, outdatedAgg] = await Promise.all([
            ExamHistoryModel.countDocuments(baseFilter),
            ExamHistoryModel.aggregate([
                { $match: baseFilter },
                { $unwind: '$answers' },
                { $match: { 'answers.questionId': { $in: questionIdCandidates } } },
                { $count: 'total' },
            ]),
            ExamHistoryModel.aggregate([
                { $match: baseFilter },
                { $unwind: '$answers' },
                { $match: { 'answers.questionId': { $in: questionIdCandidates } } },
                {
                    $match: {
                        $expr: {
                            $or: [
                                { $ne: ['$answers.questionSnapshot.content', snapshot.content] },
                                { $ne: ['$answers.questionSnapshot.options', snapshot.options] },
                                { $ne: ['$answers.questionSnapshot.explanation', snapshot.explanation] },
                                { $ne: ['$answers.questionStatus', snapshot.questionStatus] },
                            ],
                        },
                    },
                },
                {
                    $group: {
                        _id: null,
                        answerCount: { $sum: 1 },
                        historyIds: { $addToSet: '$_id' },
                    },
                },
            ]),
        ]);

        const matchedAnswers = Number(answerAgg?.[0]?.total || 0);
        const outdatedAnswers = Number(outdatedAgg?.[0]?.answerCount || 0);
        const outdatedHistoryDocs = Array.isArray(outdatedAgg?.[0]?.historyIds)
            ? outdatedAgg[0].historyIds.length
            : 0;
        // Không tạo request duyệt khi dữ liệu examhistory đã khớp hoàn toàn với snapshot câu hỏi hiện tại.
        if (matchedAnswers > 0 && outdatedAnswers === 0) {
            const error = new Error('Dữ liệu lịch sử thi đã đồng bộ với câu hỏi hiện tại, không cần cập nhật lại.');
            error.status = 409;
            throw error;
        }
        const skippedAnswers = Math.max(matchedAnswers - outdatedAnswers, 0);

        return {
            action: QUESTION_SYNC_EXAM_HISTORY_ACTION,
            sourceQuestionId,
            testTargetId: sanitizeId(resolvedTestTargetId),
            matchedHistoryDocs: historyDocCount,
            matchedAnswers,
            outdatedHistoryDocs,
            outdatedAnswers,
            skippedAnswers,
            before: {
                action: QUESTION_SYNC_EXAM_HISTORY_ACTION,
                questionId: sourceQuestionId,
                testQuestionId: sanitizeId(resolvedTestTargetId),
                matchedHistoryDocs: historyDocCount,
                matchedAnswers,
                updatedHistoryDocs: 0,
                updatedAnswers: 0,
                skippedAnswers: matchedAnswers,
            },
            after: {
                action: QUESTION_SYNC_EXAM_HISTORY_ACTION,
                questionId: sourceQuestionId,
                testQuestionId: sanitizeId(resolvedTestTargetId),
                matchedHistoryDocs: historyDocCount,
                matchedAnswers,
                updatedHistoryDocs: outdatedHistoryDocs,
                updatedAnswers: outdatedAnswers,
                skippedAnswers,
            },
        };
    };

    return {
        stageCreateQuestion,
        stageUpdateQuestion,
        stageDeleteQuestion,
        stageBulkUpdateQuestionTopicNumber,
        stageBulkUpdateQuestionStatus,
        stageBulkDeleteQuestion,
        stageSyncQuestionExamHistories,
    };
};

export default {
    createApprovalStagingQuestionService,
};
