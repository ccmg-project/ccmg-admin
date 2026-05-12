import Question from '../../../models/Question.js';
import {
  CHANGE_MODULE,
  CHANGE_OPERATION,
  CHANGE_STATUS,
  getChangeRequestModel,
} from '../../../models/ChangeRequest.js';
import { getApprovalDataConnection } from '../../../config/approvalDatabase.js';
import { getProductionQuestionModel } from '../../production/productionModelService.js';
import {
  normalizeExplanationText,
  normalizeOptionText,
  normalizeQuestionContent,
} from '../../../utils/textSanitizer.js';
import {
  buildMultipleChoiceContentKey,
  buildMultipleChoiceOptionState,
  pickBestCompatibleOptionCandidate,
} from '../../../utils/multipleChoiceDuplicate.js';
import { decodeTextWithAnnotationMarkup } from '../../../utils/annotationMarkup.js';
import {
  sanitizeId,
  QUESTION_STATUS,
  parseQuestionStatus,
} from './questionSharedService.js';

export const DUPLICATE_ACTION = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  EXACT: 'exact',
});

let approvalImportQuestionModel = null;

// Chuẩn hóa chuỗi để so trùng, loại bỏ khác biệt về khoảng trắng và dấu câu.
const normalizeTextForDuplicateCompare = (value) => {
  const normalized = normalizeQuestionContent(value);
  if (!normalized) return '';

  return normalized
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

export const buildMultipleChoiceDuplicateKey = (content, options) => {
  // Giữ tham số `options` để tương thích ngược với các điểm gọi cũ.
  void options;
  return buildMultipleChoiceContentKey(content);
};

const decodeQuestionOptionsForCompare = (options = []) =>
  (Array.isArray(options) ? options : []).map((option, index) => ({
    key: option?.key || option?.label || String.fromCharCode(65 + index),
    text: decodeTextWithAnnotationMarkup(option?.text || '').text,
    isCorrect: Boolean(option?.isCorrect),
  }));

export const sanitizeMultipleChoiceOptions = (options) => {
  if (!Array.isArray(options)) return [];

  return options
    .map((option, index) => {
      const optionKey = option?.key || option?.label || String.fromCharCode(65 + index);
      return {
        ...option,
        key: optionKey,
        text: normalizeOptionText(option?.text, optionKey),
        isCorrect: Boolean(option?.isCorrect),
      };
    })
    .filter((option) => option.text);
};

export const buildOptionStateForCompare = (options = []) =>
  buildMultipleChoiceOptionState(
    sanitizeMultipleChoiceOptions(options).map((option, index) => ({
      key: option?.key || String.fromCharCode(65 + index),
      text: option?.text || '',
      isCorrect: Boolean(option?.isCorrect),
    }))
  );

export const normalizeExplanationForCompare = (value) =>
  normalizeTextForDuplicateCompare(value);

export const buildQuestionCandidateForDuplicateCompare = (item = {}, source = '') => {
  const decodedContent = decodeTextWithAnnotationMarkup(item?.content || '').text;
  const decodedExplanation = decodeTextWithAnnotationMarkup(item?.explanation || '').text;
  const decodedOptions = decodeQuestionOptionsForCompare(item?.options || []);
  const contentKey = buildMultipleChoiceDuplicateKey(decodedContent, decodedOptions);
  if (!contentKey) return null;

  return {
    id: sanitizeId(item?._id || item?.id),
    content: decodedContent,
    contentKey,
    optionState: buildOptionStateForCompare(decodedOptions),
    options: decodedOptions,
    explanation: decodedExplanation,
    explanationKey: normalizeExplanationForCompare(decodedExplanation),
    status: parseQuestionStatus(item?.status, { defaultValue: QUESTION_STATUS.ACTIVE }) || QUESTION_STATUS.ACTIVE,
    isLawUpdating: Boolean(item?.isLawUpdating),
    isPriority: Boolean(item?.isPriority),
    source,
    existsInProduction: source === 'production',
    existsInTest: source === 'test',
    updatedAt: item?.updatedAt || null,
  };
};

export const resolveMultipleChoiceDuplicateDecisionByCandidates = ({
  content,
  options,
  candidates = [],
}) => {
  const contentKey = buildMultipleChoiceDuplicateKey(content, options);
  if (!contentKey) {
    return {
      action: DUPLICATE_ACTION.CREATE,
      contentKey: '',
      matchedCandidate: null,
    };
  }

  const incomingOptionState = buildOptionStateForCompare(options);
  const sameContentCandidates = (Array.isArray(candidates) ? candidates : [])
    .filter((item) => item?.contentKey === contentKey);

  if (!sameContentCandidates.length) {
    return {
      action: DUPLICATE_ACTION.CREATE,
      contentKey,
      matchedCandidate: null,
    };
  }

  const picked = pickBestCompatibleOptionCandidate(incomingOptionState, sameContentCandidates);
  if (!picked) {
    return {
      action: DUPLICATE_ACTION.CREATE,
      contentKey,
      matchedCandidate: null,
    };
  }

  const isExact = picked.comparison.isEqualOptionSet && picked.comparison.isEqualCorrectSet;
  return {
    action: isExact ? DUPLICATE_ACTION.EXACT : DUPLICATE_ACTION.UPDATE,
    contentKey,
    matchedCandidate: picked.candidate,
    comparison: picked.comparison,
  };
};

// Chuẩn hóa category để so sánh thống nhất giữa dữ liệu cũ và dữ liệu mới.
export const normalizeCategoryForCompare = (value) => {
  const normalized = sanitizeId(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]/g, '');

  if (!normalized) return '';
  if (normalized.includes('coso')) return 'CO_SO';
  if (normalized.includes('chuyenmon')) return 'CHUYEN_MON';
  return normalized.toUpperCase();
};

