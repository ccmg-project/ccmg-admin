// Service quản lý bộ đề thi (trắc nghiệm và tự luận)
import { getFirestore } from '../config/firebase.js';

const firestore = getFirestore();

const EXAMS_COLLECTION = 'exams';
const ESSAY_EXAMS_ROOT_COLLECTION = 'essayExams';
const ESSAY_EXAMS_SUB_COLLECTION = 'items';

// Làm sạch ID
const sanitizeId = (value) => (typeof value === 'string' || typeof value === 'number' ? value.toString().trim() : '');

// Map document Firestore thành object exam
const mapExamDoc = (doc, defaults = {}) => {
  if (!doc.exists) return null;

  const data = doc.data();
  return {
    id: doc.id,
    ...defaults,
    ...data,
    createdAt: doc.createTime ?? data?.createdAt ?? null,
    updatedAt: doc.updateTime ?? data?.updatedAt ?? null,
    questionCount: Array.isArray(data?.questions) ? data.questions.length : 0,
  };
};

// Sắp xếp theo thời gian mới nhất
const sortByTimestampDesc = (docs) =>
  docs
    .slice()
    .sort((a, b) => {
      const aTime = a.updateTime?.toMillis?.() ?? a.createTime?.toMillis?.() ?? 0;
      const bTime = b.updateTime?.toMillis?.() ?? b.createTime?.toMillis?.() ?? 0;
      return bTime - aTime;
    });

// Kiểm tra câu hỏi có đang được sử dụng không
export const isQuestionUsed = async (contextId, questionId, type = 'multiple-choice') => {
  const sanitizedContextId = sanitizeId(contextId);
  const sanitizedQuestionId = sanitizeId(questionId);

  if (!sanitizedContextId || !sanitizedQuestionId) return { isUsed: false, exams: [] };

  let query;
  if (type === 'essay') {
    // Essay exams are stored by category
    query = firestore
      .collection(ESSAY_EXAMS_ROOT_COLLECTION)
      .doc(sanitizedContextId)
      .collection(ESSAY_EXAMS_SUB_COLLECTION);
  } else {
    // MCQ exams are stored by course
    query = firestore
      .collection('courses')
      .doc(sanitizedContextId)
      .collection(EXAMS_COLLECTION);
  }

  const snapshot = await query.get();
  const usedExams = [];

  snapshot.forEach(doc => {
    const data = doc.data();
    if (Array.isArray(data.questions)) {
      // Check if questionId exists in the questions array (handling both object with id or simple string id)
      const found = data.questions.some(q => {
        const qId = (typeof q === 'object' && q !== null) ? (q.id || q._id) : q;
        return String(qId).trim() === String(sanitizedQuestionId).trim();
      });

      if (found) {
        usedExams.push(data.name || 'Không tên');
      }
    }
  });

  return {
    isUsed: usedExams.length > 0,
    exams: usedExams
  };
};

// Kiểm tra trùng tên bộ đề
export const checkDuplicateExamName = async (name, category, type = 'multiple-choice', excludeId = null) => {
  const sanitizedName = name.trim();
  let query;

  if (type === 'essay') {
    const categoryId = sanitizeId(category);
    query = firestore
      .collection(ESSAY_EXAMS_ROOT_COLLECTION)
      .doc(categoryId)
      .collection(ESSAY_EXAMS_SUB_COLLECTION)
      .where('name', '==', sanitizedName);
  } else {
    // Với trắc nghiệm, cần tìm trong courseId tương ứng với category
    // Tuy nhiên, service này nhận courseId chứ không phải category string 'co-so'/'chuyen-mon'
    // Logic mapping courseId nên nằm ở caller hoặc truyền vào courseId trực tiếp.
    // Để đơn giản và đúng chuẩn, hàm này sẽ nhận `contextId` (courseId hoặc categoryId)
    const contextId = sanitizeId(category);
    query = firestore
      .collection('courses')
      .doc(contextId)
      .collection(EXAMS_COLLECTION)
      .where('name', '==', sanitizedName);
  }

  const snapshot = await query.get();

  if (!snapshot.empty) {
    if (!excludeId) return true;
    // Nếu có excludeId, kiểm tra xem doc tìm được có phải doc đang sửa không
    return snapshot.docs.some(doc => doc.id !== excludeId);
  }
  return false;
};

