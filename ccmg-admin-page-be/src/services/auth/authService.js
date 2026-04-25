import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import Admin from '../../models/Admin.js';

const DEFAULT_ROLES = ['admin'];
const ALLOWED_ROLES = ['admin', 'law'];
const SALT_ROUNDS = Number.parseInt(process.env.BCRYPT_SALT_ROUNDS ?? '10', 10) || 10;
const JWT_SECRET = process.env.JWT_SECRET;
// Thời gian sống của token
const ACCESS_TOKEN_EXPIRES_IN = process.env.ACCESS_TOKEN_EXPIRES_IN || '15m';
const REFRESH_TOKEN_EXPIRES_IN = process.env.REFRESH_TOKEN_EXPIRES_IN || '3h';

if (!JWT_SECRET) {
  console.warn(' JWT_SECRET chưa được cấu hình.');
}

const normalizeUsername = (value) => value?.toString().trim().toLowerCase() || '';

// Chuyển đổi roles thành mảng
const parseRoles = (value) => {
  if (Array.isArray(value)) {
    return value
      .map((role) => role?.toString().trim().toLowerCase())
      .filter((role) => Boolean(role) && ALLOWED_ROLES.includes(role));
  }
  if (typeof value === 'string' && value.trim()) {
    const normalizedRole = value.trim().toLowerCase();
    return ALLOWED_ROLES.includes(normalizedRole) ? [normalizedRole] : [];
  }
  return [];
};

// Chuyển đổi admin thành object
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

  const doc = await Admin.findOne({ username: normalized });
  if (!doc) return null;

  return {
    id: doc.id,
    username: doc.username,
    passwordHash: doc.passwordHash,
    displayName: doc.displayName ?? doc.username,
    roles: parseRoles(doc.roles),
    isActive: doc.isActive !== false,
    createdAt: doc.createdAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  };
};

// Tìm admin theo id
export const findAdminById = async (adminId) => {
  if (!adminId) return null;
  const doc = await Admin.findById(adminId);
  if (!doc) return null;

  return {
    id: doc.id,
    username: doc.username,
    displayName: doc.displayName ?? doc.username,
    roles: parseRoles(doc.roles),
    isActive: doc.isActive !== false,
  };
};

// Kiểm tra mật khẩu
export const verifyPassword = async (plainPassword, passwordHash) => {
  if (!plainPassword || !passwordHash) return false;
  return bcrypt.compare(plainPassword, passwordHash);
};

// Tạo token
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

// Tạo refresh token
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

// Kiểm tra refresh token
export const verifyRefreshToken = async (token) => {
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload.type !== 'refresh') return null;
    return { ...payload, adminId: payload.sub };
  } catch {
    return null;
  }
};

export const invalidateRefreshToken = async (tokenId) => {
  void tokenId;
  return true;
};

export const invalidateAllRefreshTokens = async (adminId) => {
  void adminId;
  return 0;
};

// Tạo tài khoản admin
export const createAdminAccount = async ({ username, password, displayName, roles = DEFAULT_ROLES, isActive = true }) => {
  const normalizedUsername = normalizeUsername(username);
  if (!normalizedUsername) throw Object.assign(new Error('Tên đăng nhập không hợp lệ.'), { status: 400 });
  if (!password || password.length < 6) throw Object.assign(new Error('Mật khẩu phải có ít nhất 6 ký tự.'), { status: 400 });

  const existing = await Admin.findOne({ username: normalizedUsername });
  if (existing) throw Object.assign(new Error('Tên đăng nhập đã tồn tại.'), { status: 409 });

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const rolesToSave = parseRoles(roles).length ? parseRoles(roles) : DEFAULT_ROLES;

  const newAdmin = await Admin.create({
    username: normalizedUsername,
    passwordHash,
    displayName: (displayName ?? normalizedUsername).trim(),
    roles: rolesToSave,
    isActive,
  });

  return sanitizeAdmin(newAdmin);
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
