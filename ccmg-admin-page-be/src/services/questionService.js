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
      payload
    );

    const data = {
      content: payload.content,
      answers: answersMap,
      correctIndex,
      explanation: payload.explanation || '',
      youtubeUrl: payload.youtubeUrl || '',
    };
    await docRef.set(data, { merge: false });

    const snapshot = await docRef.get();
    return mapFirestoreDoc(snapshot);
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

    return docs.map(mapFirestoreDoc).filter(Boolean);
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

    const dbQuestionMap = new Map();
    // Normal hóa content (trim) để so sánh chính xác
    allQuestions.forEach(q => {
      if (q.content) {
        dbQuestionMap.set(q.content.trim(), q);
      }
    });

    const found = [];
    const missing = [];

    contents.forEach(inputContent => {
      if (!inputContent) return;
      const normalized = inputContent.toString().trim();
      const matched = dbQuestionMap.get(normalized);

      if (matched) {
        found.push(matched);
      } else {
        missing.push(inputContent); // Trả về nội dung gốc để user biết
      }
    });

    return { found, missing };
  },
};

export default questionService;
