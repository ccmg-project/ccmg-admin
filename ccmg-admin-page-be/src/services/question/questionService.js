import Question from '../../models/Question.js';
import Exam from '../../models/Exam.js';
import ExamHistory from '../../models/ExamHistory.js';
import Dictionary from '../../models/Dictionary.js';
import mongoose from 'mongoose';
import {
  capitalizeFirstCharacter,
  normalizeExplanationText,
  normalizeQuestionContent,
} from '../../utils/textSanitizer.js';
import { decodeTextWithAnnotationMarkup } from '../../utils/annotationMarkup.js';
import {
  CHANGE_OPERATION,
} from '../../models/ChangeRequest.js';
import {
  sanitizeId,
  parseTopicNumber,
  normalizeQuestionCategory,
  assertTopicNumberAllowedForCategory,
  parseQuestionStatus,
  QUESTION_STATUS,
  QUESTION_STATUS_VALUES,
} from './core/questionSharedService.js';
import {
  DUPLICATE_ACTION,
  buildMultipleChoiceDuplicateKey,
  buildQuestionCandidateForDuplicateCompare,
  resolveMultipleChoiceDuplicateDecisionByCandidates,
  buildExistingQuestionMapForImportCompare,
  createEmptyPendingQuestionRequestIndex,
  buildPendingQuestionRequestIndex,
  sanitizeMultipleChoiceOptions,
  buildOptionStateForCompare,
  normalizeExplanationForCompare,
  getCandidateListByContentKey,
  resolveImportCandidateByContentKey,
  resolveMultipleChoiceDuplicateDecisionByMap,
  getExistingQuestionChangeDecision,
  buildQuestionCandidateForImportMap,
  upsertCandidateListByContentKey,
  buildPendingRequestBlockedMessage,
} from './core/questionDuplicateService.js';
import {
  saveImportPreview,
  getImportPreview,
  removeImportPreview,
  findImportConfirmJob,
  findActiveImportConfirmJobByPreviewId,
  createImportConfirmJob,
  markImportConfirmJobRunning,
  markImportConfirmJobCompleted,
  markImportConfirmJobFailed,
  buildImportConfirmJobResponse,
  parseMultipleChoiceImportWorkbook,
  buildMultipleChoiceImportPreviewData,
  buildMultipleChoiceImportPreviewInfo,
  buildMultipleChoiceImportConfirmSummary,
  buildMultipleChoiceImportScanSummary,
  buildMultipleChoiceImportPersistSummary,
  normalizeQuestionImportConfirmOptions,
  requireQuestionImportCategory,
  requireQuestionImportFileBuffer,
  processMultipleChoiceImportConfirmQueue,
  persistMultipleChoiceImportQueue,
  requireQuestionImportPreview,
  requireQuestionImportConfirmJob,
} from './import/questionImportService.js';
import {
  buildImportTemplateWorkbookBuffer,
  buildMultipleChoiceExportWorkbookBuffer,
} from './export/questionSpreadsheetExportService.js';
import { mergeMissingQuestionAudioKeys } from '../../utils/questionAudioPayload.js';
import {
  sanitizeAnnotations,
  mapFirestoreDoc,
  buildStoredMultipleChoicePayload,
  normalizeDictionaryAutoAnnotationSnapshot,
  buildAutoAnnotationsFromDictionarySnapshot,
} from './core/questionAnnotationService.js';
import { deleteS3ObjectByKey, listS3ObjectKeysByPrefix, extractS3KeyFromUrl } from '../storage/s3StorageService.js';
import {
  createBulkActionJob,
  findBulkActionJob,
  markBulkActionJobRunning,
  markBulkActionJobCompleted,
  markBulkActionJobFailed,
  buildBulkActionJobResponse,
} from '../common/bulkActionJobStoreService.js';
const IMPORT_TEMPLATE_FILE_NAME = 'import_qbroker_template.xlsx';
const EXPORT_FILE_NAME = 'export_qbroker_questions.xlsx';
const BULK_QUESTION_JOB_MODULE = 'question';

const throwBadRequestError = (message) => {
  const error = new Error(message);
  error.status = 400;
  throw error;
};

const throwNotFoundError = (message) => {
  const error = new Error(message);
  error.status = 404;
  throw error;
};

const throwConflictError = (message) => {
  const error = new Error(message);
  error.status = 409;
  throw error;
};

// Chuẩn hóa và kiểm tra payload câu hỏi để luồng tạo/cập nhật dùng chung một quy tắc.
const buildQuestionAnnotationSources = ({
  content = '',
  explanation = '',
  options = [],
}) => ({
  content,
  explanation,
  options: (Array.isArray(options) ? options : []).map((item) => item?.text || ''),
});

// Tải snapshot thuật ngữ bật auto-annotate để dùng chung cho một vòng xử lý.
const loadQuestionAutoAnnotationSnapshot = async () => {
  const dictionaries = await Dictionary.find(
    { autoAnnotateEnabled: true },
    '_id term'
  ).lean();

  return normalizeDictionaryAutoAnnotationSnapshot(
    dictionaries.map((item) => ({
      dictionaryId: sanitizeId(item?._id),
      term: item?.term || '',
    }))
  );
};

const resolveQuestionAutoAnnotationSnapshot = async (snapshot = null) => {
  if (Array.isArray(snapshot)) {
    return normalizeDictionaryAutoAnnotationSnapshot(snapshot);
  }

  return loadQuestionAutoAnnotationSnapshot();
};

const buildNormalizedMultipleChoicePayload = ({
  preparedPayload,
  payload,
  sanitizedCategory = '',
}) => {
  const normalizedPayload = {
    content: preparedPayload.normalizedContent,
    options: preparedPayload.sanitizedOptions,
    annotations: preparedPayload.sanitizedAnnotations,
    explanation: preparedPayload.normalizedExplanation,
    isLawUpdating: Boolean(payload.isLawUpdating),
    isPriority: Boolean(payload.isPriority),
    youtubeUrl: payload.youtubeUrl || '',
    audioKey: payload.audioKey || '',
    topicNumber: preparedPayload.topicNumber,
  };
  if (preparedPayload.status !== undefined) {
    normalizedPayload.status = preparedPayload.status;
  }

  if (sanitizedCategory) {
    normalizedPayload.category = sanitizedCategory;
  }

  return normalizedPayload;
};

// Chuẩn hóa danh sách đáp án về cùng cấu trúc để so sánh thay đổi giữa trước/sau cập nhật.
const normalizeMultipleChoiceOptionsForCompare = (options = []) => (
  sanitizeMultipleChoiceOptions(options).map((option, index) => {
    const key = sanitizeId(option?.key || option?.label || String.fromCharCode(65 + index)).toUpperCase();
    return {
      _id: sanitizeId(option?._id || option?.id || option?.optionId),
      key,
      text: option?.text || '',
      isCorrect: Boolean(option?.isCorrect),
      // Theo dõi thay đổi audio của từng đáp án để hệ thống không bỏ sót cập nhật giọng đọc.
      audioKey: sanitizeId(option?.audioKey),
    };
  })
);

// Chuẩn hóa annotations về định dạng ổn định để kiểm tra thay đổi thực tế.
const normalizeMultipleChoiceAnnotationsForCompare = ({
  annotations = [],
  content = '',
  explanation = '',
  options = [],
}) => {
  const normalizedOptions = normalizeMultipleChoiceOptionsForCompare(options);
  const normalizedAnnotations = sanitizeAnnotations(annotations, {
    content,
    explanation,
    options: normalizedOptions.map((item) => item.text),
  });

  return normalizedAnnotations.map((item) => ({
    field: item.field,
    optionIndex: item.field === 'option' ? Number(item.optionIndex) : null,
    startIndex: Number(item.startIndex),
    endIndex: Number(item.endIndex),
    dictionaryId: sanitizeId(item.dictionaryId),
    term: normalizeQuestionContent(item.term).toLowerCase(),
  }));
};

// Tạo snapshot so sánh để chỉ phát hiện thay đổi nghiệp vụ, bỏ qua metadata như updatedAt/lastEditedBy.
const buildMultipleChoiceComparableSnapshot = ({
  category = '',
  topicNumber = null,
  content = '',
  options = [],
  explanation = '',
  youtubeUrl = '',
  audioKey = '',
  status = QUESTION_STATUS.ACTIVE,
  isLawUpdating = false,
  isPriority = false,
  annotations = [],
}) => {
  const normalizedContent = capitalizeFirstCharacter(normalizeQuestionContent(content));
  const normalizedOptions = normalizeMultipleChoiceOptionsForCompare(options);
  const normalizedExplanation = normalizeExplanationText(explanation);

  return {
    category: sanitizeId(category).toUpperCase(),
    topicNumber: parseTopicNumber(topicNumber),
    content: normalizedContent,
    options: normalizedOptions,
    explanation: normalizedExplanation,
    youtubeUrl: sanitizeId(youtubeUrl),
    audioKey: sanitizeId(audioKey),
    status: parseQuestionStatus(status, { defaultValue: QUESTION_STATUS.ACTIVE }) || QUESTION_STATUS.ACTIVE,
    isLawUpdating: Boolean(isLawUpdating),
    isPriority: Boolean(isPriority),
    annotations: normalizeMultipleChoiceAnnotationsForCompare({
      annotations,
      content: normalizedContent,
      explanation: normalizedExplanation,
      options: normalizedOptions,
    }),
  };
};

