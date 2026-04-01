import Question from '../models/Question.js';
import Essay from '../models/Essay.js';
import Dictionary from '../models/Dictionary.js';
import { getApprovalDataConnection } from '../config/approvalDatabase.js';
import { CHANGE_MODULE, CHANGE_OPERATION } from '../models/ChangeRequest.js';
import {
    getMappedTestTargetId,
    upsertChangeTargetMap,
} from './changeTargetMapService.js';
import { cleanupDictionaryReferencesByModels } from './dictionaryAnnotationCleanupService.js';
import { getProductionDictionaryModel, getProductionEssayModel, getProductionQuestionModel } from './productionModelService.js';
import { decodeTextWithAnnotationMarkup } from '../utils/annotationMarkup.js';
import { normalizeMultilineContent, normalizeQuestionContent, normalizeOptionText } from '../utils/textSanitizer.js';
import { buildStoredEssayPayloadWithMarkup, buildStoredQuestionPayloadWithMarkup } from '../utils/questionAnnotationStorage.js';
import { syncDictionaryAutoAnnotationForQuestions } from './dictionaryAutoAnnotationService.js';

let StagingQuestionModel = null;
let StagingEssayModel = null;
let StagingDictionaryModel = null;
const isApprovalDebugEnabled = String(process.env.APPROVAL_DEBUG || '').toLowerCase() === 'true';

const sanitizeId = (value) => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string' || typeof value === 'number') {
        return value.toString().trim();
    }

    // Hỗ trợ cả ObjectId khi dữ liệu lấy từ MongoDB (lean/document).
    if (typeof value === 'object' && typeof value.toString === 'function') {
        const normalizedValue = value.toString().trim();
        return normalizedValue === '[object Object]' ? '' : normalizedValue;
    }

    return '';
};

