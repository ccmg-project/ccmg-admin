import Question from '../models/Question.js';
import Exam from '../models/Exam.js';
import {
  capitalizeFirstCharacter,
  normalizeExplanationText,
  normalizeOptionText,
  normalizeQuestionContent,
} from '../utils/textSanitizer.js';
import {
  buildMultipleChoiceContentKey,
  buildMultipleChoiceOptionState,
  pickBestCompatibleOptionCandidate,
} from '../utils/multipleChoiceDuplicate.js';
import { decodeTextWithAnnotationMarkup, encodeTextWithAnnotationMarkup } from '../utils/annotationMarkup.js';
import * as xlsx from 'xlsx';
import { randomUUID } from 'crypto';
import { getApprovalDataConnection } from '../config/approvalDatabase.js';
import { getProductionQuestionModel } from './productionModelService.js';
import {
  getChangeRequestModel,
  CHANGE_MODULE,
  CHANGE_OPERATION,
  CHANGE_STATUS,
} from '../models/ChangeRequest.js';

const IMPORT_PREVIEW_TTL_MS = 30 * 60 * 1000;
const importPreviewStore = new Map();
const IMPORT_CONFIRM_JOB_TTL_MS = 60 * 60 * 1000;
const importConfirmJobStore = new Map();
const importConfirmJobByPreviewId = new Map();
const IMPORT_CONFIRM_JOB_STATUS = Object.freeze({
  PENDING: 'pending',
  RUNNING: 'running',
  COMPLETED: 'completed',
  FAILED: 'failed',
});
let ApprovalImportQuestionModel = null;
const IMPORT_TEMPLATE_FILE_NAME = 'import_qbroker_template.xlsx';
const EXPORT_FILE_NAME = 'export_qbroker_questions.xlsx';
const IMPORT_TEMPLATE_SHEET_NAME = 'Mau_Import';
const MULTIPLE_CHOICE_SPREADSHEET_HEADERS = [
  'STT',
  'Câu Hỏi',
  'Đáp án',
  'Đáp án đúng',
  'Giải thích',
  'Sửa đổi',
  'Ưu tiên',
  'Chuyên đề',
  'Import',
];
const ANNOTATION_FIELD = {
  CONTENT: 'content',
  OPTION: 'option',
  EXPLANATION: 'explanation',
};
const DUPLICATE_ACTION = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  EXACT: 'exact',
});

const getAnnotationsByField = (annotations = [], field, optionIndex = null) =>
  (Array.isArray(annotations) ? annotations : []).filter((item) => {
    if (item?.field !== field) return false;
    if (field !== ANNOTATION_FIELD.OPTION) return true;
    return normalizeOptionIndex(item?.optionIndex) === normalizeOptionIndex(optionIndex);
  });

const cleanupExpiredImportPreviews = () => {
  const now = Date.now();
  for (const [previewId, item] of importPreviewStore.entries()) {
    if (!item?.expiresAt || item.expiresAt <= now) {
      importPreviewStore.delete(previewId);
    }
  }
};

const saveImportPreview = (payload) => {
  cleanupExpiredImportPreviews();
  const previewId = randomUUID();
  const expiresAt = Date.now() + IMPORT_PREVIEW_TTL_MS;
  importPreviewStore.set(previewId, {
    ...payload,
    createdAt: Date.now(),
    expiresAt,
  });
  return { previewId, expiresAt };
};

const getImportPreview = (previewId) => {
  cleanupExpiredImportPreviews();
  return importPreviewStore.get(previewId) || null;
};

const removeImportPreview = (previewId) => {
  importPreviewStore.delete(previewId);
};

const cleanupExpiredImportConfirmJobs = () => {
  const now = Date.now();
  for (const [jobId, item] of importConfirmJobStore.entries()) {
    if (!item) {
      importConfirmJobStore.delete(jobId);
      continue;
    }

    // Không xóa job đang chạy để tránh mất trạng thái khi client đang polling.
    if (item.status === IMPORT_CONFIRM_JOB_STATUS.RUNNING) continue;
    if (!item.expiresAt || item.expiresAt > now) continue;

    importConfirmJobStore.delete(jobId);
    if (item.previewId && importConfirmJobByPreviewId.get(item.previewId) === jobId) {
      importConfirmJobByPreviewId.delete(item.previewId);
    }
  }
};

const getImportConfirmJob = (jobId) => {
  cleanupExpiredImportConfirmJobs();
  const normalizedJobId = sanitizeId(jobId);
  if (!normalizedJobId) return null;
  return importConfirmJobStore.get(normalizedJobId) || null;
};

const buildImportConfirmJobResponse = (job) => {
  if (!job) return null;

  return {
    jobId: sanitizeId(job.jobId),
    category: sanitizeId(job.category),
    previewId: sanitizeId(job.previewId),
    status: sanitizeId(job.status),
    createdAt: job.createdAt || null,
    startedAt: job.startedAt || null,
    finishedAt: job.finishedAt || null,
    expiresAt: job.expiresAt || null,
    batch: job.batch || null,
    result: job.status === IMPORT_CONFIRM_JOB_STATUS.COMPLETED ? (job.result || null) : null,
    error: job.status === IMPORT_CONFIRM_JOB_STATUS.FAILED ? (job.error || null) : null,
  };
};

// Chuẩn hóa ID, hỗ trợ cả ObjectId để tránh mất targetId khi xác nhận import.
const sanitizeId = (value) => {
  if (value === null || value === undefined) return '';

  if (typeof value === 'string' || typeof value === 'number') {
    return value.toString().trim();
  }

  if (typeof value === 'object') {
    if (typeof value.toHexString === 'function') {
      return value.toHexString().trim();
    }

    if (typeof value.toString === 'function') {
      const normalized = value.toString().trim();
      if (normalized && normalized !== '[object Object]') {
        return normalized;
      }
    }
  }

  return '';
};

// Chuẩn hóa chuyên đề (1-14)
const parseTopicNumber = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 14) return null;
  return parsed;
};

const extractHeaderText = (value) => {
  if (value && typeof value === 'object') {
    if (typeof value.text === 'string') return value.text;
    if (Array.isArray(value.richText)) {
      return value.richText.map(item => item.text || '').join('');
    }
  }
  return value;
};

const normalizeHeader = (value) => {
  const rawValue = extractHeaderText(value);
  if (!rawValue) return '';
  return String(rawValue)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\uFEFF/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, '')
    .trim();
};

const doesHeaderMatchField = (headerKey, field) => {
  if (!headerKey) return false;

  if (field === 'correct') {
    return headerKey.includes('dapan') && headerKey.includes('dung');
  }
  if (field === 'options') {
    return headerKey.includes('dapan') && !headerKey.includes('dung');
  }
  if (field === 'topicNumber') {
    return headerKey.includes('chuyende') || (headerKey.includes('chuyen') && headerKey.includes('de'));
  }

  const headerAliases = {
    stt: ['stt', 'sothutu'],
    content: ['cauhoi', 'noidungcauhoi', 'question'],
    options: ['phuongan', 'traloi'],
    correct: ['dapandung', 'dapanchinhxac', 'correct'],
    explanation: ['giaithich', 'explanation'],
    isLawUpdating: ['suadoi', 'lawupdating', 'capnhat'],
    isPriority: ['uutien', 'priority'],
    topicNumber: ['chuyende', 'topicnumber', 'topic'],
    importFlag: ['import'],
  };

  const aliases = headerAliases[field] || [];
  if (aliases.some((alias) => headerKey === alias || headerKey.includes(alias))) {
    return true;
  }

  return false;
};

// Chuẩn hóa chuỗi để so trùng:
// - Gộp khoảng trắng dư
// - Bỏ dấu câu/ký tự đặc biệt dư thừa
// - So sánh không phân biệt hoa thường
const normalizeTextForDuplicateCompare = (value) => {
  const normalized = normalizeQuestionContent(value);
  if (!normalized) return '';

  return normalized
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const buildMultipleChoiceDuplicateKey = (content, options) => {
  // Giữ tham số `options` để tương thích ngược với các nơi đang gọi hàm cũ.
  void options;
  return buildMultipleChoiceContentKey(content);
};

const decodeQuestionOptionsForCompare = (options = []) =>
  (Array.isArray(options) ? options : []).map((option, index) => ({
    key: option?.key || option?.label || String.fromCharCode(65 + index),
    text: decodeTextWithAnnotationMarkup(option?.text || '').text,
    isCorrect: Boolean(option?.isCorrect),
  }));

const buildOptionStateForCompare = (options = []) =>
  buildMultipleChoiceOptionState(
    sanitizeMultipleChoiceOptions(options).map((option, index) => ({
      key: option?.key || String.fromCharCode(65 + index),
      text: option?.text || '',
      isCorrect: Boolean(option?.isCorrect),
    }))
  );

const buildQuestionCandidateForDuplicateCompare = (item = {}, source = '') => {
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
    isLawUpdating: Boolean(item?.isLawUpdating),
    isPriority: Boolean(item?.isPriority),
    source,
    existsInProduction: source === 'production',
    existsInTest: source === 'test',
    updatedAt: item?.updatedAt || null,
  };
};