const getApprovalImportQuestionModel = () => {
  if (approvalImportQuestionModel) return approvalImportQuestionModel;

  const connection = getApprovalDataConnection();
  if (!connection) return null;

  approvalImportQuestionModel = connection.model(
    'ApprovalImportQuestion',
    Question.schema,
    'questions'
  );
  return approvalImportQuestionModel;
};

const buildExistingQuestionMapByDuplicateKey = async (category, options = {}) => {
  const useApprovalData = Boolean(options?.useApprovalData);
  const source = sanitizeId(options?.source) || (useApprovalData ? 'test' : 'production');
  const normalizedCategory = normalizeCategoryForCompare(category);
  const questionModel =
    options?.model
    || (useApprovalData ? getApprovalImportQuestionModel() || Question : Question);
  // Nguồn so trùng import bỏ qua câu hỏi inactive để không ép gộp vào bản ghi đã ngưng sử dụng.
  const candidates = await questionModel.find(
    { status: { $ne: QUESTION_STATUS.INACTIVE } },
    '_id category content options explanation isLawUpdating isPriority updatedAt status'
  )
    .sort({ updatedAt: -1 })
    .lean();

  const result = new Map();
  candidates.forEach((item) => {
    if (normalizedCategory && normalizeCategoryForCompare(item?.category) !== normalizedCategory) {
      return;
    }

    const candidate = buildQuestionCandidateForDuplicateCompare(item, source);
    if (!candidate?.contentKey || !candidate?.id) return;

    if (!result.has(candidate.contentKey)) {
      result.set(candidate.contentKey, []);
    }
    result.get(candidate.contentKey).push(candidate);
  });

  return result;
};

