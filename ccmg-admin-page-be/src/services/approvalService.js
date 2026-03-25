import mongoose from 'mongoose';
import { randomUUID } from 'crypto';
import { isModuleApprovalEnabled } from './approvalConfig.js';
import { stageChangeOnTestBeforeApproval } from './approvalStagingService.js';
import {
    getMappedProductionTargetId,
    upsertChangeTargetMap,
    removeChangeTargetMap,
} from './changeTargetMapService.js';
import { getProductionDictionaryModel, getProductionEssayModel, getProductionQuestionModel } from './productionModelService.js';
import { normalizeMultilineContent, normalizeQuestionContent } from '../utils/textSanitizer.js';
import {
    getChangeRequestModel,
    CHANGE_MODULE,
    CHANGE_OPERATION,
    CHANGE_STATUS,
} from '../models/ChangeRequest.js';

const sanitizeId = (value) => (typeof value === 'string' || typeof value === 'number' ? value.toString().trim() : '');

const sanitizeRequester = (requester = {}) => {
    const id = sanitizeId(requester.id);
    const username = sanitizeId(requester.username);
    if (!id || !username) {
        const error = new Error('Người tạo yêu cầu không hợp lệ.');
        error.status = 400;
        throw error;
    }

    return {
        id,
        username,
        displayName: sanitizeId(requester.displayName) || username,
        roles: Array.isArray(requester.roles)
            ? requester.roles.map((role) => sanitizeId(role)).filter(Boolean)
            : [],
    };
};

const sanitizePayloadObject = (value) => (
    value && typeof value === 'object' && !Array.isArray(value) ? { ...value } : {}
);

const normalizeDictionaryTerm = (value) => normalizeQuestionContent(value);
const normalizeDictionaryDefinition = (value) => normalizeMultilineContent(value);
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const createFlexibleRegex = (value) => {
    const escaped = escapeRegex(value.trim());
    const flexibleSpaces = escaped.replace(/\s+/g, '\\s+');
    return new RegExp(`^${flexibleSpaces}$`, 'i');
};

const toObjectIdIfValid = (value) => {
    const normalizedValue = sanitizeId(value);
    if (!normalizedValue || !mongoose.Types.ObjectId.isValid(normalizedValue)) return null;
    return new mongoose.Types.ObjectId(normalizedValue);
};

const getRequestTestTargetId = (requestDoc) =>
    sanitizeId(requestDoc?.staging?.testTargetId || requestDoc?.targetId);

const mapChangeRequest = (doc) => {
    if (!doc) return null;
    return {
        id: doc.id,
        requestId: doc.requestId,
        module: doc.module,
        operation: doc.operation,
        status: doc.status,
        category: doc.category || '',
        targetId: doc.targetId || '',
        payload: doc.payload || null,
        requestedBy: doc.requestedBy || null,
        staging: doc.staging || {},
        review: doc.review || {},
        apply: doc.apply || {},
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    };
};

const mapChangeRequestSummary = (doc) => {
    if (!doc) return null;
    return {
        id: doc.id,
        requestId: doc.requestId,
        module: doc.module,
        operation: doc.operation,
        status: doc.status,
        category: doc.category || '',
        targetId: doc.targetId || '',
        requestedBy: doc.requestedBy || null,
        staging: doc.staging || {},
        review: doc.review || {},
        apply: doc.apply || {},
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    };
};

const parseListQuery = (query = {}) => {
    const page = Number.parseInt(query.page, 10);
    const limit = Number.parseInt(query.limit, 10);

    const normalizedPage = Number.isInteger(page) && page > 0 ? page : 1;
    const normalizedLimit = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 100) : 20;

    return {
        page: normalizedPage,
        limit: normalizedLimit,
        status: sanitizeId(query.status),
        module: sanitizeId(query.module),
        operation: sanitizeId(query.operation),
        search: sanitizeId(query.search),
    };
};

