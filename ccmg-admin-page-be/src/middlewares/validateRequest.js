// Middleware validate request body bằng Joi schema
const validateRequest = (schema) => async (req, res, next) => {
  try {
    // Validate với các options: hiển thị tất cả lỗi, loại bỏ field không khai báo
    const value = await schema.validateAsync(req.body, {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });

    req.validatedBody = value;
    next();
  } catch (error) {
    // Xử lý lỗi Joi
    if (error.isJoi) {
      const details = error.details?.map((detail) => ({
        message: detail.message,
        path: detail.path.join('.'),
      }));

      return next({
        status: 400,
        message: 'Dữ liệu không hợp lệ.',
        details,
      });
    }

    return next(error);
  }
};

export default validateRequest;
