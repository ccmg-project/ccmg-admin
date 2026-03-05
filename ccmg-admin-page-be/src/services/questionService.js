// Service quản lý câu hỏi trắc nghiệm
import { getFirestore } from '../config/firebase.js';
import { buildQuestionDocumentPath, getQuestionDocumentRef } from '../utils/firestorePaths.js';

const firestore = getFirestore();

// Map document Firestore thành object câu hỏi
const mapFirestoreDoc = (doc) => {
  if (!doc.exists) return null;
  const { createdAt: storedCreatedAt, updatedAt: storedUpdatedAt, ...data } = doc.data();
  return {
    id: doc.id,
    ...data,
    createdAt: doc.createTime ?? storedCreatedAt ?? null,
    updatedAt: doc.updateTime ?? storedUpdatedAt ?? null,
  };
};

const questionService = {
  // Tạo câu hỏi trắc nghiệm mới
  async createMultipleChoiceQuestion(courseId, payload) {
    // Kiểm tra trùng nội dung
    if (payload.content) {
      const exists = await this.checkContentExists(courseId, payload.content, payload.id);
      if (exists) {
        const error = new Error('Câu hỏi trắc nghiệm này đã tồn tại.');
        error.status = 409;
        throw error;
      }
    }

    const { docRef, answersMap, correctIndex } = buildQuestionDocumentPath(
      courseId,
      { ...payload, id: null } // Force generate new ID
    );

    const data = {
      content: payload.content,
      answers: answersMap,
      correctIndex,
      explanation: payload.explanation || '',
      youtubeUrl: payload.youtubeUrl || '',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await docRef.set(data, { merge: false });

    const snapshot = await docRef.get();
    return mapFirestoreDoc(snapshot);
  },

  // Cập nhật câu hỏi trắc nghiệm
  async updateMultipleChoiceQuestion(courseId, questionId, payload) {
    if (payload.content) {
      const exists = await this.checkContentExists(courseId, payload.content, questionId);
      if (exists) {
        const error = new Error('Câu hỏi trắc nghiệm này đã tồn tại.');
        error.status = 409;
        throw error;
      }
    }

    const { docRef, answersMap, correctIndex } = buildQuestionDocumentPath(
      courseId,
      { ...payload, id: questionId }
    );

    const snapshot = await docRef.get();
    if (!snapshot.exists) {
      const error = new Error('Không tìm thấy câu hỏi.');
      error.status = 404;
      throw error;
    }

    const data = {
      content: payload.content,
      answers: answersMap,
      correctIndex,
      explanation: payload.explanation || '',
      youtubeUrl: payload.youtubeUrl || '',
      updatedAt: new Date(),
    };

    await docRef.update(data);
    const updatedSnapshot = await docRef.get();
    return mapFirestoreDoc(updatedSnapshot);
  },

  // Lấy danh sách câu hỏi, sắp xếp theo thời gian cập nhật
  async listQuestions(courseId) {
    const collectionRef = firestore
      .collection('courses')
      .doc(courseId)
      .collection('listquestion');

    const snaps = await collectionRef.get();
    const docs = snaps.docs
      .slice()
      .sort((a, b) => {
        const aTime = a.updateTime?.toMillis?.() ?? a.createTime?.toMillis?.() ?? 0;
        const bTime = b.updateTime?.toMillis?.() ?? b.createTime?.toMillis?.() ?? 0;
        return bTime - aTime;
      });

    // Lấy thông tin các bộ đề để đếm số lần xuất hiện của câu hỏi
    const examsMap = new Map();
    try {
      const examsSnapshot = await firestore.collection('courses').doc(courseId).collection('exams').get();
      examsSnapshot.forEach(doc => {
        const examData = doc.data();
        const examName = examData.name || 'Không tên';
        if (Array.isArray(examData.questions)) {
          examData.questions.forEach(q => {
            const qId = (typeof q === 'object' && q !== null) ? (q.id || q._id) : q;
            const strId = String(qId).trim();
            if (!examsMap.has(strId)) {
              examsMap.set(strId, []);
            }
            examsMap.get(strId).push(examName);
          });
        }
      });
    } catch (err) {
      console.error('Error fetching exams for usage count:', err);
    }

    return docs.map(mapFirestoreDoc).filter(Boolean).map(question => ({
      ...question,
      usedInExams: examsMap.get(question.id) || []
    }));
  },

  // Xóa câu hỏi theo ID
  async deleteQuestion(courseId, questionId) {
    const docRef = getQuestionDocumentRef(courseId, questionId);
    const snapshot = await docRef.get();

    if (!snapshot.exists) {
      const error = new Error('Không tìm thấy câu hỏi.');
      error.status = 404;
      throw error;
    }

    await docRef.delete();
    return { id: questionId };
  },

  // Kiểm tra nội dung câu hỏi đã tồn tại chưa
  async checkContentExists(courseId, content, excludeId = null) {
    if (!courseId) {
      console.log('checkContentExists: Missing courseId');
      return false;
    }
    const collectionRef = firestore
      .collection('courses')
      .doc(courseId)
      .collection('listquestion');

    const snapshot = await collectionRef.where('content', '==', content).limit(2).get();

    if (snapshot.empty) return false;

    if (excludeId) {
      return snapshot.docs.some(doc => doc.id !== excludeId);
    }
    return true;
  },

  // Kiểm tra danh sách câu hỏi xem đã tồn tại chưa (Batch check)
  async checkBatchExistence(courseId, contents) {
    // 1. Lấy toàn bộ câu hỏi của khóa học (để so sánh local - tối ưu hơn query n lần)
    // Lưu ý: Nếu dữ liệu quá lớn > 10k câu thì cần cách khác (dùng Hash map hoặc query chunk)
    // Hiện tại với < 2000 câu thì load hết vẫn nhanh.
    const allQuestions = await this.listQuestions(courseId);

    // Helper normalize: Lowercase + Remove special chars + Collapse spaces
    const normalize = (str) => {
      if (!str) return '';
      return str.toLowerCase()
        .replace(/[^\w\s\u00C0-\u1EF9]/g, ' ') // Thay dấu câu bằng khoảng trắng để tránh dính chữ
        .replace(/\s+/g, ' ')
        .trim();
    };

    const dbQuestionMap = new Map();

    allQuestions.forEach(q => {
      if (q.content) {
        // Key là nội dung đã chuẩn hóa
        const key = normalize(q.content);
        if (key && !dbQuestionMap.has(key)) {
          dbQuestionMap.set(key, q);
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
};

export default questionService;
