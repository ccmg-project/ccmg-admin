import Exam from '../../models/Exam.js';
import Essay from '../../models/Essay.js';
import Question from '../../models/Question.js';
import mongoose from 'mongoose';
import { normalizeQuestionContent } from '../../utils/textSanitizer.js';
import {
  createBulkActionJob,
  findBulkActionJob,
  markBulkActionJobRunning,
  markBulkActionJobCompleted,
  markBulkActionJobFailed,
  buildBulkActionJobResponse,
} from '../common/bulkActionJobStoreService.js';

const sanitizeId = (value) => (typeof value === 'string' || typeof value === 'number' ? value.toString().trim() : '');
const BULK_EXAM_JOB_MODULE = 'exam';
const EXAM_STATUS = Object.freeze({
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  OUT_DATE: 'outDate',
});
const EXAM_STATUS_VALUES = Object.freeze([
  EXAM_STATUS.ACTIVE,
  EXAM_STATUS.INACTIVE,
  EXAM_STATUS.OUT_DATE,
]);

const parseExamStatus = (value, options = {}) => {
  const defaultValue = Object.prototype.hasOwnProperty.call(options, 'defaultValue')
    ? options.defaultValue
    : EXAM_STATUS.ACTIVE;
  if (value === null || value === undefined || value === '') {
    return sanitizeId(defaultValue);
  }

  const normalized = sanitizeId(value);
  if (!normalized) return sanitizeId(defaultValue);
  if (!EXAM_STATUS_VALUES.includes(normalized)) return null;
  return normalized;
};

const RANDOM_MULTIPLE_CHOICE_RULES = Object.freeze({
  CO_SO: Object.freeze({ total: 40, priorityRatio: 0.8 }),
  CHUYEN_MON: Object.freeze({ total: 30, priorityRatio: 0.8 }),
});

const shuffleList = (items) => {
  const cloned = Array.isArray(items) ? [...items] : [];
  for (let i = cloned.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [cloned[i], cloned[j]] = [cloned[j], cloned[i]];
  }
  return cloned;
};

const splitByPriorityRatio = (total, priorityRatio) => {
  const priorityCount = Math.round(total * priorityRatio);
  const nonPriorityCount = total - priorityCount;
  return { priorityCount, nonPriorityCount };
};

const buildQuestionContentKey = (value) => {
  const normalized = normalizeQuestionContent(value);
  return normalized ? normalized.toLowerCase() : '';
};

const buildQuestionIdKey = (value) => sanitizeId(value);

const chooseRandomUniqueByContent = (pool, count, existingContentKeys = new Set()) => {
  const selected = [];
  const shuffled = shuffleList(pool);

  for (const item of shuffled) {
    if (selected.length >= count) break;

    const contentKey = buildQuestionContentKey(item?.content || '');
    if (contentKey && existingContentKeys.has(contentKey)) {
      continue;
    }

    selected.push(item);
    if (contentKey) {
      existingContentKeys.add(contentKey);
    }
  }

  return selected;
};

const buildQuestionPriorityFilter = (category, isPriority) => {
  if (isPriority) {
    return { category, isPriority: true };
  }

  // Không ưu tiên bao gồm: false, null, thiếu field (dữ liệu cũ)
  return {
    category,
    $or: [
      { isPriority: false },
      { isPriority: null },
      { isPriority: { $exists: false } },
    ],
  };
};

