import Question from '../models/Question.js';
import Exam from '../models/Exam.js';

const sanitizeId = (value) => (typeof value === 'string' || typeof value === 'number' ? value.toString().trim() : '');

const mapFirestoreDoc = (doc) => {
  if (!doc) return null;

  return {
    id: doc.id || doc._id,
    content: doc.content,
    options: doc.options,
    explanation: doc.explanation || '',
    isLawUpdating: Boolean(doc.isLawUpdating),
    youtubeUrl: doc.youtubeUrl || '',
    category: doc.category,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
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

  async createMultipleChoiceQuestion(category, payload) {
    const sanitizedCategory = sanitizeId(category);

    if (payload.content) {
      payload.content = payload.content.trim().replace(/\s+/g, ' ');
      const exists = await this.checkContentExists(sanitizedCategory, payload.content);
      if (exists) {
        const error = new Error('Câu hỏi trắc nghiệm này đã tồn tại.');
        error.status = 409;
        throw error;
      }
    }

    const question = await Question.create({
      content: payload.content,
      options: payload.options,
      explanation: payload.explanation || '',
      isLawUpdating: Boolean(payload.isLawUpdating),
      youtubeUrl: payload.youtubeUrl || '',
      category: sanitizedCategory
    });

    return mapFirestoreDoc(question);
  },

  // Cập nhật câu hỏi trắc nghiệm
  async updateMultipleChoiceQuestion(category, questionId, payload) {
    const sanitizedCategory = sanitizeId(category);
    const sanitizedQuestionId = sanitizeId(questionId);

    if (payload.content) {
      payload.content = payload.content.trim().replace(/\s+/g, ' ');
      const exists = await this.checkContentExists(sanitizedCategory, payload.content, sanitizedQuestionId);
      if (exists) {
        const error = new Error('Câu hỏi trắc nghiệm này đã tồn tại.');
        error.status = 409;
        throw error;
      }
    }

    const question = await Question.findOneAndUpdate(
      { _id: sanitizedQuestionId },
      {
        content: payload.content,
        options: payload.options,
        explanation: payload.explanation || '',
        isLawUpdating: Boolean(payload.isLawUpdating),
        youtubeUrl: payload.youtubeUrl || '',
        category: sanitizedCategory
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

  // Xóa câu hỏi trắc nghiệm
  async deleteQuestion(category, questionId) {
    const sanitizedCategory = sanitizeId(category);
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
    if (!sanitizedCategory || !content) return false;

    const regex = createFlexibleRegex(content);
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
      return str.toLowerCase()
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