// Trả về danh sách field thay đổi để quyết định có cho phép lưu/update hay không.
const detectMultipleChoiceChangedFields = (beforeSnapshot, afterSnapshot) => {
  const changedFields = [];
  if (beforeSnapshot.category !== afterSnapshot.category) changedFields.push('lĩnh vực kiến thức');
  if ((beforeSnapshot.topicNumber ?? null) !== (afterSnapshot.topicNumber ?? null)) changedFields.push('chuyên đề');
  if (beforeSnapshot.content !== afterSnapshot.content) changedFields.push('nội dung câu hỏi');
  if (JSON.stringify(beforeSnapshot.options) !== JSON.stringify(afterSnapshot.options)) changedFields.push('danh sách đáp án');
  if (beforeSnapshot.explanation !== afterSnapshot.explanation) changedFields.push('giải thích');
  if (beforeSnapshot.youtubeUrl !== afterSnapshot.youtubeUrl) changedFields.push('video tham khảo');
  if (beforeSnapshot.audioKey !== afterSnapshot.audioKey) changedFields.push('audio câu hỏi');
  if (beforeSnapshot.status !== afterSnapshot.status) changedFields.push('trạng thái');
  if (beforeSnapshot.isLawUpdating !== afterSnapshot.isLawUpdating) changedFields.push('sửa đổi');
  if (beforeSnapshot.isPriority !== afterSnapshot.isPriority) changedFields.push('ưu tiên');
  if (JSON.stringify(beforeSnapshot.annotations) !== JSON.stringify(afterSnapshot.annotations)) changedFields.push('chú thích');
  return changedFields;
};

// Kiểm tra marker commit voice trong payload để nhận diện submit tái tạo audio.
// Marker có giá trị khi frontend đã tạo job voice mới và chuẩn bị commit trong lần lưu này.
const hasVoiceCommitMarker = (payload = {}) => String(payload?.voiceCommitMarker || '').trim().length > 0;

// Chuẩn bị payload update và kiểm tra trước khi lưu/queue duyệt để chặn trường hợp bấm lưu nhưng không đổi dữ liệu.
const prepareMultipleChoiceUpdatePayloadWithChangeGuard = async ({
  category,
  questionId,
  payload,
  dictionarySnapshot = null,
  omitStatusWhenMissingInput = false,
}) => {
  const sanitizedCategory = sanitizeId(category);
  const sanitizedQuestionId = sanitizeId(questionId);
  const existingQuestionDoc = await Question.findById(sanitizedQuestionId);
  if (!existingQuestionDoc) {
    throwNotFoundError('Không tìm thấy câu hỏi.');
  }

  const mappedExistingQuestion = mapFirestoreDoc(existingQuestionDoc);
  const fallbackStatus = parseQuestionStatus(mappedExistingQuestion?.status, {
    defaultValue: QUESTION_STATUS.ACTIVE,
  }) || QUESTION_STATUS.ACTIVE;

  // Giữ lại audioKey hiện có nếu client chỉ gửi phần nội dung cần cập nhật.
  const payloadWithPreservedAudio = mergeMissingQuestionAudioKeys(
    payload,
    existingQuestionDoc,
    { extractS3KeyFromUrl }
  );
  const preparedPayload = await prepareMultipleChoiceQuestionPayload(payloadWithPreservedAudio, {
    dictionarySnapshot,
    fallbackStatus,
    category: sanitizedCategory,
    omitStatusWhenMissingInput,
  });
  const normalizedPayload = buildNormalizedMultipleChoicePayload({
    preparedPayload,
    payload: payloadWithPreservedAudio,
    sanitizedCategory,
  });

  const beforeSnapshot = buildMultipleChoiceComparableSnapshot(mappedExistingQuestion);
  const normalizedPayloadForCompare = preparedPayload.status === undefined
    ? { ...normalizedPayload, status: fallbackStatus }
    : normalizedPayload;
  const afterSnapshot = buildMultipleChoiceComparableSnapshot(normalizedPayloadForCompare);
  const changedFields = detectMultipleChoiceChangedFields(beforeSnapshot, afterSnapshot);
  // Trường hợp tái tạo audio nhưng vẫn dùng cùng audioKey (ghi đè file cùng key):
  // thêm cờ thay đổi nghiệp vụ để không chặn nhầm bởi guard "không thay đổi".
  if (changedFields.length === 0 && hasVoiceCommitMarker(payload)) {
    changedFields.push('audio câu hỏi');
  }

  return {
    sanitizedCategory,
    sanitizedQuestionId,
    existingQuestionDoc,
    preparedPayload,
    normalizedPayload,
    changedFields,
    payloadWithPreservedAudio,
  };
};

// Chỉ cho phép lưu khi có thay đổi nghiệp vụ thực sự, không tính metadata hệ thống.
const ensureMultipleChoiceHasBusinessChanges = (changedFields = []) => {
  if (Array.isArray(changedFields) && changedFields.length > 0) {
    return;
  }

  throwConflictError('Không phát hiện thay đổi nội dung câu hỏi. Vui lòng chỉnh sửa trước khi lưu.');
};

// Thu thập toàn bộ audioKey của câu hỏi và từng đáp án để phục vụ so sánh trước/sau cập nhật.
// Ưu tiên audioKey mới; chỉ fallback sang voiceUrl khi audioKey chưa tồn tại.
const collectQuestionAudioKeys = (questionData = {}) => {
  const keySet = new Set();
  const pushKey = (value) => {
    const normalizedKey = sanitizeId(value);
    if (normalizedKey) keySet.add(normalizedKey);
  };

  const questionAudioKey = sanitizeId(questionData?.audioKey);
  if (questionAudioKey) {
    pushKey(questionAudioKey);
  } else {
    pushKey(extractS3KeyFromUrl(questionData?.voiceUrl));
  }
  (Array.isArray(questionData?.options) ? questionData.options : []).forEach((option) => {
    const optionAudioKey = sanitizeId(option?.audioKey);
    if (optionAudioKey) {
      pushKey(optionAudioKey);
    } else {
      pushKey(extractS3KeyFromUrl(option?.voiceUrl));
    }
  });

  return keySet;
};

// Trả về prefix thư mục audio theo ID câu hỏi để phục vụ dọn file phiên bản cũ.
const buildQuestionVoiceRootPrefix = (questionId = '') => {
  const normalizedQuestionId = sanitizeId(questionId);
  if (!normalizedQuestionId) return '';
  return `voices/questions/${normalizedQuestionId}`;
};

// Xóa các audioKey không còn được tham chiếu sau khi cập nhật thành công.
// Luồng xóa chạy "best-effort": nếu xóa lỗi thì chỉ ghi log, không làm hỏng request cập nhật.
const cleanupObsoleteQuestionAudioKeys = async ({
  beforeQuestion = null,
  afterQuestion = null,
  questionId = '',
} = {}) => {
  const beforeKeys = collectQuestionAudioKeys(beforeQuestion);
  const afterKeys = collectQuestionAudioKeys(afterQuestion);
  const obsoleteKeys = [...beforeKeys].filter((key) => !afterKeys.has(key));

  // Dọn thêm các file mồ côi cũ trong toàn bộ thư mục câu hỏi (kể cả file đã trôi từ các lần lưu trước).
  // Chỉ giữ lại các audioKey còn được tham chiếu sau cập nhật.
  const resolvedQuestionId = sanitizeId(questionId || afterQuestion?.id || beforeQuestion?.id || '');
  const questionVoiceRootPrefix = buildQuestionVoiceRootPrefix(resolvedQuestionId);
  let orphanKeysByPrefix = [];
  if (questionVoiceRootPrefix) {
    try {
      const allKeysInQuestionVoiceFolder = await listS3ObjectKeysByPrefix(questionVoiceRootPrefix);
      orphanKeysByPrefix = allKeysInQuestionVoiceFolder.filter((objectKey) => !afterKeys.has(objectKey));
    } catch (error) {
      console.error('Không thể quét thư mục audio câu hỏi trên S3 để dọn file mồ côi.', {
        questionId: resolvedQuestionId,
        prefix: questionVoiceRootPrefix,
        error: error?.message || error || 'unknown_error',
      });
    }
  }

  // Hợp nhất và khử trùng lặp danh sách key cần xóa.
  const keysToDelete = Array.from(new Set([
    ...obsoleteKeys,
    ...orphanKeysByPrefix,
  ]));
  if (keysToDelete.length === 0) return;

  const deleteResults = await Promise.allSettled(
    keysToDelete.map((objectKey) => deleteS3ObjectByKey(objectKey))
  );
  deleteResults.forEach((result, index) => {
    if (result.status === 'fulfilled') return;
    console.error('Không thể xóa audio cũ trên S3 sau khi cập nhật câu hỏi.', {
      questionId: resolvedQuestionId,
      objectKey: keysToDelete[index],
      error: result.reason?.message || result.reason || 'unknown_error',
    });
  });
};

