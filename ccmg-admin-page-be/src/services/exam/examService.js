import Exam from '../../models/Exam.js';
import Essay from '../../models/Essay.js';
import Question from '../../models/Question.js';
import mongoose from 'mongoose';
import { normalizeQuestionContent } from '../../utils/textSanitizer.js';
import {
  parseTopicNumber,
  assertTopicNumberAllowedForCategory,
  normalizeQuestionCategory,
  parseQuestionStatus,
  QUESTION_STATUS,
} from '../question/core/questionSharedService.js';
import { getMultipleChoiceExamCompositionRule } from '../../constants/examCompositionRules.js';
import { validateMultipleChoiceExamComposition } from './core/examCompositionRuleService.js';
import {
  createBulkActionJob,
  findBulkActionJob,
  markBulkActionJobRunning,
  markBulkActionJobCompleted,
  markBulkActionJobFailed,
  buildBulkActionJobResponse,
} from '../common/bulkActionJobStoreService.js';

const sanitizeId = (value) => {
  if (value === null || value === undefined) return '';

  if (typeof value === 'string' || typeof value === 'number') {
    return value.toString().trim();
  }

  if (typeof value === 'object') {
    // Hỗ trợ ObjectId để các luồng random/validate không bị hụt dữ liệu do mất khóa định danh.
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

const shuffleList = (items) => {
  const cloned = Array.isArray(items) ? [...items] : [];
  for (let i = cloned.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [cloned[i], cloned[j]] = [cloned[j], cloned[i]];
  }
  return cloned;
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

// Câu hỏi hợp lệ để đưa vào bộ đề phải ở trạng thái active.
const isQuestionStatusActive = (value) => (
  parseQuestionStatus(value, { defaultValue: QUESTION_STATUS.ACTIVE }) === QUESTION_STATUS.ACTIVE
);

// Bộ lọc trạng thái active, vẫn tương thích dữ liệu cũ chưa có field status.
const buildActiveQuestionStatusFilter = () => ({
  status: {
    $nin: [QUESTION_STATUS.INACTIVE, QUESTION_STATUS.OUT_DATE],
  },
});

const buildQuestionTopicMap = (questions = [], allowedTopicSet = new Set()) => {
  const topicMap = new Map();
  for (const question of questions) {
    const topicNumber = parseTopicNumber(question?.topicNumber);
    if (topicNumber === null || !allowedTopicSet.has(topicNumber)) continue;

    const currentList = topicMap.get(topicNumber) || [];
    currentList.push(question);
    topicMap.set(topicNumber, currentList);
  }
  return topicMap;
};

const buildTopicAvailabilityStats = ({
  topics = [],
  topicMap = new Map(),
  selectedIdSet = new Set(),
  selectedContentSet = new Set(),
}) => {
  const normalizedTopics = Array.isArray(topics) ? topics : [];

  return normalizedTopics.map((topicNumber) => {
    const candidates = topicMap.get(topicNumber) || [];
    let availableUniqueCount = 0;
    const localSeenContents = new Set();

    for (const candidate of candidates) {
      const questionId = buildQuestionIdKey(candidate?._id || candidate?.id);
      if (!questionId || selectedIdSet.has(questionId)) {
        continue;
      }

      const contentKey = buildQuestionContentKey(candidate?.content || '');
      if (contentKey && (selectedContentSet.has(contentKey) || localSeenContents.has(contentKey))) {
        continue;
      }

      availableUniqueCount += 1;
      if (contentKey) {
        localSeenContents.add(contentKey);
      }
    }

    return {
      topicNumber,
      totalCount: candidates.length,
      availableUniqueCount,
    };
  });
};

const formatTopicAvailabilityDiagnostics = (stats = []) => {
  const normalizedStats = Array.isArray(stats) ? stats : [];
  if (normalizedStats.length === 0) return '';

  // Hiển thị số liệu khả dụng theo từng chuyên đề để dễ xác định nguyên nhân thiếu.
  return normalizedStats
    .map((item) => `CD${item.topicNumber}: tổng ${item.totalCount}, khả dụng không trùng ${item.availableUniqueCount}`)
    .join(' | ');
};

// Backtracking giúp chọn đủ câu tối thiểu theo từng chuyên đề khi dữ liệu có trùng nội dung.
const pickMinimumByTopicWithBacktracking = ({
  topics = [],
  minPerTopic = 1,
  topicMap = new Map(),
  selectedIdSet = new Set(),
  selectedContentSet = new Set(),
}) => {
  const normalizedMin = Number(minPerTopic);
  if (!Number.isInteger(normalizedMin) || normalizedMin < 1) {
    return [];
  }

  const selected = [];
  const orderedTopics = [...topics].sort((a, b) => {
    const countA = (topicMap.get(a) || []).length;
    const countB = (topicMap.get(b) || []).length;
    return countA - countB;
  });

  const tryPick = (topicCursor = 0, pickedForTopic = 0) => {
    if (topicCursor >= orderedTopics.length) {
      return true;
    }

    const topicNumber = orderedTopics[topicCursor];
    const candidates = shuffleList(topicMap.get(topicNumber) || []);

    for (const candidate of candidates) {
      const questionId = buildQuestionIdKey(candidate?._id || candidate?.id);
      if (!questionId || selectedIdSet.has(questionId)) {
        continue;
      }

      const contentKey = buildQuestionContentKey(candidate?.content || '');
      if (contentKey && selectedContentSet.has(contentKey)) {
        continue;
      }

      selected.push(candidate);
      selectedIdSet.add(questionId);
      if (contentKey) {
        selectedContentSet.add(contentKey);
      }

      const nextPickedForTopic = pickedForTopic + 1;
      const shouldMoveNextTopic = nextPickedForTopic >= normalizedMin;
      const isSuccess = shouldMoveNextTopic
        ? tryPick(topicCursor + 1, 0)
        : tryPick(topicCursor, nextPickedForTopic);
      if (isSuccess) {
        return true;
      }

      selected.pop();
      selectedIdSet.delete(questionId);
      if (contentKey) {
        selectedContentSet.delete(contentKey);
      }
    }

    return false;
  };

  return tryPick(0, 0) ? selected : null;
};

const pickRandomByTopicGroup = ({
  topics = [],
  count = 0,
  topicMap = new Map(),
  selectedIdSet = new Set(),
  selectedContentSet = new Set(),
}) => {
  const normalizedCount = Number(count);
  if (!Number.isInteger(normalizedCount) || normalizedCount < 1) {
    return [];
  }

  const topicSet = new Set(topics);
  const candidatePool = [];
  for (const [topicNumber, questions] of topicMap.entries()) {
    if (!topicSet.has(topicNumber)) continue;
    candidatePool.push(...questions);
  }

  const selected = chooseRandomUniqueByContent(
    candidatePool.filter((question) => {
      const questionId = buildQuestionIdKey(question?._id || question?.id);
      if (!questionId || selectedIdSet.has(questionId)) {
        return false;
      }
      const contentKey = buildQuestionContentKey(question?.content || '');
      return !contentKey || !selectedContentSet.has(contentKey);
    }),
    normalizedCount,
    new Set(selectedContentSet)
  );

  for (const question of selected) {
    const questionId = buildQuestionIdKey(question?._id || question?.id);
    const contentKey = buildQuestionContentKey(question?.content || '');
    selectedIdSet.add(questionId);
    if (contentKey) {
      selectedContentSet.add(contentKey);
    }
  }

  return selected;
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
  const normalizedCategory = normalizeQuestionCategory(sanitizedCategory);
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
  const docs = await model.find(
    { _id: { $in: questionIds }, category: sanitizedCategory },
    '_id content topicNumber status'
  );
  if (docs.length !== questionIds.length) {
    throw Object.assign(new Error('Danh sách câu hỏi có phần tử không tồn tại hoặc sai danh mục.'), { status: 400 });
  }

  const docMap = new Map(docs.map((doc) => [doc._id.toString(), doc]));
  const seenContents = new Set();
  const selectedTopicNumbers = [];

  for (const item of sourceQuestions) {
    const idKey = buildQuestionIdKey(item?.questionId);
    const current = docMap.get(idKey);
    if (!current) continue;

    if (type === 'multiple-choice') {
      // Chỉ cho phép thêm câu hỏi đang active vào bộ đề để đảm bảo đầu ra phát hành.
      if (!isQuestionStatusActive(current?.status)) {
        throw Object.assign(new Error('Danh sách câu hỏi có phần tử đang inactive/outDate, không thể tạo/cập nhật bộ đề.'), { status: 400 });
      }

      const topicNumber = parseTopicNumber(current?.topicNumber);
      if (topicNumber === null) {
        throw Object.assign(new Error('Danh sách câu hỏi có phần tử chưa gán chuyên đề, không thể tạo/cập nhật bộ đề.'), { status: 400 });
      }

      try {
        assertTopicNumberAllowedForCategory(normalizedCategory, topicNumber, {
          prefixMessage: 'Danh sách câu hỏi không phù hợp theo ràng buộc chuyên đề của bộ đề.',
        });
      } catch (error) {
        throw Object.assign(new Error(error?.message || 'Danh sách câu hỏi có chuyên đề không phù hợp với danh mục bộ đề.'), { status: 400 });
      }

      selectedTopicNumbers.push(topicNumber);
    }

    const contentKey = buildQuestionContentKey(current.content || '');
    if (!contentKey) continue;

    if (seenContents.has(contentKey)) {
      throw Object.assign(new Error('Danh sách câu hỏi chứa nội dung trùng nhau sau khi chuẩn hóa.'), { status: 400 });
    }

    seenContents.add(contentKey);
  }

  if (type === 'multiple-choice') {
    // Kiểm tra công thức phân bổ chuyên đề để đảm bảo đề thi đúng cấu trúc nghiệp vụ.
    validateMultipleChoiceExamComposition(normalizedCategory, selectedTopicNumbers);
  }
};
export const randomMultipleChoiceQuestionsByPriority = async (category) => {
  const sanitizedCategory = sanitizeId(category);
  const normalizedCategory = normalizeQuestionCategory(sanitizedCategory);
  const rule = getMultipleChoiceExamCompositionRule(normalizedCategory);

  if (!rule) {
    throw Object.assign(new Error('Danh mục không hợp lệ để random đề trắc nghiệm.'), { status: 400 });
  }

  const activeQuestions = await Question.find(
    {
      category: sanitizedCategory,
      ...buildActiveQuestionStatusFilter(),
    },
    '_id content topicNumber'
  );

  const allowedTopicSet = new Set(rule.allowedTopics || []);
  const topicMap = buildQuestionTopicMap(activeQuestions, allowedTopicSet);
  const selectedIdSet = new Set();
  const selectedContentSet = new Set();
  const selectedQuestions = [];

  for (const step of rule.randomPlan || []) {
    if (step.type === 'min_per_topic') {
      const picked = pickMinimumByTopicWithBacktracking({
        topics: step.topics || [],
        minPerTopic: step.min,
        topicMap,
        selectedIdSet,
        selectedContentSet,
      });

      if (!picked) {
        const topicStats = buildTopicAvailabilityStats({
          topics: step.topics || [],
          topicMap,
          selectedIdSet,
          selectedContentSet,
        });
        const diagnostics = formatTopicAvailabilityDiagnostics(topicStats);

        throw Object.assign(
          new Error(
            `Không đủ dữ liệu để random theo công thức: ${step.label}. `
            + `Vui lòng bổ sung câu hỏi active và không trùng nội dung. `
            + (diagnostics ? `Chi tiết: ${diagnostics}.` : '')
          ),
          { status: 400 }
        );
      }

      selectedQuestions.push(...picked);
      continue;
    }

    if (step.type === 'pick_count_from_topics') {
      const picked = pickRandomByTopicGroup({
        topics: step.topics || [],
        count: step.count,
        topicMap,
        selectedIdSet,
        selectedContentSet,
      });

      if (picked.length !== step.count) {
        const topicStats = buildTopicAvailabilityStats({
          topics: step.topics || [],
          topicMap,
          selectedIdSet,
          selectedContentSet,
        });
        const diagnostics = formatTopicAvailabilityDiagnostics(topicStats);

        throw Object.assign(
          new Error(
            `Không đủ dữ liệu để random theo công thức: ${step.label}. `
            + `Cần ${step.count}, hiện chọn được ${picked.length}. `
            + (diagnostics ? `Chi tiết: ${diagnostics}.` : '')
          ),
          { status: 400 }
        );
      }

      selectedQuestions.push(...picked);
    }
  }

  if (selectedQuestions.length !== rule.total) {
    throw Object.assign(
      new Error(`Không thể random đủ ${rule.total} câu hỏi theo công thức chuyên đề của danh mục ${normalizedCategory}.`),
      { status: 400 }
    );
  }

  const selectedTopicNumbers = selectedQuestions.map((question) => parseTopicNumber(question?.topicNumber));
  validateMultipleChoiceExamComposition(normalizedCategory, selectedTopicNumbers);
  const questionIds = shuffleList(selectedQuestions).map((question) => question._id.toString());

  return {
    category: normalizedCategory,
    total: rule.total,
    randomMode: 'composition_rule',
    compositionFormula: normalizedCategory === 'CO_SO'
      ? '12 câu bắt buộc (chuyên đề 1-12) + 14 câu (chuyên đề 1-3) + 14 câu (chuyên đề 1-12)'
      : '40 câu = 20 câu chuyên đề 13 + 20 câu chuyên đề 14',
    questionIds,
  };
};

// ========== ĐỀ THI TRẮC NGHIỆM TỰ LUẬN ===========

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
    { returnDocument: 'after' }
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
    { returnDocument: 'after' }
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


