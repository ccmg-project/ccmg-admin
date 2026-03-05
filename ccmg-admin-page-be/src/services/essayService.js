// Service quản lý câu hỏi tự luận (essays)
import { getFirestore } from '../config/firebase.js';

const firestore = getFirestore();
const collectionRef = firestore.collection('essays');

// Map document Firestore thành object essay
const mapSnapshot = (doc) => {
  if (!doc.exists) return null;
  const { createdAt: storedCreatedAt, updatedAt: storedUpdatedAt, ...data } = doc.data();
  return {
    id: doc.id,
    ...data,
    createdAt: doc.createTime ?? storedCreatedAt ?? null,
    updatedAt: doc.updateTime ?? storedUpdatedAt ?? null,
  };
};

// Xây dựng query với các bộ lọc
const buildQuery = ({ group, category }) => {
  let query = collectionRef;

  if (group) {
    query = query.where('group', '==', group);
  }

  if (category) {
    query = query.where('category', '==', category);
  }

  return query;
};

// Tạo câu hỏi tự luận mới
export const createEssayQuestion = async (payload) => {
  // Kiểm tra trùng nội dung
  if (payload.content) {
    const exists = await checkContentExists(payload.content, null);
    if (exists) {
      const error = new Error('Câu hỏi tự luận này đã tồn tại.');
      error.status = 409;
      throw error;
    }
  }

  const docRef = collectionRef.doc(); // Always create a new ID

  // Xử lý keywords: loại bỏ trùng lặp, giới hạn 20 keywords
  const normalizedGroup = payload.group?.trim?.() ?? '';
  const rawKeywords = Array.isArray(payload.keywords) ? payload.keywords : [];
  const dedupedKeywords = [];
  const keywordSet = new Set();

  rawKeywords
    .map((keyword) => (typeof keyword === 'string' ? keyword.trim() : ''))
    .filter((keyword) => keyword.length > 0)
    .slice(0, 20)
    .forEach((keyword) => {
      const key = keyword.toLowerCase();
      if (!keywordSet.has(key)) {
        keywordSet.add(key);
        dedupedKeywords.push(keyword);
      }
    });

  const hint = payload.hint?.trim?.() ?? '';
  await docRef.set(
    {
      content: payload.content,
      group: normalizedGroup,
      category: payload.category,
      keywords: dedupedKeywords,
      isVerified: Boolean(payload.isVerified),
      hint,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    { merge: false }
  );

  const snapshot = await docRef.get();
  return mapSnapshot(snapshot);
};

// Cập nhật câu hỏi tự luận
export const updateEssayQuestion = async (id, payload) => {
  if (!id) throw new Error('Cần có ID để cập nhật câu hỏi tự luận.');
  const docRef = collectionRef.doc(id);

  const snapshot = await docRef.get();
  if (!snapshot.exists) {
    const error = new Error('Không tìm thấy câu hỏi tự luận.');
    error.status = 404;
    throw error;
  }

  // Kiểm tra trùng nội dung
  if (payload.content) {
    const exists = await checkContentExists(payload.content, id);
    if (exists) {
      const error = new Error('Câu hỏi tự luận này đã tồn tại.');
      error.status = 409;
      throw error;
    }
  }

  const normalizedGroup = payload.group?.trim?.() ?? '';
  const rawKeywords = Array.isArray(payload.keywords) ? payload.keywords : [];
  const dedupedKeywords = [];
  const keywordSet = new Set();

  rawKeywords
    .map((keyword) => (typeof keyword === 'string' ? keyword.trim() : ''))
    .filter((keyword) => keyword.length > 0)
    .slice(0, 20)
    .forEach((keyword) => {
      const key = keyword.toLowerCase();
      if (!keywordSet.has(key)) {
        keywordSet.add(key);
        dedupedKeywords.push(keyword);
      }
    });

  const hint = payload.hint?.trim?.() ?? '';

  await docRef.update({
    content: payload.content,
    group: normalizedGroup,
    category: payload.category,
    keywords: dedupedKeywords,
    isVerified: Boolean(payload.isVerified),
    hint,
    updatedAt: new Date()
  });

  const updatedSnapshot = await docRef.get();
  return mapSnapshot(updatedSnapshot);
};

// Lấy danh sách câu hỏi tự luận
export const listEssayQuestions = async (filters = {}) => {
  const composedQuery = buildQuery(filters);
  const snapshot = await composedQuery.get();

  // Sắp xếp theo thời gian cập nhật mới nhất
  const docs = snapshot.docs
    .slice()
    .sort((a, b) => {
      const aTime = a.updateTime?.toMillis?.() ?? a.createTime?.toMillis?.() ?? 0;
      const bTime = b.updateTime?.toMillis?.() ?? b.createTime?.toMillis?.() ?? 0;
      return bTime - aTime;
    });

  return docs.map(mapSnapshot).filter(Boolean);
};

// Xóa câu hỏi tự luận
export const deleteEssayQuestion = async (id) => {
  if (!id) throw new Error('Cần có ID để xóa câu hỏi tự luận.');
  await collectionRef.doc(id).delete();
  return true;
};

// Kiểm tra nội dung đã tồn tại chưa
export const checkContentExists = async (content, excludeId = null) => {
  const snapshot = await collectionRef.where('content', '==', content).limit(2).get();
  if (snapshot.empty) return false;

  if (excludeId) {
    return snapshot.docs.some((doc) => doc.id !== excludeId);
  }

  return true;
};

export default {
  createEssayQuestion,
  listEssayQuestions,
  deleteEssayQuestion,
  checkContentExists,
};
