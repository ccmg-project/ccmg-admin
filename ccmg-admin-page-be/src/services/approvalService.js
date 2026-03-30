import mongoose from 'mongoose';
import { randomUUID } from 'crypto';
import { isModuleApprovalEnabled } from './approvalConfig.js';
import { stageChangeOnTestBeforeApproval } from './approvalStagingService.js';
import {
    getMappedProductionTargetId,
    upsertChangeTargetMap,
    removeChangeTargetMap,
} from './changeTargetMapService.js';
import { cleanupDictionaryReferencesByModels } from './dictionaryAnnotationCleanupService.js';
import { getProductionDictionaryModel, getProductionEssayModel, getProductionQuestionModel } from './productionModelService.js';
import { normalizeMultilineContent, normalizeOptionText, normalizeQuestionContent } from '../utils/textSanitizer.js';
import { buildStoredEssayPayloadWithMarkup, buildStoredQuestionPayloadWithMarkup } from '../utils/questionAnnotationStorage.js';
import { decodeTextWithAnnotationMarkup } from '../utils/annotationMarkup.js';
import { syncDictionaryAutoAnnotationForQuestions } from './dictionaryAutoAnnotationService.js';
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

const MODULE_LABELS = {
    [CHANGE_MODULE.QUESTION]: 'câu hỏi',
    [CHANGE_MODULE.ESSAY]: 'tự luận',
    [CHANGE_MODULE.DICTIONARY]: 'từ điển',
};

const OPERATION_LABELS = {
    [CHANGE_OPERATION.CREATE]: 'Tạo mới',
    [CHANGE_OPERATION.UPDATE]: 'Cập nhật',
    [CHANGE_OPERATION.DELETE]: 'Xóa',
};

const toShortText = (value, maxLength = 96) => {
    const text = sanitizeId(value).replace(/\s+/g, ' ').trim();
    if (!text) return '';
    return text.length > maxLength ? `${text.slice(0, maxLength - 3)}...` : text;
};

const toPlainClone = (value) => {
    if (value === null || value === undefined) return null;
    try {
        return JSON.parse(JSON.stringify(value));
    } catch {
        return null;
    }
};

const normalizePreview = (preview) => {
    const normalizedBefore = toPlainClone(preview?.before);
    const normalizedAfter = toPlainClone(preview?.after);
    const changedFieldsFromSource = Array.isArray(preview?.changedFields)
        ? preview.changedFields.map((item) => sanitizeId(item)).filter(Boolean)
        : [];

    const changedFields = changedFieldsFromSource.length > 0
        ? Array.from(new Set(changedFieldsFromSource))
        : (() => {
            if (!normalizedBefore || !normalizedAfter) return [];
            const keys = new Set([
                ...Object.keys(normalizedBefore),
                ...Object.keys(normalizedAfter),
            ]);
            return Array.from(keys).filter((key) => {
                const beforeValue = normalizedBefore[key] ?? null;
                const afterValue = normalizedAfter[key] ?? null;
                return JSON.stringify(beforeValue) !== JSON.stringify(afterValue);
            });
        })();

    return {
        before: normalizedBefore,
        after: normalizedAfter,
        changedFields,
    };
};

const extractTargetSnippet = (moduleName, preview, payload = {}) => {
    const afterData = preview?.after || {};
    const beforeData = preview?.before || {};
    const payloadData = sanitizePayloadObject(payload);

    if (moduleName === CHANGE_MODULE.DICTIONARY) {
        return (
            toShortText(afterData.term, 72)
            || toShortText(beforeData.term, 72)
            || toShortText(payloadData.term, 72)
        );
    }

    if (moduleName === CHANGE_MODULE.QUESTION || moduleName === CHANGE_MODULE.ESSAY) {
        return (
            toShortText(afterData.content, 88)
            || toShortText(beforeData.content, 88)
            || toShortText(payloadData.content, 88)
        );
    }

    return '';
};