const prepareMultipleChoiceQuestionPayload = async (payload, options = {}) => {
  const sanitizedOptions = sanitizeMultipleChoiceOptions(payload.options);
  const correctOptionCount = sanitizedOptions.filter((option) => option.isCorrect).length;
  const hasTopicNumberInput = !(payload.topicNumber === null || payload.topicNumber === undefined || payload.topicNumber === '');
  const hasStatusInput = !(payload.status === null || payload.status === undefined || payload.status === '');
  const topicNumber = parseTopicNumber(payload.topicNumber);
  const fallbackStatus = parseQuestionStatus(options?.fallbackStatus, {
    defaultValue: QUESTION_STATUS.ACTIVE,
  }) || QUESTION_STATUS.ACTIVE;
  const status = parseQuestionStatus(payload.status, {
    defaultValue: fallbackStatus,
  });
  const omitStatusWhenMissingInput = Boolean(options?.omitStatusWhenMissingInput);

  if (sanitizedOptions.length < 2 || correctOptionCount !== 1) {
    throwBadRequestError('Danh sách đáp án không hợp lệ sau chuẩn hóa.');
  }

  if (topicNumber === null) {
    if (hasTopicNumberInput) {
      throwBadRequestError('Vui lòng chọn chuyên đề hợp lệ (1-14).');
    }
    throwBadRequestError('Vui lòng chọn chuyên đề cho câu hỏi.');
  }

  // Chuyên đề phải phù hợp với danh mục: Cơ sở (1-12), Chuyên môn (13-14).
  assertTopicNumberAllowedForCategory(options?.category, topicNumber, {
    prefixMessage: 'Chuyên đề không đúng theo danh mục câu hỏi.',
  });

  if (hasStatusInput && !status) {
    throwBadRequestError(`Trạng thái câu hỏi phải là một trong các giá trị: ${QUESTION_STATUS_VALUES.join(', ')}.`);
  }

  const normalizedContent = capitalizeFirstCharacter(normalizeQuestionContent(payload.content));
  if (!normalizedContent || normalizedContent.length < 5) {
    throwBadRequestError('Nội dung câu hỏi quá ngắn (tối thiểu 5 ký tự).');
  }

  const normalizedExplanation = normalizeExplanationText(payload.explanation);
  const annotationSources = buildQuestionAnnotationSources({
    content: normalizedContent,
    explanation: normalizedExplanation,
    options: sanitizedOptions,
  });
  const sanitizedManualAnnotations = sanitizeAnnotations(payload.annotations, annotationSources);
  const dictionarySnapshot = await resolveQuestionAutoAnnotationSnapshot(options?.dictionarySnapshot);
  const autoAnnotations = buildAutoAnnotationsFromDictionarySnapshot({
    sources: annotationSources,
    annotations: sanitizedManualAnnotations,
    dictionarySnapshot,
  });
  const sanitizedAnnotations = sanitizeAnnotations(
    [...sanitizedManualAnnotations, ...autoAnnotations],
    annotationSources
  );

  return {
    sanitizedOptions,
    normalizedContent,
    normalizedExplanation,
    sanitizedAnnotations,
    topicNumber,
    status: (!hasStatusInput && omitStatusWhenMissingInput)
      ? undefined
      : (status || QUESTION_STATUS.ACTIVE),
    dictionarySnapshot,
  };
};

const buildMultipleChoiceQuestionMutation = ({
  preparedPayload,
  payload,
  sanitizedCategory,
  editorInfo,
}) => {
  const normalizedPayload = buildNormalizedMultipleChoicePayload({
    preparedPayload,
    payload,
    sanitizedCategory,
  });
  const storedPayload = buildStoredMultipleChoicePayload({
    content: normalizedPayload.content,
    explanation: normalizedPayload.explanation,
    options: normalizedPayload.options,
    annotations: normalizedPayload.annotations,
  });

  return {
    ...normalizedPayload,
    content: storedPayload.content,
    options: storedPayload.options,
    annotations: normalizedPayload.annotations,
    explanation: storedPayload.explanation,
    ...(editorInfo ? { lastEditedBy: editorInfo } : {}),
  };
};

// Dùng chung cách gom dữ liệu bộ đề đang sử dụng câu hỏi để tránh lệch giữa API danh sách và chi tiết.
const buildExamUsageMap = async ({
  category = '',
  errorContext = 'Error fetching exam usage:',
}) => {
  const examsMap = new Map();

  try {
    const query = category ? { category } : {};
    const exams = await Exam.find(query, 'name questions');

    exams.forEach((exam) => {
      const examName = exam.name || 'Không tên';
      if (!Array.isArray(exam.questions)) {
        return;
      }

      exam.questions.forEach((questionItem) => {
        const questionId = questionItem.questionId
          ? questionItem.questionId.toString()
          : (questionItem._id ? questionItem._id.toString() : '');
        if (!questionId) {
          return;
        }

        if (!examsMap.has(questionId)) {
          examsMap.set(questionId, []);
        }
        examsMap.get(questionId).push(examName);
      });
    });
  } catch (error) {
    console.error(errorContext, error);
  }

  return examsMap;
};

const resolveQuestionDocByCategoryAndId = async (category, questionId) => {
  const sanitizedCategory = sanitizeId(category);
  const sanitizedQuestionId = sanitizeId(questionId);
  if (!sanitizedQuestionId) {
    throwBadRequestError('Thiếu ID câu hỏi.');
  }

  let questionDoc = null;
  if (sanitizedCategory) {
    questionDoc = await Question.findOne({ _id: sanitizedQuestionId, category: sanitizedCategory });
  }
  if (!questionDoc) {
    questionDoc = await Question.findById(sanitizedQuestionId);
  }
  if (!questionDoc) {
    throwNotFoundError('Không tìm thấy câu hỏi.');
  }

  return questionDoc;
};

// Hỗ trợ dữ liệu cũ/mới: cùng một questionId có thể được lưu dạng string hoặc ObjectId.
const buildExamHistoryQuestionIdCandidates = (questionId) => {
  const sanitizedQuestionId = sanitizeId(questionId);
  if (!sanitizedQuestionId) return [];

  const candidates = [sanitizedQuestionId];
  if (mongoose.Types.ObjectId.isValid(sanitizedQuestionId)) {
    candidates.push(new mongoose.Types.ObjectId(sanitizedQuestionId));
  }
  return candidates;
};

const buildExamHistoryQuestionFilter = (questionIdCandidates = []) => {
  const candidates = Array.isArray(questionIdCandidates) ? questionIdCandidates : [];
  if (candidates.length === 0) {
    return null;
  }

  return {
    'answers.questionId': { $in: candidates },
  };
};

const countExamHistoryReferences = async (questionIdCandidates = []) => {
  const filter = buildExamHistoryQuestionFilter(questionIdCandidates);
  if (!filter) {
    return {
      historyDocCount: 0,
      answerRefCount: 0,
    };
  }

  const [historyDocCount, answerAgg] = await Promise.all([
    ExamHistory.countDocuments(filter),
    ExamHistory.aggregate([
      { $match: filter },
      { $unwind: '$answers' },
      { $match: { 'answers.questionId': { $in: questionIdCandidates } } },
      { $count: 'total' },
    ]),
  ]);

  return {
    historyDocCount,
    answerRefCount: Number(answerAgg?.[0]?.total || 0),
  };
};

const buildQuestionSnapshotForExamHistory = (questionData = {}) => ({
  content: questionData?.content || '',
  options: Array.isArray(questionData?.options)
    ? questionData.options.map((option, index) => ({
      key: option?.key || String.fromCharCode(65 + index),
      text: option?.text || '',
      isCorrect: Boolean(option?.isCorrect),
    }))
    : [],
  explanation: questionData?.explanation || '',
  questionStatus: sanitizeId(questionData?.status) || QUESTION_STATUS.ACTIVE,
});

const countOutdatedExamHistoryAnswers = async ({
  questionIdCandidates = [],
  snapshot = {},
}) => {
  if (!Array.isArray(questionIdCandidates) || questionIdCandidates.length === 0) {
    return 0;
  }

  const outdatedAgg = await ExamHistory.aggregate([
    { $match: { 'answers.questionId': { $in: questionIdCandidates } } },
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
    { $count: 'total' },
  ]);

  return Number(outdatedAgg?.[0]?.total || 0);
};

// Tính nhanh phạm vi lệch dữ liệu snapshot để UI quyết định có cho phép đồng bộ hay không.
const countOutdatedExamHistorySnapshotUsage = async ({
  questionIdCandidates = [],
  snapshot = {},
}) => {
  if (!Array.isArray(questionIdCandidates) || questionIdCandidates.length === 0) {
    return {
      outdatedAnswerCount: 0,
      outdatedHistoryDocCount: 0,
    };
  }

  const outdatedAgg = await ExamHistory.aggregate([
    { $match: { 'answers.questionId': { $in: questionIdCandidates } } },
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
  ]);

  const outdatedAnswerCount = Number(outdatedAgg?.[0]?.answerCount || 0);
  const outdatedHistoryDocCount = Array.isArray(outdatedAgg?.[0]?.historyIds)
    ? outdatedAgg[0].historyIds.length
    : 0;

  return {
    outdatedAnswerCount,
    outdatedHistoryDocCount,
  };
};