const buildListFilter = ({ status, module, operation, search }) => {
    const filter = {};

    if (status && Object.values(CHANGE_STATUS).includes(status)) {
        filter.status = status;
    }
    if (module && Object.values(CHANGE_MODULE).includes(module)) {
        filter.module = module;
    }
    if (operation && Object.values(CHANGE_OPERATION).includes(operation)) {
        filter.operation = operation;
    }

    if (search) {
        const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [
            { requestId: { $regex: regex } },
            { targetId: { $regex: regex } },
            { category: { $regex: regex } },
            { 'requestedBy.username': { $regex: regex } },
            { 'requestedBy.displayName': { $regex: regex } },
        ];
    }

    return filter;
};

const getQuestionCategory = (changeRequest) => {
    const category = sanitizeId(changeRequest.category || changeRequest.payload?.category);
    if (!category) {
        const error = new Error('Yêu cầu cho question thiếu category.');
        error.status = 400;
        throw error;
    }
    return category;
};

const getModuleLabel = (moduleName) => {
    if (moduleName === CHANGE_MODULE.QUESTION) return 'question';
    if (moduleName === CHANGE_MODULE.ESSAY) return 'essay';
    if (moduleName === CHANGE_MODULE.DICTIONARY) return 'dictionary';
    return 'dữ liệu';
};

const getProductionModelByModule = (moduleName) => {
    if (moduleName === CHANGE_MODULE.QUESTION) return getProductionQuestionModel();
    if (moduleName === CHANGE_MODULE.ESSAY) return getProductionEssayModel();
    if (moduleName === CHANGE_MODULE.DICTIONARY) return getProductionDictionaryModel();
    return null;
};

const existsById = async (model, id) => {
    const objectId = toObjectIdIfValid(id);
    if (!model || !objectId) return false;
    const exists = await model.exists({ _id: objectId });
    return Boolean(exists);
};

const ensureNoBlockingPreviousRequests = async (requestDoc) => {
    if (!requestDoc) return;
    if (requestDoc.operation === CHANGE_OPERATION.CREATE) return;

    const testTargetId = getRequestTestTargetId(requestDoc);
    if (!testTargetId) return;

    const ChangeRequest = getChangeRequestModel();
    const blockingRequest = await ChangeRequest.findOne({
        module: requestDoc.module,
        requestId: { $ne: requestDoc.requestId },
        createdAt: { $lt: requestDoc.createdAt },
        status: { $in: [CHANGE_STATUS.PENDING, CHANGE_STATUS.APPROVED, CHANGE_STATUS.FAILED] },
        $or: [
            { 'staging.testTargetId': testTargetId },
            { targetId: testTargetId },
        ],
    }).sort({ createdAt: 1 });

    if (blockingRequest) {
        const error = new Error(
            `Không thể duyệt request này vì request trước đó (${blockingRequest.requestId}) cho cùng dữ liệu chưa hoàn tất.`
        );
        error.status = 409;
        throw error;
    }

    // Ngăn duyệt UPDATE/DELETE sau khi dữ liệu đã bị xóa thành công ở request trước.
    const appliedDeleteRequest = await ChangeRequest.findOne({
        module: requestDoc.module,
        operation: CHANGE_OPERATION.DELETE,
        requestId: { $ne: requestDoc.requestId },
        createdAt: { $lt: requestDoc.createdAt },
        status: CHANGE_STATUS.APPLIED,
        $or: [
            { 'staging.testTargetId': testTargetId },
            { targetId: testTargetId },
        ],
    }).sort({ createdAt: -1 });

    if (appliedDeleteRequest) {
        const error = new Error(
            `Không thể duyệt request này vì dữ liệu đã bị xóa ở request trước đó (${appliedDeleteRequest.requestId}).`
        );
        error.status = 409;
        throw error;
    }
};

