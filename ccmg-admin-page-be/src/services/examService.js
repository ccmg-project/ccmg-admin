import Exam from '../models/Exam.js';
import Essay from '../models/Essay.js';
import Question from '../models/Question.js';
import mongoose from 'mongoose';
import { normalizeQuestionContent } from '../utils/textSanitizer.js';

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

  // KhÃ´ng Æ°u tiÃªn bao gá»“m: false, null, thiáº¿u field (dá»¯ liá»‡u cÅ©)
  return {
    category,
    $or: [
      { isPriority: false },
      { isPriority: null },
      { isPriority: { $exists: false } },
    ],
  };
};

// HÃ m escape regex
const escapeRegex = (str) => {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

// HÃ m táº¡o regex linh hoáº¡t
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

// Kiá»ƒm tra xem cÃ¢u há»i cÃ³ Ä‘Æ°á»£c sá»­ dá»¥ng trong ká»³ thi hay khÃ´ng
export const isQuestionUsed = async (category, questionId, type = 'multiple-choice') => {
  const sanitizedContextId = sanitizeId(category);
  const sanitizedQuestionId = sanitizeId(questionId);
  if (!sanitizedContextId || !sanitizedQuestionId) return { isUsed: false, exams: [] };

  // Kiá»ƒm tra xem cÃ¢u há»i cÃ³ Ä‘Æ°á»£c sá»­ dá»¥ng trong ká»³ thi hay khÃ´ng
  const objectId = mongoose.Types.ObjectId.isValid(sanitizedQuestionId) ? new mongoose.Types.ObjectId(sanitizedQuestionId) : null;

  const exams = await Exam.find({
    category: sanitizedContextId,
    $or: [
      { 'questions.questionId': sanitizedQuestionId },
      ...(objectId ? [{ 'questions.questionId': objectId }] : [])
    ]
  }, 'name');

  const usedExams = exams.map(e => e.name || 'KhÃ´ng tÃªn');

  return {
    isUsed: usedExams.length > 0,
    exams: usedExams
  };
};

export const checkDuplicateExamName = async (name, category, type = 'multiple-choice', excludeId = null) => {
  if (!name) return false;
  const regex = createFlexibleRegex(name);
  const contextId = sanitizeId(category);

  // Kiá»ƒm tra xem tÃªn Ä‘á» cÃ³ tá»“n táº¡i trong khÃ³a há»c hay khÃ´ng
  const query = { name: { $regex: regex }, category: contextId, type };
  if (excludeId) query._id = { $ne: excludeId };

  const exists = await Exam.exists(query);
  return !!exists;
};

const assertUniqueExamQuestions = async (category, questions, type = 'multiple-choice') => {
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
    throw Object.assign(new Error('Danh sÃ¡ch cÃ¢u há»i chá»©a pháº§n tá»­ trÃ¹ng ID.'), { status: 400 });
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
    throw Object.assign(new Error('Danh sÃ¡ch cÃ¢u há»i cÃ³ pháº§n tá»­ khÃ´ng tá»“n táº¡i hoáº·c sai danh má»¥c.'), { status: 400 });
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
      throw Object.assign(new Error('Danh sÃ¡ch cÃ¢u há»i chá»©a ná»™i dung trÃ¹ng nhau sau khi chuáº©n hÃ³a.'), { status: 400 });
    }

    seenContents.add(contentKey);
  }
};