const resolveMultipleChoiceDuplicateDecisionByCandidates = ({
  content,
  options,
  candidates = [],
}) => {
  // Quy tắc quyết định:
  // 1) Cùng nội dung + đáp án tương thích (tập con/tập cha/khác đáp án đúng) => update/exact
  // 2) Cùng nội dung nhưng đáp án khác hai chiều => create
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

// Chuẩn hóa category để so sánh chống lệch dữ liệu cũ (CO_SO, co-so, cơ sở...).
const normalizeCategoryForCompare = (value) => {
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

const normalizeExplanationForCompare = (value) =>
  normalizeTextForDuplicateCompare(value);

const getApprovalImportQuestionModel = () => {
  if (ApprovalImportQuestionModel) return ApprovalImportQuestionModel;

  const connection = getApprovalDataConnection();
  if (!connection) return null;

  ApprovalImportQuestionModel = connection.model(
    'ApprovalImportQuestion',
    Question.schema,
    'questions'
  );
  return ApprovalImportQuestionModel;
};

// Lập index câu hỏi hiện có theo khóa nội dung để import đối chiếu.
// Mỗi khóa có thể chứa nhiều câu hỏi khác nhau về đáp án.
const buildExistingQuestionMapByDuplicateKey = async (category, options = {}) => {
  const useApprovalData = Boolean(options?.useApprovalData);
  const source = sanitizeId(options?.source) || (useApprovalData ? 'test' : 'production');
  const normalizedCategory = normalizeCategoryForCompare(category);
  // Cho phép inject model để tái sử dụng logic index giữa production/test mà không lặp code.
  const questionModel =
    options?.model
    || (useApprovalData ? getApprovalImportQuestionModel() || Question : Question);
  const candidates = await questionModel.find({}, '_id category content options explanation isLawUpdating isPriority updatedAt')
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

// Gộp map trùng từ production + test:
// - Ưu tiên dữ liệu test vì luồng duyệt thao tác ở test trước khi apply production.
// - Giữ cờ tồn tại ở từng nguồn để xử lý case "chỉ có production" (tránh OK giả khi quét import).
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

const getCandidateListByContentKey = (existingQuestionMap, contentKey) => {
  if (!existingQuestionMap || !contentKey) return [];
  const current = existingQuestionMap.get(contentKey);
  return Array.isArray(current) ? current : [];
};

// Chọn candidate tốt nhất theo cùng một luật cho cả preview và confirm
// để tránh lệch target UPDATE giữa 2 bước (đặc biệt khi bật approval queue).
const resolveImportCandidateByContentKey = ({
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

const upsertCandidateListByContentKey = (existingQuestionMap, contentKey, candidate) => {
  if (!existingQuestionMap || !contentKey || !candidate?.id) return;

  const currentList = getCandidateListByContentKey(existingQuestionMap, contentKey);
  const mergedById = new Map(currentList.map((item) => [sanitizeId(item?.id), item]));
  mergedById.set(sanitizeId(candidate.id), candidate);

  const nextList = Array.from(mergedById.values())
    .sort((a, b) => (new Date(b.updatedAt || 0)).getTime() - (new Date(a.updatedAt || 0)).getTime());
  existingQuestionMap.set(contentKey, nextList);
};

const buildQuestionCandidateForImportMap = ({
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

  return {
    id: sanitizedId,
    virtualCandidate: Boolean(virtualCandidate),
    content: decodedContent,
    contentKey,
    optionState: buildOptionStateForCompare(decodedOptions),
    options: decodedOptions,
    explanation: decodedExplanation,
    explanationKey: normalizeExplanationForCompare(decodedExplanation),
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

const resolveMultipleChoiceDuplicateDecisionByMap = ({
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

// Lấy map so trùng cho import:
// - Khi không bật approval: chỉ cần production (DB chính).
// - Khi bật approval: so cả production + test để tránh "OK giả" do lệch dữ liệu.
const buildExistingQuestionMapForImportCompare = async (category, options = {}) => {
  const useApprovalData = Boolean(options?.useApprovalData);
  if (!useApprovalData) {
    return buildExistingQuestionMapByDuplicateKey(category, {
      useApprovalData: false,
      source: 'production',
    });
  }

  let productionQuestionModel = null;
  try {
    // Khi bật approval, Question model mặc định đang trỏ DB test.
    // Vì vậy phải lấy model production riêng để tránh "OK giả" lúc preview/confirm import.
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

const createEmptyPendingQuestionRequestIndex = () => ({
  byDuplicateKey: new Map(),
  byTargetId: new Map(),
});

const getPendingOperationLabel = (operation) => {
  if (operation === CHANGE_OPERATION.UPDATE) return 'cập nhật';
  if (operation === CHANGE_OPERATION.CREATE) return 'tạo mới';
  if (operation === CHANGE_OPERATION.DELETE) return 'xóa';
  return 'thay đổi';
};

// Lập index các request question đang chờ duyệt để tránh import lặp nhiều lần.
const buildPendingQuestionRequestIndex = async (category) => {
  let ChangeRequestModel = null;
  try {
    ChangeRequestModel = getChangeRequestModel();
  } catch (error) {
    return createEmptyPendingQuestionRequestIndex();
  }
  if (!ChangeRequestModel) return createEmptyPendingQuestionRequestIndex();

  const normalizedCategory = normalizeCategoryForCompare(category);
  const blockingStatuses = [CHANGE_STATUS.PENDING, CHANGE_STATUS.APPROVED];
  const pendingRequests = await ChangeRequestModel.find(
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

const buildPendingRequestBlockedMessage = (pendingRequest) => {
  if (!pendingRequest) return 'Đã có request chờ duyệt cho câu hỏi này, tạm thời bỏ qua.';
  const requestId = sanitizeId(pendingRequest.requestId);
  const operationLabel = getPendingOperationLabel(pendingRequest.operation);
  return requestId
    ? `Đã có request ${operationLabel} đang chờ duyệt (${requestId}), tạm thời bỏ qua.`
    : `Đã có request ${operationLabel} đang chờ duyệt, tạm thời bỏ qua.`;
};

// Tính toán phần thay đổi có ý nghĩa khi đã có câu trùng (cùng nội dung).
// Mục tiêu:
// - Dùng chung cho cả preview và confirm để tránh lệch trạng thái "OK -> lỗi/khác hành vi".
// - Chỉ cập nhật các field người dùng thực sự nhập từ file import.
const getExistingQuestionChangeDecision = ({
  existingQuestion,
  explanation,
  isLawUpdating,
  isPriority,
  hasLawUpdatingInput,
  hasPriorityInput,
  hasExplanationInput,
  optionComparison = null,
}) => {
  const explanationKey = normalizeExplanationForCompare(explanation);
  const normalizedLawUpdating = Boolean(isLawUpdating);
  const normalizedPriority = Boolean(isPriority);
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

  const changedFields = [];
  if (optionSetChanged) changedFields.push('danh sách đáp án');
  if (correctOptionChanged) changedFields.push('đáp án đúng');
  if (explanationChanged) changedFields.push('giải thích');
  if (lawUpdatingChanged) changedFields.push('sửa đổi');
  if (priorityChanged) changedFields.push('ưu tiên');

  return {
    optionSetChanged,
    correctOptionChanged,
    explanationChanged,
    lawUpdatingChanged,
    priorityChanged,
    changedFields,
    explanationKey,
    normalizedLawUpdating,
    normalizedPriority,
  };
};

const sanitizeMultipleChoiceOptions = (options) => {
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

const normalizeAnnotationField = (value) => {
  if (value === ANNOTATION_FIELD.OPTION) return ANNOTATION_FIELD.OPTION;
  if (value === ANNOTATION_FIELD.EXPLANATION) return ANNOTATION_FIELD.EXPLANATION;
  return ANNOTATION_FIELD.CONTENT;
};

const normalizeOptionIndex = (value) => {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) return null;
  return parsed;
};

const getAnnotationSourceByField = (sources, field, optionIndex = null) => {
  if (field === ANNOTATION_FIELD.EXPLANATION) {
    return typeof sources.explanation === 'string' ? sources.explanation : '';
  }
  if (field === ANNOTATION_FIELD.OPTION) {
    const index = normalizeOptionIndex(optionIndex);
    if (index === null) return '';
    return typeof sources.options?.[index] === 'string' ? sources.options[index] : '';
  }
  return typeof sources.content === 'string' ? sources.content : '';
};

const sanitizeAnnotations = (annotations = [], sources = {}) => {
  if (!Array.isArray(annotations)) return [];

  const usedRangesByField = new Map();
  const getUsedRanges = (fieldKey) => {
    if (!usedRangesByField.has(fieldKey)) {
      usedRangesByField.set(fieldKey, new Set());
    }
    return usedRangesByField.get(fieldKey);
  };

  return annotations
    .map((item) => {
      const field = normalizeAnnotationField(item?.field);
      const optionIndex = field === ANNOTATION_FIELD.OPTION
        ? normalizeOptionIndex(item?.optionIndex)
        : null;
      if (field === ANNOTATION_FIELD.OPTION && optionIndex === null) return null;

      const source = getAnnotationSourceByField(sources, field, optionIndex);
      const sourceLength = source.length;
      const sourceLower = source.toLowerCase();
      const fieldKey = field === ANNOTATION_FIELD.OPTION
        ? `${ANNOTATION_FIELD.OPTION}:${optionIndex}`
        : field;
      const usedRanges = getUsedRanges(fieldKey);

      const term = normalizeQuestionContent(item?.term);
      const dictionaryId = typeof item?.dictionaryId === 'string' ? item.dictionaryId.trim() : '';
      if (!term) return null;

      let startIndex = Number(item?.startIndex);
      let endIndex = Number(item?.endIndex);
      const hasValidRange =
        Number.isInteger(startIndex) &&
        Number.isInteger(endIndex) &&
        startIndex >= 0 &&
        endIndex > startIndex &&
        (!source || endIndex <= sourceLength);

      // Tương thích dữ liệu cũ chưa có range: tìm vị trí đầu tiên của term.
      if (!hasValidRange && source) {
        const termLower = term.toLowerCase();
        let searchFrom = 0;
        let foundRange = null;

        while (searchFrom < sourceLength) {
          const foundAt = sourceLower.indexOf(termLower, searchFrom);
          if (foundAt < 0) break;

          const candidateStart = foundAt;
          const candidateEnd = foundAt + term.length;
          const rangeKey = `${candidateStart}:${candidateEnd}`;

          if (!usedRanges.has(rangeKey)) {
            foundRange = { startIndex: candidateStart, endIndex: candidateEnd };
            break;
          }

          searchFrom = foundAt + 1;
        }

        if (foundRange) {
          startIndex = foundRange.startIndex;
          endIndex = foundRange.endIndex;
        }
      }

      if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex)) return null;
      if (startIndex < 0 || endIndex <= startIndex) return null;
      if (source && endIndex > sourceLength) return null;

      const rangeKey = `${startIndex}:${endIndex}`;
      if (usedRanges.has(rangeKey)) return null;
      usedRanges.add(rangeKey);

      const termFromRange = source
        ? normalizeQuestionContent(source.slice(startIndex, endIndex))
        : '';
      const normalizedTerm = termFromRange || term;
      if (!normalizedTerm) return null;

      const normalizedAnnotation = {
        term: normalizedTerm,
        dictionaryId,
        startIndex,
        endIndex,
        field,
      };
      if (field === ANNOTATION_FIELD.OPTION) {
        normalizedAnnotation.optionIndex = optionIndex;
      }
      return normalizedAnnotation;
    })
    .filter(Boolean)
    .sort((a, b) => {
      const order = {
        [ANNOTATION_FIELD.CONTENT]: 0,
        [ANNOTATION_FIELD.OPTION]: 1,
        [ANNOTATION_FIELD.EXPLANATION]: 2,
      };
      if (order[a.field] !== order[b.field]) return order[a.field] - order[b.field];
      if ((a.optionIndex ?? -1) !== (b.optionIndex ?? -1)) return (a.optionIndex ?? -1) - (b.optionIndex ?? -1);
      if (a.startIndex !== b.startIndex) return a.startIndex - b.startIndex;
      return a.endIndex - b.endIndex;
    });
};

const getCellText = (value) => {
  if (value == null) return '';
  return String(value)
    .replace(/\uFEFF/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u200B-\u200D\u2060]/g, '')
    .trim();
};

const parseYesNoValue = (value) => {
  const normalized = getCellText(value).toLowerCase();
  if (!normalized) return null;

  if (['yes', 'y', 'true', '1', 'co', 'có'].includes(normalized)) return true;
  if (['no', 'n', 'false', '0', 'khong', 'không'].includes(normalized)) return false;
  return null;
};

const parseImportFlag = (value) => {
  return parseYesNoValue(value);
};

const parseYesNoOptional = (value) => {
  const parsed = parseYesNoValue(value);
  if (parsed === null) {
    return getCellText(value) ? null : false;
  }
  return parsed;
};

const parseCorrectKey = (value, validKeys = []) => {
  const text = getCellText(value).toUpperCase();
  if (!text) return null;

  const normalizedValidKeys = Array.from(new Set(
    (Array.isArray(validKeys) ? validKeys : [])
      .map((key) => getCellText(key).toUpperCase())
      .filter((key) => /^[A-Z]$/.test(key))
  ));
  const validKeySet = new Set(normalizedValidKeys);

  // Chỉ nhận key đứng độc lập (A/B/C/...) để tránh bắt nhầm chữ cái trong câu chữ.
  const standaloneMatches = Array.from(
    text.matchAll(/(?:^|[^A-Z0-9])([A-Z])(?:[^A-Z0-9]|$)/g)
  ).map((match) => match[1]);

  const candidates = standaloneMatches.filter((key) => (
    validKeySet.size === 0 || validKeySet.has(key)
  ));
  const uniqueCandidates = Array.from(new Set(candidates));

  if (uniqueCandidates.length === 1) return uniqueCandidates[0];
  if (uniqueCandidates.length > 1) return null;

  if (/^[A-Z]$/.test(text)) {
    if (validKeySet.size === 0 || validKeySet.has(text)) return text;
    return null;
  }

  return null;
};

const parseOptionsCell = (value) => {
  const raw = getCellText(value);
  if (!raw) return { options: [], error: 'Thiếu dữ liệu ở cột "Đáp án".' };

  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const options = [];
  const seenKeys = new Set();
  let current = null;
  let hasInvalidLine = false;

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    const match = trimmed.match(/^([A-Z])\s*[.):-]\s*(.+)$/i);
    if (match) {
      if (current) options.push(current);
      const key = match[1].toUpperCase();
      const text = match[2].trim();

      if (!text) {
        hasInvalidLine = true;
        return;
      }

      if (seenKeys.has(key)) {
        hasInvalidLine = true;
        return;
      }

      seenKeys.add(key);
      current = { key, text };
      return;
    }

    if (!current) {
      hasInvalidLine = true;
      return;
    }

    current.text = `${current.text} ${trimmed}`.trim();
  });

  if (current) options.push(current);

  if (hasInvalidLine) {
    return { options: [], error: 'Sai cú pháp ở cột "Đáp án". Hãy dùng dạng A. ..., B. ...' };
  }

  if (options.length < 2) {
    return { options: [], error: 'Cột "Đáp án" cần tối thiểu 2 phương án.' };
  }

  const normalizedOptions = options.map((opt) => ({
    key: opt.key,
    text: normalizeOptionText(opt.text, opt.key),
  })).filter(opt => opt.text);

  if (normalizedOptions.length < 2) {
    return { options: [], error: 'Cột "Đáp án" có nội dung trống.' };
  }

  return { options: normalizedOptions, error: null };
};

const mapFirestoreDoc = (doc) => {
  if (!doc) return null;

  const decodedContent = decodeTextWithAnnotationMarkup(doc.content || '');
  const decodedExplanation = decodeTextWithAnnotationMarkup(doc.explanation || '');
  const decodedOptionEntries = Array.isArray(doc.options)
    ? doc.options.map((option, index) => {
      const decodedOption = decodeTextWithAnnotationMarkup(option?.text || '');
      return {
        option: {
          ...(typeof option?.toObject === 'function' ? option.toObject() : option),
          key: option?.key || String.fromCharCode(65 + index),
          text: decodedOption.text,
          isCorrect: Boolean(option?.isCorrect),
        },
        annotations: decodedOption.annotations,
      };
    })
    : [];
  const decodedOptions = decodedOptionEntries.map((entry) => entry.option);

  // Hợp nhất chú thích đã lưu + chú thích tách từ marker trong text.
  // Mục tiêu: nếu annotations bị thiếu nhưng text có marker {{term - id}} thì UI vẫn hiển thị đúng.
  const markerAnnotations = [
    ...decodedContent.annotations.map((item) => ({
      ...item,
      field: ANNOTATION_FIELD.CONTENT,
    })),
    ...decodedExplanation.annotations.map((item) => ({
      ...item,
      field: ANNOTATION_FIELD.EXPLANATION,
    })),
    ...decodedOptionEntries.flatMap((entry, optionIndex) =>
      entry.annotations.map((item) => ({
        ...item,
        field: ANNOTATION_FIELD.OPTION,
        optionIndex,
      }))
    ),
  ];

  const mergedAnnotationsMap = new Map();
  const pushAnnotation = (item) => {
    const field = normalizeAnnotationField(item?.field);
    const optionIndex = field === ANNOTATION_FIELD.OPTION ? normalizeOptionIndex(item?.optionIndex) : null;
    const startIndex = Number(item?.startIndex);
    const endIndex = Number(item?.endIndex);
    const term = normalizeQuestionContent(item?.term);
    const dictionaryId = typeof item?.dictionaryId === 'string' ? item.dictionaryId.trim() : '';
    if (!term) return;
    if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex) || startIndex < 0 || endIndex <= startIndex) {
      return;
    }

    const key = `${field}:${optionIndex ?? -1}:${startIndex}:${endIndex}`;
    const current = mergedAnnotationsMap.get(key);
    if (!current) {
      mergedAnnotationsMap.set(key, {
        term,
        dictionaryId,
        startIndex,
        endIndex,
        field,
        ...(field === ANNOTATION_FIELD.OPTION ? { optionIndex } : {}),
      });
      return;
    }

    // Ưu tiên giữ dictionaryId đã có; nếu thiếu thì bổ sung từ nguồn mới.
    if (!current.dictionaryId && dictionaryId) {
      current.dictionaryId = dictionaryId;
    }
  };

  (Array.isArray(doc.annotations) ? doc.annotations : []).forEach(pushAnnotation);
  markerAnnotations.forEach(pushAnnotation);

  const mergedAnnotations = Array.from(mergedAnnotationsMap.values()).sort((a, b) => {
    const order = {
      [ANNOTATION_FIELD.CONTENT]: 0,
      [ANNOTATION_FIELD.OPTION]: 1,
      [ANNOTATION_FIELD.EXPLANATION]: 2,
    };
    if (order[a.field] !== order[b.field]) return order[a.field] - order[b.field];
    if ((a.optionIndex ?? -1) !== (b.optionIndex ?? -1)) return (a.optionIndex ?? -1) - (b.optionIndex ?? -1);
    if (a.startIndex !== b.startIndex) return a.startIndex - b.startIndex;
    return a.endIndex - b.endIndex;
  });

  return {
    id: doc.id || doc._id,
    content: decodedContent.text,
    options: decodedOptions,
    annotations: mergedAnnotations,
    explanation: decodedExplanation.text,
    isLawUpdating: Boolean(doc.isLawUpdating),
    isPriority: Boolean(doc.isPriority),
    youtubeUrl: doc.youtubeUrl || '',
    category: doc.category,
    topicNumber: doc.topicNumber ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    lastEditedBy: doc.lastEditedBy || null,
  };
};

const buildImportTemplateWorkbookBuffer = () => {
  const sheetData = [
    MULTIPLE_CHOICE_SPREADSHEET_HEADERS,
    [
      1,
      'Theo quy định hiện hành, cơ quan nào có thẩm quyền xử phạt vi phạm hành chính?',
      'A. UBND cấp xã\nB. UBND cấp huyện\nC. UBND cấp tỉnh\nD. Cả ba đáp án trên tùy mức xử phạt',
      'D',
      'Căn cứ theo thẩm quyền xử phạt tại các văn bản pháp luật hiện hành.',
      'Yes',
      'No',
      1,
      'Yes',
    ],
    [
      2,
      'Dòng ví dụ để bỏ qua khi import.',
      'A. Phương án 1\nB. Phương án 2',
      'A',
      '',
      '',
      '',
      '',
      'No',
    ],
  ];

  const worksheet = xlsx.utils.aoa_to_sheet(sheetData);
  worksheet['!cols'] = [
    { wch: 8 },
    { wch: 58 },
    { wch: 60 },
    { wch: 12 },
    { wch: 55 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
  ];

  const workbook = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(workbook, worksheet, IMPORT_TEMPLATE_SHEET_NAME);
  return xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
};

const SPREADSHEET_COL_WIDTHS = [
  { wch: 8 },
  { wch: 58 },
  { wch: 60 },
  { wch: 12 },
  { wch: 55 },
  { wch: 12 },
  { wch: 12 },
  { wch: 12 },
  { wch: 12 },
];

const toYesNo = (value) => (value ? 'Yes' : 'No');

const normalizeCategoryForSheetName = (value) => {
  const normalized = normalizeCategoryForCompare(value);
  if (!normalized) return 'Khac';
  return normalized.length > 31 ? normalized.slice(0, 31) : normalized;
};

const toSpreadsheetOptionsCell = (options = []) => {
  if (!Array.isArray(options) || options.length === 0) return '';

  const sortedOptions = [...options].sort((a, b) => {
    const keyA = sanitizeId(a?.key || '').toUpperCase();
    const keyB = sanitizeId(b?.key || '').toUpperCase();
    return keyA.localeCompare(keyB, 'vi');
  });

  return sortedOptions
    .map((option, index) => {
      const key = sanitizeId(option?.key || '').toUpperCase() || String.fromCharCode(65 + index);
      const text = normalizeQuestionContent(option?.text || '');
      return text ? `${key}. ${text}` : `${key}.`;
    })
    .join('\n');
};

const buildMultipleChoiceExportWorkbookBuffer = (questions = []) => {
  const workbook = xlsx.utils.book_new();

  const questionsByCategory = new Map();
  (Array.isArray(questions) ? questions : []).forEach((item) => {
    const normalizedCategory = normalizeCategoryForCompare(item?.category) || 'KHAC';
    if (!questionsByCategory.has(normalizedCategory)) {
      questionsByCategory.set(normalizedCategory, []);
    }
    questionsByCategory.get(normalizedCategory).push(item);
  });

  const preferredOrder = ['CO_SO', 'CHUYEN_MON'];
  const dynamicCategories = [...questionsByCategory.keys()]
    .filter((category) => !preferredOrder.includes(category))
    .sort((a, b) => a.localeCompare(b, 'vi'));
  const categoryOrder = [...preferredOrder, ...dynamicCategories]
    .filter((category) => questionsByCategory.has(category));

  // Trường hợp không có dữ liệu, vẫn tạo 1 sheet rỗng đúng cấu trúc mẫu.
  if (categoryOrder.length === 0) {
    const emptyWorksheet = xlsx.utils.aoa_to_sheet([MULTIPLE_CHOICE_SPREADSHEET_HEADERS]);
    emptyWorksheet['!cols'] = SPREADSHEET_COL_WIDTHS;
    xlsx.utils.book_append_sheet(workbook, emptyWorksheet, IMPORT_TEMPLATE_SHEET_NAME);
    return xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  categoryOrder.forEach((category) => {
    const rows = [MULTIPLE_CHOICE_SPREADSHEET_HEADERS];
    const questionsInCategory = questionsByCategory.get(category) || [];

    questionsInCategory.forEach((question, index) => {
      const options = Array.isArray(question?.options) ? question.options : [];
      const correctOption = options.find((option) => Boolean(option?.isCorrect));

      rows.push([
        index + 1,
        normalizeQuestionContent(question?.content || ''),
        toSpreadsheetOptionsCell(options),
        sanitizeId(correctOption?.key || '').toUpperCase(),
        normalizeQuestionContent(question?.explanation || ''),
        toYesNo(Boolean(question?.isLawUpdating)),
        toYesNo(Boolean(question?.isPriority)),
        question?.topicNumber ?? '',
        'Yes',
      ]);
    });

    const worksheet = xlsx.utils.aoa_to_sheet(rows);
    worksheet['!cols'] = SPREADSHEET_COL_WIDTHS;
    xlsx.utils.book_append_sheet(workbook, worksheet, normalizeCategoryForSheetName(category));
  });

  return xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
};

// Chuyển text thuần thành text có marker chú thích để lưu DB.
const buildStoredMultipleChoicePayload = ({
  content = '',
  explanation = '',
  options = [],
  annotations = [],
}) => {
  const contentAnnotations = getAnnotationsByField(annotations, ANNOTATION_FIELD.CONTENT);
  const explanationAnnotations = getAnnotationsByField(annotations, ANNOTATION_FIELD.EXPLANATION);

  const storedOptions = (Array.isArray(options) ? options : []).map((option, optionIndex) => ({
    ...option,
    text: encodeTextWithAnnotationMarkup(
      option?.text || '',
      getAnnotationsByField(annotations, ANNOTATION_FIELD.OPTION, optionIndex)
    ),
  }));

  return {
    content: encodeTextWithAnnotationMarkup(content, contentAnnotations),
    explanation: encodeTextWithAnnotationMarkup(explanation, explanationAnnotations),
    options: storedOptions,
  };
};

// Tạo câu hỏi trắc nghiệm
const questionService = {
  // Tạo file Excel mẫu cho chức năng import câu hỏi.
  generateMultipleChoiceImportTemplate() {
    return {
      fileName: IMPORT_TEMPLATE_FILE_NAME,
      buffer: buildImportTemplateWorkbookBuffer(),
    };
  },

  // Xuất toàn bộ ngân hàng câu hỏi ra file Excel theo đúng cấu trúc mẫu import.
  async generateMultipleChoiceExportWorkbook() {
    const questionDocs = await Question.find({}, null, { sort: { category: 1, createdAt: 1, _id: 1 } });
    const questions = questionDocs.map((doc) => mapFirestoreDoc(doc));

    return {
      fileName: EXPORT_FILE_NAME,
      buffer: buildMultipleChoiceExportWorkbookBuffer(questions),
    };
  },

  async createMultipleChoiceQuestion(category, payload, editorInfo = null) {
    const sanitizedCategory = sanitizeId(category);
    const sanitizedOptions = sanitizeMultipleChoiceOptions(payload.options);
    const correctOptionCount = sanitizedOptions.filter((option) => option.isCorrect).length;
    const hasTopicNumberInput = !(payload.topicNumber === null || payload.topicNumber === undefined || payload.topicNumber === '');
    const topicNumber = parseTopicNumber(payload.topicNumber);

    if (sanitizedOptions.length < 2 || correctOptionCount !== 1) {
      const error = new Error('Danh sách đáp án không hợp lệ sau chuẩn hóa.');
      error.status = 400;
      throw error;
    }

    if (hasTopicNumberInput && topicNumber === null) {
      const error = new Error('Vui lòng chọn chuyên đề (1-14).');
      error.status = 400;
      throw error;
    }

    const normalizedContent = capitalizeFirstCharacter(normalizeQuestionContent(payload.content));
    const normalizedExplanation = normalizeExplanationText(payload.explanation);
    const sanitizedAnnotations = sanitizeAnnotations(payload.annotations, {
      content: normalizedContent,
      explanation: normalizedExplanation,
      options: sanitizedOptions.map((option) => option.text || ''),
    });
    if (!normalizedContent || normalizedContent.length < 5) {
      const error = new Error('Nội dung câu hỏi quá ngắn (tối thiểu 5 ký tự).');
      error.status = 400;
      throw error;
    }

    const duplicateDecision = await this.classifyDuplicateByContentAndOptions(
      sanitizedCategory,
      normalizedContent,
      sanitizedOptions,
      null
    );
    if (duplicateDecision.action !== DUPLICATE_ACTION.CREATE) {
      // Nếu trùng theo bộ quy tắc mới thì chuyển sang cập nhật bản ghi đã có.
      return this.updateMultipleChoiceQuestion(
        sanitizedCategory,
        duplicateDecision.targetId,
        payload,
        editorInfo,
        { skipDuplicateValidation: true }
      );
    }

    const storedPayload = buildStoredMultipleChoicePayload({
      content: normalizedContent,
      explanation: normalizedExplanation,
      options: sanitizedOptions,
      annotations: sanitizedAnnotations,
    });

    const question = await Question.create({
      content: storedPayload.content,
      options: storedPayload.options,
      annotations: sanitizedAnnotations,
      explanation: storedPayload.explanation,
      isLawUpdating: Boolean(payload.isLawUpdating),
      isPriority: Boolean(payload.isPriority),
      youtubeUrl: payload.youtubeUrl || '',
      category: sanitizedCategory,
      topicNumber,
      ...(editorInfo ? { lastEditedBy: editorInfo } : {}),
    });

    return mapFirestoreDoc(question);
  },

  // Cập nhật câu hỏi trắc nghiệm
  async updateMultipleChoiceQuestion(category, questionId, payload, editorInfo = null, options = {}) {
    const sanitizedCategory = sanitizeId(category);
    const sanitizedQuestionId = sanitizeId(questionId);
    const sanitizedOptions = sanitizeMultipleChoiceOptions(payload.options);
    const correctOptionCount = sanitizedOptions.filter((option) => option.isCorrect).length;
    const normalizedContent = capitalizeFirstCharacter(normalizeQuestionContent(payload.content));
    const normalizedExplanation = normalizeExplanationText(payload.explanation);
    const sanitizedAnnotations = sanitizeAnnotations(payload.annotations, {
      content: normalizedContent,
      explanation: normalizedExplanation,
      options: sanitizedOptions.map((option) => option.text || ''),
    });
    const hasTopicNumberInput = !(payload.topicNumber === null || payload.topicNumber === undefined || payload.topicNumber === '');
    const topicNumber = parseTopicNumber(payload.topicNumber);

    if (sanitizedOptions.length < 2 || correctOptionCount !== 1) {
      const error = new Error('Danh sách đáp án không hợp lệ sau chuẩn hóa.');
      error.status = 400;
      throw error;
    }

    if (hasTopicNumberInput && topicNumber === null) {
      const error = new Error('Vui lòng chọn chuyên đề (1-14).');
      error.status = 400;
      throw error;
    }

    if (!normalizedContent || normalizedContent.length < 5) {
      const error = new Error('Nội dung câu hỏi quá ngắn (tối thiểu 5 ký tự).');
      error.status = 400;
      throw error;
    }

    if (!options?.skipDuplicateValidation) {
      const duplicateDecision = await this.classifyDuplicateByContentAndOptions(
        sanitizedCategory,
        normalizedContent,
        sanitizedOptions,
        sanitizedQuestionId
      );
      if (duplicateDecision.action !== DUPLICATE_ACTION.CREATE) {
        const error = new Error(
          'Đã tồn tại câu hỏi tương đương theo nội dung và đáp án. Vui lòng cập nhật trên câu hỏi hiện có.'
        );
        error.status = 409;
        throw error;
      }
    }

    const storedPayload = buildStoredMultipleChoicePayload({
      content: normalizedContent,
      explanation: normalizedExplanation,
      options: sanitizedOptions,
      annotations: sanitizedAnnotations,
    });

    const question = await Question.findOneAndUpdate(
      { _id: sanitizedQuestionId },
      {
        content: storedPayload.content,
        options: storedPayload.options,
        annotations: sanitizedAnnotations,
        explanation: storedPayload.explanation,
        isLawUpdating: Boolean(payload.isLawUpdating),
        isPriority: Boolean(payload.isPriority),
        youtubeUrl: payload.youtubeUrl || '',
        category: sanitizedCategory,
        topicNumber,
        ...(editorInfo ? { lastEditedBy: editorInfo } : {}),
      },
      { new: true }
    );

    if (!question) {
      const error = new Error('Không tìm thấy câu hỏi.');
      error.status = 404;
      throw error;
    }

    return mapFirestoreDoc(question);
  },

  // Danh sách câu hỏi trắc nghiệm
  async listQuestions(category) {
    const sanitizedCategory = sanitizeId(category);

    const questions = await Question.find({ category: sanitizedCategory }).sort({ updatedAt: -1 });

    const examsMap = new Map();
    try {
      const exams = await Exam.find({ category: sanitizedCategory }, 'name questions');
      exams.forEach(exam => {
        const examName = exam.name || 'Không tên';
        if (Array.isArray(exam.questions)) {
          exam.questions.forEach(q => {
            const qId = q.questionId ? q.questionId.toString() : (q._id ? q._id.toString() : '');
            if (qId) {
              if (!examsMap.has(qId)) examsMap.set(qId, []);
              examsMap.get(qId).push(examName);
            }
          });
        }
      });
    } catch (err) {
      console.error('Error fetching exams for usage count:', err);
    }

    return questions.map(q => {
      const mapped = mapFirestoreDoc(q);
      mapped.usedInExams = examsMap.get(q.id) || [];
      return mapped;
    });
  },

  async getQuestionById(category, questionId) {
    const sanitizedCategory = sanitizeId(category);
    const sanitizedQuestionId = sanitizeId(questionId);

    if (!sanitizedQuestionId) {
      const error = new Error('Thiếu ID câu hỏi.');
      error.status = 400;
      throw error;
    }

    // Ưu tiên khớp category + id để giữ hành vi cũ.
    // Nếu category gửi lên bị lệch, fallback theo id để tránh trả 404 sai.
    let question = null;
    if (sanitizedCategory) {
      question = await Question.findOne({ _id: sanitizedQuestionId, category: sanitizedCategory });
    }
    if (!question) {
      question = await Question.findById(sanitizedQuestionId);
    }

    if (!question) {
      const error = new Error('Không tìm thấy câu hỏi.');
      error.status = 404;
      throw error;
    }

    const mapped = mapFirestoreDoc(question);
    const actualCategory = sanitizeId(mapped?.category || question?.category);

    const examsMap = new Map();
    try {
      const exams = actualCategory
        ? await Exam.find({ category: actualCategory }, 'name questions')
        : await Exam.find({}, 'name questions');
      exams.forEach((exam) => {
        const examName = exam.name || 'Không tên';
        if (Array.isArray(exam.questions)) {
          exam.questions.forEach((q) => {
            const qId = q.questionId ? q.questionId.toString() : (q._id ? q._id.toString() : '');
            if (qId) {
              if (!examsMap.has(qId)) examsMap.set(qId, []);
              examsMap.get(qId).push(examName);
            }
          });
        }
      });
    } catch (err) {
      console.error('Error fetching exams for question detail usage:', err);
    }

    mapped.usedInExams = examsMap.get(mapped.id) || [];
    return mapped;
  },

  // Xóa câu hỏi trắc nghiệm
  async deleteQuestion(category, questionId) {
    const sanitizedQuestionId = sanitizeId(questionId);

    const question = await Question.findOneAndDelete({ _id: sanitizedQuestionId });
    if (!question) {
      const error = new Error('Không tìm thấy câu hỏi.');
      error.status = 404;
      throw error;
    }

    return { id: questionId };
  },

  // Kiểm tra xem nội dung có tồn tại trong danh mục hay không
  async checkContentExists(category, content, excludeId = null) {
    const sanitizedCategory = sanitizeId(category);
    const normalizedContent = normalizeQuestionContent(content);
    if (!sanitizedCategory || !normalizedContent) return false;

    const query = { category: sanitizedCategory };
    if (excludeId) query._id = { $ne: excludeId };

    const candidates = await Question.find(query, 'content');
    return candidates.some((item) => {
      const decodedContent = decodeTextWithAnnotationMarkup(item?.content || '').text;
      return normalizeQuestionContent(decodedContent).toLowerCase() === normalizedContent.toLowerCase();
    });
  },

  // Phân loại trùng câu hỏi trắc nghiệm theo category + nội dung + bộ đáp án + đáp án đúng.
  async classifyDuplicateByContentAndOptions(category, content, options = [], excludeId = null) {
    const sanitizedCategory = sanitizeId(category);
    const normalizedContent = normalizeQuestionContent(content);
    const sanitizedExcludeId = sanitizeId(excludeId);
    const sanitizedOptions = sanitizeMultipleChoiceOptions(options);
    const contentKey = buildMultipleChoiceDuplicateKey(normalizedContent, sanitizedOptions);

    if (!sanitizedCategory || !normalizedContent || !contentKey) {
      return {
        exists: false,
        action: DUPLICATE_ACTION.CREATE,
        targetId: '',
        contentKey: contentKey || '',
        matchedCandidate: null,
      };
    }

    const query = { category: sanitizedCategory };
    if (sanitizedExcludeId) {
      query._id = { $ne: sanitizedExcludeId };
    }

    const candidateDocs = await Question.find(
      query,
      '_id content options explanation isLawUpdating isPriority updatedAt'
    ).lean();
    const candidates = candidateDocs
      .map((item) => buildQuestionCandidateForDuplicateCompare(item, ''))
      .filter((item) => item?.id && item?.contentKey);

    const decision = resolveMultipleChoiceDuplicateDecisionByCandidates({
      content: normalizedContent,
      options: sanitizedOptions,
      candidates,
    });
    const targetId = sanitizeId(decision?.matchedCandidate?.id);

    return {
      ...decision,
      exists: decision.action !== DUPLICATE_ACTION.CREATE,
      targetId,
      matchedCandidate: decision.matchedCandidate || null,
    };
  },

  // Giữ lại tên hàm cũ để các luồng hiện tại không bị vỡ giao diện/API nội bộ.
  // Luồng mới phân loại theo category + nội dung + bộ đáp án + đáp án đúng.
  async checkDuplicateByContent(category, content, excludeId = null) {
    const decision = await this.classifyDuplicateByContentAndOptions(category, content, [], excludeId);
    return Boolean(decision?.exists);
  },

  async checkDuplicateByContentAndOptions(category, content, options, excludeId = null) {
    return this.classifyDuplicateByContentAndOptions(category, content, options, excludeId);
  },

  // Kiểm tra xem nội dung có tồn tại trong danh mục hay không
  async checkBatchExistence(category, contents) {
    const sanitizedCategory = sanitizeId(category);
    const questions = await Question.find({ category: sanitizedCategory });

    const normalize = (str) => {
      if (!str) return '';
      return normalizeQuestionContent(str).toLowerCase()
        .replace(/[^\w\s\u00C0-\u1EF9]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    };

    const dbQuestionMap = new Map();
    questions.forEach(q => {
      if (q.content) {
        const decodedContent = decodeTextWithAnnotationMarkup(q.content || '').text;
        const key = normalize(decodedContent);
        if (key && !dbQuestionMap.has(key)) {
          dbQuestionMap.set(key, mapFirestoreDoc(q));
        }
      }
    });

    const found = [];
    const missing = [];

    contents.forEach(inputContent => {
      if (!inputContent) return;
      const searchKey = normalize(inputContent.toString());
      const matched = dbQuestionMap.get(searchKey);

      if (matched) {
        found.push(matched);
      } else {
        missing.push(inputContent);
      }
    });

    return { found, missing };
  },

  // Import câu hỏi trắc nghiệm từ file Excel/CSV
  async importMultipleChoiceFromSpreadsheet(category, fileBuffer, editorInfo = null, options = {}) {
    const sanitizedCategory = sanitizeId(category);
    if (!sanitizedCategory) {
      const error = new Error('Thiếu thông tin danh mục câu hỏi.');
      error.status = 400;
      throw error;
    }

    if (!fileBuffer || !(fileBuffer instanceof Buffer)) {
      const error = new Error('Không tìm thấy dữ liệu file cần import.');
      error.status = 400;
      throw error;
    }

    const persist = options?.persist !== false;
    const requestedSheetName = sanitizeId(options?.sheetName);
    const useApprovalData = Boolean(options?.useApprovalData);
    const checkPendingRequests = Boolean(
      Object.prototype.hasOwnProperty.call(options || {}, 'checkPendingRequests')
        ? options?.checkPendingRequests
        : useApprovalData
    );

    const ensureColumnsFromCsv = (rowSet) => {
      const firstRow = rowSet[0] || [];
      if (firstRow.length === 1 && typeof firstRow[0] === 'string') {
        const headerText = firstRow[0];
        const delimiter = headerText.includes(';') ? ';' : (headerText.includes('\t') ? '\t' : null);
        if (delimiter) {
          const expectedLength = headerText.split(delimiter).length;
          return rowSet.map((row) => {
            if (!row || row.length === 0) return [];
            const raw = row[0] == null ? '' : String(row[0]);
            const parts = raw.split(delimiter);
            if (parts.length < expectedLength) {
              return [...parts, ...Array(expectedLength - parts.length).fill('')];
            }
            return parts;
          });
        }
      }
      return rowSet;
    };

    // Chuẩn hóa dữ liệu sheet và giữ thông tin dòng gốc + trạng thái ẩn dòng
    const buildSheetEntries = (worksheet) => {
      if (!worksheet?.['!ref']) return [];

      const range = xlsx.utils.decode_range(worksheet['!ref']);
      const hiddenRows = Array.isArray(worksheet['!rows']) ? worksheet['!rows'] : [];

      let sheetRows = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
      if (!Array.isArray(sheetRows) || sheetRows.length === 0) return [];

      sheetRows = ensureColumnsFromCsv(sheetRows);

      return sheetRows.map((cells, rowOffset) => {
        const absoluteRowIndex = range.s.r + rowOffset;
        return {
          cells: Array.isArray(cells) ? cells : [],
          excelRowNumber: absoluteRowIndex + 1,
          isHidden: Boolean(hiddenRows[absoluteRowIndex]?.hidden),
        };
      });
    };

    const buildHeaderMatchSummary = (row) => {
      const fields = [
        'stt',
        'content',
        'options',
        'correct',
        'explanation',
        'isLawUpdating',
        'isPriority',
        'topicNumber',
        'importFlag',
      ];
      const matched = {};

      row.forEach((cell, index) => {
        const key = normalizeHeader(cell);
        if (!key) return;
        fields.forEach((field) => {
          if (matched[field] === undefined && doesHeaderMatchField(key, field)) {
            matched[field] = index;
          }
        });
      });

      const requiredFields = ['content', 'options', 'correct', 'topicNumber', 'importFlag'];
      const requiredCount = requiredFields.filter((field) => matched[field] !== undefined).length;
      const totalCount = Object.keys(matched).length;

      return { requiredCount, totalCount };
    };

    const detectHeaderIndex = (rowSet, scanLimit = 120) => {
      let bestIndex = 0;
      let bestRequiredCount = -1;
      let bestTotalCount = -1;

      for (let i = 0; i < Math.min(rowSet.length, scanLimit); i += 1) {
        const entry = rowSet[i] || {};
        if (entry.isHidden) continue;
        const row = entry.cells || [];
        const { requiredCount, totalCount } = buildHeaderMatchSummary(row);

        if (
          requiredCount > bestRequiredCount ||
          (requiredCount === bestRequiredCount && totalCount > bestTotalCount)
        ) {
          bestRequiredCount = requiredCount;
          bestTotalCount = totalCount;
          bestIndex = i;
        }

        if (requiredCount >= 5 && totalCount >= 7) {
          break;
        }
      }

      return { index: bestIndex, score: bestRequiredCount };
    };

    // Bật cellStyles để thư viện đọc được metadata dòng (bao gồm trạng thái ẩn)
    const workbook = xlsx.read(fileBuffer, { type: 'buffer', cellStyles: true });
    const sheetNames = workbook.SheetNames || [];
    if (sheetNames.length === 0) {
      const error = new Error('File import không có dữ liệu hợp lệ.');
      error.status = 400;
      throw error;
    }

    let rows = [];
    let headerIndex = 0;
    let bestScore = -1;
    let selectedSheetName = sheetNames[0];

    const candidateSheets = requestedSheetName ? [requestedSheetName] : sheetNames;

    if (requestedSheetName && !sheetNames.includes(requestedSheetName)) {
      const error = new Error('Sheet đã chọn không tồn tại trong file import.');
      error.status = 400;
      error.details = { availableSheets: sheetNames };
      throw error;
    }

    candidateSheets.forEach((name) => {
      const worksheet = workbook.Sheets[name];
      if (!worksheet) return;

      const sheetEntries = buildSheetEntries(worksheet);
      if (!Array.isArray(sheetEntries) || sheetEntries.length === 0) return;

      const detected = detectHeaderIndex(sheetEntries, 120);

      if (detected.score > bestScore) {
        bestScore = detected.score;
        headerIndex = detected.index;
        rows = sheetEntries;
        selectedSheetName = name;
      }
    });

    if (!Array.isArray(rows) || rows.length < 2) {
      const error = new Error('File import phải có ít nhất 1 dòng dữ liệu.');
      error.status = 400;
      throw error;
    }

    if (bestScore <= 0) {
      const error = new Error('Không tìm thấy dòng tiêu đề hợp lệ trong file import.');
      error.status = 400;
      error.details = { sheet: selectedSheetName };
      throw error;
    }

    const headerRow = rows[headerIndex]?.cells || [];
    const columnIndex = {};

    const applyHeaderScan = (row) => {
      row.forEach((header, index) => {
        const key = normalizeHeader(header);
        if (!key) return;

        if (columnIndex.stt === undefined && doesHeaderMatchField(key, 'stt')) columnIndex.stt = index;
        if (columnIndex.content === undefined && doesHeaderMatchField(key, 'content')) columnIndex.content = index;
        if (columnIndex.correct === undefined && doesHeaderMatchField(key, 'correct')) columnIndex.correct = index;
        if (columnIndex.options === undefined && doesHeaderMatchField(key, 'options')) columnIndex.options = index;
        if (columnIndex.explanation === undefined && doesHeaderMatchField(key, 'explanation')) columnIndex.explanation = index;
        if (columnIndex.isLawUpdating === undefined && doesHeaderMatchField(key, 'isLawUpdating')) columnIndex.isLawUpdating = index;
        if (columnIndex.isPriority === undefined && doesHeaderMatchField(key, 'isPriority')) columnIndex.isPriority = index;
        if (columnIndex.topicNumber === undefined && doesHeaderMatchField(key, 'topicNumber')) {
          columnIndex.topicNumber = index;
        }
        if (columnIndex.importFlag === undefined && doesHeaderMatchField(key, 'importFlag')) columnIndex.importFlag = index;
      });
    };

    applyHeaderScan(headerRow);

    // Fallback: quét thêm các dòng đầu nếu vẫn thiếu cột
    const fallbackScanRows = rows.slice(0, Math.min(rows.length, 20));
    fallbackScanRows.forEach((entry) => applyHeaderScan(entry?.cells || []));

    const requiredColumns = ['content', 'options', 'correct', 'topicNumber', 'importFlag'];
    const missingColumns = requiredColumns.filter((col) => columnIndex[col] === undefined);

    if (missingColumns.length > 0) {
      const columnLabels = {
        content: 'Câu Hỏi',
        options: 'Đáp án',
        correct: 'Đáp án đúng',
        topicNumber: 'Chuyên đề',
        importFlag: 'Import',
      };
      const missingLabels = missingColumns.map((key) => columnLabels[key] || key);
      const detectedHeaders = headerRow
        .map((cell) => extractHeaderText(cell))
        .filter((cell) => cell !== null && cell !== undefined && String(cell).trim() !== '')
        .map((cell) => String(cell).trim());
      const error = new Error(`File import thiếu các cột bắt buộc: ${missingLabels.join(', ')}.`);
      error.status = 400;
      error.details = {
        missing: missingLabels,
        detectedHeaders,
      };
      throw error;
    }

    const existingQuestionMap = await buildExistingQuestionMapForImportCompare(sanitizedCategory, {
      // Luồng import cần check trùng theo đúng nguồn nghiệp vụ để tránh "OK giả".
      useApprovalData,
    });
    // Dùng ID ảo trong phiên preview để mô phỏng trạng thái "sau khi đã lưu từng dòng",
    // giúp số lượng quét trước khớp với lúc xác nhận lưu.
    const PREVIEW_VIRTUAL_CANDIDATE_PREFIX = '__import_preview_virtual__';
    const buildPreviewVirtualCandidateId = (rowIndex) =>
      `${PREVIEW_VIRTUAL_CANDIDATE_PREFIX}${sanitizeId(rowIndex)}`;
    const isPreviewVirtualCandidateId = (value) =>
      sanitizeId(value).startsWith(PREVIEW_VIRTUAL_CANDIDATE_PREFIX);
    const pendingRequestIndex = checkPendingRequests
      ? await buildPendingQuestionRequestIndex(sanitizedCategory)
      : createEmptyPendingQuestionRequestIndex();
    const seenRowFingerprints = new Set();
    const seenUpdateTargetIds = new Set();

    const results = [];
    const importQueue = [];

    for (let i = headerIndex + 1; i < rows.length; i += 1) {
      const rowEntry = rows[i] || {};
      if (rowEntry.isHidden) continue;

      const row = rowEntry.cells || [];
      const isEmptyRow = row.every(cell => !getCellText(cell));
      if (isEmptyRow) continue;

      const rowIndex = Number.isInteger(rowEntry.excelRowNumber) ? rowEntry.excelRowNumber : (i + 1);
      const rawStt = columnIndex.stt !== undefined ? row[columnIndex.stt] : '';
      const stt = getCellText(rawStt) || `Dòng ${rowIndex}`;

      // Bỏ qua các dòng không phải dữ liệu câu hỏi thực
      // Chỉ khi có ít nhất 1 trong 3 cột cốt lõi (Câu hỏi/Đáp án/Đáp án đúng) mới xử lý tiếp
      const questionCoreIndexes = [columnIndex.content, columnIndex.options, columnIndex.correct]
        .filter((index) => index !== undefined);
      const hasQuestionData = questionCoreIndexes.some((index) => getCellText(row[index]));
      if (!hasQuestionData) {
        continue;
      }

      const importValue = parseImportFlag(row[columnIndex.importFlag]);
      if (importValue === null) {
        results.push({ rowIndex, stt, status: 'error', message: 'Cột "Import" phải là Yes hoặc No.' });
        continue;
      }

      if (!importValue) {
        results.push({ rowIndex, stt, status: 'skip', message: 'Bỏ qua (Import = No).' });
        continue;
      }

      const contentRaw = row[columnIndex.content];
      const content = normalizeQuestionContent(contentRaw);
      if (!content) {
        results.push({ rowIndex, stt, status: 'error', message: 'Thiếu nội dung ở cột "Câu Hỏi".' });
        continue;
      }

      const { options, error: optionError } = parseOptionsCell(row[columnIndex.options]);
      if (optionError) {
        results.push({ rowIndex, stt, status: 'error', message: optionError });
        continue;
      }

      const correctKey = parseCorrectKey(
        row[columnIndex.correct],
        options.map((option) => option.key)
      );
      if (!correctKey) {
        results.push({ rowIndex, stt, status: 'error', message: 'Cột "Đáp án đúng" không hợp lệ.' });
        continue;
      }

      const normalizedOptions = options.map((opt) => ({
        key: opt.key,
        text: opt.text,
        isCorrect: opt.key === correctKey,
      }));

      if (!normalizedOptions.some(opt => opt.isCorrect)) {
        results.push({ rowIndex, stt, status: 'error', message: 'Đáp án đúng không khớp với danh sách đáp án.' });
        continue;
      }

      const duplicateKey = buildMultipleChoiceDuplicateKey(content, normalizedOptions);
      if (!duplicateKey) {
        results.push({ rowIndex, stt, status: 'error', message: 'Không thể chuẩn hóa dữ liệu để kiểm tra trùng.' });
        continue;
      }

      const incomingOptionState = buildOptionStateForCompare(normalizedOptions);
      const rowFingerprint = `${duplicateKey}::${incomingOptionState.textSignature}::${incomingOptionState.correctSignature}`;
      if (seenRowFingerprints.has(rowFingerprint)) {
        results.push({ rowIndex, stt, status: 'error', message: 'Câu hỏi bị trùng hoàn toàn trong file import (nội dung, đáp án, đáp án đúng).' });
        continue;
      }

      const warnings = [];

      const topicRawValue = row[columnIndex.topicNumber];
      const topicRawText = getCellText(topicRawValue);
      const topicNumber = parseTopicNumber(topicRawValue);
      if (!topicRawText && topicNumber === null) {
        warnings.push('Cột "Chuyên đề" trống, mặc định lưu null.');
      }
      if (topicRawText && topicNumber === null) {
        results.push({ rowIndex, stt, status: 'error', message: 'Chuyên đề phải là số từ 1 đến 14.' });
        continue;
      }

      const lawRawValue = columnIndex.isLawUpdating !== undefined ? row[columnIndex.isLawUpdating] : '';
      const lawRawText = getCellText(lawRawValue);
      const hasLawUpdatingInput = Boolean(lawRawText);
      const isLawUpdating = parseYesNoOptional(lawRawValue);
      // Cột "Sửa đổi" là tùy chọn: để trống thì không xem là thay đổi khi cập nhật,
      // nhưng vẫn mặc định false cho bản ghi tạo mới.
      if (lawRawText && isLawUpdating === null) {
        results.push({ rowIndex, stt, status: 'error', message: 'Cột "Sửa đổi" chỉ nhận Yes hoặc No.' });
        continue;
      }

      const priorityRawValue = columnIndex.isPriority !== undefined ? row[columnIndex.isPriority] : '';
      const priorityRawText = getCellText(priorityRawValue);
      const hasPriorityInput = Boolean(priorityRawText);
      const isPriority = parseYesNoOptional(priorityRawValue);
      if (columnIndex.isPriority !== undefined && !priorityRawText) {
        warnings.push('Cột "Ưu tiên" trống, mặc định lưu false.');
      }
      if (hasPriorityInput && isPriority === null) {
        results.push({ rowIndex, stt, status: 'error', message: 'Cột "Ưu tiên" chỉ nhận Yes hoặc No.' });
        continue;
      }

      const explanationRaw = columnIndex.explanation !== undefined ? row[columnIndex.explanation] : '';
      const explanation = normalizeExplanationText(explanationRaw);
      const explanationKey = normalizeExplanationForCompare(explanation);
      const payload = {
        content,
        options: normalizedOptions,
        explanation,
        isLawUpdating,
        isPriority: Boolean(isPriority),
        category: sanitizedCategory,
        topicNumber,
        ...(editorInfo ? { lastEditedBy: editorInfo } : {}),
      };
      const sameContentCandidates = getCandidateListByContentKey(existingQuestionMap, duplicateKey);
      const duplicateDecision = resolveMultipleChoiceDuplicateDecisionByMap({
        content,
        options: normalizedOptions,
        existingQuestionMap,
      });
      const existingQuestion = duplicateDecision.matchedCandidate || null;
      // Khi bật duyệt, luôn quy target về bản ghi test để preview và confirm dùng chung chuẩn đối chiếu.
      const resolvedApprovalCandidate = useApprovalData && existingQuestion
        ? resolveImportCandidateByContentKey({
          existingQuestionMap,
          duplicateKey,
          payload,
          preferredTargetId: existingQuestion?.id,
          requireTestTarget: true,
        })
        : null;
      const effectiveExistingQuestion = resolvedApprovalCandidate || existingQuestion;
      const existingTargetId = sanitizeId(effectiveExistingQuestion?.id);
      const isVirtualTarget = Boolean(
        effectiveExistingQuestion?.virtualCandidate || isPreviewVirtualCandidateId(existingTargetId)
      );
      const blockingPendingRequest = pendingRequestIndex.byDuplicateKey.get(duplicateKey)
        || (existingTargetId ? pendingRequestIndex.byTargetId.get(existingTargetId) : null);
      if (blockingPendingRequest) {
        results.push({
          rowIndex,
          stt,
          status: 'skip',
          message: buildPendingRequestBlockedMessage(blockingPendingRequest),
        });
        continue;
      }
      if (existingQuestion) {
        if (existingTargetId && seenUpdateTargetIds.has(existingTargetId)) {
          results.push({
            rowIndex,
            stt,
            status: 'error',
            message: 'Nhiều dòng import đang cùng cập nhật một câu hỏi hiện có. Vui lòng giữ lại một dòng.',
          });
          continue;
        }

        // Khi bật duyệt: nếu câu chỉ có ở production mà chưa có ở test thì không được đưa vào queue import.
        // Lý do: update/create trên queue đang thao tác ở test trước, target ở production sẽ gây lệch.
        if (
          useApprovalData
          && effectiveExistingQuestion?.existsInProduction
          && !effectiveExistingQuestion?.existsInTest
        ) {
          results.push({
            rowIndex,
            stt,
            status: 'skip',
            message: 'Đã tồn tại trên production nhưng chưa đồng bộ sang server test, tạm thời bỏ qua.',
          });
          continue;
        }

        const {
          optionSetChanged,
          correctOptionChanged,
          explanationChanged,
          lawUpdatingChanged,
          priorityChanged,
          changedFields,
        } = getExistingQuestionChangeDecision({
          existingQuestion: effectiveExistingQuestion,
          explanation,
          isLawUpdating: payload.isLawUpdating,
          isPriority: payload.isPriority,
          hasLawUpdatingInput,
          hasPriorityInput,
          hasExplanationInput: Boolean(explanationKey),
          optionComparison: resolveMultipleChoiceDuplicateDecisionByCandidates({
            content,
            options: normalizedOptions,
            candidates: effectiveExistingQuestion ? [effectiveExistingQuestion] : [],
          }).comparison || duplicateDecision.comparison || null,
        });

        if (!changedFields.length) {
          results.push({
            rowIndex,
            stt,
            status: 'skip',
            message: 'Đã tồn tại (trùng theo nội dung và đáp án), không có dữ liệu cần cập nhật nên bỏ qua.',
          });
          continue;
        }

        // Không cho phép nhiều dòng "xâu chuỗi" cập nhật cùng một bản ghi ảo trong preview.
        // Cách xử lý này giúp dữ liệu ổn định và tránh confirm bị lệch do phụ thuộc thứ tự dòng.
        if (isVirtualTarget) {
          results.push({
            rowIndex,
            stt,
            status: 'error',
            message: 'Nhiều dòng import đang hội tụ về cùng một câu hỏi sau khi chuẩn hóa. Vui lòng giữ lại một dòng đại diện.',
          });
          continue;
        }

        if (!explanationChanged) {
          payload.explanation = effectiveExistingQuestion.explanation || '';
        }
        if (!lawUpdatingChanged) {
          payload.isLawUpdating = Boolean(effectiveExistingQuestion.isLawUpdating);
        }
        if (!priorityChanged) {
          payload.isPriority = Boolean(effectiveExistingQuestion.isPriority);
        }

        const updateWarnings = [
          ...warnings,
          `Đã tồn tại (trùng theo nội dung và đáp án), sẽ cập nhật ${changedFields.join(' và ')} khi xác nhận.`,
        ];
        importQueue.push({
          rowIndex,
          stt,
          action: 'update',
          targetId: existingTargetId,
          decisionAction: duplicateDecision.action,
          payload,
          updateFields: {
            options: optionSetChanged,
            correctAnswer: correctOptionChanged,
            explanation: explanationChanged,
            isLawUpdating: lawUpdatingChanged,
            isPriority: priorityChanged,
          },
          // Lưu lại metadata đầu vào để confirm có thể xử lý idempotent khi dữ liệu đổi sau preview.
          inputMeta: {
            hasLawUpdatingInput,
            hasPriorityInput,
            hasExplanationInput: Boolean(explanationKey),
          },
        });
        const plannedUpdateCandidate = buildQuestionCandidateForImportMap({
          id: existingTargetId,
          payload,
          fallback: effectiveExistingQuestion,
          source: effectiveExistingQuestion?.source || (useApprovalData ? 'test' : 'production'),
          virtualCandidate: false,
        });
        if (plannedUpdateCandidate) {
          upsertCandidateListByContentKey(existingQuestionMap, plannedUpdateCandidate.contentKey, plannedUpdateCandidate);
        }
        seenRowFingerprints.add(rowFingerprint);
        if (existingTargetId) {
          seenUpdateTargetIds.add(existingTargetId);
        }
        results.push({
          rowIndex,
          stt,
          status: 'warning',
          message: updateWarnings.join(' '),
        });
        continue;
      }

      if (sameContentCandidates.length > 0) {
        warnings.push('Nội dung câu hỏi trùng nhưng bộ đáp án khác nhau nên sẽ tạo câu hỏi mới.');
      }

      importQueue.push({
        rowIndex,
        stt,
        action: 'create',
        targetId: '',
        payload,
        inputMeta: {
          hasLawUpdatingInput,
          hasPriorityInput,
          hasExplanationInput: Boolean(explanationKey),
        },
      });
      const plannedCreateCandidate = buildQuestionCandidateForImportMap({
        id: buildPreviewVirtualCandidateId(rowIndex),
        payload,
        source: useApprovalData ? 'test' : 'production',
        fallback: {
          existsInProduction: !useApprovalData,
          existsInTest: useApprovalData,
        },
        virtualCandidate: true,
      });
      if (plannedCreateCandidate) {
        upsertCandidateListByContentKey(existingQuestionMap, plannedCreateCandidate.contentKey, plannedCreateCandidate);
      }
      seenRowFingerprints.add(rowFingerprint);
      results.push({
        rowIndex,
        stt,
        status: warnings.length > 0 ? 'warning' : 'ok',
        message: warnings.length > 0 ? warnings.join(' ') : 'OK',
      });
    }

    const createReady = importQueue.filter((item) => item.action === 'create').length;
    const updateReady = importQueue.filter((item) => item.action === 'update').length;
    const summary = {
      total: results.length,
      valid: results.filter(item => item.status === 'ok').length,
      savable: importQueue.length,
      createReady,
      updateReady,
      warnings: results.filter(item => item.status === 'warning').length,
      skipped: results.filter(item => item.status === 'skip').length,
      errors: results.filter(item => item.status === 'error').length,
    };

    if (!persist) {
      return {
        summary,
        results,
        importQueue,
        category: sanitizedCategory,
        selectedSheet: selectedSheetName,
        availableSheets: sheetNames,
      };
    }



    let createdCount = 0;
    let updatedCount = 0;

    for (const item of importQueue) {
      const resultItem = results.find(
        (result) => result.rowIndex === item.rowIndex && (result.status === 'ok' || result.status === 'warning')
      );
      try {
        const payload = {
          ...item.payload,
          ...(editorInfo ? { lastEditedBy: editorInfo } : {}),
        };
        if (item.action === 'update') {
          const targetId = sanitizeId(item.targetId);
          if (!targetId) {
            const error = new Error('Thiếu targetId để cập nhật câu hỏi khi import.');
            error.status = 400;
            throw error;
          }
          // Dữ liệu đã qua bước phân loại preview, bỏ check trùng lần 2 để tránh lệch preview/confirm.
          await this.updateMultipleChoiceQuestion(
            sanitizedCategory,
            targetId,
            payload,
            editorInfo,
            { skipDuplicateValidation: true }
          );
          updatedCount += 1;
          if (resultItem) {
            resultItem.message = 'Đã cập nhật.';
          }
        } else {
          await this.createMultipleChoiceQuestion(sanitizedCategory, payload, editorInfo);
          createdCount += 1;
          if (resultItem) {
            resultItem.message = 'Đã tạo mới.';
          }
        }
      } catch (error) {
        if (resultItem) {
          resultItem.status = 'error';
          resultItem.message = error.message || 'Không thể xử lý câu hỏi import.';
        }
      }
    }

    const persistedSummary = {
      total: results.length,
      imported: createdCount + updatedCount,
      created: createdCount,
      updated: updatedCount,
      valid: results.filter(item => item.status === 'ok').length,
      savable: results.filter(item => item.status === 'ok' || item.status === 'warning').length,
      warnings: results.filter(item => item.status === 'warning').length,
      skipped: results.filter(item => item.status === 'skip').length,
      errors: results.filter(item => item.status === 'error').length,
    };

    return {
      summary: persistedSummary,
      results,
      importQueue,
      category: sanitizedCategory,
      selectedSheet: selectedSheetName,
      availableSheets: sheetNames,
    };
  },

  // Quét file import để người dùng xem trước
  async previewMultipleChoiceImportFromSpreadsheet(category, fileBuffer, sheetName = '', options = {}) {
    const scanResult = await this.importMultipleChoiceFromSpreadsheet(category, fileBuffer, null, {
      persist: false,
      sheetName,
      useApprovalData: Boolean(options?.useApprovalData),
    });

    const { previewId, expiresAt } = saveImportPreview({
      category: scanResult.category,
      importQueue: scanResult.importQueue,
      results: scanResult.results,
      selectedSheet: scanResult.selectedSheet || '',
      sourceFileName: sanitizeId(options?.sourceFileName),
    });

    return {
      previewId,
      expiresAt,
      category: scanResult.category,
      selectedSheet: scanResult.selectedSheet || '',
      sourceFileName: sanitizeId(options?.sourceFileName),
      availableSheets: scanResult.availableSheets || [],
      summary: scanResult.summary,
      results: scanResult.results,
    };
  },

  // Lấy metadata phiên quét import để tạo lô duyệt trước khi confirm.
  async getMultipleChoiceImportPreviewInfo(category, previewId) {
    const sanitizedCategory = sanitizeId(category);
    if (!sanitizedCategory) {
      const error = new Error('Thiếu thông tin danh mục câu hỏi.');
      error.status = 400;
      throw error;
    }

    const normalizedPreviewId = sanitizeId(previewId);
    if (!normalizedPreviewId) {
      const error = new Error('Thiếu mã phiên quét import.');
      error.status = 400;
      throw error;
    }

    const previewData = getImportPreview(normalizedPreviewId);
    if (!previewData) {
      const error = new Error('Phiên quét import không còn hiệu lực. Vui lòng quét lại file.');
      error.status = 404;
      throw error;
    }

    if (previewData.category !== sanitizedCategory) {
      const error = new Error('Danh mục xác nhận không khớp với phiên quét import.');
      error.status = 400;
      throw error;
    }

    const importQueue = Array.isArray(previewData.importQueue) ? previewData.importQueue : [];
    const results = Array.isArray(previewData.results) ? previewData.results : [];

    return {
      selectedSheet: sanitizeId(previewData.selectedSheet),
      sourceFileName: sanitizeId(previewData.sourceFileName),
      summary: {
        total: results.length,
        createCount: importQueue.filter((item) => item?.action !== 'update').length,
        updateCount: importQueue.filter((item) => item?.action === 'update').length,
        warningCount: results.filter((item) => item?.status === 'warning').length,
        errorCount: results.filter((item) => item?.status === 'error').length,
        skippedCount: results.filter((item) => item?.status === 'skip').length,
      },
    };
  },

  // Khởi tạo job xác nhận import chạy nền để tránh request confirm bị timeout (504).
  async startMultipleChoiceImportConfirmJob(category, previewId, confirmOptions = null) {
    const sanitizedCategory = sanitizeId(category);
    if (!sanitizedCategory) {
      const error = new Error('Thiếu thông tin danh mục câu hỏi.');
      error.status = 400;
      throw error;
    }

    const normalizedPreviewId = sanitizeId(previewId);
    if (!normalizedPreviewId) {
      const error = new Error('Thiếu mã phiên quét import.');
      error.status = 400;
      throw error;
    }

    const previewData = getImportPreview(normalizedPreviewId);
    if (!previewData) {
      const error = new Error('Phiên quét import không còn hiệu lực. Vui lòng quét lại file.');
      error.status = 404;
      throw error;
    }
    if (previewData.category !== sanitizedCategory) {
      const error = new Error('Danh mục xác nhận không khớp với phiên quét import.');
      error.status = 400;
      throw error;
    }

    cleanupExpiredImportConfirmJobs();
    const existingJobId = importConfirmJobByPreviewId.get(normalizedPreviewId);
    if (existingJobId) {
      const existingJob = importConfirmJobStore.get(existingJobId);
      if (
        existingJob &&
        (
          existingJob.status === IMPORT_CONFIRM_JOB_STATUS.PENDING
          || existingJob.status === IMPORT_CONFIRM_JOB_STATUS.RUNNING
        )
      ) {
        return buildImportConfirmJobResponse(existingJob);
      }
    }

    const normalizedConfirmOptions =
      confirmOptions &&
        typeof confirmOptions === 'object' &&
        (
          Object.prototype.hasOwnProperty.call(confirmOptions, 'mode') ||
          Object.prototype.hasOwnProperty.call(confirmOptions, 'persistHandler') ||
          Object.prototype.hasOwnProperty.call(confirmOptions, 'editorInfo') ||
          Object.prototype.hasOwnProperty.call(confirmOptions, 'onCompleted') ||
          Object.prototype.hasOwnProperty.call(confirmOptions, 'onFailed') ||
          Object.prototype.hasOwnProperty.call(confirmOptions, 'batch')
        )
        ? confirmOptions
        : { editorInfo: confirmOptions };

    const executionOptions = {
      mode: normalizedConfirmOptions?.mode,
      persistHandler: normalizedConfirmOptions?.persistHandler,
      editorInfo: normalizedConfirmOptions?.editorInfo,
      batch: normalizedConfirmOptions?.batch || null,
    };
    const onCompleted = typeof normalizedConfirmOptions?.onCompleted === 'function'
      ? normalizedConfirmOptions.onCompleted
      : null;
    const onFailed = typeof normalizedConfirmOptions?.onFailed === 'function'
      ? normalizedConfirmOptions.onFailed
      : null;
    const batch = normalizedConfirmOptions?.batch || null;

    const createdAt = Date.now();
    const jobId = randomUUID();
    const jobRecord = {
      jobId,
      category: sanitizedCategory,
      previewId: normalizedPreviewId,
      status: IMPORT_CONFIRM_JOB_STATUS.PENDING,
      createdAt,
      startedAt: null,
      finishedAt: null,
      expiresAt: createdAt + IMPORT_CONFIRM_JOB_TTL_MS,
      batch,
      result: null,
      error: null,
    };

    importConfirmJobStore.set(jobId, jobRecord);
    importConfirmJobByPreviewId.set(normalizedPreviewId, jobId);

    setImmediate(async () => {
      const runningJob = importConfirmJobStore.get(jobId);
      if (!runningJob) return;

      runningJob.status = IMPORT_CONFIRM_JOB_STATUS.RUNNING;
      runningJob.startedAt = Date.now();
      runningJob.expiresAt = runningJob.startedAt + IMPORT_CONFIRM_JOB_TTL_MS;

      try {
        const confirmResult = await this.confirmMultipleChoiceImportFromSpreadsheet(
          sanitizedCategory,
          normalizedPreviewId,
          executionOptions
        );

        const finalResult = onCompleted
          ? (await onCompleted(confirmResult)) || confirmResult
          : confirmResult;

        const completedAt = Date.now();
        runningJob.status = IMPORT_CONFIRM_JOB_STATUS.COMPLETED;
        runningJob.finishedAt = completedAt;
        runningJob.expiresAt = completedAt + IMPORT_CONFIRM_JOB_TTL_MS;
        runningJob.result = finalResult;
        runningJob.error = null;
      } catch (error) {
        if (onFailed) {
          try {
            await onFailed(error);
          } catch {
            // Không chặn luồng trả trạng thái failed nếu callback dọn dẹp gặp lỗi.
          }
        }

        const failedAt = Date.now();
        runningJob.status = IMPORT_CONFIRM_JOB_STATUS.FAILED;
        runningJob.finishedAt = failedAt;
        runningJob.expiresAt = failedAt + IMPORT_CONFIRM_JOB_TTL_MS;
        runningJob.error = {
          message: error?.message || 'Xác nhận import thất bại.',
          status: Number.isInteger(error?.status) ? error.status : 500,
        };
      }
    });

    return buildImportConfirmJobResponse(jobRecord);
  },

  // Lấy trạng thái job xác nhận import để frontend polling.
  async getMultipleChoiceImportConfirmJobStatus(category, jobId) {
    const sanitizedCategory = sanitizeId(category);
    if (!sanitizedCategory) {
      const error = new Error('Thiếu thông tin danh mục câu hỏi.');
      error.status = 400;
      throw error;
    }

    const normalizedJobId = sanitizeId(jobId);
    if (!normalizedJobId) {
      const error = new Error('Thiếu mã job xác nhận import.');
      error.status = 400;
      throw error;
    }

    const job = getImportConfirmJob(normalizedJobId);
    if (!job) {
      const error = new Error('Không tìm thấy job xác nhận import hoặc job đã hết hạn.');
      error.status = 404;
      throw error;
    }
    if (sanitizeId(job.category) !== sanitizedCategory) {
      const error = new Error('Danh mục không khớp với job xác nhận import.');
      error.status = 400;
      throw error;
    }

    return buildImportConfirmJobResponse(job);
  },

  // Xác nhận lưu các câu hỏi hợp lệ từ phiên quét
  async confirmMultipleChoiceImportFromSpreadsheet(category, previewId, confirmOptions = null) {
    const sanitizedCategory = sanitizeId(category);
    if (!sanitizedCategory) {
      const error = new Error('Thiếu thông tin danh mục câu hỏi.');
      error.status = 400;
      throw error;
    }

    const normalizedPreviewId = sanitizeId(previewId);
    if (!normalizedPreviewId) {
      const error = new Error('Thiếu mã phiên quét import.');
      error.status = 400;
      throw error;
    }

    const previewData = getImportPreview(normalizedPreviewId);
    if (!previewData) {
      const error = new Error('Phiên quét import không còn hiệu lực. Vui lòng quét lại file.');
      error.status = 404;
      throw error;
    }

    if (previewData.category !== sanitizedCategory) {
      const error = new Error('Danh mục xác nhận không khớp với phiên quét import.');
      error.status = 400;
      throw error;
    }

    const normalizedConfirmOptions =
      confirmOptions &&
        typeof confirmOptions === 'object' &&
        (
          Object.prototype.hasOwnProperty.call(confirmOptions, 'mode') ||
          Object.prototype.hasOwnProperty.call(confirmOptions, 'persistHandler') ||
          Object.prototype.hasOwnProperty.call(confirmOptions, 'editorInfo')
        )
        ? confirmOptions
        : { editorInfo: confirmOptions };
    const mode = normalizedConfirmOptions?.mode === 'approval_queue' ? 'approval_queue' : 'direct';
    const persistHandler = typeof normalizedConfirmOptions?.persistHandler === 'function'
      ? normalizedConfirmOptions.persistHandler
      : null;
    const editorInfo = normalizedConfirmOptions?.editorInfo || null;
    const currentBatchId = sanitizeId(normalizedConfirmOptions?.batch?.batchId);

    if (mode === 'approval_queue' && !persistHandler) {
      const error = new Error('Thiếu hàm xử lý lưu hàng chờ duyệt import.');
      error.status = 500;
      throw error;
    }

    // Với request import cùng batch, không tự chặn lẫn nhau ở bước confirm.
    const isBlockingPendingRequest = (pendingRequest) => {
      if (!pendingRequest) return false;
      const pendingBatchId = sanitizeId(pendingRequest?.batchId);
      if (currentBatchId && pendingBatchId && pendingBatchId === currentBatchId) {
        return false;
      }
      return true;
    };

    // Dùng metadata từ preview để giữ thông điệp cập nhật ổn định giữa preview và confirm.
    const buildChangedFieldsFromPreviewMeta = (updateFields = {}) => {
      const changedFields = [];
      if (updateFields?.options) changedFields.push('danh sách đáp án');
      if (updateFields?.correctAnswer) changedFields.push('đáp án đúng');
      if (updateFields?.explanation) changedFields.push('giải thích');
      if (updateFields?.isLawUpdating) changedFields.push('sửa đổi');
      if (updateFields?.isPriority) changedFields.push('ưu tiên');
      return changedFields;
    };

    const results = Array.isArray(previewData.results)
      ? previewData.results.map((item) => ({ ...item }))
      : [];
    const resultByRowIndex = new Map(results.map((item) => [item.rowIndex, item]));
    const existingQuestionMap = await buildExistingQuestionMapForImportCompare(sanitizedCategory, {
      // Xác nhận import phải đối chiếu cả test + production để tránh lệch trạng thái so với preview.
      useApprovalData: mode === 'approval_queue',
    });
    // Re-check theo request đang chờ duyệt để chặn gửi lặp khi người dùng bấm xác nhận nhiều lần.
    const pendingRequestIndex = mode === 'approval_queue'
      ? await buildPendingQuestionRequestIndex(sanitizedCategory)
      : createEmptyPendingQuestionRequestIndex();
    const seenRowFingerprintsInConfirm = new Set();
    const seenUpdateTargetIdsInConfirm = new Set();

    let importedCount = 0;
    let createdCount = 0;
    let updatedCount = 0;
    let queuedCount = 0;

    for (const item of previewData.importQueue || []) {
      const resultItem = resultByRowIndex.get(item.rowIndex);
      const previewAction = item?.action === 'update' ? 'update' : 'create';
      const payload = {
        ...item.payload,
        options: sanitizeMultipleChoiceOptions(item?.payload?.options),
        ...(editorInfo ? { lastEditedBy: editorInfo } : {}),
      };
      const duplicateKey = buildMultipleChoiceDuplicateKey(payload.content, payload.options);

      if (!duplicateKey) {
        if (resultItem) {
          resultItem.status = 'error';
          resultItem.message = 'Dữ liệu câu hỏi không hợp lệ khi xác nhận import.';
        }
        continue;
      }

      const incomingOptionState = buildOptionStateForCompare(payload.options);
      const rowFingerprint = `${duplicateKey}::${incomingOptionState.textSignature}::${incomingOptionState.correctSignature}`;
      if (seenRowFingerprintsInConfirm.has(rowFingerprint)) {
        if (resultItem) {
          resultItem.status = 'error';
          resultItem.message = 'Câu hỏi bị trùng trong phiên xác nhận import.';
        }
        continue;
      }

      if (mode === 'approval_queue') {
        const previewTargetId = sanitizeId(item?.targetId);
        const resolvedUpdateTargetId = previewAction === 'update'
          ? sanitizeId(
            resolveImportCandidateByContentKey({
              existingQuestionMap,
              duplicateKey,
              payload,
              preferredTargetId: previewTargetId,
              requireTestTarget: true,
            })?.id
          )
          : '';
        const blockingPendingRequest = (
          pendingRequestIndex.byDuplicateKey.get(duplicateKey)
          || (previewAction === 'update' && resolvedUpdateTargetId
            ? pendingRequestIndex.byTargetId.get(resolvedUpdateTargetId)
            : null)
        );
        if (isBlockingPendingRequest(blockingPendingRequest)) {
          if (resultItem) {
            resultItem.status = 'skip';
            resultItem.message = buildPendingRequestBlockedMessage(blockingPendingRequest);
          }
          seenRowFingerprintsInConfirm.add(rowFingerprint);
          continue;
        }

        if (
          previewAction === 'update'
          && resolvedUpdateTargetId
          && seenUpdateTargetIdsInConfirm.has(resolvedUpdateTargetId)
        ) {
          if (resultItem) {
            resultItem.status = 'error';
            resultItem.message = 'Nhiều dòng import đang cùng cập nhật một câu hỏi hiện có.';
          }
          continue;
        }

        try {
          if (previewAction === 'update') {
            if (!resolvedUpdateTargetId) {
              const error = new Error('Thiếu targetId để cập nhật câu hỏi khi xác nhận import.');
              error.status = 400;
              throw error;
            }

            await persistHandler({
              operation: 'UPDATE',
              targetId: resolvedUpdateTargetId,
              payload,
              rowIndex: item.rowIndex,
              stt: item.stt,
            });
            queuedCount += 1;
            updatedCount += 1;
            pendingRequestIndex.byDuplicateKey.set(duplicateKey, {
              requestId: '',
              operation: CHANGE_OPERATION.UPDATE,
              targetId: resolvedUpdateTargetId,
              batchId: currentBatchId,
            });
            pendingRequestIndex.byTargetId.set(resolvedUpdateTargetId, {
              requestId: '',
              operation: CHANGE_OPERATION.UPDATE,
              targetId: resolvedUpdateTargetId,
              batchId: currentBatchId,
            });
            seenUpdateTargetIdsInConfirm.add(resolvedUpdateTargetId);

            if (resultItem) {
              const changedFields = buildChangedFieldsFromPreviewMeta(item?.updateFields);
              const suffix = changedFields.length > 0 ? ` ${changedFields.join(' và ')}` : '';
              resultItem.message = `Đã gửi duyệt cập nhật${suffix}`;
            }
          } else {
            await persistHandler({
              operation: 'CREATE',
              targetId: '',
              payload,
              rowIndex: item.rowIndex,
              stt: item.stt,
            });
            queuedCount += 1;
            createdCount += 1;
            pendingRequestIndex.byDuplicateKey.set(duplicateKey, {
              requestId: '',
              operation: CHANGE_OPERATION.CREATE,
              targetId: '',
              batchId: currentBatchId,
            });
            if (resultItem) {
              resultItem.message = 'Đã gửi duyệt tạo mới';
            }
          }

          seenRowFingerprintsInConfirm.add(rowFingerprint);
        } catch (error) {
          if (resultItem) {
            resultItem.status = 'error';
            resultItem.message = error.message || 'Không thể xử lý câu hỏi import.';
          }
        }

        continue;
      }

      const duplicateDecision = resolveMultipleChoiceDuplicateDecisionByMap({
        content: payload.content,
        options: payload.options,
        existingQuestionMap,
      });
      const existingQuestion = duplicateDecision.matchedCandidate || null;
      const existingTargetId = sanitizeId(existingQuestion?.id);
      const resolvedTargetIdForPendingCheck = sanitizeId(
        previewAction === 'update' ? (item?.targetId || existingTargetId) : existingTargetId
      );
      const blockingPendingRequest = mode === 'approval_queue'
        ? (
          pendingRequestIndex.byDuplicateKey.get(duplicateKey)
          || (resolvedTargetIdForPendingCheck
            ? pendingRequestIndex.byTargetId.get(resolvedTargetIdForPendingCheck)
            : null)
        )
        : null;
      if (isBlockingPendingRequest(blockingPendingRequest)) {
        if (resultItem) {
          resultItem.status = 'skip';
          resultItem.message = buildPendingRequestBlockedMessage(blockingPendingRequest);
        }
        seenRowFingerprintsInConfirm.add(rowFingerprint);
        continue;
      }
      // Ưu tiên metadata từ preview để giữ đúng ý nghĩa "người dùng có nhập hay không".
      // Fallback sang updateFields để không làm vỡ các phiên preview cũ chưa có inputMeta mới.
      const hasLawUpdatingInput = Boolean(item?.inputMeta?.hasLawUpdatingInput || item?.updateFields?.isLawUpdating);
      const hasPriorityInput = Boolean(item?.inputMeta?.hasPriorityInput || item?.updateFields?.isPriority);
      const hasExplanationInput = Boolean(item?.inputMeta?.hasExplanationInput || item?.updateFields?.explanation);
      const normalizedLawUpdating = Boolean(payload.isLawUpdating);
      const normalizedPriority = Boolean(payload.isPriority);

      let action = previewAction;
      let resolvedUpdateTargetId = '';
      let changedFields = [];
      let explanationChanged = false;
      let lawUpdatingChanged = false;
      let priorityChanged = false;

      // Đồng bộ hành vi confirm với preview:
      // nếu preview đánh dấu CREATE nhưng lúc confirm đã có bản ghi trùng thì tự chuyển sang UPDATE/SKIP.
      if (existingQuestion) {
        if (existingTargetId && seenUpdateTargetIdsInConfirm.has(existingTargetId)) {
          if (resultItem) {
            resultItem.status = 'error';
            resultItem.message = 'Nhiều dòng import đang cùng cập nhật một câu hỏi hiện có.';
          }
          continue;
        }

        if (mode === 'approval_queue' && existingQuestion.existsInProduction && !existingQuestion.existsInTest) {
          if (resultItem) {
            resultItem.status = 'skip';
            resultItem.message = 'Đã tồn tại trên production nhưng chưa đồng bộ sang server test, tạm thời bỏ qua.';
          }
          seenRowFingerprintsInConfirm.add(rowFingerprint);
          continue;
        }

        const decision = getExistingQuestionChangeDecision({
          existingQuestion,
          explanation: payload.explanation || '',
          isLawUpdating: normalizedLawUpdating,
          isPriority: normalizedPriority,
          hasLawUpdatingInput,
          hasPriorityInput,
          hasExplanationInput,
          optionComparison: duplicateDecision.comparison || null,
        });
        explanationChanged = decision.explanationChanged;
        lawUpdatingChanged = decision.lawUpdatingChanged;
        priorityChanged = decision.priorityChanged;
        changedFields = decision.changedFields;

        if (action === 'create') {
          if (!changedFields.length) {
            if (resultItem) {
              resultItem.status = 'skip';
              resultItem.message = 'Đã tồn tại (trùng theo nội dung và đáp án), không có dữ liệu cần cập nhật nên bỏ qua.';
            }
            seenRowFingerprintsInConfirm.add(rowFingerprint);
            continue;
          }
          action = 'update';
          resolvedUpdateTargetId = existingTargetId;
        }
      }

      try {
        if (action === 'update') {
          const targetId = sanitizeId(
            item?.targetId
            || resolvedUpdateTargetId
            || (mode === 'approval_queue' && existingQuestion?.existsInTest ? existingTargetId : '')
            || (mode !== 'approval_queue' ? existingTargetId : '')
          );
          if (!targetId) {
            const error = new Error(
              mode === 'approval_queue' && existingQuestion?.existsInProduction && !existingQuestion?.existsInTest
                ? 'Không thể cập nhật: câu hỏi đã có trên production nhưng chưa có trên server test.'
                : 'Không tìm thấy câu hỏi đích để cập nhật khi xác nhận import.'
            );
            error.status = mode === 'approval_queue' ? 409 : 404;
            throw error;
          }

          if (!changedFields.length && existingQuestion) {
            const decision = getExistingQuestionChangeDecision({
              existingQuestion,
              explanation: payload.explanation || '',
              isLawUpdating: normalizedLawUpdating,
              isPriority: normalizedPriority,
              hasLawUpdatingInput,
              hasPriorityInput,
              hasExplanationInput,
              optionComparison: duplicateDecision.comparison || null,
            });
            explanationChanged = decision.explanationChanged;
            lawUpdatingChanged = decision.lawUpdatingChanged;
            priorityChanged = decision.priorityChanged;
            changedFields = decision.changedFields;
          }

          if (existingQuestion && !changedFields.length) {
            if (resultItem) {
              resultItem.status = 'skip';
              resultItem.message = 'Dữ liệu cập nhật đã trùng với hiện tại, bỏ qua cập nhật.';
            }
            seenRowFingerprintsInConfirm.add(rowFingerprint);
            continue;
          }

          // Nếu preview ban đầu là CREATE nhưng confirm chuyển thành UPDATE thì phải đổi trạng thái
          // để summary/UI phản ánh đúng đây là ca cập nhật.
          if (resultItem && previewAction === 'create' && resultItem.status === 'ok') {
            resultItem.status = 'warning';
          }

          if (!explanationChanged && existingQuestion) {
            payload.explanation = existingQuestion.explanation || '';
          }
          if (!lawUpdatingChanged && existingQuestion) {
            payload.isLawUpdating = Boolean(existingQuestion.isLawUpdating);
          }
          if (!priorityChanged && existingQuestion) {
            payload.isPriority = Boolean(existingQuestion.isPriority);
          }

          if (mode === 'approval_queue') {
            await persistHandler({
              operation: 'UPDATE',
              targetId,
              payload,
              rowIndex: item.rowIndex,
              stt: item.stt,
            });
            queuedCount += 1;
            updatedCount += 1;
            pendingRequestIndex.byDuplicateKey.set(duplicateKey, {
              requestId: '',
              operation: CHANGE_OPERATION.UPDATE,
              targetId,
              batchId: currentBatchId,
            });
            pendingRequestIndex.byTargetId.set(targetId, {
              requestId: '',
              operation: CHANGE_OPERATION.UPDATE,
              targetId,
              batchId: currentBatchId,
            });
          } else {
            // Dữ liệu đã qua bước phân loại preview, bỏ check trùng lần 2 để giữ tính nhất quán.
            await this.updateMultipleChoiceQuestion(
              sanitizedCategory,
              targetId,
              payload,
              editorInfo,
              { skipDuplicateValidation: true }
            );
            importedCount += 1;
            updatedCount += 1;
          }

          const updatedCandidate = buildQuestionCandidateForImportMap({
            id: targetId,
            payload,
            fallback: existingQuestion,
            source: existingQuestion?.source || (mode === 'approval_queue' ? 'test' : 'production'),
          });
          if (updatedCandidate) {
            upsertCandidateListByContentKey(existingQuestionMap, updatedCandidate.contentKey, updatedCandidate);
          }
          seenRowFingerprintsInConfirm.add(rowFingerprint);
          seenUpdateTargetIdsInConfirm.add(targetId);
          if (resultItem) {
            const suffix = changedFields.length > 0 ? ` ${changedFields.join(' và ')}` : '';
            resultItem.message = mode === 'approval_queue' ? `Đã gửi duyệt cập nhật${suffix}` : `Đã cập nhật${suffix}`;
          }
        } else {
          if (existingQuestion) {
            if (resultItem) {
              resultItem.status = 'error';
              resultItem.message =
                mode === 'approval_queue' && existingQuestion.existsInProduction && !existingQuestion.existsInTest
                  ? 'Câu hỏi đã tồn tại trên production nhưng chưa đồng bộ sang server test (trùng theo nội dung và đáp án).'
                  : 'Câu hỏi trắc nghiệm đã tồn tại (trùng theo nội dung và đáp án).';
            }
            continue;
          }

          if (mode === 'approval_queue') {
            await persistHandler({
              operation: 'CREATE',
              targetId: '',
              payload,
              rowIndex: item.rowIndex,
              stt: item.stt,
            });
            queuedCount += 1;
            createdCount += 1;
            pendingRequestIndex.byDuplicateKey.set(duplicateKey, {
              requestId: '',
              operation: CHANGE_OPERATION.CREATE,
              targetId: '',
              batchId: currentBatchId,
            });
          } else {
            const createdQuestion = await this.createMultipleChoiceQuestion(sanitizedCategory, payload, editorInfo);
            importedCount += 1;
            createdCount += 1;
            const createdCandidate = buildQuestionCandidateForImportMap({
              id: sanitizeId(createdQuestion?.id),
              payload,
              source: 'production',
            });
            if (createdCandidate) {
              upsertCandidateListByContentKey(existingQuestionMap, createdCandidate.contentKey, createdCandidate);
            }
          }
          seenRowFingerprintsInConfirm.add(rowFingerprint);
          if (resultItem) {
            resultItem.message = mode === 'approval_queue' ? 'Đã gửi duyệt tạo mới' : 'Đã lưu';
          }
        }
      } catch (error) {
        if (resultItem) {
          resultItem.status = 'error';
          resultItem.message = error.message || 'Không thể xử lý câu hỏi import.';
        }
      }
    }

    removeImportPreview(normalizedPreviewId);

    const summary = {
      total: results.length,
      imported: importedCount,
      created: createdCount,
      updated: updatedCount,
      queued: queuedCount,
      valid: results.filter((item) => item.status === 'ok').length,
      savable: results.filter((item) => item.status === 'ok' || item.status === 'warning').length,
      warnings: results.filter((item) => item.status === 'warning').length,
      skipped: results.filter((item) => item.status === 'skip').length,
      errors: results.filter((item) => item.status === 'error').length,
    };

    return {
      summary,
      results,
      selectedSheet: sanitizeId(previewData.selectedSheet),
      sourceFileName: sanitizeId(previewData.sourceFileName),
    };
  },

};

export default questionService;
