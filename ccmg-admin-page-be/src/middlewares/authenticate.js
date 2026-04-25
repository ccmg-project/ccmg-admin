// Middleware xác thực JWT - bảo vệ các routes cần đăng nhập
import jwt from 'jsonwebtoken';
import { isBlacklisted } from '../services/security/tokenBlacklist.js';
import { logInvalidToken } from '../services/security/securityLogger.js';

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  console.warn('JWT_SECRET chưa được cấu hình.');
}

const authenticate = (req, res, next) => {
  try {
    if (!JWT_SECRET) {
      return res.status(500).json({ message: 'Máy chủ chưa được cấu hình JWT_SECRET.' });
    }

    // Lấy token từ cookie hoặc header Authorization
    let token = req.cookies?.accessToken;

    if (!token) {
      const authHeader = req.headers.authorization || '';
      const [scheme, headerToken] = authHeader.split(' ');
      if (scheme === 'Bearer' && headerToken) {
        token = headerToken;
      }
    }

    if (!token) {
      return res.status(401).json({ message: 'Yêu cầu đăng nhập trước khi tiếp tục.' });
    }

    // Kiểm tra token có trong blacklist không (đã logout)
    if (isBlacklisted(token)) {
      logInvalidToken(req);
      return res.status(401).json({ message: 'Phiên đăng nhập đã kết thúc.' });
    }

    // Xác thực token
    const payload = jwt.verify(token, JWT_SECRET);

    // Kiểm tra loại token (chỉ chấp nhận access token)
    if (payload.type && payload.type !== 'access') {
      return res.status(401).json({ message: 'Token không hợp lệ.' });
    }

    // Gắn thông tin user vào request
    req.user = {
      id: payload.sub,
      username: payload.username,
      roles: payload.roles || [],
    };

    return next();
  } catch (error) {
    logInvalidToken(req);
    return res.status(401).json({ message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
  }
};

export default authenticate;