export const randomMultipleChoiceQuestionsByPriority = async (category) => {
  const sanitizedCategory = sanitizeId(category);
  const rule = RANDOM_MULTIPLE_CHOICE_RULES[sanitizedCategory];

  if (!rule) {
    throw Object.assign(new Error('Danh má»¥c khÃ´ng há»£p lá»‡ Ä‘á»ƒ random Ä‘á» tráº¯c nghiá»‡m.'), { status: 400 });
  }

  const { priorityCount, nonPriorityCount } = splitByPriorityRatio(rule.total, rule.priorityRatio);

  const [priorityPool, nonPriorityPool] = await Promise.all([
    Question.find(buildQuestionPriorityFilter(sanitizedCategory, true), '_id content'),
    Question.find(buildQuestionPriorityFilter(sanitizedCategory, false), '_id content'),
  ]);

  if (priorityPool.length < priorityCount) {
    throw Object.assign(
      new Error(`KhÃ´ng Ä‘á»§ cÃ¢u há»i Æ°u tiÃªn cho danh má»¥c ${sanitizedCategory}. Cáº§n ${priorityCount}, hiá»‡n cÃ³ ${priorityPool.length}.`),
      { status: 400 }
    );
  }

  if (nonPriorityPool.length < nonPriorityCount) {
    throw Object.assign(
      new Error(`KhÃ´ng Ä‘á»§ cÃ¢u há»i khÃ´ng Æ°u tiÃªn cho danh má»¥c ${sanitizedCategory}. Cáº§n ${nonPriorityCount}, hiá»‡n cÃ³ ${nonPriorityPool.length}.`),
      { status: 400 }
    );
  }

  const selectedPriority = chooseRandomUniqueByContent(priorityPool, priorityCount);
  if (selectedPriority.length < priorityCount) {
    throw Object.assign(
      new Error(`KhÃ´ng Ä‘á»§ cÃ¢u há»i Æ°u tiÃªn khÃ¡c ná»™i dung cho danh má»¥c ${sanitizedCategory}. Cáº§n ${priorityCount}, hiá»‡n cÃ³ ${selectedPriority.length}.`),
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
      new Error(`KhÃ´ng Ä‘á»§ cÃ¢u há»i khÃ´ng Æ°u tiÃªn khÃ¡c ná»™i dung cho danh má»¥c ${sanitizedCategory}. Cáº§n ${nonPriorityCount}, hiá»‡n cÃ³ ${selectedNonPriority.length}.`),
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

// ========== Äá»€ THI TRáº®C NGHIá»†M Tá»° LUáº¬N ========== 

const buildExamPayload = (name, time, category, questions, type) => {
  const normalizedName = name ? name.trim().replace(/\s+/g, ' ') : name;
  // Chuyá»ƒn Ä‘á»•i questionId thÃ nh ObjectId náº¿u cáº§n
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

// Láº¥y thÃ´ng tin bá»™ Ä‘á»
export const getExamById = async (category, examId, type = 'multiple-choice') => {
  const sanitizedCourseId = sanitizeId(category);
  const sanitizedExamId = sanitizeId(examId);
  if (!sanitizedExamId) throw Object.assign(new Error('Thiáº¿u ID bá»™ Ä‘á».'), { status: 400 });

  const query = { _id: sanitizedExamId };
  if (sanitizedCourseId) query.category = sanitizedCourseId;
  if (type) query.type = type;

  const exam = await Exam.findOne(query);
  if (!exam) throw Object.assign(new Error('KhÃ´ng tÃ¬m tháº¥y bá»™ Ä‘á».'), { status: 404 });
  return mapExamDoc(exam, { type });
};

// Tạo bộ đề
export const createMultipleChoiceExam = async (category, payload) => {
  const sanitizedCourseId = sanitizeId(category);
  if (!sanitizedCourseId) throw Object.assign(new Error('Không tìm thấy khóa học để tạo bộ đề.'), { status: 400 });

  await assertUniqueExamQuestions(sanitizedCourseId, payload.questions, 'multiple-choice');

  const exam = await Exam.create(buildExamPayload(payload.name, payload.time, sanitizedCourseId, payload.questions, 'multiple-choice'));
  return mapExamDoc(exam, { type: 'multiple-choice' });
};

// Cập nhật bộ đề
export const updateMultipleChoiceExam = async (category, examId, payload) => {
  const sanitizedCourseId = sanitizeId(category);
  const sanitizedExamId = sanitizeId(examId);
  if (!sanitizedCourseId || !sanitizedExamId) throw Object.assign(new Error('Thiếu ID.'), { status: 400 });

  await assertUniqueExamQuestions(sanitizedCourseId, payload.questions, 'multiple-choice');

  const exam = await Exam.findOneAndUpdate(
    { _id: sanitizedExamId, category: sanitizedCourseId, type: 'multiple-choice' },
    { $set: buildExamPayload(payload.name, payload.time, sanitizedCourseId, payload.questions, 'multiple-choice') },
    { new: true }
  );

  if (!exam) throw Object.assign(new Error('Không tìm thấy bộ đề.'), { status: 404 });
  return mapExamDoc(exam, { type: 'multiple-choice' });
};

// XÃ³a bá»™ Ä‘á»
export const deleteMultipleChoiceExam = async (category, examId) => {
  const result = await Exam.findOneAndDelete({ _id: sanitizeId(examId), category: sanitizeId(category), type: 'multiple-choice' });
  if (!result) throw Object.assign(new Error('KhÃ´ng tÃ¬m tháº¥y bá»™ Ä‘á».'), { status: 404 });
  return true;
};

export const listMultipleChoiceExams = async (category, options = {}) => {
  const sanitizedCourseId = sanitizeId(category);
  if (!sanitizedCourseId) throw Object.assign(new Error('Thiáº¿u khÃ³a há»c.'), { status: 400 });

  const exams = await Exam.find({ category: sanitizedCourseId, type: 'multiple-choice' }).sort({ updatedAt: -1 });
  return exams.map(e => mapExamDoc(e, { type: 'multiple-choice' }));
};

// ========== Äá»€ THI Tá»° LUáº¬N ==========

// Tạo bộ đề
export const createEssayExam = async (payload) => {
  const categoryId = sanitizeId(payload.category);
  if (!categoryId) throw Object.assign(new Error('Thiếu danh mục.'), { status: 400 });

  await assertUniqueExamQuestions(categoryId, payload.questions, 'essay');

  const exam = await Exam.create(buildExamPayload(payload.name, payload.time, categoryId, payload.questions, 'essay'));
  return mapExamDoc(exam, { type: 'essay' });
};

// Cập nhật bộ đề
export const updateEssayExam = async (category, examId, payload) => {
  const categoryId = sanitizeId(category);

  await assertUniqueExamQuestions(categoryId, payload.questions, 'essay');

  const result = await Exam.findOneAndUpdate(
    { _id: sanitizeId(examId), category: categoryId, type: 'essay' },
    { $set: buildExamPayload(payload.name, payload.time, categoryId, payload.questions, 'essay') },
    { new: true }
  );
  if (!result) throw Object.assign(new Error('Không có bộ đề này.'), { status: 404 });
  return mapExamDoc(result, { type: 'essay' });
};

// XÃ³a bá»™ Ä‘á»
export const deleteEssayExam = async (category, examId) => {
  const result = await Exam.findOneAndDelete({ _id: sanitizeId(examId), category: sanitizeId(category), type: 'essay' });
  if (!result) throw Object.assign(new Error('Lá»—i xÃ³a.'), { status: 404 });
  return true;
};

// Danh sÃ¡ch bá»™ Ä‘á»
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

