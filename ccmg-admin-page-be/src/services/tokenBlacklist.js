// Danh sách đen token - dùng để vô hiệu hóa token khi logout
const blacklist = new Map();
const CLEANUP_INTERVAL = 60 * 60 * 1000; // Dọn dẹp mỗi 1 giờ

// Thêm token vào blacklist (hết hạn sau 20 phút)
export const addToBlacklist = (token) => {
    const expiresAt = Date.now() + 20 * 60 * 1000;
    blacklist.set(token, expiresAt);
};

// Kiểm tra token có trong blacklist không
export const isBlacklisted = (token) => {
    return blacklist.has(token);
};

// Xóa token khỏi blacklist
export const removeFromBlacklist = (token) => {
    blacklist.delete(token);
};

// Xóa toàn bộ blacklist
export const clearBlacklist = () => {
    blacklist.clear();
};

// Lấy số lượng token trong blacklist
export const getBlacklistSize = () => blacklist.size;

// Tự động dọn dẹp token hết hạn
setInterval(() => {
    const now = Date.now();
    for (const [token, expiry] of blacklist.entries()) {
        if (now > expiry) {
            blacklist.delete(token);
        }
    }
    if (blacklist.size > 0 && process.env.NODE_ENV !== 'production') {
        console.info(`[TOKEN_BLACKLIST] Đã dọn dẹp. Còn lại: ${blacklist.size} token`);
    }
}, CLEANUP_INTERVAL);

export default {
    addToBlacklist,
    isBlacklisted,
    removeFromBlacklist,
    clearBlacklist,
    getBlacklistSize,
};