// Dùng cho luồng xóa nhanh: chỉ truy vấn đúng tập câu hỏi cần kiểm tra để giảm tải.
const buildExamUsageMapByQuestionIds = async ({
  questionIds = [],
  categories = [],
  errorContext = 'Error fetching exam usage by question ids:',
}) => {
  const examsMap = new Map();
  const normalizedQuestionIds = Array.from(
    new Set((Array.isArray(questionIds) ? questionIds : []).map((item) => sanitizeId(item)).filter(Boolean))
  );
  if (normalizedQuestionIds.length === 0) {
    return examsMap;
  }

  const normalizedCategories = Array.from(
    new Set((Array.isArray(categories) ? categories : []).map((item) => sanitizeId(item)).filter(Boolean))
  );

  try {
    const query = {
      'questions.questionId': { $in: normalizedQuestionIds },
    };
    if (normalizedCategories.length > 0) {
      query.category = { $in: normalizedCategories };
    }

    const questionIdSet = new Set(normalizedQuestionIds);
    const exams = await Exam.find(query, 'name questions');
    exams.forEach((exam) => {
      const examName = exam?.name || 'Không tên';
      const questions = Array.isArray(exam?.questions) ? exam.questions : [];

      questions.forEach((questionItem) => {
        const questionId = sanitizeId(questionItem?.questionId || questionItem?._id);
        if (!questionId || !questionIdSet.has(questionId)) return;

        if (!examsMap.has(questionId)) {
          examsMap.set(questionId, []);
        }
        examsMap.get(questionId).push(examName);
      });
    });
  } catch (error) {
    console.error(errorContext, error);
  }

  return examsMap;
};

const IMPORT_PREVIEW_HELPERS = {
  buildMultipleChoiceDuplicateKey,
  buildOptionStateForCompare,
  normalizeExplanationForCompare,
  getCandidateListByContentKey,
  resolveMultipleChoiceDuplicateDecisionByMap,
  resolveImportCandidateByContentKey,
  buildPendingRequestBlockedMessage,
  getExistingQuestionChangeDecision,
  resolveMultipleChoiceDuplicateDecisionByCandidates,
  buildQuestionCandidateForImportMap,
  upsertCandidateListByContentKey,
};

