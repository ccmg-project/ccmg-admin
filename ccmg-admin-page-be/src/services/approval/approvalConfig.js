// Cấu hình chung cho cơ chế duyệt thay đổi dữ liệu

const DEFAULT_MODULES = ['question', 'essay', 'exam', 'dictionary', 'topic', 'lesson', 'announcement'];

const parseBoolean = (value, fallback = false) => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase();
        if (['true', '1', 'yes', 'y'].includes(normalized)) return true;
        if (['false', '0', 'no', 'n'].includes(normalized)) return false;
    }
    return fallback;
};

export const isApprovalEnabled = () => parseBoolean(process.env.APPROVAL_ENABLED, true);

export const getApprovalModules = () => {
    const rawModules = process.env.APPROVAL_MODULES;
    if (!rawModules || !rawModules.trim()) {
        return DEFAULT_MODULES;
    }

    return rawModules
        .split(',')
        .map((moduleName) => moduleName.trim().toLowerCase())
        .filter(Boolean);
};

export const isModuleApprovalEnabled = (moduleName) => {
    if (!isApprovalEnabled()) return false;
    const normalizedModule = String(moduleName || '').trim().toLowerCase();
    if (!normalizedModule) return false;
    return getApprovalModules().includes(normalizedModule);
};

export default {
    isApprovalEnabled,
    isModuleApprovalEnabled,
    getApprovalModules,
};