const normalizeComparableContent = (value) => normalizeQuestionContent(value).toLowerCase();
const normalizeComparableCategory = (value) => sanitizeId(value).toUpperCase();
const normalizeDictionaryTerm = (value) => normalizeQuestionContent(value);
const normalizeDictionaryDefinition = (value) => normalizeMultilineContent(value);
const debugLog = (...args) => {
    if (!isApprovalDebugEnabled) return;
    console.log('[approval-staging]', ...args);
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const createFlexibleRegex = (value) => {
    const escaped = escapeRegex(value.trim());
    const flexibleSpaces = escaped.replace(/\s+/g, '\\s+');
    return new RegExp(`^${flexibleSpaces}$`, 'i');
};

const mapDictionaryDoc = (doc) => {
    if (!doc) return null;
    return {
        id: sanitizeId(doc.id || doc._id),
        term: doc.term || '',
        definition: doc.definition || '',
        autoAnnotateEnabled: Boolean(doc.autoAnnotateEnabled),
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    };
};

const mapQuestionDoc = (doc) => {
    if (!doc) return null;
    const plainDoc = typeof doc.toObject === 'function' ? doc.toObject() : doc;

    return {
        id: sanitizeId(plainDoc.id || plainDoc._id),
        category: sanitizeId(plainDoc.category),
        topicNumber: Number.isInteger(plainDoc.topicNumber) ? plainDoc.topicNumber : null,
        content: decodeTextWithAnnotationMarkup(plainDoc.content || '').text,
        options: Array.isArray(plainDoc.options)
            ? plainDoc.options.map((option, index) => ({
                key: sanitizeId(option?.key || String.fromCharCode(65 + index)).toUpperCase(),
                text: decodeTextWithAnnotationMarkup(option?.text || '').text,
                isCorrect: Boolean(option?.isCorrect),
            }))
            : [],
        explanation: decodeTextWithAnnotationMarkup(plainDoc.explanation || '').text,
        annotations: Array.isArray(plainDoc.annotations)
            ? plainDoc.annotations.map((item) => ({
                term: sanitizeId(item?.term),
                dictionaryId: sanitizeId(item?.dictionaryId),
                startIndex: Number.isInteger(item?.startIndex) ? item.startIndex : null,
                endIndex: Number.isInteger(item?.endIndex) ? item.endIndex : null,
                field: sanitizeId(item?.field),
                optionIndex: Number.isInteger(item?.optionIndex) ? item.optionIndex : null,
            }))
            : [],
        isLawUpdating: Boolean(plainDoc.isLawUpdating),
        isPriority: Boolean(plainDoc.isPriority),
        youtubeUrl: sanitizeId(plainDoc.youtubeUrl),
        lastEditedBy: plainDoc.lastEditedBy
            ? {
                id: sanitizeId(plainDoc.lastEditedBy.id),
                username: sanitizeId(plainDoc.lastEditedBy.username),
                displayName: sanitizeId(plainDoc.lastEditedBy.displayName),
            }
            : null,
        createdAt: plainDoc.createdAt || null,
        updatedAt: plainDoc.updatedAt || null,
    };
};

const mapEssayDoc = (doc) => {
    if (!doc) return null;
    const plainDoc = typeof doc.toObject === 'function' ? doc.toObject() : doc;

    return {
        id: sanitizeId(plainDoc.id || plainDoc._id),
        category: sanitizeId(plainDoc.category),
        topicNumber: Number.isInteger(plainDoc.topicNumber) ? plainDoc.topicNumber : null,
        content: decodeTextWithAnnotationMarkup(plainDoc.content || '').text,
        annotations: Array.isArray(plainDoc.annotations)
            ? plainDoc.annotations.map((item) => ({
                term: sanitizeId(item?.term),
                dictionaryId: sanitizeId(item?.dictionaryId),
                startIndex: Number.isInteger(item?.startIndex) ? item.startIndex : null,
                endIndex: Number.isInteger(item?.endIndex) ? item.endIndex : null,
                field: sanitizeId(item?.field),
                optionIndex: Number.isInteger(item?.optionIndex) ? item.optionIndex : null,
            }))
            : [],
        keywords: Array.isArray(plainDoc.keywords)
            ? plainDoc.keywords.map((item) => sanitizeId(item)).filter(Boolean)
            : [],
        isLawUpdating: Boolean(plainDoc.isLawUpdating),
        isPriority: Boolean(plainDoc.isPriority),
        isVerified: Boolean(plainDoc.isVerified),
        lastEditedBy: plainDoc.lastEditedBy
            ? {
                id: sanitizeId(plainDoc.lastEditedBy.id),
                username: sanitizeId(plainDoc.lastEditedBy.username),
                displayName: sanitizeId(plainDoc.lastEditedBy.displayName),
            }
            : null,
        createdAt: plainDoc.createdAt || null,
        updatedAt: plainDoc.updatedAt || null,
    };
};

// Tạo chữ ký đáp án để phân biệt các câu có cùng content/category nhưng khác options.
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

const toEditorInfo = (requester = {}) => ({
    id: sanitizeId(requester.id),
    username: sanitizeId(requester.username),
    displayName: sanitizeId(requester.displayName) || sanitizeId(requester.username),
});

const getStagingQuestionModel = () => {
    if (StagingQuestionModel) return StagingQuestionModel;
    const connection = getApprovalDataConnection();
    StagingQuestionModel = connection.model('ApprovalStagingQuestion', Question.schema, 'questions');
    return StagingQuestionModel;
};

const getStagingEssayModel = () => {
    if (StagingEssayModel) return StagingEssayModel;
    const connection = getApprovalDataConnection();
    StagingEssayModel = connection.model('ApprovalStagingEssay', Essay.schema, 'essays');
    return StagingEssayModel;
};

const getStagingDictionaryModel = () => {
    if (StagingDictionaryModel) return StagingDictionaryModel;
    const connection = getApprovalDataConnection();
    StagingDictionaryModel = connection.model('ApprovalStagingDictionary', Dictionary.schema, 'dictionaries');
    return StagingDictionaryModel;
};

const stageCreateQuestion = async ({ category, payload, requester }) => {
    const normalizedCategory = sanitizeId(category || payload?.category);
    if (!normalizedCategory) {
        const error = new Error('Thiếu category khi lưu dữ liệu test cho question.');
        error.status = 400;
        throw error;
    }


    const duplicatedTestTargetId = await findQuestionTestId({
        category: normalizedCategory,
        content: payload?.content || '',
        options: Array.isArray(payload?.options) ? payload.options : [],
    });
    if (duplicatedTestTargetId) {
        const error = new Error('Câu hỏi trắc nghiệm đã tồn tại (trùng nội dung và đáp án).');
        error.status = 409;
        throw error;
    }

    const QuestionModel = getStagingQuestionModel();
    const editorInfo = toEditorInfo(requester);
    const sanitizedPayload = payload && typeof payload === 'object' ? payload : {};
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
    return createdDoc;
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
    const sanitizedPayload = payload && typeof payload === 'object' ? payload : {};
    const storedPayload = buildStoredEssayPayloadWithMarkup({
        content: sanitizedPayload.content,
        annotations: sanitizedPayload.annotations,
    });
    const createdDoc = await EssayModel.create({
        ...sanitizedPayload,
        ...storedPayload,
        category: normalizedCategory,
        lastEditedBy: editorInfo,
    });
    return createdDoc;
};

const upsertResolvedMap = async (module, productionTargetId, testTargetId) => {
    const normalizedProductionTargetId = sanitizeId(productionTargetId);
    const normalizedTestTargetId = sanitizeId(testTargetId);
    if (!normalizedProductionTargetId || !normalizedTestTargetId) return;

    await upsertChangeTargetMap({
        module,
        productionTargetId: normalizedProductionTargetId,
        testTargetId: normalizedTestTargetId,
    });
};

const findQuestionTestId = async ({ category, content, options = [] }) => {
    const normalizedCategory = normalizeComparableCategory(category);
    const normalizedContent = normalizeComparableContent(content);
    if (!normalizedCategory || !normalizedContent) return '';

    const targetOptionsSignature = buildQuestionOptionsSignature(options);
    const QuestionModel = getStagingQuestionModel();

    // Không giới hạn 200 bản ghi để tránh bỏ sót câu cũ trên server test.
    const candidates = await QuestionModel.find({ category: normalizedCategory }, '_id category content options updatedAt')
        .sort({ updatedAt: -1 })
        .lean();

    const contentMatched = candidates.filter((item) => {
        const decoded = decodeTextWithAnnotationMarkup(item?.content || '').text;
        return normalizeComparableContent(decoded) === normalizedContent;
    });
    debugLog('findQuestionTestId', {
        category: normalizedCategory,
        candidates: candidates.length,
        contentMatched: contentMatched.length,
        targetOptionsSignatureLength: targetOptionsSignature.length,
    });

    if (contentMatched.length === 0) return '';

    // Ưu tiên so khớp đáp án để tránh nhầm câu có cùng nội dung/lĩnh vực nhưng khác options.
    if (targetOptionsSignature) {
        const optionsMatched = contentMatched.filter((item) => {
            const candidateOptionsSignature = buildQuestionOptionsSignature(item?.options || []);
            return candidateOptionsSignature === targetOptionsSignature;
        });
        if (optionsMatched.length > 0) {
            debugLog('findQuestionTestId optionsMatched', optionsMatched[0]?._id?.toString());
            return sanitizeId(optionsMatched[0]?._id);
        }
    }

    // Fallback an toàn: chỉ dùng theo content/category khi chỉ có duy nhất 1 bản ghi.
    if (contentMatched.length === 1) {
        debugLog('findQuestionTestId contentOnlyMatched', contentMatched[0]?._id?.toString());
        return sanitizeId(contentMatched[0]?._id);
    }

    return '';
};

const findEssayTestIdByContent = async (category, content) => {
    const normalizedContent = normalizeComparableContent(content);
    if (!normalizedContent) return '';

    const EssayModel = getStagingEssayModel();
    const filter = {};
    const normalizedCategory = sanitizeId(category);
    if (normalizedCategory) {
        filter.category = normalizedCategory;
    }

    // Không giới hạn 200 bản ghi để tránh bỏ sót câu cũ trên server test.
    const candidates = await EssayModel.find(filter, '_id content updatedAt')
        .sort({ updatedAt: -1 })
        .lean();

    const matched = candidates.find((item) => {
        const decodedContent = decodeTextWithAnnotationMarkup(item?.content || '').text;
        return normalizeComparableContent(decodedContent) === normalizedContent;
    });

    return sanitizeId(matched?._id);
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
    debugLog('resolveQuestionTestTargetId input', {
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
            options: Array.isArray(payload?.options) ? payload.options : [],
        });
        if (foundByPayloadFingerprintId) {
            await upsertResolvedMap(CHANGE_MODULE.QUESTION, normalizedTargetId, foundByPayloadFingerprintId);
            return foundByPayloadFingerprintId;
        }
    }

    // Fallback cuối: đọc dữ liệu production rồi tìm document tương ứng bên test
    // bằng bộ khóa category + content + options.
    const ProductionQuestionModel = getProductionQuestionModel();
    const productionDoc = await ProductionQuestionModel.findById(normalizedTargetId, 'category content options');
    if (productionDoc) {
        const productionContent = decodeTextWithAnnotationMarkup(productionDoc.content || '').text;
        const foundByProductionFingerprintId = await findQuestionTestId({
            category: productionDoc.category || '',
            content: productionContent,
            options: Array.isArray(productionDoc.options) ? productionDoc.options : [],
        });
        if (foundByProductionFingerprintId) {
            await upsertResolvedMap(CHANGE_MODULE.QUESTION, normalizedTargetId, foundByProductionFingerprintId);
            return foundByProductionFingerprintId;
        }

        // Fallback phụ cho dữ liệu legacy: nếu options trống thì thử theo content/category.
        const foundByProductionContentOnlyId = await findQuestionTestId({
            category: productionDoc.category || '',
            content: productionContent,
            options: [],
        });
        if (foundByProductionContentOnlyId) {
            await upsertResolvedMap(CHANGE_MODULE.QUESTION, normalizedTargetId, foundByProductionContentOnlyId);
            return foundByProductionContentOnlyId;
        }
    }

    return '';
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

const stageUpdateQuestion = async ({ category, targetId, payload, requester }) => {
    const QuestionModel = getStagingQuestionModel();
    const editorInfo = toEditorInfo(requester);
    const resolvedTestTargetId = await resolveQuestionTestTargetId({ category, targetId, payload });
    const normalizedCategory = sanitizeId(category || payload?.category);
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy question trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }


    const duplicatedTestTargetId = await findQuestionTestId({
        category: normalizedCategory,
        content: payload?.content || '',
        options: Array.isArray(payload?.options) ? payload.options : [],
    });
    if (duplicatedTestTargetId && duplicatedTestTargetId !== resolvedTestTargetId) {
        const error = new Error('Câu hỏi trắc nghiệm đã tồn tại (trùng nội dung và đáp án).');
        error.status = 409;
        throw error;
    }

    const sanitizedPayload = payload && typeof payload === 'object' ? payload : {};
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

    const beforeDoc = await QuestionModel.findById(resolvedTestTargetId).lean();
    const updatedDoc = await QuestionModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { new: true });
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