const resolveProductionTargetIdForApply = async (requestDoc) => {
    const module = requestDoc.module;
    const moduleLabel = getModuleLabel(module);
    const productionModel = getProductionModelByModule(module);
    if (!productionModel) {
        const error = new Error('Module thay đổi không được hỗ trợ.');
        error.status = 400;
        throw error;
    }

    const targetId = sanitizeId(requestDoc.targetId);
    const testTargetId = getRequestTestTargetId(requestDoc);
    const lookupTestTargetId = testTargetId || targetId;

    if (targetId && await existsById(productionModel, targetId)) {
        return targetId;
    }

    if (lookupTestTargetId) {
        const mappedProductionId = await getMappedProductionTargetId(module, lookupTestTargetId);
        if (mappedProductionId && await existsById(productionModel, mappedProductionId)) {
            return mappedProductionId;
        }
    }

    // Với luồng mới, _id test và production có thể trùng nhau khi CREATE được duyệt.
    if (lookupTestTargetId && await existsById(productionModel, lookupTestTargetId)) {
        return lookupTestTargetId;
    }

    // Nếu chưa tìm được bản ghi production, kiểm tra trạng thái CREATE phụ thuộc.
    if (lookupTestTargetId) {
        const ChangeRequest = getChangeRequestModel();
        const latestCreateRequest = await ChangeRequest.findOne({
            module,
            operation: CHANGE_OPERATION.CREATE,
            $or: [
                { 'staging.testTargetId': lookupTestTargetId },
                { targetId: lookupTestTargetId },
            ],
        }).sort({ createdAt: -1 });

        if (latestCreateRequest) {
            if ([CHANGE_STATUS.PENDING, CHANGE_STATUS.APPROVED, CHANGE_STATUS.FAILED].includes(latestCreateRequest.status)) {
                const error = new Error(
                    `Bản ghi ${moduleLabel} trên production chưa sẵn sàng. Hãy xử lý xong request CREATE (${latestCreateRequest.requestId}) trước.`
                );
                error.status = 409;
                throw error;
            }

            if (latestCreateRequest.status === CHANGE_STATUS.REJECTED) {
                const error = new Error(
                    `Không thể áp dụng ${moduleLabel} vì request CREATE trước đó đã bị từ chối.`
                );
                error.status = 409;
                throw error;
            }

            if (latestCreateRequest.status === CHANGE_STATUS.APPLIED) {
                const appliedId = sanitizeId(
                    latestCreateRequest.apply?.applyResult?.id || latestCreateRequest.apply?.applyResult?._id
                );
                if (appliedId && await existsById(productionModel, appliedId)) {
                    return appliedId;
                }
            }
        }
    }

    const error = new Error(`Không tìm thấy ${moduleLabel} trên production để áp dụng thay đổi.`);
    error.status = 404;
    throw error;
};

const applyQuestionChange = async (changeRequest) => {
    const ProductionQuestionModel = getProductionQuestionModel();
    const category = getQuestionCategory(changeRequest);
    const payload = sanitizePayloadObject(changeRequest.payload);
    const requesterInfo = changeRequest.requestedBy || null;
    const testTargetId = getRequestTestTargetId(changeRequest);

    if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
        const createData = {
            ...payload,
            category,
            ...(requesterInfo ? { lastEditedBy: requesterInfo } : {}),
        };
        delete createData.id;

        const forcedId = toObjectIdIfValid(testTargetId);
        if (forcedId) {
            createData._id = forcedId;
            const existed = await ProductionQuestionModel.findById(forcedId);
            if (existed) {
                return { id: sanitizeId(existed._id) };
            }
        }

        const createdDoc = await ProductionQuestionModel.create(createData);
        return { id: sanitizeId(createdDoc._id) };
    }

    const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
    changeRequest.targetId = productionTargetId;

    if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
        const updateData = {
            ...payload,
            category,
            ...(requesterInfo ? { lastEditedBy: requesterInfo } : {}),
        };
        delete updateData.id;
        delete updateData._id;

        const updatedDoc = await ProductionQuestionModel.findByIdAndUpdate(
            toObjectIdIfValid(productionTargetId),
            updateData,
            { new: true }
        );

        if (!updatedDoc) {
            const error = new Error('Không tìm thấy question trên production để cập nhật.');
            error.status = 404;
            throw error;
        }

        return { id: sanitizeId(updatedDoc._id) };
    }

    if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
        const deletedDoc = await ProductionQuestionModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy question trên production để xóa.');
            error.status = 404;
            throw error;
        }

        return { id: sanitizeId(deletedDoc._id) };
    }

    const error = new Error('Loại thao tác question không được hỗ trợ.');
    error.status = 400;
    throw error;
};