// ========== ĐỀ THI TRẮC NGHIỆM ==========

// Tạo bộ đề trắc nghiệm
export const createMultipleChoiceExam = async (courseId, payload) => {
  const sanitizedCourseId = sanitizeId(courseId);

  if (!sanitizedCourseId) {
    const error = new Error('Không tìm thấy khóa học để tạo bộ đề.');
    error.status = 400;
    throw error;
  }

  const courseDocRef = firestore.collection('courses').doc(sanitizedCourseId);
  const examCollectionRef = courseDocRef.collection(EXAMS_COLLECTION);

  const docRef = examCollectionRef.doc();
  const examData = {
    name: payload.name,
    durationMinutes: payload.durationMinutes,
    questions: payload.questions,
  };

  await docRef.set(examData, { merge: false });

  const snapshot = await docRef.get();
  return mapExamDoc(snapshot, {
    category: payload.category,
    type: 'multiple-choice',
  });
};

// Cập nhật bộ đề trắc nghiệm
export const updateMultipleChoiceExam = async (courseId, examId, payload) => {
  const sanitizedCourseId = sanitizeId(courseId);
  const sanitizedExamId = sanitizeId(examId);

  if (!sanitizedCourseId || !sanitizedExamId) {
    const error = new Error('Thiếu thông tin khóa học hoặc bộ đề khi cập nhật.');
    error.status = 400;
    throw error;
  }

  const docRef = firestore
    .collection('courses')
    .doc(sanitizedCourseId)
    .collection(EXAMS_COLLECTION)
    .doc(sanitizedExamId);

  const snapshot = await docRef.get();
  if (!snapshot.exists) {
    const error = new Error('Không tìm thấy bộ đề cần cập nhật.');
    error.status = 404;
    throw error;
  }

  const examData = {
    name: payload.name,
    durationMinutes: payload.durationMinutes,
    questions: payload.questions,
  };

  await docRef.set(examData, { merge: false });

  const updatedSnapshot = await docRef.get();
  return mapExamDoc(updatedSnapshot, {
    category: payload.category,
    type: 'multiple-choice',
  });
};

// Xóa bộ đề trắc nghiệm
export const deleteMultipleChoiceExam = async (courseId, examId) => {
  const sanitizedCourseId = sanitizeId(courseId);
  const sanitizedExamId = sanitizeId(examId);

  if (!sanitizedCourseId || !sanitizedExamId) {
    const error = new Error('Thiếu thông tin khóa học hoặc bộ đề khi xóa.');
    error.status = 400;
    throw error;
  }

  const docRef = firestore
    .collection('courses')
    .doc(sanitizedCourseId)
    .collection(EXAMS_COLLECTION)
    .doc(sanitizedExamId);

  const snapshot = await docRef.get();
  if (!snapshot.exists) {
    const error = new Error('Không tìm thấy bộ đề cần xóa.');
    error.status = 404;
    throw error;
  }

  await docRef.delete();
  return true;
};

// Lấy danh sách bộ đề trắc nghiệm
export const listMultipleChoiceExams = async (courseId, options = {}) => {
  const sanitizedCourseId = sanitizeId(courseId);
  const categoryHint = sanitizeId(options.category);

  if (!sanitizedCourseId) {
    const error = new Error('Thiếu thông tin khóa học khi tra cứu bộ đề.');
    error.status = 400;
    throw error;
  }

  const collectionRef = firestore
    .collection('courses')
    .doc(sanitizedCourseId)
    .collection(EXAMS_COLLECTION);

  const snapshots = await collectionRef.get();
  const sortedDocs = sortByTimestampDesc(snapshots.docs);
  return sortedDocs
    .map((doc) =>
      mapExamDoc(doc, {
        category: categoryHint || null,
        type: 'multiple-choice',
      })
    )
    .filter(Boolean);
};

// ========== ĐỀ THI TỰ LUẬN ==========

