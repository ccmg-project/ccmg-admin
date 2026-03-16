import Question from '../models/Question.js';
import Exam from '../models/Exam.js';
import { normalizeQuestionContent } from '../utils/textSanitizer.js';

const sanitizeId = (value) => (typeof value === 'string' || typeof value === 'number' ? value.toString().trim() : '');

const mapFirestoreDoc = (doc) => {
  if (!doc) return null;

  return {
    id: doc.id || doc._id,
    content: doc.content,
    options: doc.options,
    explanation: doc.explanation || '',
    isLawUpdating: Boolean(doc.isLawUpdating),
    isPriority: Boolean(doc.isPriority),
    youtubeUrl: doc.youtubeUrl || '',
    category: doc.category,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    lastEditedBy: doc.lastEditedBy || null,
  };
};

const escapeRegex = (str) => {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

const createFlexibleRegex = (str) => {
  const escaped = escapeRegex(str.trim());
  const flexibleSpaces = escaped.replace(/\s+/g, '\\s+');
  return new RegExp(`^${flexibleSpaces}$`, 'i');
};

// Tạo câu hỏi trắc nghiệm
const questionService = {

  async createMultipleChoiceQuestion(category, payload, editorInfo = null) {
    const sanitizedCategory = sanitizeId(category);

    const normalizedContent = normalizeQuestionContent(payload.content);
    if (!normalizedContent || normalizedContent.length < 5) {
      const error = new Error('Nội dung câu hỏi quá ngắn (tối thiểu 5 ký tự).');
      error.status = 400;
      throw error;
    }

    if (normalizedContent) {
      const exists = await this.checkContentExists(sanitizedCategory, normalizedContent);
      if (exists) {
        const error = new Error('Câu hỏi trắc nghiệm này đã tồn tại.');
        error.status = 409;
        throw error;
      }
    }

    const question = await Question.create({
      content: normalizedContent,
      options: payload.options,
      explanation: payload.explanation || '',
      isLawUpdating: Boolean(payload.isLawUpdating),
      isPriority: Boolean(payload.isPriority),
      youtubeUrl: payload.youtubeUrl || '',
      category: sanitizedCategory,
      ...(editorInfo ? { lastEditedBy: editorInfo } : {}),
    });

    return mapFirestoreDoc(question);
  },

  // Cập nhật câu hỏi trắc nghiệm
  async updateMultipleChoiceQuestion(category, questionId, payload, editorInfo = null) {
    const sanitizedCategory = sanitizeId(category);
    const sanitizedQuestionId = sanitizeId(questionId);
    const normalizedContent = normalizeQuestionContent(payload.content);

    if (!normalizedContent || normalizedContent.length < 5) {
      const error = new Error('Nội dung câu hỏi quá ngắn (tối thiểu 5 ký tự).');
      error.status = 400;
      throw error;
    }

    if (normalizedContent) {
      const exists = await this.checkContentExists(sanitizedCategory, normalizedContent, sanitizedQuestionId);
      if (exists) {
        const error = new Error('Câu hỏi trắc nghiệm này đã tồn tại.');
        error.status = 409;
        throw error;
      }
    }

    const question = await Question.findOneAndUpdate(
      { _id: sanitizedQuestionId },
      {
        content: normalizedContent,
        options: payload.options,
        explanation: payload.explanation || '',
        isLawUpdating: Boolean(payload.isLawUpdating),
        isPriority: Boolean(payload.isPriority),
        youtubeUrl: payload.youtubeUrl || '',
        category: sanitizedCategory,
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

    if (!sanitizedCategory || !sanitizedQuestionId) {
      const error = new Error('Thiếu thông tin danh mục hoặc ID câu hỏi.');
      error.status = 400;
      throw error;
    }

    const question = await Question.findOne({ _id: sanitizedQuestionId, category: sanitizedCategory });
    if (!question) {
      const error = new Error('Không tìm thấy câu hỏi.');
      error.status = 404;
      throw error;
    }

    const mapped = mapFirestoreDoc(question);

    const examsMap = new Map();
    try {
      const exams = await Exam.find({ category: sanitizedCategory }, 'name questions');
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

    const regex = createFlexibleRegex(normalizedContent);
    const query = { category: sanitizedCategory, content: { $regex: regex } };
    if (excludeId) query._id = { $ne: excludeId };

    const exists = await Question.exists(query);
    return !!exists;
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
        const key = normalize(q.content);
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
  }
};

export default questionService;