const applyEssayChange = async (changeRequest) => {
    const ProductionEssayModel = getProductionEssayModel();
    const payload = sanitizePayloadObject(changeRequest.payload);
    const requesterInfo = changeRequest.requestedBy || null;
    const testTargetId = getRequestTestTargetId(changeRequest);

    if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
        const category = sanitizeId(payload.category);
        if (!category) {
            const error = new Error('Yêu cầu cho essay thiếu category.');
            error.status = 400;
            throw error;
        }

        const createData = {
            ...payload,
            category,
            ...(requesterInfo ? { lastEditedBy: requesterInfo } : {}),
        };
        delete createData.id;

        const forcedId = toObjectIdIfValid(testTargetId);
        if (forcedId) {
            createData._id = forcedId;
            const existed = await ProductionEssayModel.findById(forcedId);
            if (existed) {
                return { id: sanitizeId(existed._id) };
            }
        }

        const createdDoc = await ProductionEssayModel.create(createData);
        return { id: sanitizeId(createdDoc._id) };
    }

    const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
    changeRequest.targetId = productionTargetId;

    if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
        const updateData = {
            ...payload,
            ...(requesterInfo ? { lastEditedBy: requesterInfo } : {}),
        };
        delete updateData.id;
        delete updateData._id;

        const updatedDoc = await ProductionEssayModel.findByIdAndUpdate(
            toObjectIdIfValid(productionTargetId),
            updateData,
            { new: true }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy essay trên production để cập nhật.');
            error.status = 404;
            throw error;
        }

        return { id: sanitizeId(updatedDoc._id) };
    }

    if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
        const deletedDoc = await ProductionEssayModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy essay trên production để xóa.');
            error.status = 404;
            throw error;
        }

        return { id: sanitizeId(deletedDoc._id) };
    }

    const error = new Error('Loại thao tác essay không được hỗ trợ.');
    error.status = 400;
    throw error;
};

const checkDuplicateDictionaryTerm = async (model, term, excludeId = '') => {
    const normalizedTerm = normalizeDictionaryTerm(term);
    if (!normalizedTerm) return false;

    const query = {
        term: { $regex: createFlexibleRegex(normalizedTerm) },
    };
    const normalizedExcludeId = sanitizeId(excludeId);
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const exists = await model.exists(query);
    return Boolean(exists);
};

const applyDictionaryChange = async (changeRequest) => {
    const ProductionDictionaryModel = getProductionDictionaryModel();
    const payload = sanitizePayloadObject(changeRequest.payload);
    const testTargetId = getRequestTestTargetId(changeRequest);

    if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
        const term = normalizeDictionaryTerm(payload.term);
        const definition = normalizeDictionaryDefinition(payload.definition);
        if (!term) {
            const error = new Error('Thuật ngữ không được để trống.');
            error.status = 400;
            throw error;
        }
        if (!definition) {
            const error = new Error('Định nghĩa không được để trống.');
            error.status = 400;
            throw error;
        }

        const createData = { term, definition };
        const forcedId = toObjectIdIfValid(testTargetId);
        if (forcedId) {
            createData._id = forcedId;
            const existed = await ProductionDictionaryModel.findById(forcedId);
            if (existed) {
                return { id: sanitizeId(existed._id) };
            }
        }

        const duplicated = await checkDuplicateDictionaryTerm(ProductionDictionaryModel, term);
        if (duplicated) {
            const error = new Error('Thuật ngữ đã tồn tại trong từ điển production.');
            error.status = 409;
            throw error;
        }

        const createdDoc = await ProductionDictionaryModel.create(createData);
        return { id: sanitizeId(createdDoc._id) };
    }

    const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
    changeRequest.targetId = productionTargetId;

    if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
        const updateData = {};

        if (Object.prototype.hasOwnProperty.call(payload, 'term')) {
            const term = normalizeDictionaryTerm(payload.term);
            if (!term) {
                const error = new Error('Thuật ngữ không được để trống.');
                error.status = 400;
                throw error;
            }

            const duplicated = await checkDuplicateDictionaryTerm(
                ProductionDictionaryModel,
                term,
                productionTargetId
            );
            if (duplicated) {
                const error = new Error('Thuật ngữ đã tồn tại trong từ điển production.');
                error.status = 409;
                throw error;
            }

            updateData.term = term;
        }

        if (Object.prototype.hasOwnProperty.call(payload, 'definition')) {
            const definition = normalizeDictionaryDefinition(payload.definition);
            if (!definition) {
                const error = new Error('Định nghĩa không được để trống.');
                error.status = 400;
                throw error;
            }
            updateData.definition = definition;
        }

        const updatedDoc = await ProductionDictionaryModel.findByIdAndUpdate(
            toObjectIdIfValid(productionTargetId),
            updateData,
            { new: true }
        );

        if (!updatedDoc) {
            const error = new Error('Không tìm thấy dictionary trên production để cập nhật.');
            error.status = 404;
            throw error;
        }

        return { id: sanitizeId(updatedDoc._id) };
    }

    if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
        const deletedDoc = await ProductionDictionaryModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy dictionary trên production để xóa.');
            error.status = 404;
            throw error;
        }

        return { id: sanitizeId(deletedDoc._id) };
    }

    const error = new Error('Loại thao tác dictionary không được hỗ trợ.');
    error.status = 400;
    throw error;
};

