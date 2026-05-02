import Essay from '../../models/Essay.js';
import { capitalizeFirstCharacter, normalizeQuestionContent } from '../../utils/textSanitizer.js';

import { decodeTextWithAnnotationMarkup } from '../../utils/annotationMarkup.js';
import { buildStoredEssayPayloadWithMarkup } from '../../utils/questionAnnotationStorage.js';

const ANNOTATION_FIELD = {
  CONTENT: 'content',
  OPTION: 'option',
  EXPLANATION: 'explanation',
};

const normalizeAnnotationField = (value) => {
  if (value === ANNOTATION_FIELD.OPTION) return ANNOTATION_FIELD.OPTION;
  if (value === ANNOTATION_FIELD.EXPLANATION) return ANNOTATION_FIELD.EXPLANATION;
  return ANNOTATION_FIELD.CONTENT;
};

const mergeEssayAnnotations = (docAnnotations = [], markerAnnotations = []) => {
  const mergedMap = new Map();

  const pushAnnotation = (item = {}) => {
    const term = normalizeQuestionContent(item?.term);
    const dictionaryId = typeof item?.dictionaryId === 'string' ? item.dictionaryId.trim() : '';
    const startIndex = Number(item?.startIndex);
    const endIndex = Number(item?.endIndex);
    if (!term) return;
    if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex) || startIndex < 0 || endIndex <= startIndex) {
      return;
    }

    const key = `${startIndex}:${endIndex}`;
    if (!mergedMap.has(key)) {
      mergedMap.set(key, {
        term,
        dictionaryId,
        startIndex,
        endIndex,
        field: ANNOTATION_FIELD.CONTENT,
      });
      return;
    }

    const current = mergedMap.get(key);
    if (!current.dictionaryId && dictionaryId) {
      current.dictionaryId = dictionaryId;
    }
  };

  (Array.isArray(markerAnnotations) ? markerAnnotations : []).forEach(pushAnnotation);
  (Array.isArray(docAnnotations) ? docAnnotations : []).forEach(pushAnnotation);

  return Array.from(mergedMap.values()).sort((a, b) => (a.startIndex - b.startIndex) || (a.endIndex - b.endIndex));
};

// Tạo EssayDoc
const mapEssayDoc = (doc) => {
  if (!doc) return null;

  const decodedContent = decodeTextWithAnnotationMarkup(doc.content || '');
  const mergedAnnotations = mergeEssayAnnotations(
    Array.isArray(doc.annotations) ? doc.annotations : [],
    decodedContent.annotations
  );

  return {
    id: doc.id,
    content: decodedContent.text,
    category: doc.category,
    topicNumber: doc.topicNumber ?? null,
    annotations: mergedAnnotations,
    keywords: doc.keywords,
    isVerified: doc.isVerified,
    isLawUpdating: Boolean(doc.isLawUpdating),
    isPriority: Boolean(doc.isPriority),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    lastEditedBy: doc.lastEditedBy || null,
  };
};

const sanitizeAnnotations = (annotations = [], content = '') => {
  if (!Array.isArray(annotations)) return [];

  const source = typeof content === 'string' ? content : '';
  const sourceLength = source.length;
  const sourceLower = source.toLowerCase();
  const usedRanges = new Set();

  return annotations
    .map((item) => {
      const field = normalizeAnnotationField(item?.field);
      // Câu hỏi tự luận chỉ cho phép chú thích vùng nội dung câu hỏi.
      if (field !== ANNOTATION_FIELD.CONTENT) return null;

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

      return {
        term: normalizedTerm,
        dictionaryId,
        startIndex,
        endIndex,
        field: ANNOTATION_FIELD.CONTENT,
      };
    })
    .filter(Boolean)
    .sort((a, b) => (a.startIndex - b.startIndex) || (a.endIndex - b.endIndex));
};

const parseOptionalTopicNumber = (value) => {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const topicNumber = Number(value);
  if (!Number.isInteger(topicNumber) || topicNumber < 1 || topicNumber > 14) {
    const error = new Error('Chuyên đề phải là số từ 1 đến 14 nếu có nhập.');
    error.status = 400;
    throw error;
  }

  return topicNumber;
};

export const createEssayQuestion = async (payload, editorInfo = null) => {
  const topicNumber = parseOptionalTopicNumber(payload.topicNumber);
  const normalizedContent = capitalizeFirstCharacter(normalizeQuestionContent(payload.content));
  if (!normalizedContent || normalizedContent.length < 10) {
    const error = new Error('Nội dung câu hỏi tự luận phải có ít nhất 10 ký tự.');
    error.status = 400;
    throw error;
  }

  if (normalizedContent) {
    const exists = await checkContentExists(normalizedContent, null);
    if (exists) {
      const error = new Error('Câu hỏi tự luận này đã tồn tại.');
      error.status = 409;
      throw error;
    }
  }

  const rawKeywords = Array.isArray(payload.keywords) ? payload.keywords : [];
  const dedupedKeywords = [...new Set(
    rawKeywords
      .map((k) => (typeof k === 'string' ? k.trim() : ''))
      .filter((k) => k.length > 0)
  )].slice(0, 20);
  const sanitizedAnnotations = sanitizeAnnotations(payload.annotations, normalizedContent);
  const storedPayload = buildStoredEssayPayloadWithMarkup({
    content: normalizedContent,
    annotations: sanitizedAnnotations,
  });

  const essay = await Essay.create({
    content: storedPayload.content || normalizedContent,
    category: payload.category,
    topicNumber,
    annotations: sanitizedAnnotations,
    keywords: dedupedKeywords,
    isVerified: Boolean(payload.isVerified),
    isLawUpdating: Boolean(payload.isLawUpdating),
    isPriority: Boolean(payload.isPriority),
    ...(editorInfo ? { lastEditedBy: editorInfo } : {}),
  });

  return mapEssayDoc(essay);
};

