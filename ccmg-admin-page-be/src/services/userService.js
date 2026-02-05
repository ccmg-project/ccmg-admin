// Service quản lý người dùng (users)
import { getFirestore } from '../config/firebase.js';

const firestore = getFirestore();
const USERS_COLLECTION = 'users';

// Chuyển đổi Firestore Timestamp thành JS Date
const toJsDate = (val) => {
  if (!val) return null;
  if (typeof val.toDate === 'function') return val.toDate();
  if (val instanceof Date) return val;
  if (typeof val === 'string' || typeof val === 'number') return new Date(val);
  return null;
};

// Map document Firestore thành object user
const mapUserDoc = (doc) => {
  if (!doc.exists) return null;
  const data = doc.data();
  return {
    id: doc.id,
    userName: data.userName,
    displayName: data.displayName || data.userName,
    email: data.email,
    phone: data.phone,
    gender: data.gender,
    role: data.role,
    avatar: data.avatar,
    bod: toJsDate(data.bod),
    isActive: data.isActive !== false,
    createdAt: toJsDate(data.createdAt),
    updatedAt: toJsDate(data.updatedAt),
  };
};

// Lấy danh sách users với phân trang và tìm kiếm
export const listUsers = async ({ page = 1, limit = 10, search = '' }) => {
  let query = firestore.collection(USERS_COLLECTION);
  query = query.orderBy('createdAt', 'desc');

  const snapshot = await query.get();
  let users = snapshot.docs.map(mapUserDoc);

  // Lọc theo từ khóa tìm kiếm
  if (search) {
    const lowerSearch = search.toLowerCase();
    users = users.filter(user => {
      return (
        (user.userName && user.userName.toLowerCase().includes(lowerSearch)) ||
        (user.email && user.email.toLowerCase().includes(lowerSearch)) ||
        (user.phone && user.phone.includes(search))
      );
    });
  }



  // Phân trang
  const startIndex = (page - 1) * limit;
  const endIndex = startIndex + Number(limit);
  const paginatedUsers = users.slice(startIndex, endIndex);

  return {
    data: paginatedUsers,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total: users.length,
      totalPages: Math.ceil(users.length / limit)
    }
  };
};

// Lấy thông tin user theo ID
export const getUserById = async (id) => {
  const doc = await firestore.collection(USERS_COLLECTION).doc(id).get();
  if (!doc.exists) return null;
  return mapUserDoc(doc);
};

// Cập nhật thông tin user
export const updateUser = async (id, data) => {
  const docRef = firestore.collection(USERS_COLLECTION).doc(id);
  const doc = await docRef.get();

  if (!doc.exists) {
    throw new Error('Không tìm thấy người dùng.');
  }

  const updateData = {
    ...data,
    updatedAt: new Date(),
  };

  // Chuyển đổi ngày sinh nếu là string
  if (updateData.bod && typeof updateData.bod === 'string') {
    updateData.bod = new Date(updateData.bod);
  }

  await docRef.update(updateData);

  const updatedDoc = await docRef.get();
  return mapUserDoc(updatedDoc);
};

// Xóa user
export const deleteUser = async (id) => {
  await firestore.collection(USERS_COLLECTION).doc(id).delete();
  return true;
};

export default {
  listUsers,
  getUserById,
  updateUser,
  deleteUser
};