const applyChangeByModule = async (changeRequest) => {
    if (changeRequest.module === CHANGE_MODULE.QUESTION) {
        return applyQuestionChange(changeRequest);
    }
    if (changeRequest.module === CHANGE_MODULE.ESSAY) {
        return applyEssayChange(changeRequest);
    }
    if (changeRequest.module === CHANGE_MODULE.DICTIONARY) {
        return applyDictionaryChange(changeRequest);
    }
    const error = new Error('Module thay đổi không được hỗ trợ.');
    error.status = 400;
    throw error;
};

const extractEntityIdFromApplyResult = (applyResult) => {
    if (!applyResult || typeof applyResult !== 'object') return '';
    return sanitizeId(applyResult.id || applyResult._id);
};

const syncTargetMapAfterApply = async (requestDoc, applyResult) => {
    const module = requestDoc.module;
    const operation = requestDoc.operation;
    const requestId = sanitizeId(requestDoc.requestId);
    const productionTargetId = sanitizeId(requestDoc.targetId);
    const testTargetId = getRequestTestTargetId(requestDoc);

    if (!Object.values(CHANGE_MODULE).includes(module)) return;

    if (operation === CHANGE_OPERATION.CREATE) {
        const createdProductionId = extractEntityIdFromApplyResult(applyResult);
        if (!createdProductionId || !testTargetId) return;

        await upsertChangeTargetMap({
            module,
            productionTargetId: createdProductionId,
            testTargetId,
            sourceRequestId: requestId,
        });
        return;
    }

    if (operation === CHANGE_OPERATION.UPDATE) {
        if (!productionTargetId || !testTargetId) return;

        await upsertChangeTargetMap({
            module,
            productionTargetId,
            testTargetId,
            sourceRequestId: requestId,
        });
        return;
    }

    if (operation === CHANGE_OPERATION.DELETE) {
        if (!productionTargetId) return;
        await removeChangeTargetMap(module, productionTargetId);
    }
};

export const shouldQueueOperation = (moduleName) => {
    return isModuleApprovalEnabled(moduleName);
};

export const createChangeRequest = async ({
    module,
    operation,
    category = '',
    targetId = '',
    payload = null,
    requester,
}) => {
    if (!Object.values(CHANGE_MODULE).includes(module)) {
        const error = new Error('Module thay đổi không hợp lệ.');
        error.status = 400;
        throw error;
    }

    if (!Object.values(CHANGE_OPERATION).includes(operation)) {
        const error = new Error('Loại thao tác không hợp lệ.');
        error.status = 400;
        throw error;
    }

    const sanitizedRequester = sanitizeRequester(requester);

    // Luôn thao tác trước trên server test, sau đó mới tạo request chờ duyệt.
    const stageResult = await stageChangeOnTestBeforeApproval({
        module,
        operation,
        category,
        targetId,
        payload,
        requester: sanitizedRequester,
    });

    const ChangeRequest = getChangeRequestModel();
    const requestDoc = await ChangeRequest.create({
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
        module,
        operation,
        category: sanitizeId(category),
        targetId: sanitizeId(targetId),
        payload,
        requestedBy: sanitizedRequester,
        staging: {
            testTargetId: sanitizeId(stageResult?.testTargetId),
            stagedAt: stageResult?.staged ? new Date() : null,
        },
        status: CHANGE_STATUS.PENDING,
    });

    return {
        ...mapChangeRequest(requestDoc),
        stagingData: stageResult?.stagedData || null,
    };
};