// Cập nhật EssayQuestion
export const updateEssayQuestion = async (id, payload, editorInfo = null) => {
  if (!id) throw new Error('Cần có ID để cập nhật câu hỏi tự luận.');
  const normalizedContent = capitalizeFirstCharacter(normalizeQuestionContent(payload.content));

  if (!normalizedContent || normalizedContent.length < 10) {
    const error = new Error('Nội dung câu hỏi tự luận phải có ít nhất 10 ký tự.');
    error.status = 400;
    throw error;
  }

  if (normalizedContent) {
    const exists = await checkContentExists(normalizedContent, id);
    if (exists) {
      const error = new Error('Câu hỏi tự luận này đã tồn tại.');
      error.status = 409;
      throw error;
    }
  }

  const sanitizedAnnotations = sanitizeAnnotations(payload.annotations, normalizedContent);
  const storedPayload = buildStoredEssayPayloadWithMarkup({
    content: normalizedContent,
    annotations: sanitizedAnnotations,
  });
  const updateData = { ...payload };
  updateData.content = storedPayload.content || normalizedContent;
  updateData.topicNumber = parseOptionalTopicNumber(payload.topicNumber);

  if (payload.keywords !== undefined) {
    const rawKeywords = Array.isArray(payload.keywords) ? payload.keywords : [];
    updateData.keywords = [...new Set(
      rawKeywords
        .map((k) => (typeof k === 'string' ? k.trim() : ''))
        .filter((k) => k.length > 0)
    )].slice(0, 20);
  }

  if (payload.isVerified !== undefined) {
    updateData.isVerified = Boolean(payload.isVerified);
  }

  if (payload.isLawUpdating !== undefined) {
    updateData.isLawUpdating = Boolean(payload.isLawUpdating);
  }

  if (payload.isPriority !== undefined) {
    updateData.isPriority = Boolean(payload.isPriority);
  }

  if (payload.annotations !== undefined) {
    updateData.annotations = sanitizedAnnotations;
  }

  // Cập nhật EssayQuestion
  if (editorInfo) {
    updateData.lastEditedBy = editorInfo;
  }

  const essay = await Essay.findByIdAndUpdate(id, updateData, { returnDocument: 'after' });
  if (!essay) {
    const error = new Error('Không tìm thấy câu hỏi tự luận.');
    error.status = 404;
    throw error;
  }

  return mapEssayDoc(essay);
};

// Danh sách EssayQuestions
export const listEssayQuestions = async (filters = {}) => {
  const query = {};
  if (filters.category) query.category = filters.category;

  const essays = await Essay.find(query).sort({ updatedAt: -1 });

  // Tính toán số lần sử dụng trong các kỳ thi
  let examsMap = new Map();
  try {
    const mongoose = (await import('mongoose')).default;
    const Exam = mongoose.model('Exam');

    // Tìm kiếm các kỳ thi có câu hỏi tự luận
    const exams = await Exam.find({ type: 'essay', ...(query.category ? { category: query.category } : {}) }, 'name questions');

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

  return essays.map(e => {
    const mapped = mapEssayDoc(e);
    mapped.usedInExams = examsMap.get(e.id) || [];
    return mapped;
  });
};

// Lấy chi tiết câu hỏi tự luận
export const getEssayQuestionById = async (id) => {
  if (!id) {
    const error = new Error('Cần có ID để lấy chi tiết câu hỏi tự luận.');
    error.status = 400;
    throw error;
  }

  const essay = await Essay.findById(id);
  if (!essay) {
    const error = new Error('Không tìm thấy câu hỏi tự luận.');
    error.status = 404;
    throw error;
  }

  return mapEssayDoc(essay);
};

// Xóa EssayQuestion
export const deleteEssayQuestion = async (id) => {
  if (!id) throw new Error('Cần có ID để xóa câu hỏi tự luận.');
  const result = await Essay.findByIdAndDelete(id);
  return !!result;
};

// Kiểm tra xem câu hỏi tự luận có tồn tại hay không
export const checkContentExists = async (content, excludeId = null) => {
  const normalizedContent = normalizeQuestionContent(content);
  if (!normalizedContent) return false;
  const query = {};
  if (excludeId) query._id = { $ne: excludeId };
  const candidates = await Essay.find(query, 'content');

  return candidates.some((item) => {
    const decodedContent = decodeTextWithAnnotationMarkup(item?.content || '').text;
    return normalizeQuestionContent(decodedContent).toLowerCase() === normalizedContent.toLowerCase();
  });
};

export default {
  createEssayQuestion,
  listEssayQuestions,
  getEssayQuestionById,
  updateEssayQuestion,
  deleteEssayQuestion,
  checkContentExists,
};