// Hàm escape regex
const escapeRegex = (str) => {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

// Hàm tạo regex linh hoạt
const createFlexibleRegex = (str) => {
  const escaped = escapeRegex(str.trim());
  const flexibleSpaces = escaped.replace(/\s+/g, '\\s+');
  return new RegExp(`^${flexibleSpaces}$`, 'i');
};

const mapExamDoc = (doc, defaults = {}) => {
  if (!doc) return null;

  return {
    id: doc.id,
    ...defaults,
    name: doc.name,
    category: doc.category || defaults.category,
    time: doc.time,
    status: parseExamStatus(doc.status, { defaultValue: EXAM_STATUS.ACTIVE }) || EXAM_STATUS.ACTIVE,
    type: doc.type || 'multiple-choice',
    questions: Array.isArray(doc.questions) ? doc.questions : [],
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    questionCount: Array.isArray(doc.questions) ? doc.questions.length : 0,
  };
};

// Kiểm tra xem câu hỏi có được sử dụng trong kỳ thi hay không
export const isQuestionUsed = async (category, questionId) => {
  const sanitizedContextId = sanitizeId(category);
  const sanitizedQuestionId = sanitizeId(questionId);
  if (!sanitizedContextId || !sanitizedQuestionId) return { isUsed: false, exams: [] };

  // Kiểm tra xem câu hỏi có được sử dụng trong kỳ thi hay không
  const objectId = mongoose.Types.ObjectId.isValid(sanitizedQuestionId) ? new mongoose.Types.ObjectId(sanitizedQuestionId) : null;

  const exams = await Exam.find({
    category: sanitizedContextId,
    $or: [
      { 'questions.questionId': sanitizedQuestionId },
      ...(objectId ? [{ 'questions.questionId': objectId }] : [])
    ]
  }, 'name');

  const usedExams = exams.map(e => e.name || 'Không tên');

  return {
    isUsed: usedExams.length > 0,
    exams: usedExams
  };
};

export const checkDuplicateExamName = async (name, category, type = 'multiple-choice', excludeId = null) => {
  if (!name) return false;
  const regex = createFlexibleRegex(name);
  const contextId = sanitizeId(category);

  // Kiểm tra xem tên đề có tồn tại trong khóa học hay không
  const query = { name: { $regex: regex }, category: contextId, type };
  if (excludeId) query._id = { $ne: excludeId };

  const exists = await Exam.exists(query);
  return !!exists;
};

export const assertUniqueExamQuestions = async (category, questions, type = 'multiple-choice') => {
  const sanitizedCategory = sanitizeId(category);
  const sourceQuestions = Array.isArray(questions) ? questions : [];

  const seenIds = new Set();
  const duplicateIdCount = sourceQuestions.reduce((count, item) => {
    const idKey = buildQuestionIdKey(item?.questionId);
    if (!idKey) return count;
    if (seenIds.has(idKey)) return count + 1;
    seenIds.add(idKey);
    return count;
  }, 0);

  if (duplicateIdCount > 0) {
    throw Object.assign(new Error('Danh sách câu hỏi chứa phần tử trùng ID.'), { status: 400 });
  }

  const questionIds = [...seenIds];
  if (questionIds.length === 0) {
    return;
  }

  const invalidQuestionId = questionIds.find((id) => !mongoose.Types.ObjectId.isValid(id));
  if (invalidQuestionId) {
    throw Object.assign(new Error('Danh sách câu hỏi có ID không hợp lệ.'), { status: 400 });
  }

  const model = type === 'essay' ? Essay : Question;
  const docs = await model.find({ _id: { $in: questionIds }, category: sanitizedCategory }, '_id content');
  if (docs.length !== questionIds.length) {
    throw Object.assign(new Error('Danh sách câu hỏi có phần tử không tồn tại hoặc sai danh mục.'), { status: 400 });
  }

  const docMap = new Map(docs.map((doc) => [doc._id.toString(), doc]));
  const seenContents = new Set();

  for (const item of sourceQuestions) {
    const idKey = buildQuestionIdKey(item?.questionId);
    const current = docMap.get(idKey);
    if (!current) continue;

    const contentKey = buildQuestionContentKey(current.content || '');
    if (!contentKey) continue;

    if (seenContents.has(contentKey)) {
      throw Object.assign(new Error('Danh sách câu hỏi chứa nội dung trùng nhau sau khi chuẩn hóa.'), { status: 400 });
    }

    seenContents.add(contentKey);
  }
};

export const randomMultipleChoiceQuestionsByPriority = async (category) => {
  const sanitizedCategory = sanitizeId(category);
  const rule = RANDOM_MULTIPLE_CHOICE_RULES[sanitizedCategory];

  if (!rule) {
    throw Object.assign(new Error('Danh mục không hợp lệ để random đề trắc nghiệm.'), { status: 400 });
  }

  const { priorityCount, nonPriorityCount } = splitByPriorityRatio(rule.total, rule.priorityRatio);

  const [priorityPool, nonPriorityPool] = await Promise.all([
    Question.find(buildQuestionPriorityFilter(sanitizedCategory, true), '_id content'),
    Question.find(buildQuestionPriorityFilter(sanitizedCategory, false), '_id content'),
  ]);

  if (priorityPool.length < priorityCount) {
    throw Object.assign(
      new Error(`Không đủ câu hỏi ưu tiên cho danh mục ${sanitizedCategory}. Cần ${priorityCount}, hiện có ${priorityPool.length}.`),
      { status: 400 }
    );
  }

  if (nonPriorityPool.length < nonPriorityCount) {
    throw Object.assign(
      new Error(`Không đủ câu hỏi không ưu tiên cho danh mục ${sanitizedCategory}. Cần ${nonPriorityCount}, hiện có ${nonPriorityPool.length}.`),
      { status: 400 }
    );
  }

  const selectedPriority = chooseRandomUniqueByContent(priorityPool, priorityCount);
  if (selectedPriority.length < priorityCount) {
    throw Object.assign(
      new Error(`Không đủ câu hỏi ưu tiên khác nội dung cho danh mục ${sanitizedCategory}. Cần ${priorityCount}, hiện có ${selectedPriority.length}.`),
      { status: 400 }
    );
  }

  const selectedContentKeys = new Set(
    selectedPriority
      .map((item) => buildQuestionContentKey(item.content || ''))
      .filter(Boolean)
  );

  const selectedNonPriority = chooseRandomUniqueByContent(nonPriorityPool, nonPriorityCount, selectedContentKeys);
  if (selectedNonPriority.length < nonPriorityCount) {
    throw Object.assign(
      new Error(`Không đủ câu hỏi không ưu tiên khác nội dung cho danh mục ${sanitizedCategory}. Cần ${nonPriorityCount}, hiện có ${selectedNonPriority.length}.`),
      { status: 400 }
    );
  }

  const questionIds = shuffleList([...selectedPriority, ...selectedNonPriority]).map((q) => q._id.toString());

  return {
    category: sanitizedCategory,
    total: rule.total,
    priorityCount,
    nonPriorityCount,
    questionIds,
  };
};

// ========== ĐỀ THI TRẮC NGHIỆM TỰ LUẬN ==========

const buildExamPayload = (name, time, category, questions, type, options = {}) => {
  const normalizedName = name ? name.trim().replace(/\s+/g, ' ') : name;
  // Chuyển đổi questionId thành ObjectId nếu cần
  const formattedQuestions = (questions || []).map(q => {
    let qId = q.questionId;
    try {
      if (typeof qId === 'string' && qId.length === 24) {
        qId = new mongoose.Types.ObjectId(qId);
      }
    } catch (e) {
      // ignore
    }
    return { ...q, questionId: qId };
  });

  const payload = {
    name: normalizedName,
    category,
    type,
    time,
    questions: formattedQuestions
  };

  if (options?.includeStatus) {
    payload.status = options.status;
  }

  return payload;
};

// Lấy thông tin bộ đề
export const getExamById = async (category, examId, type = 'multiple-choice') => {
  const sanitizedCourseId = sanitizeId(category);
  const sanitizedExamId = sanitizeId(examId);
  if (!sanitizedExamId) throw Object.assign(new Error('Thiếu ID bộ đề.'), { status: 400 });

  const query = { _id: sanitizedExamId };
  if (sanitizedCourseId) query.category = sanitizedCourseId;
  if (type) query.type = type;

  const exam = await Exam.findOne(query);
  if (!exam) throw Object.assign(new Error('Không tìm thấy bộ đề.'), { status: 404 });
  return mapExamDoc(exam, { type });
};

// Tạo bộ đề
export const createMultipleChoiceExam = async (category, payload) => {
  const sanitizedCourseId = sanitizeId(category);
  if (!sanitizedCourseId) throw Object.assign(new Error('Không tìm thấy khóa học để tạo bộ đề.'), { status: 400 });

  await assertUniqueExamQuestions(sanitizedCourseId, payload.questions, 'multiple-choice');
  const normalizedStatus = parseExamStatus(payload?.status, { defaultValue: EXAM_STATUS.ACTIVE });
  if (!normalizedStatus) {
    throw Object.assign(new Error(`Trạng thái bộ đề phải là một trong các giá trị: ${EXAM_STATUS_VALUES.join(', ')}.`), { status: 400 });
  }

  const exam = await Exam.create(
    buildExamPayload(
      payload.name,
      payload.time,
      sanitizedCourseId,
      payload.questions,
      'multiple-choice',
      {
        includeStatus: true,
        status: normalizedStatus,
      }
    )
  );
  return mapExamDoc(exam, { type: 'multiple-choice' });
};

// Cập nhật bộ đề
export const updateMultipleChoiceExam = async (category, examId, payload) => {
  const sanitizedCourseId = sanitizeId(category);
  const sanitizedExamId = sanitizeId(examId);
  if (!sanitizedCourseId || !sanitizedExamId) throw Object.assign(new Error('Thiếu ID.'), { status: 400 });

  await assertUniqueExamQuestions(sanitizedCourseId, payload.questions, 'multiple-choice');
  const hasStatusInput = !(payload?.status === null || payload?.status === undefined || payload?.status === '');
  const normalizedStatus = parseExamStatus(payload?.status, { defaultValue: '' });
  if (hasStatusInput && !normalizedStatus) {
    throw Object.assign(new Error(`Trạng thái bộ đề phải là một trong các giá trị: ${EXAM_STATUS_VALUES.join(', ')}.`), { status: 400 });
  }

  const updatePayload = buildExamPayload(
    payload.name,
    payload.time,
    sanitizedCourseId,
    payload.questions,
    'multiple-choice'
  );
  if (hasStatusInput) {
    updatePayload.status = normalizedStatus;
  }

  const exam = await Exam.findOneAndUpdate(
    { _id: sanitizedExamId, category: sanitizedCourseId, type: 'multiple-choice' },
    { $set: updatePayload },
    { new: true }
  );

  if (!exam) throw Object.assign(new Error('Không tìm thấy bộ đề.'), { status: 404 });
  return mapExamDoc(exam, { type: 'multiple-choice' });
};

// Xóa bộ đề
export const deleteMultipleChoiceExam = async (category, examId) => {
  const result = await Exam.findOneAndDelete({ _id: sanitizeId(examId), category: sanitizeId(category), type: 'multiple-choice' });
  if (!result) throw Object.assign(new Error('Không tìm thấy bộ đề.'), { status: 404 });
  return true;
};

export const listMultipleChoiceExams = async (category) => {
  const sanitizedCourseId = sanitizeId(category);
  if (!sanitizedCourseId) throw Object.assign(new Error('Thiếu khóa học.'), { status: 400 });

  const exams = await Exam.find({ category: sanitizedCourseId, type: 'multiple-choice' }).sort({ updatedAt: -1 });
  return exams.map(e => mapExamDoc(e, { type: 'multiple-choice' }));
};

// ========== ĐỀ THI TỰ LUẬN ==========

// Tạo bộ đề
export const createEssayExam = async (payload) => {
  const categoryId = sanitizeId(payload.category);
  if (!categoryId) throw Object.assign(new Error('Thiếu danh mục.'), { status: 400 });

  await assertUniqueExamQuestions(categoryId, payload.questions, 'essay');
  const normalizedStatus = parseExamStatus(payload?.status, { defaultValue: EXAM_STATUS.ACTIVE });
  if (!normalizedStatus) {
    throw Object.assign(new Error(`Trạng thái bộ đề phải là một trong các giá trị: ${EXAM_STATUS_VALUES.join(', ')}.`), { status: 400 });
  }

  const exam = await Exam.create(
    buildExamPayload(
      payload.name,
      payload.time,
      categoryId,
      payload.questions,
      'essay',
      {
        includeStatus: true,
        status: normalizedStatus,
      }
    )
  );
  return mapExamDoc(exam, { type: 'essay' });
};

// Cập nhật bộ đề
export const updateEssayExam = async (category, examId, payload) => {
  const categoryId = sanitizeId(category);

  await assertUniqueExamQuestions(categoryId, payload.questions, 'essay');
  const hasStatusInput = !(payload?.status === null || payload?.status === undefined || payload?.status === '');
  const normalizedStatus = parseExamStatus(payload?.status, { defaultValue: '' });
  if (hasStatusInput && !normalizedStatus) {
    throw Object.assign(new Error(`Trạng thái bộ đề phải là một trong các giá trị: ${EXAM_STATUS_VALUES.join(', ')}.`), { status: 400 });
  }

  const updatePayload = buildExamPayload(
    payload.name,
    payload.time,
    categoryId,
    payload.questions,
    'essay'
  );
  if (hasStatusInput) {
    updatePayload.status = normalizedStatus;
  }

  const result = await Exam.findOneAndUpdate(
    { _id: sanitizeId(examId), category: categoryId, type: 'essay' },
    { $set: updatePayload },
    { new: true }
  );
  if (!result) throw Object.assign(new Error('Không có bộ đề này.'), { status: 404 });
  return mapExamDoc(result, { type: 'essay' });
};

// Xóa bộ đề
export const deleteEssayExam = async (category, examId) => {
  const result = await Exam.findOneAndDelete({ _id: sanitizeId(examId), category: sanitizeId(category), type: 'essay' });
  if (!result) throw Object.assign(new Error('Lỗi xóa.'), { status: 404 });
  return true;
};

// Danh sách bộ đề
export const listEssayExams = async (filters = {}) => {
  const categoryId = sanitizeId(filters.category);
  let query = { type: 'essay' };
  if (categoryId) query.category = categoryId;

  const exams = await Exam.find(query).sort({ updatedAt: -1 });
  return exams.map(e => mapExamDoc(e, { type: 'essay' }));
};

// Cập nhật nhanh trạng thái cho nhiều bộ đề, dùng chung cho luồng trực tiếp và luồng gửi duyệt.
export const bulkUpdateExamStatus = async ({
  examIds = [],
  status = '',
  mode = 'direct',
  queueBulkUpdateRequest = null,
} = {}) => {
  const normalizedStatus = parseExamStatus(status, { defaultValue: '' });
  if (!EXAM_STATUS_VALUES.includes(normalizedStatus)) {
    throw Object.assign(new Error(`Trạng thái bộ đề phải là một trong các giá trị: ${EXAM_STATUS_VALUES.join(', ')}.`), { status: 400 });
  }

  if (!Array.isArray(examIds) || examIds.length === 0) {
    throw Object.assign(new Error('Vui lòng chọn ít nhất 1 bộ đề để cập nhật trạng thái.'), { status: 400 });
  }

  const normalizedExamIds = examIds.map((item) => sanitizeId(item)).filter(Boolean);
  const uniqueExamIds = Array.from(new Set(normalizedExamIds));
  if (uniqueExamIds.length === 0) {
    throw Object.assign(new Error('Danh sách bộ đề không hợp lệ.'), { status: 400 });
  }

  if (mode === 'approval_queue' && typeof queueBulkUpdateRequest !== 'function') {
    throw Object.assign(new Error('Thiếu hàm tạo request duyệt nhóm cho cập nhật trạng thái bộ đề.'), { status: 500 });
  }

  const validObjectIds = uniqueExamIds.filter((item) => mongoose.Types.ObjectId.isValid(item));
  const invalidIdSet = new Set(uniqueExamIds.filter((item) => !mongoose.Types.ObjectId.isValid(item)));
  const examDocs = validObjectIds.length > 0
    ? await Exam.find({ _id: { $in: validObjectIds } }).lean()
    : [];
  const examMap = new Map(examDocs.map((doc) => [sanitizeId(doc?._id || doc?.id), doc]));

  const queuedCandidates = [];
  const results = [];
  for (const examId of uniqueExamIds) {
    if (invalidIdSet.has(examId)) {
      results.push({
        examId,
        status: 'failed',
        message: 'ID bộ đề không hợp lệ.',
      });
      continue;
    }

    const examDoc = examMap.get(examId);
    if (!examDoc) {
      results.push({
        examId,
        status: 'failed',
        message: 'Không tìm thấy bộ đề tương ứng.',
      });
      continue;
    }

    const mappedExam = mapExamDoc(examDoc, { type: examDoc?.type || 'multiple-choice' });
    const currentStatus = parseExamStatus(mappedExam?.status, {
      defaultValue: EXAM_STATUS.ACTIVE,
    }) || EXAM_STATUS.ACTIVE;
    if (currentStatus === normalizedStatus) {
      results.push({
        examId,
        status: 'skipped',
        message: 'Bộ đề đã ở đúng trạng thái, không cần cập nhật.',
      });
      continue;
    }

    const category = sanitizeId(mappedExam?.category || examDoc?.category);
    const examType = sanitizeId(mappedExam?.type || examDoc?.type || 'multiple-choice');
    if (mode === 'approval_queue') {
      queuedCandidates.push({
        examId,
        category,
        type: examType,
        name: sanitizeId(mappedExam?.name || examDoc?.name),
        // Lưu fingerprint nhẹ để hỗ trợ fallback map khi id test/prod lệch nhau.
        nameFingerprint: normalizeQuestionContent(mappedExam?.name || examDoc?.name || '').toLowerCase(),
        currentStatus,
      });
      results.push({
        examId,
        status: 'ready',
        category,
        type: examType,
        message: 'Đã sẵn sàng đưa vào request duyệt nhóm cập nhật trạng thái.',
      });
      continue;
    }

    await Exam.updateOne(
      { _id: examId },
      { $set: { status: normalizedStatus } }
    );
    results.push({
      examId,
      status: 'updated',
      category,
      type: examType,
      message: 'Đã cập nhật trạng thái bộ đề thành công.',
    });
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

  return {
    summary: {
      total: uniqueExamIds.length,
      updated: results.filter((item) => item.status === 'updated').length,
      queued: results.filter((item) => item.status === 'queued').length,
      skipped: results.filter((item) => item.status === 'skipped').length,
      failed: results.filter((item) => item.status === 'failed').length,
      requestCount: approvalRequest ? 1 : 0,
      targetStatus: normalizedStatus,
    },
    results,
    approvalRequest,
  };
};

// Khởi tạo job nền cho thao tác bulk của module exam để tránh timeout request lớn.
export const startBulkExamActionJob = async ({
  action = '',
  metadata = null,
  execute = null,
} = {}) => {
  if (typeof execute !== 'function') {
    throw Object.assign(new Error('Thiếu hàm xử lý job bulk cho module exam.'), { status: 500 });
  }

  const normalizedAction = sanitizeId(action);
  if (!normalizedAction) {
    throw Object.assign(new Error('Thiếu action cho job xử lý bulk bộ đề.'), { status: 400 });
  }

  const jobRecord = createBulkActionJob({
    module: BULK_EXAM_JOB_MODULE,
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
        message: error?.message || 'Xử lý tác vụ bulk bộ đề thất bại.',
        status: Number.isInteger(error?.status) ? error.status : 500,
      });
    }
  });

  return buildBulkActionJobResponse(jobRecord);
};

// Lấy trạng thái job bulk của module exam để frontend polling.
export const getBulkExamActionJobStatus = (jobId) => {
  const job = findBulkActionJob(jobId);
  if (!job || sanitizeId(job?.module) !== BULK_EXAM_JOB_MODULE) {
    throw Object.assign(new Error('Không tìm thấy job xử lý bulk bộ đề hoặc job đã hết hạn.'), { status: 404 });
  }

  return buildBulkActionJobResponse(job);
};

export default {
  getExamById,
  createMultipleChoiceExam,
  listMultipleChoiceExams,
  updateMultipleChoiceExam,
  deleteMultipleChoiceExam,
  createEssayExam,
  listEssayExams,
  updateEssayExam,
  deleteEssayExam,
  bulkUpdateExamStatus,
  startBulkExamActionJob,
  getBulkExamActionJobStatus,
  checkDuplicateExamName,
  isQuestionUsed,
  randomMultipleChoiceQuestionsByPriority,
  assertUniqueExamQuestions,
};