const buildTargetLabel = ({
    module,
    operation,
    category,
    targetId,
    testTargetId,
    payload,
    preview,
}) => {
    const moduleName = sanitizeId(module);
    const normalizedCategory = sanitizeId(
        category || payload?.category || preview?.after?.category || preview?.before?.category
    );
    const snippet = extractTargetSnippet(moduleName, preview, payload);
    const resolvedTargetId = sanitizeId(testTargetId || targetId);

    if (moduleName === CHANGE_MODULE.QUESTION) {
        const categoryLabel = normalizedCategory || '--';
        if (snippet) return `${categoryLabel} | ${snippet}`;
        return `${categoryLabel} | ${operation === CHANGE_OPERATION.CREATE ? 'CREATE' : (resolvedTargetId || '--')}`;
    }

    if (moduleName === CHANGE_MODULE.ESSAY) {
        if (snippet) return snippet;
        return operation === CHANGE_OPERATION.CREATE ? 'CREATE' : (resolvedTargetId || '--');
    }

    if (moduleName === CHANGE_MODULE.DICTIONARY) {
        if (snippet) return `Thuật ngữ: ${snippet}`;
        return operation === CHANGE_OPERATION.CREATE ? 'CREATE' : (resolvedTargetId || '--');
    }

    return resolvedTargetId || '--';
};

const buildRequestSummary = ({ module, operation, targetLabel }) => {
    const operationLabel = OPERATION_LABELS[operation] || 'Thao tác';
    const moduleLabel = MODULE_LABELS[module] || 'dữ liệu';
    const targetText = toShortText(targetLabel, 140);
    return targetText
        ? `${operationLabel} ${moduleLabel}: ${targetText}`
        : `${operationLabel} ${moduleLabel}`;
};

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
        targetLabel: doc.targetLabel || '',
        summary: doc.summary || '',
        payload: doc.payload || null,
        preview: normalizePreview(doc.preview || {}),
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
        targetLabel: doc.targetLabel || '',
        summary: doc.summary || '',
        requestedBy: doc.requestedBy || null,
        staging: doc.staging || {},
        review: doc.review || {},
        apply: doc.apply || {},
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    };
};

const enrichChangeRequestSummary = async (doc) => {
    const mappedDoc = mapChangeRequestSummary(doc);
    if (!mappedDoc) return null;

    const dependencyState = [CHANGE_STATUS.PENDING, CHANGE_STATUS.FAILED].includes(mappedDoc.status)
        ? await getRequestDependencyState(doc)
        : { isBlocked: false, blockingRequestId: '', reason: '' };

    return {
        ...mappedDoc,
        dependency: dependencyState,
    };
};

