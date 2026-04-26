import Question from '../../models/Question.js';
import Exam from '../../models/Exam.js';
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
import {
  sanitizeAnnotations,
  mapFirestoreDoc,
  buildStoredMultipleChoicePayload,
  normalizeDictionaryAutoAnnotationSnapshot,
  buildAutoAnnotationsFromDictionarySnapshot,
} from './core/questionAnnotationService.js';
const IMPORT_TEMPLATE_FILE_NAME = 'import_qbroker_template.xlsx';
const EXPORT_FILE_NAME = 'export_qbroker_questions.xlsx';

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
    topicNumber: preparedPayload.topicNumber,
  };

  if (sanitizedCategory) {
    normalizedPayload.category = sanitizedCategory;
  }

  return normalizedPayload;
};

const prepareMultipleChoiceQuestionPayload = async (payload, options = {}) => {
  const sanitizedOptions = sanitizeMultipleChoiceOptions(payload.options);
  const correctOptionCount = sanitizedOptions.filter((option) => option.isCorrect).length;
  const hasTopicNumberInput = !(payload.topicNumber === null || payload.topicNumber === undefined || payload.topicNumber === '');
  const topicNumber = parseTopicNumber(payload.topicNumber);

  if (sanitizedOptions.length < 2 || correctOptionCount !== 1) {
    throwBadRequestError('Danh sách đáp án không hợp lệ sau chuẩn hóa.');
  }

  if (hasTopicNumberInput && topicNumber === null) {
    throwBadRequestError('Vui lòng chọn chuyên đề (1-14).');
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
    const preparedPayload = await prepareMultipleChoiceQuestionPayload(payload, {
      dictionarySnapshot: options?.dictionarySnapshot,
    });
    const sanitizedCategory = sanitizeId(options?.category || payload?.category);

    return buildNormalizedMultipleChoicePayload({
      preparedPayload,
      payload,
      sanitizedCategory,
    });
  },

  async createMultipleChoiceQuestion(category, payload, editorInfo = null, options = {}) {
    const sanitizedCategory = sanitizeId(category);
    const preparedPayload = await prepareMultipleChoiceQuestionPayload(payload, {
      dictionarySnapshot: options?.dictionarySnapshot,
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
        }
      );
    }

    const mutationPayload = buildMultipleChoiceQuestionMutation({
      preparedPayload,
      payload,
      sanitizedCategory,
      editorInfo,
    });
    const question = await Question.create(mutationPayload);

    return mapFirestoreDoc(question);
  },

  // Cập nhật câu hỏi trắc nghiệm
  async updateMultipleChoiceQuestion(category, questionId, payload, editorInfo = null, options = {}) {
    const sanitizedCategory = sanitizeId(category);
    const sanitizedQuestionId = sanitizeId(questionId);
    const preparedPayload = await prepareMultipleChoiceQuestionPayload(payload, {
      dictionarySnapshot: options?.dictionarySnapshot,
    });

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
      { new: true }
    );

    if (!question) {
      throwNotFoundError('Không tìm thấy câu hỏi.');
    }

    return mapFirestoreDoc(question);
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

    if (uniqueQuestionIds.length > 500) {
      throwBadRequestError('Mỗi lần chỉ được cập nhật tối đa 500 câu hỏi.');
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
        }
        : null;

      try {
        if (mode === 'approval_queue') {
          queuedCandidates.push({
            questionId,
            category,
            currentTopicNumber,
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

        await this.updateMultipleChoiceQuestion(
          category,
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
          category,
          message: 'Đã cập nhật chuyên đề thành công.',
        });
      } catch (error) {
        results.push({
          questionId,
          status: 'failed',
          category,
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
    const sanitizedCategory = sanitizeId(category);
    const sanitizedQuestionId = sanitizeId(questionId);

    if (!sanitizedQuestionId) {
      throwBadRequestError('Thiếu ID câu hỏi.');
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
      throwNotFoundError('Không tìm thấy câu hỏi.');
    }

    const mapped = mapFirestoreDoc(question);
    const actualCategory = sanitizeId(mapped?.category || question?.category);
    const examsMap = await buildExamUsageMap({
      category: actualCategory,
      errorContext: 'Error fetching exams for question detail usage:',
    });

    mapped.usedInExams = examsMap.get(mapped.id) || [];
    return mapped;
  },

  // Xóa câu hỏi trắc nghiệm
  async deleteQuestion(category, questionId) {
    const sanitizedQuestionId = sanitizeId(questionId);

    const question = await Question.findOneAndDelete({ _id: sanitizedQuestionId });
    if (!question) {
      throwNotFoundError('Không tìm thấy câu hỏi.');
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
          }
        ),
      executeCreate: ({ category: createCategory, payload: createPayload, editorInfo: createEditorInfo }) =>
        this.createMultipleChoiceQuestion(createCategory, createPayload, createEditorInfo, {
          dictionarySnapshot,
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
        const normalizedPayload = await this.prepareMultipleChoicePayloadForChangeRequest(payload, {
          category: sanitizedCategory,
          dictionarySnapshot,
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
          }
        ),
      executeCreate: ({ category: createCategory, payload: createPayload, editorInfo: createEditorInfo }) =>
        this.createMultipleChoiceQuestion(createCategory, createPayload, createEditorInfo, {
          dictionarySnapshot,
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