export const listChangeRequests = async (query = {}) => {
    const ChangeRequest = getChangeRequestModel();
    const parsedQuery = parseListQuery(query);
    const filter = buildListFilter(parsedQuery);
    const skip = (parsedQuery.page - 1) * parsedQuery.limit;

    const [items, total] = await Promise.all([
        ChangeRequest.find(filter).sort({ createdAt: -1 }).skip(skip).limit(parsedQuery.limit),
        ChangeRequest.countDocuments(filter),
    ]);

    return {
        items: items.map(mapChangeRequestSummary),
        page: parsedQuery.page,
        limit: parsedQuery.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / parsedQuery.limit)),
    };
};

export const getChangeRequestByRequestId = async (requestId) => {
    const normalizedRequestId = sanitizeId(requestId);
    if (!normalizedRequestId) {
        const error = new Error('Thiếu mã yêu cầu.');
        error.status = 400;
        throw error;
    }

    const ChangeRequest = getChangeRequestModel();
    const requestDoc = await ChangeRequest.findOne({ requestId: normalizedRequestId });
    if (!requestDoc) {
        const error = new Error('Không tìm thấy yêu cầu duyệt.');
        error.status = 404;
        throw error;
    }

    return requestDoc;
};

const saveApplyFailed = async (requestDoc, error, reviewer) => {
    requestDoc.status = CHANGE_STATUS.FAILED;
    requestDoc.apply = {
        ...requestDoc.apply,
        appliedAt: new Date(),
        appliedBy: reviewer,
        applyResult: null,
        lastError: error?.message || 'Không thể áp dụng thay đổi.',
    };
    await requestDoc.save();
    return mapChangeRequest(requestDoc);
};

const applyApprovedRequest = async (requestDoc, reviewer) => {
    try {
        await ensureNoBlockingPreviousRequests(requestDoc);
        const applyResult = await applyChangeByModule(requestDoc);
        requestDoc.status = CHANGE_STATUS.APPLIED;
        requestDoc.apply = {
            ...requestDoc.apply,
            appliedAt: new Date(),
            appliedBy: reviewer,
            applyResult: applyResult || null,
            lastError: '',
        };
        await requestDoc.save();

        // Đồng bộ mapping ID sau khi apply thành công (không làm fail luồng chính).
        try {
            await syncTargetMapAfterApply(requestDoc, applyResult);
        } catch (error) {
            console.warn(`Cảnh báo đồng bộ mapping thất bại cho request ${requestDoc.requestId}: ${error.message}`);
        }

        return mapChangeRequest(requestDoc);
    } catch (error) {
        return saveApplyFailed(requestDoc, error, reviewer);
    }
};

const getConflictErrorForReviewAction = async (requestId, expectedStatuses, fallbackMessage) => {
    const existingRequest = await getChangeRequestByRequestId(requestId);
    const error = new Error(
        expectedStatuses.includes(existingRequest.status)
            ? fallbackMessage
            : 'Yêu cầu này không ở trạng thái cho phép thao tác.'
    );
    error.status = 409;
    throw error;
};