const mergeExistingQuestionMaps = (productionMap, testMap) => {
  const result = new Map();

  const productionSourceMap = productionMap || new Map();
  const testSourceMap = testMap || new Map();
  const allDuplicateKeys = new Set([
    ...productionSourceMap.keys(),
    ...testSourceMap.keys(),
  ]);

  allDuplicateKeys.forEach((duplicateKey) => {
    const mergedById = new Map();
    const pushItem = (item, origin) => {
      const id = sanitizeId(item?.id);
      if (!id) return;

      if (!mergedById.has(id)) {
        mergedById.set(id, {
          ...item,
          source: origin,
          existsInProduction: origin === 'production',
          existsInTest: origin === 'test',
        });
        return;
      }

      const current = mergedById.get(id);
      const preferIncoming = origin === 'test' && current.source !== 'test';
      const base = preferIncoming ? item : current;
      mergedById.set(id, {
        ...base,
        source: preferIncoming ? 'test' : current.source,
        existsInProduction: Boolean(current.existsInProduction || origin === 'production'),
        existsInTest: Boolean(current.existsInTest || origin === 'test'),
      });
    };

    (productionSourceMap.get(duplicateKey) || []).forEach((item) => pushItem(item, 'production'));
    (testSourceMap.get(duplicateKey) || []).forEach((item) => pushItem(item, 'test'));

    const mergedList = Array.from(mergedById.values())
      .sort((a, b) => (new Date(b.updatedAt || 0)).getTime() - (new Date(a.updatedAt || 0)).getTime());
    if (mergedList.length > 0) {
      result.set(duplicateKey, mergedList);
    }
  });

  return result;
};

export const getCandidateListByContentKey = (existingQuestionMap, contentKey) => {
  if (!existingQuestionMap || !contentKey) return [];
  const current = existingQuestionMap.get(contentKey);
  return Array.isArray(current) ? current : [];
};

export const resolveImportCandidateByContentKey = ({
  existingQuestionMap,
  duplicateKey,
  payload,
  preferredTargetId = '',
  requireTestTarget = false,
}) => {
  const sameContentCandidates = getCandidateListByContentKey(existingQuestionMap, duplicateKey);
  const eligibleCandidates = requireTestTarget
    ? sameContentCandidates.filter((candidate) => candidate?.existsInTest)
    : sameContentCandidates;

  if (!eligibleCandidates.length) return null;

  const normalizedPreferredTargetId = sanitizeId(preferredTargetId);
  if (normalizedPreferredTargetId) {
    const matchedPreferredTarget = eligibleCandidates.find(
      (candidate) => sanitizeId(candidate?.id) === normalizedPreferredTargetId
    );
    if (matchedPreferredTarget) return matchedPreferredTarget;
  }

  const fallbackDecision = resolveMultipleChoiceDuplicateDecisionByCandidates({
    content: payload?.content || '',
    options: payload?.options || [],
    candidates: eligibleCandidates,
  });
  return fallbackDecision?.matchedCandidate || null;
};

export const upsertCandidateListByContentKey = (existingQuestionMap, contentKey, candidate) => {
  if (!existingQuestionMap || !contentKey || !candidate?.id) return;

  const currentList = getCandidateListByContentKey(existingQuestionMap, contentKey);
  const mergedById = new Map(currentList.map((item) => [sanitizeId(item?.id), item]));
  mergedById.set(sanitizeId(candidate.id), candidate);

  const nextList = Array.from(mergedById.values())
    .sort((a, b) => (new Date(b.updatedAt || 0)).getTime() - (new Date(a.updatedAt || 0)).getTime());
  existingQuestionMap.set(contentKey, nextList);
};

