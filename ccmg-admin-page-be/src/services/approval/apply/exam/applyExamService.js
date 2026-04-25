// Nh?m x? l? apply cho b? ?? ???c t?ch ri?ng ?? c? l?p logic ?nh x? c?u h?i v? ki?m tra tr?ng t?n.
export const createApprovalApplyExamService = (deps = {}) => {
    const {
        CHANGE_OPERATION,
        getProductionExamModel,
        sanitizePayloadObject,
        getRequestTestTargetId,
        sanitizeId,
        normalizeExamType,
        normalizeExamName,
        normalizeExamTime,
        checkDuplicateExamNameOnProduction,
        mapExamQuestionsToProduction,
        toObjectIdIfValid,
        resolveProductionTargetIdForApply,
    } = deps;

const applyExamChange = async (changeRequest) => {
    const ProductionExamModel = getProductionExamModel();
    const payload = sanitizePayloadObject(changeRequest.payload);
    const testTargetId = getRequestTestTargetId(changeRequest);

    if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
        const category = sanitizeId(changeRequest.category || payload.category);
        const examType = normalizeExamType(payload.type, 'multiple-choice');
        const examName = normalizeExamName(payload.name);
        const examTime = normalizeExamTime(payload.time, 7200);
        if (!category) {
            const error = new Error('Thiếu category để tạo bộ đề trên production.');
            error.status = 400;
            throw error;
        }
        if (!examName) {
            const error = new Error('Tên bộ đề không được để trống.');
            error.status = 400;
            throw error;
        }

        const duplicatedExamName = await checkDuplicateExamNameOnProduction(
            ProductionExamModel,
            category,
            examType,
            examName
        );
        if (duplicatedExamName) {
            const error = new Error('Tên bộ đề đã tồn tại trên production.');
            error.status = 409;
            throw error;
        }

        const mappedQuestions = await mapExamQuestionsToProduction({
            examType,
            category,
            questions: payload.questions || [],
        });

        const createData = {
            name: examName,
            category,
            type: examType,
            time: examTime,
            questions: mappedQuestions,
        };

        const forcedId = toObjectIdIfValid(testTargetId);
        if (forcedId) {
            createData._id = forcedId;
            const existed = await ProductionExamModel.findById(forcedId);
            if (existed) {
                return { id: sanitizeId(existed._id) };
            }
        }

        const createdDoc = await ProductionExamModel.create(createData);
        return { id: sanitizeId(createdDoc._id) };
    }

    const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
    if (productionTargetId) {
        changeRequest.targetId = productionTargetId;
    }

    if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
        const beforeDoc = await ProductionExamModel.findById(toObjectIdIfValid(productionTargetId)).lean();
        if (!beforeDoc) {
            const error = new Error('Không tìm thấy bộ đề trên production để cập nhật.');
            error.status = 404;
            throw error;
        }

        const nextCategory = sanitizeId(payload.category || changeRequest.category || beforeDoc.category);
        const nextType = normalizeExamType(payload.type, normalizeExamType(beforeDoc.type, 'multiple-choice'));
        const nextName = normalizeExamName(payload.name || beforeDoc.name);
        const nextTime = normalizeExamTime(payload.time, beforeDoc.time || 7200);
        const sourceQuestions = Object.prototype.hasOwnProperty.call(payload, 'questions')
            ? (payload.questions || [])
            : (beforeDoc.questions || []);

        if (!nextCategory) {
            const error = new Error('Thiếu category để cập nhật bộ đề trên production.');
            error.status = 400;
            throw error;
        }
        if (!nextName) {
            const error = new Error('Tên bộ đề không được để trống.');
            error.status = 400;
            throw error;
        }

        const duplicatedExamName = await checkDuplicateExamNameOnProduction(
            ProductionExamModel,
            nextCategory,
            nextType,
            nextName,
            productionTargetId
        );
        if (duplicatedExamName) {
            const error = new Error('Tên bộ đề đã tồn tại trên production.');
            error.status = 409;
            throw error;
        }

        const mappedQuestions = await mapExamQuestionsToProduction({
            examType: nextType,
            category: nextCategory,
            questions: sourceQuestions,
        });

        const updatedDoc = await ProductionExamModel.findByIdAndUpdate(
            toObjectIdIfValid(productionTargetId),
            {
                $set: {
                    name: nextName,
                    category: nextCategory,
                    type: nextType,
                    time: nextTime,
                    questions: mappedQuestions,
                },
            },
            { new: true }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy bộ đề trên production để cập nhật.');
            error.status = 404;
            throw error;
        }
        return { id: sanitizeId(updatedDoc._id) };
    }

    if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
        const deletedDoc = await ProductionExamModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy bộ đề trên production để xóa.');
            error.status = 404;
            throw error;
        }
        return { id: sanitizeId(deletedDoc._id) };
    }

    const error = new Error('Loại thao tác exam không được hỗ trợ.');
    error.status = 400;
    throw error;
};



    return {
        applyExamChange,
    };
};

export default {
    createApprovalApplyExamService,
};