// Tạo bộ đề tự luận
export const createEssayExam = async (payload) => {
  const categoryId = sanitizeId(payload.category);

  if (!categoryId) {
    const error = new Error('Thiếu thông tin danh mục khi tạo bộ đề tự luận.');
    error.status = 400;
    throw error;
  }

  const collectionRef = firestore
    .collection(ESSAY_EXAMS_ROOT_COLLECTION)
    .doc(categoryId)
    .collection(ESSAY_EXAMS_SUB_COLLECTION);

  const docRef = collectionRef.doc();

  const examData = {
    name: payload.name,
    durationMinutes: payload.durationMinutes,
    questions: payload.questions,
  };

  await docRef.set(examData, { merge: false });

  const snapshot = await docRef.get();
  return mapExamDoc(snapshot, {
    category: categoryId,
    type: 'essay',
  });
};

// Cập nhật bộ đề tự luận
export const updateEssayExam = async (category, examId, payload) => {
  const categoryId = sanitizeId(category);
  const sanitizedExamId = sanitizeId(examId);

  if (!categoryId || !sanitizedExamId) {
    const error = new Error('Thiếu thông tin danh mục hoặc bộ đề khi cập nhật.');
    error.status = 400;
    throw error;
  }

  const docRef = firestore
    .collection(ESSAY_EXAMS_ROOT_COLLECTION)
    .doc(categoryId)
    .collection(ESSAY_EXAMS_SUB_COLLECTION)
    .doc(sanitizedExamId);

  const snapshot = await docRef.get();
  if (!snapshot.exists) {
    const error = new Error('Không tìm thấy bộ đề tự luận cần cập nhật.');
    error.status = 404;
    throw error;
  }

  const examData = {
    name: payload.name,
    durationMinutes: payload.durationMinutes,
    questions: payload.questions,
  };

  await docRef.set(examData, { merge: false });

  const updatedSnapshot = await docRef.get();
  return mapExamDoc(updatedSnapshot, {
    category: categoryId,
    type: 'essay',
  });
};

// Xóa bộ đề tự luận
export const deleteEssayExam = async (category, examId) => {
  const categoryId = sanitizeId(category);
  const sanitizedExamId = sanitizeId(examId);

  if (!categoryId || !sanitizedExamId) {
    const error = new Error('Thiếu thông tin danh mục hoặc bộ đề khi xóa.');
    error.status = 400;
    throw error;
  }

  const docRef = firestore
    .collection(ESSAY_EXAMS_ROOT_COLLECTION)
    .doc(categoryId)
    .collection(ESSAY_EXAMS_SUB_COLLECTION)
    .doc(sanitizedExamId);

  const snapshot = await docRef.get();
  if (!snapshot.exists) {
    const error = new Error('Không tìm thấy bộ đề tự luận cần xóa.');
    error.status = 404;
    throw error;
  }

  await docRef.delete();
  return true;
};

// Lấy danh sách bộ đề tự luận
export const listEssayExams = async (filters = {}) => {
  const categoryId = sanitizeId(filters.category);

  // Nếu có category, lấy từ category đó
  if (categoryId) {
    const collectionRef = firestore
      .collection(ESSAY_EXAMS_ROOT_COLLECTION)
      .doc(categoryId)
      .collection(ESSAY_EXAMS_SUB_COLLECTION);

    const snapshots = await collectionRef.get();
    const sortedDocs = sortByTimestampDesc(snapshots.docs);
    return sortedDocs
      .map((doc) => mapExamDoc(doc, { category: categoryId, type: 'essay' }))
      .filter(Boolean);
  }

  // Không có category, lấy tất cả
  const rootSnapshot = await firestore.collection(ESSAY_EXAMS_ROOT_COLLECTION).get();
  const aggregated = [];

  await Promise.all(
    rootSnapshot.docs.map(async (categoryDoc) => {
      const categoryRef = categoryDoc.ref.collection(ESSAY_EXAMS_SUB_COLLECTION);
      const categorySnapshots = await categoryRef.get();
      const sortedDocs = sortByTimestampDesc(categorySnapshots.docs);
      sortedDocs.forEach((doc) => {
        const mapped = mapExamDoc(doc, { category: categoryDoc.id, type: 'essay' });
        if (mapped) {
          aggregated.push(mapped);
        }
      });
    })
  );

  aggregated.sort((a, b) => {
    const aTime = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
    const bTime = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
    return bTime - aTime;
  });

  return aggregated;
};

export default {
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
};
