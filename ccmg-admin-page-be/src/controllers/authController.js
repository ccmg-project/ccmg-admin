// Controller xử lý xác thực: đăng nhập, đăng xuất, làm mới token
import httpStatus from 'http-status';
import jwt from 'jsonwebtoken';
import {
  findAdminByUsername,
  findAdminById,
  verifyPassword,
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  invalidateRefreshToken,
  invalidateAllRefreshTokens,
  sanitizeAdminForResponse,
} from '../services/auth/authService.js';
import { logFailedLogin, logSuccessfulLogin, logLogout } from '../services/security/securityLogger.js';
import { addToBlacklist } from '../services/security/tokenBlacklist.js';

const LOGIN_FAILURE_MESSAGE = 'Tên đăng nhập hoặc mật khẩu không chính xác.';
const isProduction = process.env.NODE_ENV === 'production';

// Cấu hình cookie bảo mật
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: isProduction, // Render chạy https 
  sameSite: isProduction ? 'none' : 'lax', // Quan trọng: 'none' để cho phép cross-site request
  path: '/',
};

const ACCESS_COOKIE_MAX_AGE = 15 * 60 * 1000;  // 15 phút
const REFRESH_COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;  // 7 ngày

// Đăng nhập
export const login = async (req, res, next) => {
  try {
    const { username, password } = req.validatedBody;
    const admin = await findAdminByUsername(username);

    // Kiểm tra tài khoản tồn tại và đang hoạt động
    if (!admin || admin.isActive === false) {
      logFailedLogin(req, username);
      return res.status(httpStatus.UNAUTHORIZED).json({ message: LOGIN_FAILURE_MESSAGE });
    }

    // Xác thực mật khẩu
    const isPasswordValid = await verifyPassword(password, admin.passwordHash);
    if (!isPasswordValid) {
      logFailedLogin(req, username);
      return res.status(httpStatus.UNAUTHORIZED).json({ message: LOGIN_FAILURE_MESSAGE });
    }

    // Tạo tokens và lưu vào cookie
    const accessToken = generateAccessToken(admin);
    const refreshToken = await generateRefreshToken(admin);

    res.cookie('accessToken', accessToken, { ...COOKIE_OPTIONS, maxAge: ACCESS_COOKIE_MAX_AGE });
    res.cookie('refreshToken', refreshToken, { ...COOKIE_OPTIONS, maxAge: REFRESH_COOKIE_MAX_AGE });

    logSuccessfulLogin(req, username);

    return res.json({
      message: 'Đăng nhập thành công.',
      data: {
        user: sanitizeAdminForResponse(admin),
      },
    });
  } catch (error) {
    return next(error);
  }
};


// Làm mới access token bằng refresh token
export const refresh = async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.refreshToken;

    if (!refreshToken) {
      return res.status(httpStatus.UNAUTHORIZED).json({ message: 'Phiên đăng nhập đã hết hạn.' });
    }

    const payload = await verifyRefreshToken(refreshToken);
    if (!payload) {
      res.clearCookie('accessToken', COOKIE_OPTIONS);
      res.clearCookie('refreshToken', COOKIE_OPTIONS);
      return res.status(httpStatus.UNAUTHORIZED).json({ message: 'Refresh token không hợp lệ.' });
    }

    const admin = await findAdminById(payload.adminId);
    if (!admin || admin.isActive === false) {
      return res.status(httpStatus.UNAUTHORIZED).json({ message: 'Tài khoản không còn hoạt động.' });
    }

    const newAccessToken = generateAccessToken(admin);
    res.cookie('accessToken', newAccessToken, { ...COOKIE_OPTIONS, maxAge: ACCESS_COOKIE_MAX_AGE });

    return res.json({
      message: 'Token đã được làm mới.',
      data: {
        user: sanitizeAdminForResponse(admin),
      },
    });
  } catch (error) {
    return next(error);
  }
};

// Đăng xuất
export const logout = async (req, res, next) => {
  try {
    const accessToken = req.cookies?.accessToken;
    const refreshToken = req.cookies?.refreshToken;

    // Thêm access token vào blacklist
    if (accessToken) {
      addToBlacklist(accessToken);
    }

    // Vô hiệu hóa refresh token
    if (refreshToken) {
      try {
        const payload = jwt.decode(refreshToken);
        if (payload?.jti) {
          await invalidateRefreshToken(payload.jti);
        }
      } catch {
        // Không làm gián đoạn luồng đăng xuất nếu token refresh lỗi định dạng.
      }
    }

    // Xóa cookies
    res.clearCookie('accessToken', COOKIE_OPTIONS);
    res.clearCookie('refreshToken', COOKIE_OPTIONS);

    logLogout(req, req.user?.username || 'unknown');

    return res.json({ message: 'Đã đăng xuất thành công.' });
  } catch (error) {
    return next(error);
  }
};

// Đăng xuất khỏi tất cả thiết bị
export const logoutAll = async (req, res, next) => {
  try {
    const adminId = req.user?.id;
    if (!adminId) {
      return res.status(httpStatus.UNAUTHORIZED).json({ message: 'Không xác định được người dùng.' });
    }

    await invalidateAllRefreshTokens(adminId);

    res.clearCookie('accessToken', COOKIE_OPTIONS);
    res.clearCookie('refreshToken', COOKIE_OPTIONS);

    logLogout(req, req.user?.username || 'unknown');

    return res.json({ message: 'Đã đăng xuất khỏi tất cả thiết bị.' });
  } catch (error) {
    return next(error);
  }
};

// Lấy thông tin user hiện tại
export const getCurrentUser = async (req, res, next) => {
  try {
    const admin = await findAdminById(req.user.id);
    if (!admin) {
      return res.status(401).json({ message: 'Người dùng không tồn tại' });
    }
    return res.json(sanitizeAdminForResponse(admin));
  } catch (error) {
    return next(error);
  }
};

export default { login, refresh, logout, logoutAll, getCurrentUser };

