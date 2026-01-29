// Validator cho API đăng nhập
import Joi from 'joi';

export const loginSchema = Joi.object({
  username: Joi.string().trim().min(3).max(120).required().messages({
    'string.min': 'Tên đăng nhập phải có ít nhất {#limit} ký tự.',
  }),
  password: Joi.string().min(6).max(120).required().messages({
    'string.min': 'Mật khẩu phải có ít nhất {#limit} ký tự.',
  }),
}).messages({
  'any.required': '{{#label}} là bắt buộc.',
  'string.empty': '{{#label}} không được để trống.',
});

export default {
  loginSchema,
};