export const approveChangeRequest = async (requestId, reviewer, reviewNote = '') => {
    const sanitizedReviewer = sanitizeRequester(reviewer);
    const normalizedRequestId = sanitizeId(requestId);
    const ChangeRequest = getChangeRequestModel();
    const reviewedAt = new Date();

    const pendingRequest = await ChangeRequest.findOne({
        requestId: normalizedRequestId,
        status: CHANGE_STATUS.PENDING,
    });
    if (!pendingRequest) {
        return getConflictErrorForReviewAction(
            requestId,
            [CHANGE_STATUS.PENDING],
            'Không thể duyệt yêu cầu do có xung đột cập nhật.'
        );
    }

    await ensureNoBlockingPreviousRequests(pendingRequest);

    const requestDoc = await ChangeRequest.findOneAndUpdate(
        {
            requestId: normalizedRequestId,
            status: CHANGE_STATUS.PENDING,
        },
        {
            $set: {
                status: CHANGE_STATUS.APPROVED,
                'review.reviewedBy': sanitizedReviewer,
                'review.reviewedAt': reviewedAt,
                'review.reviewNote': sanitizeId(reviewNote),
            },
        },
        { new: true }
    );

    if (!requestDoc) {
        return getConflictErrorForReviewAction(
            requestId,
            [CHANGE_STATUS.PENDING],
            'Không thể duyệt yêu cầu do có xung đột cập nhật.'
        );
    }

    return applyApprovedRequest(requestDoc, sanitizedReviewer);
};

export const rejectChangeRequest = async (requestId, reviewer, reviewNote = '') => {
    const sanitizedReviewer = sanitizeRequester(reviewer);
    const normalizedRequestId = sanitizeId(requestId);
    const ChangeRequest = getChangeRequestModel();

    const requestDoc = await ChangeRequest.findOneAndUpdate(
        {
            requestId: normalizedRequestId,
            status: { $in: [CHANGE_STATUS.PENDING, CHANGE_STATUS.FAILED] },
        },
        {
            $set: {
                status: CHANGE_STATUS.REJECTED,
                'review.reviewedBy': sanitizedReviewer,
                'review.reviewedAt': new Date(),
                'review.reviewNote': sanitizeId(reviewNote),
            },
        },
        { new: true }
    );

    if (!requestDoc) {
        const existingRequest = await getChangeRequestByRequestId(requestId);
        const error = new Error(
            existingRequest.status === CHANGE_STATUS.PENDING || existingRequest.status === CHANGE_STATUS.FAILED
                ? 'Không thể từ chối yêu cầu do có xung đột cập nhật.'
                : 'Yêu cầu này không thể từ chối ở trạng thái hiện tại.'
        );
        error.status = 409;
        throw error;
    }

    return mapChangeRequest(requestDoc);
};

export const retryChangeRequest = async (requestId, reviewer, reviewNote = '') => {
    const sanitizedReviewer = sanitizeRequester(reviewer);
    const normalizedRequestId = sanitizeId(requestId);
    const ChangeRequest = getChangeRequestModel();

    const failedRequest = await ChangeRequest.findOne({
        requestId: normalizedRequestId,
        status: CHANGE_STATUS.FAILED,
    });
    if (!failedRequest) {
        return getConflictErrorForReviewAction(
            requestId,
            [CHANGE_STATUS.FAILED],
            'Không thể thử lại yêu cầu do có xung đột cập nhật.'
        );
    }

    await ensureNoBlockingPreviousRequests(failedRequest);

    const requestDoc = await ChangeRequest.findOneAndUpdate(
        {
            requestId: normalizedRequestId,
            status: CHANGE_STATUS.FAILED,
        },
        {
            $set: {
                status: CHANGE_STATUS.APPROVED,
                'review.reviewedBy': sanitizedReviewer,
                'review.reviewedAt': new Date(),
                'review.reviewNote': sanitizeId(reviewNote),
            },
        },
        { new: true }
    );

    if (!requestDoc) {
        return getConflictErrorForReviewAction(
            requestId,
            [CHANGE_STATUS.FAILED],
            'Không thể thử lại yêu cầu do có xung đột cập nhật.'
        );
    }

    return applyApprovedRequest(requestDoc, sanitizedReviewer);
};

export default {
    shouldQueueOperation,
    createChangeRequest,
    listChangeRequests,
    getChangeRequestByRequestId,
    approveChangeRequest,
    rejectChangeRequest,
    retryChangeRequest,
    CHANGE_MODULE,
    CHANGE_OPERATION,
    CHANGE_STATUS,
};