const stageUpdateEssay = async ({ targetId, payload, requester }) => {
    const EssayModel = getStagingEssayModel();
    const editorInfo = toEditorInfo(requester);
    const resolvedTestTargetId = await resolveEssayTestTargetId({ targetId, payload });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy essay trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    const sanitizedPayload = payload && typeof payload === 'object' ? payload : {};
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
    const updatedDoc = await EssayModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { new: true });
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

const checkDuplicateDictionaryTerm = async (DictionaryModel, term, excludeId = '') => {
    const normalizedTerm = normalizeDictionaryTerm(term);
    if (!normalizedTerm) return false;

    const query = {
        term: { $regex: createFlexibleRegex(normalizedTerm) },
    };

    const normalizedExcludeId = sanitizeId(excludeId);
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const exists = await DictionaryModel.exists(query);
    return Boolean(exists);
};

const findDictionaryTestIdByTerm = async (term) => {
    const normalizedTerm = normalizeDictionaryTerm(term);
    if (!normalizedTerm) return '';

    const DictionaryModel = getStagingDictionaryModel();
    const found = await DictionaryModel.findOne({
        term: { $regex: createFlexibleRegex(normalizedTerm) },
    }).sort({ updatedAt: -1 });

    return sanitizeId(found?._id);
};

