// Service ghi log bảo mật - theo dõi các sự kiện liên quan đến xác thực
const LOG_PREFIX = '[SECURITY]';

// Format timestamp theo ISO 8601
const formatTimestamp = () => new Date().toISOString();

// Lấy địa chỉ IP từ request
const formatIP = (req) => req.ip || req.headers['x-forwarded-for'] || 'unknown';

// Ghi log đăng nhập thất bại
export const logFailedLogin = (req, username) => {
    console.warn(
        `${LOG_PREFIX} ${formatTimestamp()} ĐĂNG_NHẬP_THẤT_BẠI | IP: ${formatIP(req)} | User: ${username}`
    );
};

// Ghi log đăng nhập thành công
export const logSuccessfulLogin = (req, username) => {
    console.info(
        `${LOG_PREFIX} ${formatTimestamp()} ĐĂNG_NHẬP_THÀNH_CÔNG | IP: ${formatIP(req)} | User: ${username}`
    );
};

// Ghi log đăng xuất
export const logLogout = (req, username) => {
    console.info(
        `${LOG_PREFIX} ${formatTimestamp()} ĐĂNG_XUẤT | IP: ${formatIP(req)} | User: ${username}`
    );
};

// Ghi log token không hợp lệ
export const logInvalidToken = (req) => {
    console.warn(
        `${LOG_PREFIX} ${formatTimestamp()} TOKEN_KHÔNG_HỢP_LỆ | IP: ${formatIP(req)}`
    );
};

// Ghi log vượt quá giới hạn request
export const logRateLimitHit = (req) => {
    console.warn(
        `${LOG_PREFIX} ${formatTimestamp()} VƯỢT_GIỚI_HẠN_REQUEST | IP: ${formatIP(req)} | Path: ${req.path}`
    );
};

export default {
    logFailedLogin,
    logSuccessfulLogin,
    logLogout,
    logInvalidToken,
    logRateLimitHit,
};