export const buildQuestionCandidateForImportMap = ({
  id,
  payload = {},
  fallback = null,
  source = '',
  updatedAt = null,
  virtualCandidate = false,
}) => {
  const sanitizedId = sanitizeId(id);
  if (!sanitizedId) return null;

  const decodedContent = normalizeQuestionContent(payload?.content || '');
  const decodedOptions = decodeQuestionOptionsForCompare(payload?.options || []);
  const contentKey = buildMultipleChoiceDuplicateKey(decodedContent, decodedOptions);
  if (!contentKey) return null;

  const decodedExplanation = normalizeExplanationText(payload?.explanation || '');
  const fallbackCandidate = fallback && typeof fallback === 'object' ? fallback : {};
  const fallbackStatus = parseQuestionStatus(fallbackCandidate?.status, {
    defaultValue: QUESTION_STATUS.ACTIVE,
  }) || QUESTION_STATUS.ACTIVE;
  const nextStatus = parseQuestionStatus(payload?.status, { defaultValue: fallbackStatus }) || fallbackStatus;

  return {
    id: sanitizedId,
    virtualCandidate: Boolean(virtualCandidate),
    content: decodedContent,
    contentKey,
    optionState: buildOptionStateForCompare(decodedOptions),
    options: decodedOptions,
    explanation: decodedExplanation,
    explanationKey: normalizeExplanationForCompare(decodedExplanation),
    status: nextStatus,
    isLawUpdating: Boolean(
      Object.prototype.hasOwnProperty.call(payload || {}, 'isLawUpdating')
        ? payload?.isLawUpdating
        : fallbackCandidate?.isLawUpdating
    ),
    isPriority: Boolean(payload?.isPriority),
    source: sanitizeId(source) || sanitizeId(fallbackCandidate.source),
    existsInProduction: Boolean(fallbackCandidate.existsInProduction),
    existsInTest: Boolean(
      Object.prototype.hasOwnProperty.call(fallbackCandidate, 'existsInTest')
        ? fallbackCandidate.existsInTest
        : true
    ),
    updatedAt: updatedAt || new Date().toISOString(),
  };
};

export const resolveMultipleChoiceDuplicateDecisionByMap = ({
  content,
  options,
  existingQuestionMap,
}) => {
  const contentKey = buildMultipleChoiceDuplicateKey(content, options);
  const candidates = getCandidateListByContentKey(existingQuestionMap, contentKey);
  return resolveMultipleChoiceDuplicateDecisionByCandidates({
    content,
    options,
    candidates,
  });
};

export const buildExistingQuestionMapForImportCompare = async (category, options = {}) => {
  const useApprovalData = Boolean(options?.useApprovalData);
  if (!useApprovalData) {
    return buildExistingQuestionMapByDuplicateKey(category, {
      useApprovalData: false,
      source: 'production',
    });
  }

  let productionQuestionModel = null;
  try {
    productionQuestionModel = getProductionQuestionModel();
  } catch (error) {
    const wrappedError = new Error('Không thể truy cập dữ liệu production để kiểm tra trùng import.');
    wrappedError.status = 500;
    wrappedError.cause = error;
    throw wrappedError;
  }

  const [productionMap, testMap] = await Promise.all([
    buildExistingQuestionMapByDuplicateKey(category, {
      model: productionQuestionModel,
      source: 'production',
    }),
    buildExistingQuestionMapByDuplicateKey(category, {
      useApprovalData: true,
      source: 'test',
    }),
  ]);

  return mergeExistingQuestionMaps(productionMap, testMap);
};

export const createEmptyPendingQuestionRequestIndex = () => ({
  byDuplicateKey: new Map(),
  byTargetId: new Map(),
});

const getPendingOperationLabel = (operation) => {
  if (operation === CHANGE_OPERATION.UPDATE) return 'cập nhật';
  if (operation === CHANGE_OPERATION.CREATE) return 'tạo mới';
  if (operation === CHANGE_OPERATION.DELETE) return 'xóa';
  return 'thay đổi';
};

