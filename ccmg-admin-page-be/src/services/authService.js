// Service xử lý xác thực và quản lý tài khoản admin
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { getFirestore } from '../config/firebase.js';

const firestore = getFirestore();

const ADMIN_COLLECTION = 'admins';
const DEFAULT_ROLES = ['admin'];
const SALT_ROUNDS = Number.parseInt(process.env.BCRYPT_SALT_ROUNDS ?? '10', 10) || 10;
const JWT_SECRET = process.env.JWT_SECRET;
const ACCESS_TOKEN_EXPIRES_IN = process.env.ACCESS_TOKEN_EXPIRES_IN || '15m';
const REFRESH_TOKEN_EXPIRES_IN = process.env.REFRESH_TOKEN_EXPIRES_IN || '3h';

if (!JWT_SECRET) {
  console.warn(' JWT_SECRET chưa được cấu hình.');
}

// Chuẩn hóa username: viết thường, bỏ khoảng trắng
const normalizeUsername = (value) => value?.toString().trim().toLowerCase() || '';

// Chuyển roles thành mảng hợp lệ
const parseRoles = (value) => {
  if (Array.isArray(value)) {
    return value.map((role) => role?.toString().trim()).filter(Boolean);
  }
  if (typeof value === 'string' && value.trim()) {
    return [value.trim()];
  }
  return [];
};

// Lọc bỏ các field nhạy cảm khi trả về client
const sanitizeAdmin = (doc) => {
  if (!doc) return null;
  return {
    id: doc.id,
    username: doc.username,
    displayName: doc.displayName,
    roles: parseRoles(doc.roles).length ? parseRoles(doc.roles) : DEFAULT_ROLES,
    isActive: doc.isActive !== false,
    createdAt: doc.createdAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  };
};

// Tìm admin theo username
export const findAdminByUsername = async (username) => {
  const normalized = normalizeUsername(username);
  if (!normalized) return null;

  const snapshot = await firestore
    .collection(ADMIN_COLLECTION)
    .where('username', '==', normalized)
    .limit(1)
    .get();

  if (snapshot.empty) return null;

  const doc = snapshot.docs[0];
  const data = doc.data();

  return {
    id: doc.id,
    username: data.username,
    passwordHash: data.passwordHash,
    displayName: data.displayName ?? data.username,
    roles: parseRoles(data.roles),
    isActive: data.isActive !== false,
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
  };
};

// Tìm admin theo ID
export const findAdminById = async (adminId) => {
  if (!adminId) return null;
  const doc = await firestore.collection(ADMIN_COLLECTION).doc(adminId).get();
  if (!doc.exists) return null;
  const data = doc.data();
  return {
    id: doc.id,
    username: data.username,
    displayName: data.displayName ?? data.username,
    roles: parseRoles(data.roles),
    isActive: data.isActive !== false,
  };
};

// So sánh mật khẩu với hash
export const verifyPassword = async (plainPassword, passwordHash) => {
  if (!plainPassword || !passwordHash) return false;
  return bcrypt.compare(plainPassword, passwordHash);
};

// Tạo access token (thời hạn ngắn)
export const generateAccessToken = (admin) => {
  if (!JWT_SECRET) throw new Error('JWT_SECRET chưa được cấu hình.');

  return jwt.sign(
    {
      sub: admin.id,
      username: admin.username,
      roles: parseRoles(admin.roles).length ? parseRoles(admin.roles) : DEFAULT_ROLES,
      type: 'access',
    },
    JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRES_IN }
  );
};

// Tạo refresh token (thời hạn dài hơn)
export const generateRefreshToken = async (admin) => {
  const tokenId = uuidv4();

  return jwt.sign(
    {
      sub: admin.id,
      jti: tokenId,
      type: 'refresh',
    },
    JWT_SECRET,
    { expiresIn: REFRESH_TOKEN_EXPIRES_IN }
  );
};

// Xác thực refresh token
export const verifyRefreshToken = async (token) => {
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload.type !== 'refresh') return null;

    return { ...payload, adminId: payload.sub };
  } catch {
    return null;
  }
};

// Vô hiệu hóa 1 refresh token (stateless nên chỉ return true)
export const invalidateRefreshToken = async (tokenId) => {
  return true;
};

// Vô hiệu hóa tất cả refresh token của 1 admin
export const invalidateAllRefreshTokens = async (adminId) => {
  return 0;
};

// Tạo tài khoản admin mới
export const createAdminAccount = async ({ username, password, displayName, roles = DEFAULT_ROLES, isActive = true }) => {
  const normalizedUsername = normalizeUsername(username);
  if (!normalizedUsername) throw Object.assign(new Error('Tên đăng nhập không hợp lệ.'), { status: 400 });
  if (!password || password.length < 6) throw Object.assign(new Error('Mật khẩu phải có ít nhất 6 ký tự.'), { status: 400 });

  const existing = await findAdminByUsername(normalizedUsername);
  if (existing) throw Object.assign(new Error('Tên đăng nhập đã tồn tại.'), { status: 409 });

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const docRef = firestore.collection(ADMIN_COLLECTION).doc();
  const now = new Date().toISOString();
  const rolesToSave = parseRoles(roles).length ? parseRoles(roles) : DEFAULT_ROLES;

  await docRef.set({
    username: normalizedUsername,
    passwordHash,
    displayName: (displayName ?? normalizedUsername).trim(),
    roles: rolesToSave,
    isActive,
    createdAt: now,
    updatedAt: now,
  });

  return sanitizeAdmin({
    id: docRef.id,
    username: normalizedUsername,
    displayName: (displayName ?? normalizedUsername).trim(),
    roles: rolesToSave,
    isActive,
    createdAt: now,
    updatedAt: now,
  });
};

export const sanitizeAdminForResponse = sanitizeAdmin;

export default {
  findAdminByUsername,
  findAdminById,
  verifyPassword,
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  invalidateRefreshToken,
  invalidateAllRefreshTokens,
  createAdminAccount,
  sanitizeAdminForResponse,
};
