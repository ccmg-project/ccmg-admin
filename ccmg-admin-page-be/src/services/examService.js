import Exam from '../models/Exam.js';
import Essay from '../models/Essay.js';
import Question from '../models/Question.js';
import mongoose from 'mongoose';

const sanitizeId = (value) => (typeof value === 'string' || typeof value === 'number' ? value.toString().trim() : '');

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
    type: doc.type || 'multiple-choice',
    questions: Array.isArray(doc.questions) ? doc.questions : [],
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    questionCount: Array.isArray(doc.questions) ? doc.questions.length : 0,
  };
};

// Kiểm tra xem câu hỏi có được sử dụng trong kỳ thi hay không
export const isQuestionUsed = async (category, questionId, type = 'multiple-choice') => {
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

export const randomMultipleChoiceQuestionsByPriority = async (category) => {
  const sanitizedCategory = sanitizeId(category);
  const rule = RANDOM_MULTIPLE_CHOICE_RULES[sanitizedCategory];

  if (!rule) {
    throw Object.assign(new Error('Danh mục không hợp lệ để random đề trắc nghiệm.'), { status: 400 });
  }

  const { priorityCount, nonPriorityCount } = splitByPriorityRatio(rule.total, rule.priorityRatio);

  const [priorityPool, nonPriorityPool] = await Promise.all([
    Question.find(buildQuestionPriorityFilter(sanitizedCategory, true), '_id'),
    Question.find(buildQuestionPriorityFilter(sanitizedCategory, false), '_id'),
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

  const selectedPriority = shuffleList(priorityPool).slice(0, priorityCount);
  const selectedNonPriority = shuffleList(nonPriorityPool).slice(0, nonPriorityCount);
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

const buildExamPayload = (name, time, category, questions, type) => {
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

  return {
    name: normalizedName,
    category,
    type,
    time,
    questions: formattedQuestions
  };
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

  const exam = await Exam.create(buildExamPayload(payload.name, payload.time, sanitizedCourseId, payload.questions, 'multiple-choice'));
  return mapExamDoc(exam, { type: 'multiple-choice' });
};

// Cập nhật bộ đề
export const updateMultipleChoiceExam = async (category, examId, payload) => {
  const sanitizedCourseId = sanitizeId(category);
  const sanitizedExamId = sanitizeId(examId);
  if (!sanitizedCourseId || !sanitizedExamId) throw Object.assign(new Error('Thiếu ID.'), { status: 400 });

  const exam = await Exam.findOneAndUpdate(
    { _id: sanitizedExamId, category: sanitizedCourseId, type: 'multiple-choice' },
    { $set: buildExamPayload(payload.name, payload.time, sanitizedCourseId, payload.questions, 'multiple-choice') },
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

export const listMultipleChoiceExams = async (category, options = {}) => {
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

  const exam = await Exam.create(buildExamPayload(payload.name, payload.time, categoryId, payload.questions, 'essay'));
  return mapExamDoc(exam, { type: 'essay' });
};

// Cập nhật bộ đề
export const updateEssayExam = async (category, examId, payload) => {
  const categoryId = sanitizeId(category);
  const result = await Exam.findOneAndUpdate(
    { _id: sanitizeId(examId), category: categoryId, type: 'essay' },
    { $set: buildExamPayload(payload.name, payload.time, categoryId, payload.questions, 'essay') },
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
  checkDuplicateExamName,
  isQuestionUsed,
  randomMultipleChoiceQuestionsByPriority,
};