const resolveDictionaryTestTargetId = async ({ targetId, payload = null }) => {
    const normalizedTargetId = sanitizeId(targetId);
    if (!normalizedTargetId) {
        const error = new Error('Thiếu targetId khi lưu dữ liệu test.');
        error.status = 400;
        throw error;
    }

    const DictionaryModel = getStagingDictionaryModel();
    const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.DICTIONARY, normalizedTargetId));
    if (mappedTargetId) {
        const hasMappedDoc = await DictionaryModel.exists({ _id: mappedTargetId });
        if (hasMappedDoc) return mappedTargetId;
    }

    const hasDirectDoc = await DictionaryModel.exists({ _id: normalizedTargetId });
    if (hasDirectDoc) {
        await upsertResolvedMap(CHANGE_MODULE.DICTIONARY, normalizedTargetId, normalizedTargetId);
        return normalizedTargetId;
    }

    const payloadTerm = sanitizeId(payload?.term);
    if (payloadTerm) {
        const foundByPayloadTerm = await findDictionaryTestIdByTerm(payloadTerm);
        if (foundByPayloadTerm) {
            await upsertResolvedMap(CHANGE_MODULE.DICTIONARY, normalizedTargetId, foundByPayloadTerm);
            return foundByPayloadTerm;
        }
    }

    const ProductionDictionaryModel = getProductionDictionaryModel();
    const productionDoc = await ProductionDictionaryModel.findById(normalizedTargetId, 'term');
    if (productionDoc?.term) {
        const foundByProductionTerm = await findDictionaryTestIdByTerm(productionDoc.term);
        if (foundByProductionTerm) {
            await upsertResolvedMap(CHANGE_MODULE.DICTIONARY, normalizedTargetId, foundByProductionTerm);
            return foundByProductionTerm;
        }
    }

    return '';
};

