import {
    CHANGE_MODULE,
    CHANGE_OPERATION,
    CHANGE_STATUS,
} from '../../../models/ChangeRequest.js';
import { sanitizeId } from './sharedService.js';

// Chuẩn hóa query filter danh sách để tránh giá trị page/limit không hợp lệ.
export const parseListQuery = (query = {}) => {
    const page = Number.parseInt(query.page, 10);
    const limit = Number.parseInt(query.limit, 10);

    const normalizedPage = Number.isInteger(page) && page > 0 ? page : 1;
    const normalizedLimit = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 100) : 20;

    return {
        page: normalizedPage,
        limit: normalizedLimit,
        status: sanitizeId(query.status),
        module: sanitizeId(query.module),
        operation: sanitizeId(query.operation),
        search: sanitizeId(query.search),
    };
};

// Dựng điều kiện lọc để truy vấn danh sách request theo cùng quy tắc cho mọi endpoint liên quan.
export const buildListFilter = ({ status, module, operation, search }) => {
    const filter = {};

    if (status && Object.values(CHANGE_STATUS).includes(status)) {
        filter.status = status;
    }
    if (module && Object.values(CHANGE_MODULE).includes(module)) {
        filter.module = module;
    }
    if (operation && Object.values(CHANGE_OPERATION).includes(operation)) {
        filter.operation = operation;
    }

    if (search) {
        const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [
            { requestId: { $regex: regex } },
            { targetId: { $regex: regex } },
            { targetLabel: { $regex: regex } },
            { summary: { $regex: regex } },
            { category: { $regex: regex } },
            { 'requestedBy.username': { $regex: regex } },
            { 'requestedBy.displayName': { $regex: regex } },
        ];
    }

    return filter;
};

export const getQuestionCategory = (changeRequest) => {
    const category = sanitizeId(changeRequest?.category || changeRequest?.payload?.category);
    if (!category) {
        const error = new Error('Yêu cầu cho question thiếu category.');
        error.status = 400;
        throw error;
    }
    return category;
};

export const getModuleLabel = (moduleName) => {
    if (moduleName === CHANGE_MODULE.QUESTION) return 'question';
    if (moduleName === CHANGE_MODULE.ESSAY) return 'essay';
    if (moduleName === CHANGE_MODULE.EXAM) return 'exam';
    if (moduleName === CHANGE_MODULE.DICTIONARY) return 'dictionary';
    if (moduleName === CHANGE_MODULE.TOPIC) return 'topic';
    if (moduleName === CHANGE_MODULE.LESSON) return 'lesson';
    if (moduleName === CHANGE_MODULE.ANNOUNCEMENT) return 'announcement';
    if (moduleName === CHANGE_MODULE.BANNER) return 'banner';
    if (moduleName === CHANGE_MODULE.VIDEO_AD) return 'video_ad';
    return 'dữ liệu';
};

export default {
    parseListQuery,
    buildListFilter,
    getQuestionCategory,
    getModuleLabel,
};
