import User, { isValidVietnamPhoneNumber, normalizeVietnamPhoneNumber } from '../../models/User.js';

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
    // Chuáº©n hÃ³a phÃ¢n trang Ä‘á»ƒ trÃ¡nh giÃ¡ trá»‹ Ã¢m, rá»—ng hoáº·c khÃ´ng pháº£i sá»‘.
    const pageNum = Number.isFinite(Number(page)) && Number(page) > 0 ? Math.floor(Number(page)) : 1;
    const limitNum = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Math.floor(Number(limit)) : 10;
    const skip = (pageNum - 1) * limitNum;

    // Chuáº©n hÃ³a tá»« khÃ³a tÃ¬m kiáº¿m trÆ°á»›c khi dá»±ng Ä‘iá»u kiá»‡n truy váº¥n.
    const normalizedSearch = (search || '').toString().trim();
    const normalizedPlatform = normalizePlatformFilter(platform);
    const query = {};

    // Ãp Ä‘iá»u kiá»‡n theo ná»n táº£ng trÆ°á»›c Ä‘á»ƒ trÃ¡nh láº·p logic lá»c á»Ÿ frontend.
    if (normalizedPlatform) {
        Object.assign(query, PLATFORM_FILTERS[normalizedPlatform]);
    }

    if (normalizedSearch) {
        const searchRegex = new RegExp(normalizedSearch, 'i');
        query.$or = [{ name: searchRegex }, { email: searchRegex }, { phoneNumber: searchRegex }];
    }

    const [users, total, inactive] = await Promise.all([
        User.find(query).sort({ createdAt: -1 }).skip(skip).limit(limitNum),
        User.countDocuments(query),
        User.countDocuments({ ...query, status: 'inactive' }),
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
        // Tráº£ thÃªm summary Ä‘á»ƒ frontend hiá»ƒn thá»‹ thá»‘ng kÃª mÃ  khÃ´ng cáº§n táº£i toÃ n bá»™ báº£n ghi.
        summary: {
            total,
            active,
            inactive,
        },
    };
};

export const getUserById = async (id) => {
    const user = await User.findById(id);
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
    // Vá»›i index unique+sparse, cáº§n unset thay vÃ¬ set null Ä‘á»ƒ trÃ¡nh xung Ä‘á»™t dá»¯ liá»‡u rá»—ng.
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
        throw new Error('KhÃ´ng cÃ³ dá»¯ liá»‡u há»£p lá»‡ Ä‘á»ƒ cáº­p nháº­t.');
    }

    const user = await User.findByIdAndUpdate(id, updateQuery, {
        new: true,
        runValidators: true,
    });

    if (!user) {
        throw new Error('KhÃ´ng tÃ¬m tháº¥y ngÆ°á»i dÃ¹ng.');
    }

    return mapUserDoc(user);
};

export const deleteUser = async (id) => {
    await User.findByIdAndDelete(id);
    return true;
};

export default {
    listUsers,
    getUserById,
    updateUser,
    deleteUser,
};