const enrichChangeRequestDetail = async (doc) => {
    const mappedDoc = mapChangeRequest(doc);
    if (!mappedDoc) return null;
    const dependencyState = await getRequestDependencyState(doc);
    return {
        ...mappedDoc,
        dependency: dependencyState,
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
            { targetLabel: { $regex: regex } },
            { summary: { $regex: regex } },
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

const getRequestDependencyState = async (requestDoc) => {
    if (!requestDoc || requestDoc.operation === CHANGE_OPERATION.CREATE) {
        return { isBlocked: false, blockingRequestId: '', reason: '' };
    }

    const testTargetId = getRequestTestTargetId(requestDoc);
    if (!testTargetId) {
        return { isBlocked: false, blockingRequestId: '', reason: '' };
    }

    const ChangeRequest = getChangeRequestModel();
    const sameTargetFilter = {
        module: requestDoc.module,
        requestId: { $ne: requestDoc.requestId },
        createdAt: { $lt: requestDoc.createdAt },
        $or: [
            { 'staging.testTargetId': testTargetId },
            { targetId: testTargetId },
        ],
    };

    const blockingRequest = await ChangeRequest.findOne({
        ...sameTargetFilter,
        status: { $in: [CHANGE_STATUS.PENDING, CHANGE_STATUS.APPROVED, CHANGE_STATUS.FAILED] },
    }).sort({ createdAt: 1 });

    if (blockingRequest) {
        return {
            isBlocked: true,
            blockingRequestId: sanitizeId(blockingRequest.requestId),
            reason: `Bị chặn bởi request trước đó (${blockingRequest.requestId}) chưa hoàn tất.`,
        };
    }

    // Chặn duyệt UPDATE/DELETE sau khi dữ liệu đã bị xóa ở request trước.
    const appliedDeleteRequest = await ChangeRequest.findOne({
        ...sameTargetFilter,
        operation: CHANGE_OPERATION.DELETE,
        status: CHANGE_STATUS.APPLIED,
    }).sort({ createdAt: -1 });

    if (appliedDeleteRequest) {
        return {
            isBlocked: true,
            blockingRequestId: sanitizeId(appliedDeleteRequest.requestId),
            reason: `Dữ liệu đã bị xóa bởi request trước đó (${appliedDeleteRequest.requestId}).`,
        };
    }

    return { isBlocked: false, blockingRequestId: '', reason: '' };
};

const ensureNoBlockingPreviousRequests = async (requestDoc) => {
    const dependencyState = await getRequestDependencyState(requestDoc);
    if (!dependencyState.isBlocked) return;

    const error = new Error(dependencyState.reason || 'Request đang bị chặn bởi quan hệ phụ thuộc.');
    error.status = 409;
    error.details = dependencyState;
    throw error;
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


const normalizeComparableContent = (value) => normalizeQuestionContent(value).toLowerCase();

const buildQuestionOptionsSignature = (options = []) => {
    if (!Array.isArray(options)) return '';

    return options
        .map((option, index) => {
            const key = sanitizeId(option?.key || option?.label || String.fromCharCode(65 + index)).toUpperCase();
            const decodedOptionText = decodeTextWithAnnotationMarkup(option?.text || '').text;
            const normalizedText = normalizeOptionText(decodedOptionText, key).toLowerCase();
            if (!key || !normalizedText) return null;
            return {
                key,
                text: normalizedText,
                isCorrect: Boolean(option?.isCorrect),
            };
        })
        .filter(Boolean)
        .sort((a, b) => {
            const keyCompare = a.key.localeCompare(b.key);
            if (keyCompare !== 0) return keyCompare;
            const textCompare = a.text.localeCompare(b.text, 'vi');
            if (textCompare !== 0) return textCompare;
            return Number(b.isCorrect) - Number(a.isCorrect);
        })
        .map((item) => `${item.key}|${item.isCorrect ? '1' : '0'}|${item.text}`)
        .join('||');
};

const checkDuplicateQuestionOnProduction = async (model, category, content, options, excludeId = '') => {
    const normalizedCategory = sanitizeId(category);
    const normalizedContent = normalizeQuestionContent(content);
    if (!normalizedCategory || !normalizedContent) return false;

    const inputKey = buildQuestionOptionsSignature(options);
    if (!inputKey) return false;

    const query = { category: normalizedCategory };
    const normalizedExcludeId = sanitizeId(excludeId);
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const candidates = await model.find(query, 'content options');
    return candidates.some((item) => {
        const decodedContent = decodeTextWithAnnotationMarkup(item?.content || '').text;
        if (normalizeComparableContent(decodedContent) !== normalizeComparableContent(normalizedContent)) {
            return false;
        }
        const candidateKey = buildQuestionOptionsSignature(item?.options || []);
        return candidateKey && candidateKey === inputKey;
    });
};

const applyQuestionChange = async (changeRequest) => {
    const ProductionQuestionModel = getProductionQuestionModel();
    const category = getQuestionCategory(changeRequest);
    const payload = sanitizePayloadObject(changeRequest.payload);
    const storedPayload = buildStoredQuestionPayloadWithMarkup({
        content: payload.content,
        explanation: payload.explanation,
        options: payload.options,
        annotations: payload.annotations,
    });
    const requesterInfo = changeRequest.requestedBy || null;
    const testTargetId = getRequestTestTargetId(changeRequest);

    if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
        const duplicated = await checkDuplicateQuestionOnProduction(
            ProductionQuestionModel,
            category,
            payload.content,
            payload.options
        );
        if (duplicated) {
            const error = new Error('Câu hỏi trắc nghiệm đã tồn tại (trùng nội dung và đáp án).');
            error.status = 409;
            throw error;
        }

        const createData = {
            ...payload,
            ...storedPayload,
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
        const duplicated = await checkDuplicateQuestionOnProduction(
            ProductionQuestionModel,
            category,
            payload.content,
            payload.options,
            productionTargetId
        );
        if (duplicated) {
            const error = new Error('Câu hỏi trắc nghiệm đã tồn tại (trùng nội dung và đáp án).');
            error.status = 409;
            throw error;
        }

        const updateData = {
            ...payload,
            ...storedPayload,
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
    const storedPayload = buildStoredEssayPayloadWithMarkup({
        content: payload.content,
        annotations: payload.annotations,
    });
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
            ...storedPayload,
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
            ...storedPayload,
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
    const ProductionQuestionModel = getProductionQuestionModel();
    const payload = sanitizePayloadObject(changeRequest.payload);
    const testTargetId = getRequestTestTargetId(changeRequest);
    if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
        const term = normalizeDictionaryTerm(payload.term);
        const definition = normalizeDictionaryDefinition(payload.definition);
        const autoAnnotateEnabled = Boolean(payload.autoAnnotateEnabled);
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
        const createData = { term, definition, autoAnnotateEnabled };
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
        let autoAnnotationSync = null;
        if (autoAnnotateEnabled) {
            autoAnnotationSync = await syncDictionaryAutoAnnotationForQuestions({
                questionModel: ProductionQuestionModel,
                dictionaryId: sanitizeId(createdDoc?._id),
                term,
                enabled: true,
            });
        }
        return {
            id: sanitizeId(createdDoc._id),
            autoAnnotationSync,
        };
    }
    const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
    changeRequest.targetId = productionTargetId;
    if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
        const beforeDoc = await ProductionDictionaryModel.findById(toObjectIdIfValid(productionTargetId));
        if (!beforeDoc) {
            const error = new Error('Không tìm thấy dictionary trên production để cập nhật.');
            error.status = 404;
            throw error;
        }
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
        const hasAutoAnnotateFlag = Object.prototype.hasOwnProperty.call(payload, 'autoAnnotateEnabled');
        if (hasAutoAnnotateFlag) {
            updateData.autoAnnotateEnabled = Boolean(payload.autoAnnotateEnabled);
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
        const beforeTerm = normalizeDictionaryTerm(beforeDoc?.term);
        const afterTerm = normalizeDictionaryTerm(updatedDoc?.term);
        const termChanged = beforeTerm !== afterTerm;
        const beforeAutoAnnotateEnabled = Boolean(beforeDoc?.autoAnnotateEnabled);
        const afterAutoAnnotateEnabled = Boolean(updatedDoc?.autoAnnotateEnabled);
        let autoAnnotationSync = null;
        if (
            hasAutoAnnotateFlag
            || (termChanged && (beforeAutoAnnotateEnabled || afterAutoAnnotateEnabled))
        ) {
            autoAnnotationSync = await syncDictionaryAutoAnnotationForQuestions({
                questionModel: ProductionQuestionModel,
                dictionaryId: productionTargetId,
                term: afterTerm,
                enabled: afterAutoAnnotateEnabled,
            });
        }
        return {
            id: sanitizeId(updatedDoc._id),
            autoAnnotationSync,
        };
    }
    if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
        const deletedDoc = await ProductionDictionaryModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy dictionary trên production để xóa.');
            error.status = 404;
            throw error;
        }
        const linkedAnnotationCleanup = await cleanupDictionaryReferencesByModels({
            questionModel: getProductionQuestionModel(),
            essayModel: getProductionEssayModel(),
            dictionaryId: productionTargetId,
        });
        return {
            id: sanitizeId(deletedDoc._id),
            linkedAnnotationCleanup,
        };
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
    const normalizedPayload = payload && typeof payload === 'object' ? payload : null;
    const normalizedPreview = normalizePreview(stageResult?.preview || {});
    const targetLabel = buildTargetLabel({
        module,
        operation,
        category: sanitizeId(category),
        targetId: sanitizeId(targetId),
        testTargetId: sanitizeId(stageResult?.testTargetId),
        payload: normalizedPayload,
        preview: normalizedPreview,
    });
    const summary = buildRequestSummary({
        module,
        operation,
        targetLabel,
    });

    const ChangeRequest = getChangeRequestModel();
    const requestDoc = await ChangeRequest.create({
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
        module,
        operation,
        category: sanitizeId(category),
        targetId: sanitizeId(targetId),
        targetLabel,
        summary,
        payload: normalizedPayload,
        preview: normalizedPreview,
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
    const mappedItems = await Promise.all(items.map((item) => enrichChangeRequestSummary(item)));

    return {
        items: mappedItems,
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

export const getChangeRequestDetailByRequestId = async (requestId) => {
    const requestDoc = await getChangeRequestByRequestId(requestId);
    return enrichChangeRequestDetail(requestDoc);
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
    getChangeRequestDetailByRequestId,
    approveChangeRequest,
    rejectChangeRequest,
    retryChangeRequest,
    CHANGE_MODULE,
    CHANGE_OPERATION,
    CHANGE_STATUS,
};

