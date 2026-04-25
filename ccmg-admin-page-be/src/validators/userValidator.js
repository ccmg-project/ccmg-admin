// Validator cho cập nhật thông tin người dùng
import Joi from 'joi';

// Chuẩn hóa giới tính về định dạng tiếng Việt
const normalizeGender = (value) => {
  if (!value) return null;
  const normalized = value.toString().trim().toLowerCase();
  if (!normalized) return null;

  if (['nam', 'male'].includes(normalized)) return 'Nam';
  if (['nữ', 'nu', 'female'].includes(normalized)) return 'Nữ';
  if (['khác', 'khac', 'other'].includes(normalized)) return 'Khác';

  return value.toString().trim();
};

// Schema validate số điện thoại
const phoneNumberSchema = Joi.string()
  .trim()
  .allow('', null)
  .pattern(/^[0-9+()\-\s]{8,20}$/)
  .messages({
    'string.pattern.base': 'Số điện thoại không hợp lệ.',
  });

// Schema cập nhật user - có ít nhất 1 field
export const updateUserSchema = Joi.object({
  // Hỗ trợ đồng thời các tên field cũ/mới để tránh lỗi tương thích API.
  userName: Joi.string().trim().min(2).max(120),
  name: Joi.string().trim().min(2).max(120),
  displayName: Joi.string().trim().min(2).max(120),
  email: Joi.string().trim().email({ allowFullyQualified: true }),
  phoneNumber: phoneNumberSchema,
  phone: phoneNumberSchema,
  gender: Joi.string().trim().allow('', null),
  occupation: Joi.string().trim().max(200).allow('', null),
  nickname: Joi.string().trim().max(120).allow('', null),
  bod: Joi.alternatives()
    .try(Joi.date().iso(), Joi.string().trim().isoDate())
    .allow('', null),
  isActive: Joi.boolean(),
})
  .min(1)
  .custom((value, helpers) => {
    const sanitized = {};

    // Gom tên hiển thị về một nguồn dữ liệu thống nhất để service xử lý nhất quán.
    const normalizedName = [
      value.displayName,
      value.userName,
      value.name,
    ].find((item) => item !== undefined);
    if (normalizedName !== undefined) {
      const cleanedName = normalizedName?.toString().trim() || '';
      sanitized.name = cleanedName;
      sanitized.userName = cleanedName;
      sanitized.displayName = cleanedName;
    }

    if (value.email !== undefined) {
      sanitized.email = value.email?.toString().trim().toLowerCase() || '';
    }

    // Giữ đồng bộ cả hai alias phone/phoneNumber để không vỡ payload cũ.
    const normalizedPhone = value.phoneNumber !== undefined ? value.phoneNumber : value.phone;
    if (normalizedPhone !== undefined) {
      const phoneNumber = normalizedPhone?.toString().trim() || '';
      if (phoneNumber && !/^[0-9+()\-\s]{8,20}$/.test(phoneNumber)) {
        return helpers.error('any.invalid', { message: 'Số điện thoại không hợp lệ.' });
      }
      sanitized.phoneNumber = phoneNumber;
      sanitized.phone = phoneNumber;
    }

    if (value.gender !== undefined) {
      if (value.gender === null || value.gender === '') {
        sanitized.gender = '';
      } else {
        sanitized.gender = normalizeGender(value.gender) ?? '';
      }
    }

    if (value.occupation !== undefined) {
      sanitized.occupation = value.occupation?.toString().trim() || '';
    }

    if (value.nickname !== undefined) {
      sanitized.nickname = value.nickname?.toString().trim() || '';
    }

    if (value.bod !== undefined) {
      if (value.bod === null || value.bod === '') {
        sanitized.bod = null;
      } else {
        const date = new Date(value.bod);
        if (Number.isNaN(date.getTime())) {
          return helpers.error('any.invalid', { message: 'Ngày sinh không hợp lệ.' });
        }
        sanitized.bod = date.toISOString();
      }
    }

    if (value.isActive !== undefined) {
      sanitized.isActive = Boolean(value.isActive);
    }

    const nowIso = new Date().toISOString();
    sanitized.updatedAt = nowIso;
    if (!sanitized.lastUpdatedAt) {
      sanitized.lastUpdatedAt = nowIso;
    }

    // Tạo field lowercase để tìm kiếm
    if (sanitized.name) {
      sanitized.userNameLowercase = sanitized.name.toLowerCase();
    }

    return sanitized;
  }, 'Chuẩn hóa dữ liệu cập nhật người dùng')
  .messages({
    'object.min': 'Vui lòng nhập ít nhất một trường cần cập nhật.',
  });

export default {
  updateUserSchema,
};
