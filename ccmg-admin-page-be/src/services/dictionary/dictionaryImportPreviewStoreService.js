import { randomUUID } from 'crypto';

const IMPORT_PREVIEW_TTL_MS = 30 * 60 * 1000;
const importPreviewStore = new Map();

const cleanupExpiredImportPreviews = () => {
    const now = Date.now();
    for (const [previewId, item] of importPreviewStore.entries()) {
        if (!item?.expiresAt || item.expiresAt <= now) {
            importPreviewStore.delete(previewId);
        }
    }
};

// Lưu phiên quét import tạm thời để bước xác nhận sử dụng lại đúng dữ liệu đã kiểm tra.
export const saveImportPreview = (payload = {}) => {
    cleanupExpiredImportPreviews();
    const previewId = randomUUID();
    const expiresAt = Date.now() + IMPORT_PREVIEW_TTL_MS;
    importPreviewStore.set(previewId, {
        ...payload,
        createdAt: Date.now(),
        expiresAt,
    });

    return { previewId, expiresAt };
};

// Lấy dữ liệu phiên quét đang còn hiệu lực.
export const getImportPreview = (previewId) => {
    cleanupExpiredImportPreviews();
    return importPreviewStore.get(previewId) || null;
};

// Xóa phiên quét ngay sau khi xác nhận hoặc khi người dùng hủy thao tác.
export const removeImportPreview = (previewId) => {
    importPreviewStore.delete(previewId);
};

export default {
    saveImportPreview,
    getImportPreview,
    removeImportPreview,
};
