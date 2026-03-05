// Middleware kiểm tra quyền truy cập dựa trên Role
import httpStatus from 'http-status';

/**
 * Middleware kiểm tra quyền truy cập.
 * @param {string[]} allowedRoles Mảng chứa các role được phép truy cập (ví dụ: ['admin', 'law'])
 * @returns {Function} Express middleware middleware
 */
const authorize = (allowedRoles = []) => {
    return (req, res, next) => {
        // req.user được tạo ra từ authenticate.js
        const userRoles = req.user?.roles || [];

        // Nếu user chỉ có 1 role dạng string bị nhầm lẫn thì covert thành mảng
        const normalizedUserRoles = Array.isArray(userRoles) ? userRoles : [userRoles];

        // Mặc định, nếu mảng allowedRoles rỗng, thì route này không giới hạn role, ai pass authenticate là vào được (tránh lỗi logic).
        if (allowedRoles.length === 0) {
            return next();
        }

        // Kiểm tra xem User có sở hữu ít nhất 1 role nằm trong danh sách cho phép không
        const hasPermission = normalizedUserRoles.some((role) => allowedRoles.includes(role));

        if (!hasPermission) {
            return res.status(httpStatus.FORBIDDEN).json({
                message: 'Bạn không có quyền thực hiện hành động này.',
            });
        }

        // Đủ quyền, tiếp tục qua Controller
        return next();
    };
};

export default authorize;