const IMPORT_CONFIRM_HELPERS = {
  CHANGE_OPERATION,
  sanitizeMultipleChoiceOptions,
  buildMultipleChoiceDuplicateKey,
  buildOptionStateForCompare,
  resolveImportCandidateByContentKey,
  buildPendingRequestBlockedMessage,
  resolveMultipleChoiceDuplicateDecisionByMap,
  getExistingQuestionChangeDecision,
  buildQuestionCandidateForImportMap,
  upsertCandidateListByContentKey,
};
// Tạo câu hỏi trắc nghiệm
const questionService = {
  // Khởi tạo job nền cho thao tác bulk của module question để tránh timeout request lớn.
  async startBulkActionJob({
    action = '',
    metadata = null,
    execute = null,
  } = {}) {
    if (typeof execute !== 'function') {
      const error = new Error('Thiếu hàm xử lý job bulk cho module question.');
      error.status = 500;
      throw error;
    }

    const normalizedAction = sanitizeId(action);
    if (!normalizedAction) {
      throwBadRequestError('Thiếu action cho job xử lý bulk câu hỏi.');
    }

    const jobRecord = createBulkActionJob({
      module: BULK_QUESTION_JOB_MODULE,
      action: normalizedAction,
      metadata,
    });

    setImmediate(async () => {
      const runningJob = markBulkActionJobRunning(jobRecord.jobId);
      if (!runningJob) return;

      try {
        const result = await execute();
        markBulkActionJobCompleted(jobRecord.jobId, result || null);
      } catch (error) {
        markBulkActionJobFailed(jobRecord.jobId, {
          message: error?.message || 'Xử lý tác vụ bulk câu hỏi thất bại.',
          status: Number.isInteger(error?.status) ? error.status : 500,
        });
      }
    });

    return buildBulkActionJobResponse(jobRecord);
  },

  // Lấy trạng thái job bulk của module question để frontend polling.
  getBulkActionJobStatus(jobId) {
    const job = findBulkActionJob(jobId);
    if (!job || sanitizeId(job?.module) !== BULK_QUESTION_JOB_MODULE) {
      throwNotFoundError('Không tìm thấy job xử lý bulk câu hỏi hoặc job đã hết hạn.');
    }

    return buildBulkActionJobResponse(job);
  },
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

  // Chuẩn hóa payload trước khi lưu request duyệt để dữ liệu staging/apply giữ cùng quy tắc với luồng lưu trực tiếp.
  async prepareMultipleChoicePayloadForChangeRequest(payload, options = {}) {
    const sanitizedCategory = sanitizeId(options?.category || payload?.category);
    const preparedPayload = await prepareMultipleChoiceQuestionPayload(payload, {
      dictionarySnapshot: options?.dictionarySnapshot,
      category: sanitizedCategory,
      omitStatusWhenMissingInput: Boolean(options?.omitStatusWhenMissingInput),
    });

    return buildNormalizedMultipleChoicePayload({
      preparedPayload,
      payload,
      sanitizedCategory,
    });
  },

  // Chuẩn hóa payload update cho request duyệt và chặn request rỗng khi dữ liệu không đổi.
  async prepareMultipleChoiceUpdatePayloadForChangeRequest(category, questionId, payload, options = {}) {
    const preparedUpdate = await prepareMultipleChoiceUpdatePayloadWithChangeGuard({
      category,
      questionId,
      payload,
      dictionarySnapshot: options?.dictionarySnapshot,
      omitStatusWhenMissingInput: Boolean(options?.omitStatusWhenMissingInput),
    });

    ensureMultipleChoiceHasBusinessChanges(preparedUpdate.changedFields);

    return {
      payload: preparedUpdate.normalizedPayload,
      changedFields: preparedUpdate.changedFields,
    };
  },

  async createMultipleChoiceQuestion(category, payload, editorInfo = null, options = {}) {
    const sanitizedCategory = sanitizeId(category);
    const preparedPayload = await prepareMultipleChoiceQuestionPayload(payload, {
      dictionarySnapshot: options?.dictionarySnapshot,
      category: sanitizedCategory,
      omitStatusWhenMissingInput: Boolean(options?.omitStatusWhenMissingInput),
    });

    const duplicateDecision = await this.classifyDuplicateByContentAndOptions(
      sanitizedCategory,
      preparedPayload.normalizedContent,
      preparedPayload.sanitizedOptions,
      null
    );
    if (duplicateDecision.action !== DUPLICATE_ACTION.CREATE) {
      // Nếu trùng theo bộ quy tắc mới thì chuyển sang cập nhật bản ghi đã có.
      return this.updateMultipleChoiceQuestion(
        sanitizedCategory,
        duplicateDecision.targetId,
        payload,
        editorInfo,
        {
          skipDuplicateValidation: true,
          dictionarySnapshot: preparedPayload.dictionarySnapshot,
          // Luồng tạo mới khi gặp bản ghi tương đương vẫn cho phép map sang bản ghi sẵn có.
          allowNoChange: true,
        }
      );
    }

    const mutationPayload = buildMultipleChoiceQuestionMutation({
      preparedPayload,
      payload: preparedUpdate.payloadWithPreservedAudio,
      sanitizedCategory,
      editorInfo,
    });
    const question = await Question.create(mutationPayload);

    return mapFirestoreDoc(question);
  },

  // Cập nhật câu hỏi trắc nghiệm
  async updateMultipleChoiceQuestion(category, questionId, payload, editorInfo = null, options = {}) {
    const preparedUpdate = await prepareMultipleChoiceUpdatePayloadWithChangeGuard({
      category,
      questionId,
      payload,
      dictionarySnapshot: options?.dictionarySnapshot,
      omitStatusWhenMissingInput: Boolean(options?.omitStatusWhenMissingInput),
    });
    const {
      sanitizedCategory,
      sanitizedQuestionId,
      existingQuestionDoc,
      preparedPayload,
      changedFields,
    } = preparedUpdate;

    if (!options?.allowNoChange) {
      ensureMultipleChoiceHasBusinessChanges(changedFields);
    }

    if (!options?.skipDuplicateValidation) {
      const duplicateDecision = await this.classifyDuplicateByContentAndOptions(
        sanitizedCategory,
        preparedPayload.normalizedContent,
        preparedPayload.sanitizedOptions,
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

    const mutationPayload = buildMultipleChoiceQuestionMutation({
      preparedPayload,
      payload,
      sanitizedCategory,
      editorInfo,
    });

    const question = await Question.findOneAndUpdate(
      { _id: sanitizedQuestionId },
      mutationPayload,
      { returnDocument: 'after' }
    );

    if (!question) {
      throwNotFoundError('Không tìm thấy câu hỏi.');
    }
    // So sánh snapshot trước/sau để dọn audio cũ không còn tham chiếu.
    const mappedBeforeQuestion = mapFirestoreDoc(existingQuestionDoc);
    const mappedAfterQuestion = mapFirestoreDoc(question);
    await cleanupObsoleteQuestionAudioKeys({
      beforeQuestion: mappedBeforeQuestion,
      afterQuestion: mappedAfterQuestion,
      questionId: sanitizedQuestionId,
    });

    return mappedAfterQuestion;
  },

  // Cập nhật chuyên đề hàng loạt, dùng chung cho cả luồng lưu trực tiếp và luồng gửi duyệt.
  async bulkUpdateMultipleChoiceTopicNumber({
    questionIds = [],
    topicNumber,
    editorInfo = null,
    mode = 'direct',
    queueBulkUpdateRequest = null,
  } = {}) {
    const parsedTopicNumber = parseTopicNumber(topicNumber);
    if (parsedTopicNumber === null) {
      throwBadRequestError('Vui lòng chọn chuyên đề hợp lệ (1-14).');
    }

    if (!Array.isArray(questionIds) || questionIds.length === 0) {
      throwBadRequestError('Vui lòng chọn ít nhất 1 câu hỏi để cập nhật chuyên đề.');
    }

    const normalizedQuestionIds = questionIds
      .map((item) => sanitizeId(item))
      .filter(Boolean);
    const uniqueQuestionIds = Array.from(new Set(normalizedQuestionIds));
    if (uniqueQuestionIds.length === 0) {
      throwBadRequestError('Danh sách câu hỏi không hợp lệ.');
    }

    if (mode === 'approval_queue' && typeof queueBulkUpdateRequest !== 'function') {
      const error = new Error('Thiếu hàm tạo request duyệt nhóm cho cập nhật hàng loạt.');
      error.status = 500;
      throw error;
    }

    const validObjectIds = uniqueQuestionIds.filter((item) => mongoose.Types.ObjectId.isValid(item));
    const invalidIdSet = new Set(uniqueQuestionIds.filter((item) => !mongoose.Types.ObjectId.isValid(item)));
    const questionDocs = validObjectIds.length > 0
      ? await Question.find({ _id: { $in: validObjectIds } }).lean()
      : [];
    const questionMap = new Map(
      questionDocs.map((doc) => [sanitizeId(doc?._id || doc?.id), doc])
    );

    // Chỉ cần snapshot từ điển ở luồng ghi trực tiếp; luồng duyệt nhóm không cần chuẩn hóa lại toàn payload.
    const dictionarySnapshot = mode === 'direct'
      ? await loadQuestionAutoAnnotationSnapshot()
      : null;
    const queuedCandidates = [];
    const results = [];

    for (const questionId of uniqueQuestionIds) {
      if (invalidIdSet.has(questionId)) {
        results.push({
          questionId,
          status: 'failed',
          message: 'ID câu hỏi không hợp lệ.',
        });
        continue;
      }

      const questionDoc = questionMap.get(questionId);
      if (!questionDoc) {
        results.push({
          questionId,
          status: 'failed',
          message: 'Không tìm thấy câu hỏi tương ứng.',
        });
        continue;
      }

      const mappedQuestion = mapFirestoreDoc(questionDoc);
      const category = sanitizeId(mappedQuestion?.category || questionDoc?.category);
      if (!category) {
        results.push({
          questionId,
          status: 'failed',
          message: 'Không xác định được danh mục câu hỏi.',
        });
        continue;
      }

      const normalizedCategory = normalizeQuestionCategory(category);
      if (!normalizedCategory) {
        results.push({
          questionId,
          status: 'failed',
          category,
          message: 'Danh mục câu hỏi không hợp lệ để cập nhật chuyên đề.',
        });
        continue;
      }

      try {
        assertTopicNumberAllowedForCategory(normalizedCategory, parsedTopicNumber, {
          prefixMessage: 'Không thể cập nhật chuyên đề cho câu hỏi này.',
        });
      } catch (error) {
        results.push({
          questionId,
          status: 'failed',
          category: normalizedCategory,
          message: error?.message || 'Chuyên đề không phù hợp với danh mục câu hỏi.',
        });
        continue;
      }

      const currentTopicNumber = parseTopicNumber(mappedQuestion?.topicNumber);
      if (currentTopicNumber === parsedTopicNumber) {
        results.push({
          questionId,
          status: 'skipped',
          message: 'Câu hỏi đã ở đúng chuyên đề, không cần cập nhật.',
        });
        continue;
      }

      // Luồng ghi trực tiếp vẫn tái sử dụng payload đầy đủ để thống nhất chuẩn hóa với cập nhật thủ công.
      const updatePayload = mode === 'direct'
        ? {
          content: mappedQuestion?.content || '',
          options: (Array.isArray(mappedQuestion?.options) ? mappedQuestion.options : []).map((option, index) => ({
            label: option?.key || option?.label || String.fromCharCode(65 + index),
            text: option?.text || '',
            isCorrect: Boolean(option?.isCorrect),
          })),
          topicNumber: parsedTopicNumber,
          isLawUpdating: Boolean(mappedQuestion?.isLawUpdating),
          isPriority: Boolean(mappedQuestion?.isPriority),
          annotations: Array.isArray(mappedQuestion?.annotations) ? mappedQuestion.annotations : [],
          explanation: mappedQuestion?.explanation || '',
          youtubeUrl: mappedQuestion?.youtubeUrl || '',
          audioKey: mappedQuestion?.audioKey || '',
          status: parseQuestionStatus(mappedQuestion?.status, {
            defaultValue: QUESTION_STATUS.ACTIVE,
          }) || QUESTION_STATUS.ACTIVE,
        }
        : null;

      try {
        if (mode === 'approval_queue') {
          queuedCandidates.push({
            questionId,
            category: normalizedCategory,
            currentTopicNumber,
            // Dùng fingerprint nhẹ để fallback map id nếu test/prod lệch id.
            contentFingerprint: normalizeQuestionContent(mappedQuestion?.content || '').toLowerCase(),
          });
          results.push({
            questionId,
            status: 'ready',
            category: normalizedCategory,
            message: 'Đã sẵn sàng đưa vào request duyệt nhóm.',
          });
          continue;
        }

        await this.updateMultipleChoiceQuestion(
          normalizedCategory,
          questionId,
          updatePayload,
          editorInfo,
          {
            skipDuplicateValidation: true,
            dictionarySnapshot,
          }
        );
        results.push({
          questionId,
          status: 'updated',
          category: normalizedCategory,
          message: 'Đã cập nhật chuyên đề thành công.',
        });
      } catch (error) {
        results.push({
          questionId,
          status: 'failed',
          category: normalizedCategory,
          message: error?.message || 'Không thể cập nhật chuyên đề cho câu hỏi.',
        });
      }
    }

    let approvalRequest = null;
    if (mode === 'approval_queue' && queuedCandidates.length > 0) {
      const queuedRequest = await queueBulkUpdateRequest({
        topicNumber: parsedTopicNumber,
        updates: queuedCandidates,
      });
      const requestId = sanitizeId(queuedRequest?.requestId);
      approvalRequest = requestId
        ? {
          requestId,
          status: sanitizeId(queuedRequest?.status),
          targetId: sanitizeId(queuedRequest?.targetId),
        }
        : null;

      for (let index = 0; index < results.length; index += 1) {
        if (results[index]?.status !== 'ready') continue;
        results[index] = {
          ...results[index],
          status: 'queued',
          requestId,
          message: 'Đã đưa vào request duyệt nhóm cập nhật chuyên đề.',
        };
      }
    }

    const summary = {
      total: uniqueQuestionIds.length,
      updated: results.filter((item) => item.status === 'updated').length,
      queued: results.filter((item) => item.status === 'queued').length,
      skipped: results.filter((item) => item.status === 'skipped').length,
      failed: results.filter((item) => item.status === 'failed').length,
      requestCount: approvalRequest ? 1 : 0,
      targetTopicNumber: parsedTopicNumber,
    };

    return {
      summary,
      results,
      approvalRequest,
    };
  },

  // Cập nhật trạng thái hàng loạt, dùng chung cho cả luồng lưu trực tiếp và luồng gửi duyệt.
  async bulkUpdateMultipleChoiceStatus({
    questionIds = [],
    status = '',
    editorInfo = null,
    mode = 'direct',
    queueBulkUpdateRequest = null,
  } = {}) {
    const normalizedStatus = parseQuestionStatus(status, { defaultValue: '' });
    if (!QUESTION_STATUS_VALUES.includes(normalizedStatus)) {
      throwBadRequestError(`Trạng thái câu hỏi phải là một trong các giá trị: ${QUESTION_STATUS_VALUES.join(', ')}.`);
    }

    if (!Array.isArray(questionIds) || questionIds.length === 0) {
      throwBadRequestError('Vui lòng chọn ít nhất 1 câu hỏi để cập nhật trạng thái.');
    }

    const normalizedQuestionIds = questionIds
      .map((item) => sanitizeId(item))
      .filter(Boolean);
    const uniqueQuestionIds = Array.from(new Set(normalizedQuestionIds));
    if (uniqueQuestionIds.length === 0) {
      throwBadRequestError('Danh sách câu hỏi không hợp lệ.');
    }

    if (mode === 'approval_queue' && typeof queueBulkUpdateRequest !== 'function') {
      const error = new Error('Thiếu hàm tạo request duyệt nhóm cho cập nhật trạng thái hàng loạt.');
      error.status = 500;
      throw error;
    }

    const validObjectIds = uniqueQuestionIds.filter((item) => mongoose.Types.ObjectId.isValid(item));
    const invalidIdSet = new Set(uniqueQuestionIds.filter((item) => !mongoose.Types.ObjectId.isValid(item)));
    const questionDocs = validObjectIds.length > 0
      ? await Question.find({ _id: { $in: validObjectIds } }).lean()
      : [];
    const questionMap = new Map(
      questionDocs.map((doc) => [sanitizeId(doc?._id || doc?.id), doc])
    );

    const queuedCandidates = [];
    const results = [];
    for (const questionId of uniqueQuestionIds) {
      if (invalidIdSet.has(questionId)) {
        results.push({
          questionId,
          status: 'failed',
          message: 'ID câu hỏi không hợp lệ.',
        });
        continue;
      }

      const questionDoc = questionMap.get(questionId);
      if (!questionDoc) {
        results.push({
          questionId,
          status: 'failed',
          message: 'Không tìm thấy câu hỏi tương ứng.',
        });
        continue;
      }

      const mappedQuestion = mapFirestoreDoc(questionDoc);
      const category = sanitizeId(mappedQuestion?.category || questionDoc?.category);
      if (!category) {
        results.push({
          questionId,
          status: 'failed',
          message: 'Không xác định được danh mục câu hỏi.',
        });
        continue;
      }

      const currentStatus = parseQuestionStatus(mappedQuestion?.status, {
        defaultValue: QUESTION_STATUS.ACTIVE,
      }) || QUESTION_STATUS.ACTIVE;
      if (currentStatus === normalizedStatus) {
        results.push({
          questionId,
          status: 'skipped',
          category,
          message: 'Câu hỏi đã ở đúng trạng thái, không cần cập nhật.',
        });
        continue;
      }

      if (mode === 'approval_queue') {
        queuedCandidates.push({
          questionId,
          category,
          currentStatus,
          // Dùng fingerprint nhẹ để fallback map id nếu test/prod lệch id.
          contentFingerprint: normalizeQuestionContent(mappedQuestion?.content || '').toLowerCase(),
        });
        results.push({
          questionId,
          status: 'ready',
          category,
          message: 'Đã sẵn sàng đưa vào request duyệt nhóm.',
        });
        continue;
      }

      try {
        const updateData = {
          status: normalizedStatus,
        };
        if (editorInfo) {
          updateData.lastEditedBy = editorInfo;
        }
        await Question.updateOne(
          { _id: questionId },
          { $set: updateData }
        );
        results.push({
          questionId,
          status: 'updated',
          category,
          message: 'Đã cập nhật trạng thái thành công.',
        });
      } catch (error) {
        results.push({
          questionId,
          status: 'failed',
          category,
          message: error?.message || 'Không thể cập nhật trạng thái cho câu hỏi.',
        });
      }
    }

    let approvalRequest = null;
    if (mode === 'approval_queue' && queuedCandidates.length > 0) {
      const queuedRequest = await queueBulkUpdateRequest({
        status: normalizedStatus,
        updates: queuedCandidates,
      });
      const requestId = sanitizeId(queuedRequest?.requestId);
      approvalRequest = requestId
        ? {
          requestId,
          status: sanitizeId(queuedRequest?.status),
          targetId: sanitizeId(queuedRequest?.targetId),
        }
        : null;

      for (let index = 0; index < results.length; index += 1) {
        if (results[index]?.status !== 'ready') continue;
        results[index] = {
          ...results[index],
          status: 'queued',
          requestId,
          message: 'Đã đưa vào request duyệt nhóm cập nhật trạng thái.',
        };
      }
    }

    const summary = {
      total: uniqueQuestionIds.length,
      updated: results.filter((item) => item.status === 'updated').length,
      queued: results.filter((item) => item.status === 'queued').length,
      skipped: results.filter((item) => item.status === 'skipped').length,
      failed: results.filter((item) => item.status === 'failed').length,
      requestCount: approvalRequest ? 1 : 0,
      targetStatus: normalizedStatus,
    };

    return {
      summary,
      results,
      approvalRequest,
    };
  },

  // Xóa nhanh nhiều câu hỏi trắc nghiệm; hỗ trợ cả luồng trực tiếp và luồng tạo 1 request duyệt nhóm.
  async bulkDeleteMultipleChoiceQuestions({
    questionIds = [],
    topicNumber = null,
    mode = 'direct',
    queueBulkDeleteRequest = null,
  } = {}) {
    if (!Array.isArray(questionIds) || questionIds.length === 0) {
      throwBadRequestError('Vui lòng chọn ít nhất 1 câu hỏi để xóa.');
    }

    const normalizedQuestionIds = questionIds
      .map((item) => sanitizeId(item))
      .filter(Boolean);
    const uniqueQuestionIds = Array.from(new Set(normalizedQuestionIds));
    if (uniqueQuestionIds.length === 0) {
      throwBadRequestError('Danh sách câu hỏi không hợp lệ.');
    }

    if (mode === 'approval_queue' && typeof queueBulkDeleteRequest !== 'function') {
      const error = new Error('Thiếu hàm tạo request duyệt nhóm cho thao tác xóa hàng loạt.');
      error.status = 500;
      throw error;
    }

    const validObjectIds = uniqueQuestionIds.filter((item) => mongoose.Types.ObjectId.isValid(item));
    const invalidIdSet = new Set(uniqueQuestionIds.filter((item) => !mongoose.Types.ObjectId.isValid(item)));
    const questionDocs = validObjectIds.length > 0
      ? await Question.find({ _id: { $in: validObjectIds } }).lean()
      : [];
    const questionMap = new Map(
      questionDocs.map((doc) => [sanitizeId(doc?._id || doc?.id), doc])
    );
    const categoryCandidates = Array.from(
      new Set(
        questionDocs
          .map((doc) => sanitizeId(doc?.category))
          .filter(Boolean)
      )
    );
    const examUsageMap = await buildExamUsageMapByQuestionIds({
      questionIds: uniqueQuestionIds,
      categories: categoryCandidates,
    });
    const parsedTopicNumber = parseTopicNumber(topicNumber);

    const queuedCandidates = [];
    const results = [];
    for (const questionId of uniqueQuestionIds) {
      if (invalidIdSet.has(questionId)) {
        results.push({
          questionId,
          status: 'failed',
          message: 'ID câu hỏi không hợp lệ.',
        });
        continue;
      }

      const questionDoc = questionMap.get(questionId);
      if (!questionDoc) {
        results.push({
          questionId,
          status: 'failed',
          message: 'Không tìm thấy câu hỏi tương ứng.',
        });
        continue;
      }

      const mappedQuestion = mapFirestoreDoc(questionDoc);
      const category = sanitizeId(mappedQuestion?.category || questionDoc?.category);
      if (!category) {
        results.push({
          questionId,
          status: 'failed',
          message: 'Không xác định được danh mục câu hỏi.',
        });
        continue;
      }

      // Khi thao tác "xóa theo chuyên đề", chỉ cho phép xóa đúng câu thuộc chuyên đề đã chọn.
      if (parsedTopicNumber !== null) {
        const currentTopicNumber = parseTopicNumber(mappedQuestion?.topicNumber);
        if (currentTopicNumber !== parsedTopicNumber) {
          results.push({
            questionId,
            status: 'failed',
            category,
            message: `Câu hỏi không thuộc chuyên đề ${parsedTopicNumber}, đã bỏ qua.`,
          });
          continue;
        }
      }

      const usedInExams = examUsageMap.get(questionId) || [];
      if (usedInExams.length > 0) {
        results.push({
          questionId,
          status: 'failed',
          category,
          exams: usedInExams,
          message: 'Câu hỏi đang được sử dụng trong bộ đề, không thể xóa.',
        });
        continue;
      }

      if (mode === 'approval_queue') {
        queuedCandidates.push({
          questionId,
          category,
          // Dùng fingerprint để fallback map khi id test/prod khác nhau.
          contentFingerprint: normalizeQuestionContent(mappedQuestion?.content || '').toLowerCase(),
        });
        results.push({
          questionId,
          status: 'ready',
          category,
          message: 'Đã sẵn sàng đưa vào request duyệt nhóm xóa câu hỏi.',
        });
        continue;
      }

      try {
        await this.deleteQuestion(category, questionId, { skipUsageCheck: true });
        results.push({
          questionId,
          status: 'deleted',
          category,
          message: 'Đã xóa câu hỏi thành công.',
        });
      } catch (error) {
        results.push({
          questionId,
          status: 'failed',
          category,
          message: error?.message || 'Không thể xóa câu hỏi.',
        });
      }
    }

    let approvalRequest = null;
    if (mode === 'approval_queue' && queuedCandidates.length > 0) {
      const queuedRequest = await queueBulkDeleteRequest({
        topicNumber: parsedTopicNumber,
        deletes: queuedCandidates,
      });
      const requestId = sanitizeId(queuedRequest?.requestId);
      approvalRequest = requestId
        ? {
          requestId,
          status: sanitizeId(queuedRequest?.status),
          targetId: sanitizeId(queuedRequest?.targetId),
        }
        : null;

      for (let index = 0; index < results.length; index += 1) {
        if (results[index]?.status !== 'ready') continue;
        results[index] = {
          ...results[index],
          status: 'queued',
          requestId,
          message: 'Đã đưa vào request duyệt nhóm xóa câu hỏi.',
        };
      }
    }

    const summary = {
      total: uniqueQuestionIds.length,
      deleted: results.filter((item) => item.status === 'deleted').length,
      queued: results.filter((item) => item.status === 'queued').length,
      failed: results.filter((item) => item.status === 'failed').length,
      requestCount: approvalRequest ? 1 : 0,
      targetTopicNumber: parsedTopicNumber,
    };

    return {
      summary,
      results,
      approvalRequest,
    };
  },

  // Danh sách câu hỏi trắc nghiệm
  async listQuestions(category) {
    const sanitizedCategory = sanitizeId(category);
    const questions = await Question.find({ category: sanitizedCategory }).sort({ updatedAt: -1 });

    const examsMap = await buildExamUsageMap({
      category: sanitizedCategory,
      errorContext: 'Error fetching exams for usage count:',
    });

    return questions.map((question) => {
      const mapped = mapFirestoreDoc(question);
      mapped.usedInExams = examsMap.get(mapped.id) || [];
      return mapped;
    });
  },

  async getQuestionById(category, questionId) {
    const question = await resolveQuestionDocByCategoryAndId(category, questionId);

    const mapped = mapFirestoreDoc(question);
    const actualCategory = sanitizeId(mapped?.category || question?.category);
    const examsMap = await buildExamUsageMap({
      category: actualCategory,
      errorContext: 'Error fetching exams for question detail usage:',
    });

    mapped.usedInExams = examsMap.get(mapped.id) || [];
    return mapped;
  },

  async getExamHistoryUsageByQuestionId(category, questionId) {
    const questionDoc = await resolveQuestionDocByCategoryAndId(category, questionId);
    const mappedQuestion = mapFirestoreDoc(questionDoc);
    const normalizedQuestionId = sanitizeId(mappedQuestion?.id || questionDoc?._id);
    const questionIdCandidates = buildExamHistoryQuestionIdCandidates(normalizedQuestionId);
    const { historyDocCount, answerRefCount } = await countExamHistoryReferences(questionIdCandidates);
    const snapshot = buildQuestionSnapshotForExamHistory(mappedQuestion);
    const { outdatedAnswerCount, outdatedHistoryDocCount } = await countOutdatedExamHistorySnapshotUsage({
      questionIdCandidates,
      snapshot,
    });

    return {
      questionId: normalizedQuestionId,
      hasExamHistories: answerRefCount > 0,
      historyDocCount,
      answerRefCount,
      outdatedAnswers: outdatedAnswerCount,
      outdatedHistoryDocs: outdatedHistoryDocCount,
      canSyncExamHistories: outdatedAnswerCount > 0,
    };
  },

  // Đồng bộ snapshot câu hỏi hiện tại vào lịch sử thi để giao diện xem lại bám theo phiên bản mới nhất.
  async syncQuestionSnapshotToExamHistories(category, questionId) {
    const questionDoc = await resolveQuestionDocByCategoryAndId(category, questionId);
    const mappedQuestion = mapFirestoreDoc(questionDoc);
    const normalizedQuestionId = sanitizeId(mappedQuestion?.id || questionDoc?._id);
    const questionIdCandidates = buildExamHistoryQuestionIdCandidates(normalizedQuestionId);
    const snapshot = buildQuestionSnapshotForExamHistory(mappedQuestion);

    const { historyDocCount, answerRefCount } = await countExamHistoryReferences(questionIdCandidates);
    if (answerRefCount === 0) {
      return {
        questionId: normalizedQuestionId,
        hasExamHistories: false,
        matchedHistoryDocs: 0,
        matchedAnswers: 0,
        updatedHistoryDocs: 0,
        updatedAnswers: 0,
        skippedAnswers: 0,
      };
    }

    const outdatedAnswerCount = await countOutdatedExamHistoryAnswers({
      questionIdCandidates,
      snapshot,
    });
    if (outdatedAnswerCount === 0) {
      throwConflictError('Dữ liệu lịch sử thi đã đồng bộ với câu hỏi hiện tại, không cần cập nhật lại.');
    }

    let updatedHistoryDocs = 0;
    if (outdatedAnswerCount > 0) {
      const updateResult = await ExamHistory.updateMany(
        { 'answers.questionId': { $in: questionIdCandidates } },
        {
          $set: {
            'answers.$[answer].questionSnapshot.content': snapshot.content,
            'answers.$[answer].questionSnapshot.options': snapshot.options,
            'answers.$[answer].questionSnapshot.explanation': snapshot.explanation,
            'answers.$[answer].questionStatus': snapshot.questionStatus,
          },
        },
        {
          arrayFilters: [
            { 'answer.questionId': { $in: questionIdCandidates } },
          ],
        }
      );
      updatedHistoryDocs = Number(updateResult?.modifiedCount || 0);
    }

    return {
      questionId: normalizedQuestionId,
      hasExamHistories: true,
      matchedHistoryDocs: historyDocCount,
      matchedAnswers: answerRefCount,
      updatedHistoryDocs,
      updatedAnswers: outdatedAnswerCount,
      skippedAnswers: Math.max(answerRefCount - outdatedAnswerCount, 0),
    };
  },

  // Xóa câu hỏi trắc nghiệm
  async deleteQuestion(category, questionId, options = {}) {
    const sanitizedQuestionId = sanitizeId(questionId);
    if (!sanitizedQuestionId) {
      throwBadRequestError('Thiếu ID câu hỏi.');
    }

    // Backend tự bảo toàn quy tắc nghiệp vụ: câu hỏi đang nằm trong bộ đề thì không được xóa.
    if (options?.skipUsageCheck !== true) {
      const examUsageMap = await buildExamUsageMapByQuestionIds({
        questionIds: [sanitizedQuestionId],
      });
      const usedInExams = examUsageMap.get(sanitizedQuestionId) || [];
      if (usedInExams.length > 0) {
        throwConflictError('Câu hỏi đang được sử dụng trong bộ đề, không thể xóa.');
      }
    }

    const question = await Question.findOneAndDelete({ _id: sanitizedQuestionId });
    if (!question) {
      throwNotFoundError('Không tìm thấy câu hỏi.');
    }

    // Dọn toàn bộ audio của câu hỏi vừa xóa để tránh tồn object mồ côi trên S3.
    const mappedDeletedQuestion = mapFirestoreDoc(question);
    await cleanupObsoleteQuestionAudioKeys({
      beforeQuestion: mappedDeletedQuestion,
      afterQuestion: null,
      questionId: sanitizedQuestionId,
    });

    return { id: sanitizedQuestionId };
  },

  // Kiểm tra xem nội dung có tồn tại trong danh mục hay không
  async checkContentExists(category, content, excludeId = null) {
    const sanitizedCategory = sanitizeId(category);
    const normalizedContent = normalizeQuestionContent(content);
    if (!sanitizedCategory || !normalizedContent) return false;

    // Luồng kiểm tra trùng bỏ qua câu hỏi đang inactive để không chặn tạo/chỉnh sửa bản ghi mới.
    const query = {
      category: sanitizedCategory,
      status: { $ne: QUESTION_STATUS.INACTIVE },
    };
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

    // Chỉ lấy tập ứng viên đang có hiệu lực kiểm tra trùng; không xét câu hỏi inactive.
    const query = {
      category: sanitizedCategory,
      status: { $ne: QUESTION_STATUS.INACTIVE },
    };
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
    const sanitizedCategory = requireQuestionImportCategory(category);
    requireQuestionImportFileBuffer(fileBuffer);

    const persist = options?.persist !== false;
    const requestedSheetName = sanitizeId(options?.sheetName);
    const useApprovalData = Boolean(options?.useApprovalData);
    const checkPendingRequests = Boolean(
      Object.prototype.hasOwnProperty.call(options || {}, 'checkPendingRequests')
        ? options?.checkPendingRequests
        : useApprovalData
    );

    const {
      rows,
      headerIndex,
      selectedSheetName,
      sheetNames,
      columnIndex,
    } = parseMultipleChoiceImportWorkbook({
      fileBuffer,
      requestedSheetName,
    });

    const existingQuestionMap = await buildExistingQuestionMapForImportCompare(sanitizedCategory, {
      // Luồng import cần kiểm tra trùng theo đúng nguồn nghiệp vụ để tránh kết quả sai.
      useApprovalData,
    });
    const pendingRequestIndex = checkPendingRequests
      ? await buildPendingQuestionRequestIndex(sanitizedCategory)
      : createEmptyPendingQuestionRequestIndex();

    const { results, importQueue } = buildMultipleChoiceImportPreviewData({
      rows,
      headerIndex,
      columnIndex,
      sanitizedCategory,
      editorInfo,
      useApprovalData,
      existingQuestionMap,
      pendingRequestIndex,
      helpers: IMPORT_PREVIEW_HELPERS,
    });

    const summary = buildMultipleChoiceImportScanSummary({
      results,
      importQueue,
    });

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
    const dictionarySnapshot = await loadQuestionAutoAnnotationSnapshot();

    const {
      results: persistedResults,
      createdCount,
      updatedCount,
    } = await persistMultipleChoiceImportQueue({
      importQueue,
      results,
      sanitizedCategory,
      editorInfo,
      executeUpdate: ({ category: updateCategory, targetId, payload: updatePayload, editorInfo: updateEditorInfo }) =>
        this.updateMultipleChoiceQuestion(
          updateCategory,
          targetId,
          updatePayload,
          updateEditorInfo,
          {
            skipDuplicateValidation: true,
            dictionarySnapshot,
            omitStatusWhenMissingInput: true,
          }
        ),
      executeCreate: ({ category: createCategory, payload: createPayload, editorInfo: createEditorInfo }) =>
        this.createMultipleChoiceQuestion(createCategory, createPayload, createEditorInfo, {
          dictionarySnapshot,
          omitStatusWhenMissingInput: true,
        }),
    });

    const persistedSummary = buildMultipleChoiceImportPersistSummary({
      results: persistedResults,
      createdCount,
      updatedCount,
    });

    return {
      summary: persistedSummary,
      results: persistedResults,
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
    const dictionarySnapshot = await loadQuestionAutoAnnotationSnapshot();

    const { previewId, expiresAt } = saveImportPreview({
      category: scanResult.category,
      importQueue: scanResult.importQueue,
      results: scanResult.results,
      selectedSheet: scanResult.selectedSheet || '',
      sourceFileName: sanitizeId(options?.sourceFileName),
      dictionarySnapshot,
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
    const { previewData } = requireQuestionImportPreview({
      category,
      previewId,
      getPreview: getImportPreview,
    });

    return buildMultipleChoiceImportPreviewInfo(previewData);
  },

  // Khởi tạo job xác nhận import chạy nền để tránh request confirm bị timeout (504).
  async startMultipleChoiceImportConfirmJob(category, previewId, confirmOptions = null) {
    const {
      sanitizedCategory,
      normalizedPreviewId,
    } = requireQuestionImportPreview({
      category,
      previewId,
      getPreview: getImportPreview,
    });

    const existingJob = findActiveImportConfirmJobByPreviewId(normalizedPreviewId);
    if (existingJob) {
      return buildImportConfirmJobResponse(existingJob);
    }

    const {
      batch,
      onCompleted,
      onFailed,
      executionOptions,
    } = normalizeQuestionImportConfirmOptions(confirmOptions, {
      includeCallbacks: true,
      includeBatchKey: true,
    });

    const jobRecord = createImportConfirmJob({
      category: sanitizedCategory,
      previewId: normalizedPreviewId,
      batch,
    });
    const jobId = jobRecord.jobId;

    setImmediate(async () => {
      const runningJob = markImportConfirmJobRunning(jobId);
      if (!runningJob) return;

      try {
        const confirmResult = await this.confirmMultipleChoiceImportFromSpreadsheet(
          sanitizedCategory,
          normalizedPreviewId,
          executionOptions
        );

        const finalResult = onCompleted
          ? (await onCompleted(confirmResult)) || confirmResult
          : confirmResult;
        markImportConfirmJobCompleted(jobId, finalResult);
      } catch (error) {
        if (onFailed) {
          try {
            await onFailed(error);
          } catch {
            // Không chặn luồng trả trạng thái failed nếu callback dọn dẹp gặp lỗi.
          }
        }

        markImportConfirmJobFailed(jobId, {
          message: error?.message || 'Xác nhận import thất bại.',
          status: Number.isInteger(error?.status) ? error.status : 500,
        });
      }
    });

    return buildImportConfirmJobResponse(jobRecord);
  },

  // Lấy trạng thái job xác nhận import để frontend polling.
  async getMultipleChoiceImportConfirmJobStatus(category, jobId) {
    const { job } = requireQuestionImportConfirmJob({
      category,
      jobId,
      findJob: findImportConfirmJob,
    });

    return buildImportConfirmJobResponse(job);
  },

  // Xác nhận lưu các câu hỏi hợp lệ từ phiên quét
  async confirmMultipleChoiceImportFromSpreadsheet(category, previewId, confirmOptions = null) {
    const {
      sanitizedCategory,
      normalizedPreviewId,
      previewData,
    } = requireQuestionImportPreview({
      category,
      previewId,
      getPreview: getImportPreview,
    });

    const {
      mode,
      persistHandler,
      editorInfo,
      currentBatchId,
    } = normalizeQuestionImportConfirmOptions(confirmOptions);

    if (mode === 'approval_queue' && !persistHandler) {
      const error = new Error('Thiếu hàm xử lý lưu hàng chờ duyệt import.');
      error.status = 500;
      throw error;
    }

    const snapshotFromPreview = normalizeDictionaryAutoAnnotationSnapshot(
      Array.isArray(previewData?.dictionarySnapshot) ? previewData.dictionarySnapshot : []
    );
    const dictionarySnapshot = snapshotFromPreview.length > 0
      ? snapshotFromPreview
      : await loadQuestionAutoAnnotationSnapshot();

    // Luồng duyệt import phải dùng đúng snapshot của bước preview để tránh lệch kết quả.
    const persistHandlerWithAutoAnnotation = mode === 'approval_queue'
      ? async ({ operation, targetId, payload, rowIndex, stt }) => {
        const normalizedPayload = operation === 'UPDATE'
          ? (await this.prepareMultipleChoiceUpdatePayloadForChangeRequest(
            sanitizedCategory,
            targetId,
            payload,
            {
              dictionarySnapshot,
              omitStatusWhenMissingInput: true,
            }
          )).payload
          : await this.prepareMultipleChoicePayloadForChangeRequest(payload, {
            category: sanitizedCategory,
            dictionarySnapshot,
            omitStatusWhenMissingInput: true,
          });

        return persistHandler({
          operation,
          targetId,
          payload: normalizedPayload,
          rowIndex,
          stt,
        });
      }
      : persistHandler;

    const existingQuestionMap = await buildExistingQuestionMapForImportCompare(sanitizedCategory, {
      // Xác nhận import phải đối chiếu cả test + production để tránh lệch trạng thái so với preview.
      useApprovalData: mode === 'approval_queue',
    });
    // Re-check theo request đang chờ duyệt để chặn gửi lặp khi người dùng bấm xác nhận nhiều lần.
    const pendingRequestIndex = mode === 'approval_queue'
      ? await buildPendingQuestionRequestIndex(sanitizedCategory)
      : createEmptyPendingQuestionRequestIndex();
    const {
      results,
      importedCount,
      createdCount,
      updatedCount,
      queuedCount,
    } = await processMultipleChoiceImportConfirmQueue({
      previewData,
      sanitizedCategory,
      mode,
      persistHandler: persistHandlerWithAutoAnnotation,
      editorInfo,
      currentBatchId,
      existingQuestionMap,
      pendingRequestIndex,
      executeUpdate: ({ category: updateCategory, targetId, payload: updatePayload, editorInfo: updateEditorInfo }) =>
        this.updateMultipleChoiceQuestion(
          updateCategory,
          targetId,
          updatePayload,
          updateEditorInfo,
          {
            skipDuplicateValidation: true,
            dictionarySnapshot,
            omitStatusWhenMissingInput: true,
          }
        ),
      executeCreate: ({ category: createCategory, payload: createPayload, editorInfo: createEditorInfo }) =>
        this.createMultipleChoiceQuestion(createCategory, createPayload, createEditorInfo, {
          dictionarySnapshot,
          omitStatusWhenMissingInput: true,
        }),
      helpers: IMPORT_CONFIRM_HELPERS,
    });

    removeImportPreview(normalizedPreviewId);

    const summary = buildMultipleChoiceImportConfirmSummary({
      results,
      importedCount,
      createdCount,
      updatedCount,
      queuedCount,
    });

    return {
      summary,
      results,
      selectedSheet: sanitizeId(previewData.selectedSheet),
      sourceFileName: sanitizeId(previewData.sourceFileName),
    };
  },

};

export default questionService;
