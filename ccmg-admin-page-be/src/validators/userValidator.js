import Joi from 'joi';
import {
    USER_GENDER_VALUES,
    USER_PROVIDER_VALUES,
    USER_STATUS_VALUES,
    isValidVietnamPhoneNumber,
    normalizeVietnamPhoneNumber,
} from '../models/User.js';

const phoneNumberSchema = Joi.string()
    .trim()
    .allow('', null)
    // Dùng chung hàm kiểm tra với model để tránh lệch chuẩn giữa tầng validate và tầng lưu trữ.
    .custom((value, helpers) => {
        if (isValidVietnamPhoneNumber(value)) return value;
        return helpers.error('string.pattern.base');
    }, 'Kiểm tra định dạng số điện thoại Việt Nam')
    .messages({
        'string.pattern.base': 'Số điện thoại không hợp lệ.',
    });

const normalizeGender = (value) => {
    if (value === undefined) return undefined;
    if (value === null || value === '') return 'other';

    const normalizedGender = value.toString().trim().toLowerCase();
    return USER_GENDER_VALUES.includes(normalizedGender) ? normalizedGender : null;
};

const normalizeProvider = (value) => {
    if (value === undefined) return undefined;
    if (value === null || value === '') return 'email';

    const normalizedProvider = value.toString().trim().toLowerCase();
    return USER_PROVIDER_VALUES.includes(normalizedProvider) ? normalizedProvider : null;
};

const normalizeStatus = (value) => {
    if (value === undefined) return undefined;
    if (value === null || value === '') return 'inactive';

    const normalizedStatus = value.toString().trim().toLowerCase();
    return USER_STATUS_VALUES.includes(normalizedStatus) ? normalizedStatus : null;
};

const normalizeOptionalId = (value) => {
    if (value === undefined) return undefined;
    if (value === null || value === '') return null;
    return value.toString().trim();
};

export const updateUserSchema = Joi.object({
    name: Joi.string().trim().min(2).max(120),
    email: Joi.string().trim().email({ allowFullyQualified: true }).allow('', null),
    password: Joi.string().trim().min(6).max(255).allow('', null),
    phoneNumber: phoneNumberSchema,
    gender: Joi.string().trim().allow('', null),
    bod: Joi.alternatives().try(Joi.date().iso(), Joi.string().trim().isoDate()).allow('', null),
    avatar: Joi.string().trim().allow('', null),
    provider: Joi.string().trim().valid(...USER_PROVIDER_VALUES),
    zaloId: Joi.string().trim().allow('', null),
    googleId: Joi.string().trim().allow('', null),
    facebookId: Joi.string().trim().allow('', null),
    appleId: Joi.string().trim().allow('', null),
    refreshTokens: Joi.array().items(Joi.string().trim()),
    status: Joi.string().trim().valid(...USER_STATUS_VALUES),
})
    .min(1)
    .custom((value, helpers) => {
        const sanitized = {};

        if (value.name !== undefined) {
            sanitized.name = value.name?.toString().trim() || '';
        }

        if (value.email !== undefined) {
            sanitized.email = value.email ? value.email.toString().trim().toLowerCase() : null;
        }

        if (value.password !== undefined) {
            sanitized.password = value.password ? value.password.toString().trim() : '';
        }

        if (value.phoneNumber !== undefined) {
            // Chuẩn hóa trước khi lưu để dữ liệu luôn cùng một định dạng nội bộ.
            sanitized.phoneNumber = normalizeVietnamPhoneNumber(value.phoneNumber);
        }

        if (value.gender !== undefined) {
            const normalizedGender = normalizeGender(value.gender);
            if (!normalizedGender) {
                return helpers.error('any.invalid', { message: 'Giới tính không hợp lệ.' });
            }
            sanitized.gender = normalizedGender;
        }

        if (value.bod !== undefined) {
            sanitized.bod = value.bod ? new Date(value.bod) : null;
        }

        if (value.avatar !== undefined) {
            sanitized.avatar = value.avatar ? value.avatar.toString().trim() : '';
        }

        if (value.provider !== undefined) {
            const normalizedProvider = normalizeProvider(value.provider);
            if (!normalizedProvider) {
                return helpers.error('any.invalid', { message: 'Provider không hợp lệ.' });
            }
            sanitized.provider = normalizedProvider;
        }

        const normalizedZaloId = normalizeOptionalId(value.zaloId);
        if (normalizedZaloId !== undefined) sanitized.zaloId = normalizedZaloId;

        const normalizedGoogleId = normalizeOptionalId(value.googleId);
        if (normalizedGoogleId !== undefined) sanitized.googleId = normalizedGoogleId;

        const normalizedFacebookId = normalizeOptionalId(value.facebookId);
        if (normalizedFacebookId !== undefined) sanitized.facebookId = normalizedFacebookId;

        const normalizedAppleId = normalizeOptionalId(value.appleId);
        if (normalizedAppleId !== undefined) sanitized.appleId = normalizedAppleId;

        if (value.refreshTokens !== undefined) {
            sanitized.refreshTokens = Array.isArray(value.refreshTokens)
                ? value.refreshTokens.map((token) => token.trim()).filter(Boolean)
                : [];
        }

        const normalizedStatus = normalizeStatus(value.status);
        if (normalizedStatus === null) {
            return helpers.error('any.invalid', { message: 'Trạng thái không hợp lệ.' });
        }
        if (normalizedStatus !== undefined) {
            sanitized.status = normalizedStatus;
        }

        return sanitized;
    }, 'Chuẩn hóa dữ liệu cập nhật người dùng')
    .messages({
        'object.min': 'Vui lòng nhập ít nhất một trường cần cập nhật.',
    });

export default {
    updateUserSchema,
};