export const buildPendingQuestionRequestIndex = async (category) => {
  let changeRequestModel = null;
  try {
    changeRequestModel = getChangeRequestModel();
  } catch (error) {
    return createEmptyPendingQuestionRequestIndex();
  }
  if (!changeRequestModel) return createEmptyPendingQuestionRequestIndex();

  const normalizedCategory = normalizeCategoryForCompare(category);
  const blockingStatuses = [CHANGE_STATUS.PENDING, CHANGE_STATUS.APPROVED];
  const pendingRequests = await changeRequestModel.find(
    {
      module: CHANGE_MODULE.QUESTION,
      operation: { $in: [CHANGE_OPERATION.CREATE, CHANGE_OPERATION.UPDATE] },
      status: { $in: blockingStatuses },
    },
    'requestId module operation status category targetId staging payload batchId createdAt'
  )
    .sort({ createdAt: -1 })
    .lean();

  const result = createEmptyPendingQuestionRequestIndex();
  pendingRequests.forEach((request) => {
    const requestCategory = normalizeCategoryForCompare(request?.category);
    if (normalizedCategory && requestCategory !== normalizedCategory) {
      return;
    }

    const payload = request?.payload && typeof request.payload === 'object' && !Array.isArray(request.payload)
      ? request.payload
      : {};
    const payloadContent = decodeTextWithAnnotationMarkup(payload?.content || '').text;
    const payloadDuplicateKey = buildMultipleChoiceDuplicateKey(payloadContent, []);
    const targetId = sanitizeId(request?.staging?.testTargetId || request?.targetId);
    const pendingItem = {
      requestId: sanitizeId(request?.requestId),
      operation: sanitizeId(request?.operation).toUpperCase(),
      targetId,
      batchId: sanitizeId(request?.batchId),
    };

    if (payloadDuplicateKey && !result.byDuplicateKey.has(payloadDuplicateKey)) {
      result.byDuplicateKey.set(payloadDuplicateKey, pendingItem);
    }
    if (targetId && !result.byTargetId.has(targetId)) {
      result.byTargetId.set(targetId, pendingItem);
    }
  });

  return result;
};

export const buildPendingRequestBlockedMessage = (pendingRequest) => {
  if (!pendingRequest) return 'Đã có request chờ duyệt cho câu hỏi này, tạm thời bỏ qua.';
  const requestId = sanitizeId(pendingRequest.requestId);
  const operationLabel = getPendingOperationLabel(pendingRequest.operation);
  return requestId
    ? `Đã có request ${operationLabel} đang chờ duyệt (${requestId}), tạm thời bỏ qua.`
    : `Đã có request ${operationLabel} đang chờ duyệt, tạm thời bỏ qua.`;
};

export const getExistingQuestionChangeDecision = ({
  existingQuestion,
  explanation,
  status,
  isLawUpdating,
  isPriority,
  hasStatusColumn,
  hasLawUpdatingInput,
  hasPriorityInput,
  hasExplanationInput,
  optionComparison = null,
}) => {
  const explanationKey = normalizeExplanationForCompare(explanation);
  const normalizedLawUpdating = Boolean(isLawUpdating);
  const normalizedPriority = Boolean(isPriority);
  const existingStatus = parseQuestionStatus(existingQuestion?.status, {
    defaultValue: QUESTION_STATUS.ACTIVE,
  }) || QUESTION_STATUS.ACTIVE;
  const normalizedStatus = parseQuestionStatus(status, { defaultValue: '' });
  const optionSetChanged = Boolean(optionComparison) && !optionComparison.isEqualOptionSet;
  const correctOptionChanged = Boolean(optionComparison) && !optionComparison.isEqualCorrectSet;
  const explanationChanged =
    Boolean(hasExplanationInput) &&
    Boolean(explanationKey) &&
    existingQuestion.explanationKey !== explanationKey;
  const priorityChanged =
    Boolean(hasPriorityInput) &&
    Boolean(existingQuestion.isPriority) !== normalizedPriority;
  const lawUpdatingChanged =
    Boolean(hasLawUpdatingInput) &&
    Boolean(existingQuestion.isLawUpdating) !== normalizedLawUpdating;
  const statusChanged =
    Boolean(hasStatusColumn) &&
    Boolean(normalizedStatus) &&
    existingStatus !== normalizedStatus;

  const changedFields = [];
  if (optionSetChanged) changedFields.push('danh sách đáp án');
  if (correctOptionChanged) changedFields.push('đáp án đúng');
  if (explanationChanged) changedFields.push('giải thích');
  if (statusChanged) changedFields.push('trạng thái');
  if (lawUpdatingChanged) changedFields.push('sửa đổi');
  if (priorityChanged) changedFields.push('ưu tiên');

  return {
    optionSetChanged,
    correctOptionChanged,
    explanationChanged,
    statusChanged,
    lawUpdatingChanged,
    priorityChanged,
    changedFields,
    explanationKey,
    normalizedLawUpdating,
    normalizedPriority,
  };
};