const stageCreateDictionary = async ({ payload }) => {
    const term = normalizeDictionaryTerm(payload?.term);
    const definition = normalizeDictionaryDefinition(payload?.definition);
    const autoAnnotateEnabled = Boolean(payload?.autoAnnotateEnabled);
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
    const DictionaryModel = getStagingDictionaryModel();
    const duplicated = await checkDuplicateDictionaryTerm(DictionaryModel, term);
    if (duplicated) {
        const error = new Error('Thuật ngữ đã tồn tại trong từ điển.');
        error.status = 409;
        throw error;
    }
    const createdDoc = await DictionaryModel.create({
        term,
        definition,
        autoAnnotateEnabled,
    });
    let autoAnnotationSync = null;
    if (autoAnnotateEnabled) {
        autoAnnotationSync = await syncDictionaryAutoAnnotationForQuestions({
            questionModel: getStagingQuestionModel(),
            dictionaryId: sanitizeId(createdDoc?._id),
            term,
            enabled: true,
        });
    }
    return {
        createdDoc,
        autoAnnotationSync,
    };
};
const stageUpdateDictionary = async ({ targetId, payload }) => {
    const DictionaryModel = getStagingDictionaryModel();
    const resolvedTestTargetId = await resolveDictionaryTestTargetId({ targetId, payload });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy mục từ trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }
    const beforeDoc = await DictionaryModel.findById(resolvedTestTargetId).lean();
    if (!beforeDoc) {
        const error = new Error('Không tìm thấy mục từ trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }
    const updateData = {};
    if (Object.prototype.hasOwnProperty.call(payload || {}, 'term')) {
        const term = normalizeDictionaryTerm(payload?.term);
        if (!term) {
            const error = new Error('Thuật ngữ không được để trống.');
            error.status = 400;
            throw error;
        }
        const duplicated = await checkDuplicateDictionaryTerm(DictionaryModel, term, resolvedTestTargetId);
        if (duplicated) {
            const error = new Error('Thuật ngữ đã tồn tại trong từ điển.');
            error.status = 409;
            throw error;
        }
        updateData.term = term;
    }
    if (Object.prototype.hasOwnProperty.call(payload || {}, 'definition')) {
        const definition = normalizeDictionaryDefinition(payload?.definition);
        if (!definition) {
            const error = new Error('Định nghĩa không được để trống.');
            error.status = 400;
            throw error;
        }
        updateData.definition = definition;
    }
    const hasAutoAnnotateFlag = Object.prototype.hasOwnProperty.call(payload || {}, 'autoAnnotateEnabled');
    if (hasAutoAnnotateFlag) {
        updateData.autoAnnotateEnabled = Boolean(payload?.autoAnnotateEnabled);
    }
    const updatedDoc = await DictionaryModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { new: true });
    if (!updatedDoc) {
        const error = new Error('Không tìm thấy mục từ trên server test để cập nhật.');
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
            questionModel: getStagingQuestionModel(),
            dictionaryId: resolvedTestTargetId,
            term: afterTerm,
            enabled: afterAutoAnnotateEnabled,
        });
    }
    return {
        testTargetId: resolvedTestTargetId,
        before: beforeDoc,
        after: updatedDoc,
        autoAnnotationSync,
    };
};
const stageDeleteDictionary = async ({ targetId }) => {
    const DictionaryModel = getStagingDictionaryModel();
    const QuestionModel = getStagingQuestionModel();
    const EssayModel = getStagingEssayModel();
    const resolvedTestTargetId = await resolveDictionaryTestTargetId({ targetId });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy mục từ trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    const deletedDoc = await DictionaryModel.findByIdAndDelete(resolvedTestTargetId);
    if (!deletedDoc) {
        const error = new Error('Không tìm thấy mục từ trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    const linkedAnnotationCleanup = await cleanupDictionaryReferencesByModels({
        questionModel: QuestionModel,
        essayModel: EssayModel,
        dictionaryId: resolvedTestTargetId,
    });

    return {
        testTargetId: resolvedTestTargetId,
        before: deletedDoc,
        linkedAnnotationCleanup,
    };
};

