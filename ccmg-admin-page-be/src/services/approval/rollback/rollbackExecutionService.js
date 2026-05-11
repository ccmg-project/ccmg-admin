// C?m x? l? rollback tr?n server test ???c ??ng g?i ri?ng ?? t?ch bi?t v?i lu?ng apply production.
export const createApprovalRollbackExecutionService = (deps = {}) => {
    const {
        CHANGE_MODULE,
        CHANGE_OPERATION,
        DICTIONARY_BULK_AUTO_ANNOTATE_ACTION,
        QUESTION_BULK_UPDATE_TOPIC_ACTION,
        QUESTION_BULK_UPDATE_STATUS_ACTION,
        QUESTION_BULK_DELETE_ACTION,
        QUESTION_SYNC_EXAM_HISTORY_ACTION,
        EXAM_BULK_UPDATE_STATUS_ACTION,
        getStagingQuestionModel,
        getStagingEssayModel,
        getStagingDictionaryModel,
        getStagingTopicModel,
        getStagingLessonModel,
        getStagingAnnouncementModel,
        getStagingBannerModel,
        getStagingVideoAdModel,
        getStagingExamModel,
        getRequestTestTargetId,
        toObjectIdIfValid,
        sanitizeId,
        ensureRollbackSnapshot,
        buildRollbackQuestionUpdateData,
        buildRollbackEssayUpdateData,
        buildRollbackDictionaryUpdateData,
        buildRollbackTopicUpdateData,
        buildRollbackLessonUpdateData,
        buildRollbackAnnouncementUpdateData,
        buildRollbackBannerUpdateData,
        buildRollbackVideoAdUpdateData,
        buildRollbackExamUpdateData,
        parseSnapshotDate,
        sanitizePayloadObject,
        normalizeAnnouncementPriorityUpdates,
        isDictionaryBulkAutoAnnotatePayload,
        parseDictionaryBulkSnapshotItems,
        parseQuestionBulkUpdateTopicPayload,
        parseQuestionBulkUpdateStatusPayload,
        parseQuestionBulkDeletePayload,
        parseQuestionSyncExamHistoryPayload,
        parseExamBulkUpdateStatusPayload,
        syncBulkDictionaryAutoAnnotationForQuestions,
        syncDictionaryAutoAnnotationForQuestions,
        cleanupDictionaryReferencesByModels,
        parseLessonOrder,
    } = deps;

const parseQuestionBulkTopicSnapshotItems = (items = []) => (
    (Array.isArray(items) ? items : [])
        .map((item) => {
            const id = sanitizeId(item?.id || item?._id);
            const topicNumber = Number.parseInt(item?.topicNumber, 10);
            if (!id || !Number.isInteger(topicNumber) || topicNumber < 1 || topicNumber > 14) return null;
            return {
                id,
                topicNumber,
            };
        })
        .filter(Boolean)
);

const parseQuestionBulkStatusSnapshotItems = (items = []) => (
    (Array.isArray(items) ? items : [])
        .map((item) => {
            const id = sanitizeId(item?.id || item?._id);
            const status = sanitizeId(item?.status);
            if (!id || !status) return null;
            return { id, status };
        })
        .filter(Boolean)
);

const parseQuestionBulkDeleteSnapshotItems = (items = [], fallbackCategory = '') => (
    (Array.isArray(items) ? items : [])
        .map((item) => {
            const id = sanitizeId(item?.id || item?._id);
            if (!id) return null;

            try {
                const rollbackData = buildRollbackQuestionUpdateData(item, fallbackCategory);
                return {
                    id,
                    rollbackData,
                };
            } catch (error) {
                return null;
            }
        })
        .filter(Boolean)
);

const parseExamBulkStatusSnapshotItems = (items = []) => (
    (Array.isArray(items) ? items : [])
        .map((item) => {
            const id = sanitizeId(item?.id || item?._id);
            const status = sanitizeId(item?.status);
            if (!id || !status) return null;
            return { id, status };
        })
        .filter(Boolean)
);

const rollbackQuestionOnTest = async (requestDoc) => {
    const QuestionModel = getStagingQuestionModel();
    const payload = sanitizePayloadObject(requestDoc?.payload);
    const fallbackCategory = requestDoc?.category || requestDoc?.payload?.category || '';

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const syncExamHistoryPayload = parseQuestionSyncExamHistoryPayload(payload);
        if (syncExamHistoryPayload && syncExamHistoryPayload.action === QUESTION_SYNC_EXAM_HISTORY_ACTION) {
            // Luồng sync examhistories chỉ preview trên test, không ghi đè dữ liệu test nên rollback là no-op.
            return {
                module: CHANGE_MODULE.QUESTION,
                operation: CHANGE_OPERATION.UPDATE,
                action: QUESTION_SYNC_EXAM_HISTORY_ACTION,
                restored: true,
                skippedRollback: true,
            };
        }

        const bulkPayload = parseQuestionBulkUpdateTopicPayload(payload);
        if (bulkPayload) {
            const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
            const rollbackItems = parseQuestionBulkTopicSnapshotItems(beforeSnapshot?.items);
            if (!rollbackItems.length) {
                const error = new Error('Không thể rollback cập nhật chuyên đề hàng loạt vì thiếu dữ liệu trước thay đổi.');
                error.status = 409;
                throw error;
            }

            await QuestionModel.bulkWrite(
                rollbackItems.map((item) => ({
                    updateOne: {
                        filter: { _id: item.id },
                        update: {
                            $set: {
                                topicNumber: item.topicNumber,
                            },
                        },
                    },
                })),
                { ordered: false }
            );

            return {
                module: CHANGE_MODULE.QUESTION,
                operation: CHANGE_OPERATION.UPDATE,
                action: QUESTION_BULK_UPDATE_TOPIC_ACTION,
                restoredCount: rollbackItems.length,
            };
        }

        const bulkStatusPayload = parseQuestionBulkUpdateStatusPayload(payload);
        if (bulkStatusPayload && bulkStatusPayload.action === QUESTION_BULK_UPDATE_STATUS_ACTION) {
            const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
            const rollbackItems = parseQuestionBulkStatusSnapshotItems(beforeSnapshot?.items);
            if (!rollbackItems.length) {
                const error = new Error('Không thể rollback cập nhật trạng thái hàng loạt vì thiếu dữ liệu trước thay đổi.');
                error.status = 409;
                throw error;
            }

            await QuestionModel.bulkWrite(
                rollbackItems.map((item) => ({
                    updateOne: {
                        filter: { _id: item.id },
                        update: {
                            $set: {
                                status: item.status,
                            },
                        },
                    },
                })),
                { ordered: false }
            );

            return {
                module: CHANGE_MODULE.QUESTION,
                operation: CHANGE_OPERATION.UPDATE,
                action: QUESTION_BULK_UPDATE_STATUS_ACTION,
                restoredCount: rollbackItems.length,
            };
        }
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const bulkDeletePayload = parseQuestionBulkDeletePayload(payload);
        if (bulkDeletePayload && bulkDeletePayload.action === QUESTION_BULK_DELETE_ACTION) {
            const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
            const rollbackItems = parseQuestionBulkDeleteSnapshotItems(beforeSnapshot?.items, fallbackCategory);
            if (!rollbackItems.length) {
                const error = new Error('Không thể rollback xóa câu hỏi hàng loạt vì thiếu dữ liệu trước thay đổi.');
                error.status = 409;
                throw error;
            }

            await QuestionModel.bulkWrite(
                rollbackItems.map((item) => ({
                    updateOne: {
                        filter: { _id: item.id },
                        update: { $set: item.rollbackData },
                        upsert: true,
                    },
                })),
                { ordered: false }
            );

            return {
                module: CHANGE_MODULE.QUESTION,
                operation: CHANGE_OPERATION.DELETE,
                action: QUESTION_BULK_DELETE_ACTION,
                restoredCount: rollbackItems.length,
            };
        }
    }

    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);
    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request question.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        const deletedDoc = await QuestionModel.findByIdAndDelete(testTargetObjectId);
        return {
            module: CHANGE_MODULE.QUESTION,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackQuestionUpdateData(
        beforeSnapshot,
        fallbackCategory
    );

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await QuestionModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy question trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }
        return {
            module: CHANGE_MODULE.QUESTION,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await QuestionModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );
        return {
            module: CHANGE_MODULE.QUESTION,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
        };
    }

    const error = new Error('Loại thao tác question không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackEssayOnTest = async (requestDoc) => {
    const EssayModel = getStagingEssayModel();
    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);
    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request tự luận.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        const deletedDoc = await EssayModel.findByIdAndDelete(testTargetObjectId);
        return {
            module: CHANGE_MODULE.ESSAY,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackEssayUpdateData(
        beforeSnapshot,
        requestDoc?.category || requestDoc?.payload?.category
    );

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await EssayModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy bài tự luận trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }
        return {
            module: CHANGE_MODULE.ESSAY,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await EssayModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );
        return {
            module: CHANGE_MODULE.ESSAY,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
        };
    }

    const error = new Error('Loại thao tác tự luận không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackDictionaryOnTest = async (requestDoc) => {
    const DictionaryModel = getStagingDictionaryModel();
    const QuestionModel = getStagingQuestionModel();
    const EssayModel = getStagingEssayModel();
    const payload = sanitizePayloadObject(requestDoc?.payload);

    if (
        requestDoc.operation === CHANGE_OPERATION.UPDATE
        && isDictionaryBulkAutoAnnotatePayload(payload)
    ) {
        const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
        const rollbackItems = parseDictionaryBulkSnapshotItems(beforeSnapshot?.items);
        if (!rollbackItems.length) {
            const error = new Error('Không thể rollback hàng loạt vì thiếu dữ liệu trước thay đổi.');
            error.status = 409;
            throw error;
        }

        await DictionaryModel.bulkWrite(
            rollbackItems.map((item) => ({
                updateOne: {
                    filter: { _id: item.id },
                    update: {
                        $set: {
                            autoAnnotateEnabled: Boolean(item.autoAnnotateEnabled),
                            updatedAt: item.updatedAt || new Date(),
                        },
                    },
                },
            })),
            { ordered: false }
        );

        const autoAnnotationSync = await syncBulkDictionaryAutoAnnotationForQuestions({
            questionModel: QuestionModel,
            dictionaries: rollbackItems.map((item) => ({
                dictionaryId: item.id,
                term: item.term,
                enabled: Boolean(item.autoAnnotateEnabled),
            })),
        });

        return {
            module: CHANGE_MODULE.DICTIONARY,
            operation: CHANGE_OPERATION.UPDATE,
            action: DICTIONARY_BULK_AUTO_ANNOTATE_ACTION,
            restoredCount: rollbackItems.length,
            autoAnnotationSync,
        };
    }

    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);
    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request từ điển.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        const deletedDoc = await DictionaryModel.findByIdAndDelete(testTargetObjectId);
        const linkedAnnotationCleanup = await cleanupDictionaryReferencesByModels({
            questionModel: QuestionModel,
            essayModel: EssayModel,
            dictionaryId: testTargetId,
        });

        return {
            module: CHANGE_MODULE.DICTIONARY,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
            linkedAnnotationCleanup,
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackDictionaryUpdateData(beforeSnapshot);

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await DictionaryModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy thuật ngữ trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }

        const autoAnnotationSync = await syncDictionaryAutoAnnotationForQuestions({
            questionModel: QuestionModel,
            dictionaryId: testTargetId,
            term: rollbackData.term,
            enabled: rollbackData.autoAnnotateEnabled,
        });

        return {
            module: CHANGE_MODULE.DICTIONARY,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
            autoAnnotationSync,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await DictionaryModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );
        const autoAnnotationSync = await syncDictionaryAutoAnnotationForQuestions({
            questionModel: QuestionModel,
            dictionaryId: sanitizeId(restoredDoc?._id) || testTargetId,
            term: rollbackData.term,
            enabled: rollbackData.autoAnnotateEnabled,
        });

        return {
            module: CHANGE_MODULE.DICTIONARY,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
            autoAnnotationSync,
        };
    }

    const error = new Error('Loại thao tác từ điển không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackTopicOnTest = async (requestDoc) => {
    const TopicModel = getStagingTopicModel();
    const LessonModel = getStagingLessonModel();
    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);
    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request chủ đề.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        // Khi rollback thao tác tạo chủ đề, cần xóa kèm toàn bộ bài học để không tạo dữ liệu mồ côi.
        const deletedLessonResult = await LessonModel.deleteMany({ topicId: testTargetObjectId });
        const deletedDoc = await TopicModel.findByIdAndDelete(testTargetObjectId);
        return {
            module: CHANGE_MODULE.TOPIC,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
            removedLessonCount: Number(deletedLessonResult?.deletedCount || 0),
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackTopicUpdateData(
        beforeSnapshot,
        requestDoc?.category || requestDoc?.payload?.category
    );

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await TopicModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy chủ đề trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }
        return {
            module: CHANGE_MODULE.TOPIC,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await TopicModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );

        // Khôi phục lại các bài học đã bị xóa theo chủ đề khi request DELETE bị reject.
        const deletedLessonsSnapshot = Array.isArray(beforeSnapshot?.deletedLessons)
            ? beforeSnapshot.deletedLessons
            : [];
        let restoredLessonCount = 0;

        for (const lessonSnapshot of deletedLessonsSnapshot) {
            const lessonId = sanitizeId(lessonSnapshot?.id);
            const lessonObjectId = toObjectIdIfValid(lessonId);
            if (!lessonObjectId) continue;

            const lessonRollbackData = buildRollbackLessonUpdateData(
                {
                    ...lessonSnapshot,
                    topicId: sanitizeId(restoredDoc?._id) || testTargetId,
                    category: sanitizeId(lessonSnapshot?.category || rollbackData?.category),
                },
                rollbackData?.category,
                parseLessonOrder
            );

            await LessonModel.findByIdAndUpdate(
                lessonObjectId,
                lessonRollbackData,
                { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, timestamps: false }
            );
            restoredLessonCount += 1;
        }

        return {
            module: CHANGE_MODULE.TOPIC,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
            restoredLessonCount,
        };
    }

    const error = new Error('Loại thao tác chủ đề không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackLessonOnTest = async (requestDoc) => {
    const LessonModel = getStagingLessonModel();
    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);
    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request bài học.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        const deletedDoc = await LessonModel.findByIdAndDelete(testTargetObjectId);
        return {
            module: CHANGE_MODULE.LESSON,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackLessonUpdateData(
        beforeSnapshot,
        requestDoc?.category || requestDoc?.payload?.category,
        parseLessonOrder
    );

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await LessonModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy bài học trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }
        return {
            module: CHANGE_MODULE.LESSON,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await LessonModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );
        return {
            module: CHANGE_MODULE.LESSON,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
        };
    }

    const error = new Error('Loại thao tác bài học không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackAnnouncementOnTest = async (requestDoc) => {
    const AnnouncementModel = getStagingAnnouncementModel();
    const payload = sanitizePayloadObject(requestDoc?.payload);
    const reorderUpdates = normalizeAnnouncementPriorityUpdates(payload?.priorityUpdates);
    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE && reorderUpdates.length > 0) {
        const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
        const reorderItems = Array.isArray(beforeSnapshot?.reorderItems)
            ? beforeSnapshot.reorderItems
            : [];
        if (reorderItems.length === 0) {
            const error = new Error('Thiếu snapshot thứ tự ưu tiên để rollback thông báo trên server test.');
            error.status = 409;
            throw error;
        }

        const bulkOps = reorderItems
            .map((item) => {
                const objectId = toObjectIdIfValid(item?.id);
                if (!objectId) return null;
                const parsedPriority = Number.parseInt(item?.priority, 10);
                if (!Number.isInteger(parsedPriority) || parsedPriority < 1) return null;

                const snapshotUpdatedAt = parseSnapshotDate(item?.updatedAt);
                const setData = { priority: parsedPriority };
                if (snapshotUpdatedAt) {
                    setData.updatedAt = snapshotUpdatedAt;
                }

                return {
                    updateOne: {
                        filter: { _id: objectId },
                        update: { $set: setData },
                    },
                };
            })
            .filter(Boolean);

        if (bulkOps.length === 0) {
            const error = new Error('Không có bản ghi hợp lệ để rollback thứ tự thông báo.');
            error.status = 409;
            throw error;
        }

        await AnnouncementModel.bulkWrite(bulkOps, { ordered: false });
        return {
            module: CHANGE_MODULE.ANNOUNCEMENT,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId: '',
            restored: true,
            restoredCount: bulkOps.length,
        };
    }

    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request announcement.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        const deletedDoc = await AnnouncementModel.findByIdAndDelete(testTargetObjectId);
        return {
            module: CHANGE_MODULE.ANNOUNCEMENT,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackAnnouncementUpdateData(beforeSnapshot);

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await AnnouncementModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy announcement trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }
        return {
            module: CHANGE_MODULE.ANNOUNCEMENT,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await AnnouncementModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );
        return {
            module: CHANGE_MODULE.ANNOUNCEMENT,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
        };
    }

    const error = new Error('Loại thao tác announcement không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackBannerOnTest = async (requestDoc) => {
    const BannerModel = getStagingBannerModel();
    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);
    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request banner.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        const deletedDoc = await BannerModel.findByIdAndDelete(testTargetObjectId);
        return {
            module: CHANGE_MODULE.BANNER,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackBannerUpdateData(beforeSnapshot);

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await BannerModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy banner trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }

        return {
            module: CHANGE_MODULE.BANNER,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await BannerModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );
        return {
            module: CHANGE_MODULE.BANNER,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
        };
    }

    const error = new Error('Loại thao tác banner không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackVideoAdOnTest = async (requestDoc) => {
    const VideoAdModel = getStagingVideoAdModel();
    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);
    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request video ads.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        const deletedDoc = await VideoAdModel.findByIdAndDelete(testTargetObjectId);
        return {
            module: CHANGE_MODULE.VIDEO_AD,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackVideoAdUpdateData(beforeSnapshot);

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await VideoAdModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy video ads trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }

        return {
            module: CHANGE_MODULE.VIDEO_AD,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await VideoAdModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );
        return {
            module: CHANGE_MODULE.VIDEO_AD,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
        };
    }

    const error = new Error('Loại thao tác video ads không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackExamOnTest = async (requestDoc) => {
    const ExamModel = getStagingExamModel();
    const payload = sanitizePayloadObject(requestDoc?.payload);

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const bulkStatusPayload = parseExamBulkUpdateStatusPayload(payload);
        if (bulkStatusPayload && bulkStatusPayload.action === EXAM_BULK_UPDATE_STATUS_ACTION) {
            const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
            const rollbackItems = parseExamBulkStatusSnapshotItems(beforeSnapshot?.items);
            if (!rollbackItems.length) {
                const error = new Error('Không thể rollback cập nhật trạng thái bộ đề hàng loạt vì thiếu dữ liệu trước thay đổi.');
                error.status = 409;
                throw error;
            }

            await ExamModel.bulkWrite(
                rollbackItems.map((item) => ({
                    updateOne: {
                        filter: { _id: item.id },
                        update: {
                            $set: {
                                status: item.status,
                            },
                        },
                    },
                })),
                { ordered: false }
            );

            return {
                module: CHANGE_MODULE.EXAM,
                operation: CHANGE_OPERATION.UPDATE,
                action: EXAM_BULK_UPDATE_STATUS_ACTION,
                restoredCount: rollbackItems.length,
            };
        }
    }

    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);
    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request bộ đề.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        const deletedDoc = await ExamModel.findByIdAndDelete(testTargetObjectId);
        return {
            module: CHANGE_MODULE.EXAM,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackExamUpdateData(
        beforeSnapshot,
        requestDoc?.category || requestDoc?.payload?.category
    );

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await ExamModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy bộ đề trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }
        return {
            module: CHANGE_MODULE.EXAM,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await ExamModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );
        return {
            module: CHANGE_MODULE.EXAM,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
        };
    }

    const error = new Error('Loại thao tác exam không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackRejectedRequestOnTest = async (requestDoc) => {
    const attemptedAt = new Date();
    try {
        let rollbackResult = null;
        if (requestDoc?.module === CHANGE_MODULE.QUESTION) {
            rollbackResult = await rollbackQuestionOnTest(requestDoc);
        } else if (requestDoc?.module === CHANGE_MODULE.ESSAY) {
            rollbackResult = await rollbackEssayOnTest(requestDoc);
        } else if (requestDoc?.module === CHANGE_MODULE.EXAM) {
            rollbackResult = await rollbackExamOnTest(requestDoc);
        } else if (requestDoc?.module === CHANGE_MODULE.DICTIONARY) {
            rollbackResult = await rollbackDictionaryOnTest(requestDoc);
        } else if (requestDoc?.module === CHANGE_MODULE.TOPIC) {
            rollbackResult = await rollbackTopicOnTest(requestDoc);
        } else if (requestDoc?.module === CHANGE_MODULE.LESSON) {
            rollbackResult = await rollbackLessonOnTest(requestDoc);
        } else if (requestDoc?.module === CHANGE_MODULE.ANNOUNCEMENT) {
            rollbackResult = await rollbackAnnouncementOnTest(requestDoc);
        } else if (requestDoc?.module === CHANGE_MODULE.BANNER) {
            rollbackResult = await rollbackBannerOnTest(requestDoc);
        } else if (requestDoc?.module === CHANGE_MODULE.VIDEO_AD) {
            rollbackResult = await rollbackVideoAdOnTest(requestDoc);
        } else {
            const error = new Error('Module không hợp lệ để rollback.');
            error.status = 400;
            throw error;
        }

        return {
            attemptedAt,
            rolledBackAt: new Date(),
            status: 'SUCCESS',
            rollbackResult,
            lastError: '',
        };
    } catch (error) {
        return {
            attemptedAt,
            rolledBackAt: null,
            status: 'FAILED',
            rollbackResult: null,
            lastError: error?.message || 'Rollback dữ liệu test thất bại.',
        };
    }
};



    return {
        rollbackRejectedRequestOnTest,
    };
};

export default {
    createApprovalRollbackExecutionService,
};
