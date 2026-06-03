import User, { isValidVietnamPhoneNumber, normalizeVietnamPhoneNumber } from '../../models/User.js';
import { isApprovalEnabled } from '../approval/approvalConfig.js';
import { getProductionUserModel } from '../production/productionModelService.js';

const getUserModel = () => {
    // Khi bật approval, DB chính là staging nên user phải đọc/ghi qua kết nối production.
    if (isApprovalEnabled()) return getProductionUserModel();
    return User;
};

const resolveGender = (doc) => {
    const rawGender = doc?.gender;
    if (!rawGender) return 'other';

    const normalizedGender = rawGender.toString().trim().toLowerCase();
    return ['male', 'female', 'other'].includes(normalizedGender) ? normalizedGender : 'other';
};

const resolveProvider = (doc) => doc?.provider || 'email';

const resolveStatus = (doc) => (doc?.status === 'inactive' ? 'inactive' : 'active');

const PLATFORM_FILTERS = {
    zalo: { provider: 'zalo' },
    flutter: { provider: { $in: ['email', 'google', 'facebook', 'apple'] } },
};

const normalizePlatformFilter = (value) => {
    if (!value) return null;
    const normalizedValue = value.toString().trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(PLATFORM_FILTERS, normalizedValue) ? normalizedValue : null;
};

const mapUserDoc = (doc) => {
    if (!doc) return null;

    return {
        id: doc.id || doc._id?.toString(),
        name: doc.name,
        email: doc.email || '',
        phoneNumber: doc.phoneNumber || '',
        gender: resolveGender(doc),
        bod: doc.bod,
        avatar: doc.avatar || '',
        provider: resolveProvider(doc),
        zaloId: doc.zaloId || null,
        googleId: doc.googleId || null,
        facebookId: doc.facebookId || null,
        appleId: doc.appleId || null,
        status: resolveStatus(doc),
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    };
};

export const listUsers = async ({ page = 1, limit = 10, search = '', platform = '' }) => {
    // Chuẩn hóa phân trang để tránh giá trị âm, rỗng hoặc không phải số.
    const pageNum = Number.isFinite(Number(page)) && Number(page) > 0 ? Math.floor(Number(page)) : 1;
    const limitNum = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Math.floor(Number(limit)) : 10;
    const skip = (pageNum - 1) * limitNum;

    // Chuẩn hóa từ khóa tìm kiếm trước khi dựng điều kiện truy vấn.
    const normalizedSearch = (search || '').toString().trim();
    const normalizedPlatform = normalizePlatformFilter(platform);
    const query = {};

    // Áp điều kiện theo nền tảng trước để tránh lặp logic lọc ở frontend.
    if (normalizedPlatform) {
        Object.assign(query, PLATFORM_FILTERS[normalizedPlatform]);
    }

    if (normalizedSearch) {
        const searchRegex = new RegExp(normalizedSearch, 'i');
        query.$or = [{ name: searchRegex }, { email: searchRegex }, { phoneNumber: searchRegex }];
    }

    const [users, total, inactive] = await Promise.all([
        getUserModel().find(query).sort({ createdAt: -1 }).skip(skip).limit(limitNum),
        getUserModel().countDocuments(query),
        getUserModel().countDocuments({ ...query, status: 'inactive' }),
    ]);
    const active = total - inactive;

    return {
        data: users.map(mapUserDoc),
        pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            totalPages: total > 0 ? Math.ceil(total / limitNum) : 1,
        },
        // Trả thêm summary để frontend hiển thị thống kê mà không cần tải toàn bộ bản ghi.
        summary: {
            total,
            active,
            inactive,
        },
    };
};

export const getUserById = async (id) => {
    const user = await getUserModel().findById(id);
    return mapUserDoc(user);
};

export const updateUser = async (id, data) => {
    const updateData = { ...data };

    // Kiểm tra lại ở service để chặn mọi luồng cập nhật đi vòng qua middleware.
    if (Object.prototype.hasOwnProperty.call(updateData, 'phoneNumber')) {
        const normalizedPhoneNumber = normalizeVietnamPhoneNumber(updateData.phoneNumber);
        if (!isValidVietnamPhoneNumber(normalizedPhoneNumber)) {
            throw new Error('Số điện thoại không hợp lệ.');
        }
        updateData.phoneNumber = normalizedPhoneNumber;
    }
    // Với index unique+sparse, cần unset thay vì set null để tránh xung đột dữ liệu rỗng.
    const optionalUniqueFields = ['email', 'zaloId', 'googleId', 'facebookId', 'appleId'];
    const unsetData = {};
    for (const field of optionalUniqueFields) {
        if (updateData[field] === null) {
            unsetData[field] = 1;
            delete updateData[field];
        }
    }

    const updateQuery = {};
    if (Object.keys(updateData).length > 0) {
        updateQuery.$set = updateData;
    }
    if (Object.keys(unsetData).length > 0) {
        updateQuery.$unset = unsetData;
    }

    if (Object.keys(updateQuery).length === 0) {
        throw new Error('Không có dữ liệu hợp lệ để cập nhật.');
    }

    const user = await getUserModel().findByIdAndUpdate(id, updateQuery, {
        new: true,
        runValidators: true,
    });

    if (!user) {
        throw new Error('Không tìm thấy người dùng.');
    }

    return mapUserDoc(user);
};

export const deleteUser = async (id) => {
    await getUserModel().findByIdAndDelete(id);
    return true;
};

export default {
    listUsers,
    getUserById,
    updateUser,
    deleteUser,
};