export const stageChangeOnTestBeforeApproval = async ({
    module,
    operation,
    category = '',
    targetId = '',
    payload = null,
    requester = null,
}) => {
    if (module === CHANGE_MODULE.QUESTION) {
        if (operation === CHANGE_OPERATION.CREATE) {
            const stagedDoc = await stageCreateQuestion({ category, payload: payload || {}, requester });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.id),
                preview: {
                    before: null,
                    after: mapQuestionDoc(stagedDoc),
                },
            };
        }
        if (operation === CHANGE_OPERATION.UPDATE) {
            const stagedDoc = await stageUpdateQuestion({ category, targetId, payload: payload || {}, requester });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.testTargetId),
                preview: {
                    before: mapQuestionDoc(stagedDoc?.before),
                    after: mapQuestionDoc(stagedDoc?.after),
                },
            };
        }
        if (operation === CHANGE_OPERATION.DELETE) {
            const stagedResult = await stageDeleteQuestion({ targetId });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedResult?.testTargetId),
                preview: {
                    before: mapQuestionDoc(stagedResult?.before),
                    after: null,
                },
            };
        }
    }

    if (module === CHANGE_MODULE.ESSAY) {
        if (operation === CHANGE_OPERATION.CREATE) {
            const stagedDoc = await stageCreateEssay({ payload: payload || {}, requester });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.id),
                preview: {
                    before: null,
                    after: mapEssayDoc(stagedDoc),
                },
            };
        }
        if (operation === CHANGE_OPERATION.UPDATE) {
            const stagedDoc = await stageUpdateEssay({ targetId, payload: payload || {}, requester });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.testTargetId),
                preview: {
                    before: mapEssayDoc(stagedDoc?.before),
                    after: mapEssayDoc(stagedDoc?.after),
                },
            };
        }
        if (operation === CHANGE_OPERATION.DELETE) {
            const stagedResult = await stageDeleteEssay({ targetId });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedResult?.testTargetId),
                preview: {
                    before: mapEssayDoc(stagedResult?.before),
                    after: null,
                },
            };
        }
    }

    if (module === CHANGE_MODULE.DICTIONARY) {
        if (operation === CHANGE_OPERATION.CREATE) {
            const stagedResult = await stageCreateDictionary({ payload: payload || {} });
            const mappedDoc = mapDictionaryDoc(stagedResult?.createdDoc);
            return {
                staged: true,
                testTargetId: sanitizeId(stagedResult?.createdDoc?.id),
                stagedData: {
                    ...mappedDoc,
                    autoAnnotationSync: stagedResult?.autoAnnotationSync || null,
                },
                preview: {
                    before: null,
                    after: mappedDoc,
                },
            };
        }
        if (operation === CHANGE_OPERATION.UPDATE) {
            const stagedDoc = await stageUpdateDictionary({ targetId, payload: payload || {} });
            const mappedAfterDoc = mapDictionaryDoc(stagedDoc?.after);
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.testTargetId),
                stagedData: {
                    ...mappedAfterDoc,
                    autoAnnotationSync: stagedDoc?.autoAnnotationSync || null,
                },
                preview: {
                    before: mapDictionaryDoc(stagedDoc?.before),
                    after: mappedAfterDoc,
                },
            };
        }
        if (operation === CHANGE_OPERATION.DELETE) {
            const stagedResult = await stageDeleteDictionary({ targetId });
            const mappedBeforeDoc = mapDictionaryDoc(stagedResult?.before);
            return {
                staged: true,
                testTargetId: sanitizeId(stagedResult?.testTargetId),
                stagedData: {
                    linkedAnnotationCleanup: stagedResult?.linkedAnnotationCleanup || null,
                },
                preview: {
                    before: mappedBeforeDoc
                        ? {
                            ...mappedBeforeDoc,
                            linkedAnnotationCleanup: stagedResult?.linkedAnnotationCleanup || null,
                        }
                        : null,
                    after: null,
                },
            };
        }
    }

    return null;
};

export default {
    stageChangeOnTestBeforeApproval,
};

