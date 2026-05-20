import mongoose from 'mongoose';

export const USER_GENDER_VALUES = ['male', 'female', 'other'];
export const USER_PROVIDER_VALUES = ['email', 'zalo', 'google', 'facebook', 'apple'];
export const USER_STATUS_VALUES = ['active', 'inactive'];
export const USER_PHONE_SANITIZE_PATTERN = /[\s()-]/g;
export const USER_PHONE_LOCAL_PATTERN = /^0\d{9,10}$/;

/**
 * Chuẩn hóa số điện thoại về dạng nội bộ để kiểm tra:
 * - Hỗ trợ các định dạng nhập thường gặp: `0xxxxxxxxx`, `+84xxxxxxxxx`, `84xxxxxxxxx`.
 * - Giữ nguyên chuỗi rỗng để cho phép bỏ trống trường tùy chọn.
 */
export const normalizeVietnamPhoneNumber = (value) => {
    if (value === undefined || value === null) return '';

    const rawValue = value.toString().trim();
    if (!rawValue) return '';

    const sanitizedValue = rawValue.replace(USER_PHONE_SANITIZE_PATTERN, '');
    if (!sanitizedValue) return '';

    if (sanitizedValue.startsWith('+84')) {
        return `0${sanitizedValue.slice(3)}`;
    }

    if (sanitizedValue.startsWith('84')) {
        return `0${sanitizedValue.slice(2)}`;
    }

    return sanitizedValue;
};

/**
 * Kiểm tra số điện thoại hợp lệ theo chuẩn nội bộ:
 * - Chỉ nhận dạng nội địa bắt đầu bằng `0`.
 * - Độ dài cho phép: 10 hoặc 11 chữ số (mobile và một số đầu số cố định).
 */
export const isValidVietnamPhoneNumber = (value) => {
    const normalizedValue = normalizeVietnamPhoneNumber(value);
    if (!normalizedValue) return true;
    return USER_PHONE_LOCAL_PATTERN.test(normalizedValue);
};

const userSchema = new mongoose.Schema(
    {
        email: {
            type: String,
            trim: true,
            lowercase: true,
            unique: true,
            sparse: true,
        },
        password: {
            type: String,
            default: '',
        },
        name: {
            type: String,
            required: true,
            trim: true,
        },
        phoneNumber: {
            type: String,
            trim: true,
            default: '',
            // Bảo vệ dữ liệu ở tầng schema để mọi luồng ghi vào DB đều tuân thủ cùng một chuẩn.
            validate: {
                validator: (value) => isValidVietnamPhoneNumber(value),
                message: 'Số điện thoại không hợp lệ.',
            },
        },
        gender: {
            type: String,
            enum: USER_GENDER_VALUES,
            default: 'other',
        },
        bod: {
            type: Date,
            default: null,
        },
        avatar: {
            type: String,
            trim: true,
            default: '',
        },
        provider: {
            type: String,
            enum: USER_PROVIDER_VALUES,
            default: 'email',
        },
        zaloId: {
            type: String,
            trim: true,
            unique: true,
            sparse: true,
        },
        googleId: {
            type: String,
            trim: true,
            unique: true,
            sparse: true,
        },
        facebookId: {
            type: String,
            trim: true,
            unique: true,
            sparse: true,
        },
        appleId: {
            type: String,
            trim: true,
            unique: true,
            sparse: true,
        },
        refreshTokens: {
            type: [String],
            default: [],
        },
        status: {
            type: String,
            enum: USER_STATUS_VALUES,
            default: 'active',
        },
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

// Giữ field id dạng chuỗi để thống nhất payload trả về cho frontend.
userSchema.virtual('id').get(function () {
    return this._id.toHexString();
});

const User = mongoose.model('User', userSchema, 'users');
export default User;
