// Middleware xử lý lỗi 404 - route không tồn tại
export const notFoundHandler = (req, res, next) => {
  const error = new Error(`Không tìm thấy đường dẫn: ${req.originalUrl}`);
  error.status = 404;
  next(error);
};

// Middleware xử lý lỗi chung - bắt tất cả các lỗi
export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  // Chuẩn hóa lỗi upload file để API trả đúng mã và thông điệp
  if (err?.name === 'MulterError') {
    err.status = 400;
    if (err.code === 'LIMIT_FILE_SIZE') {
      err.message = 'Dung lượng file vượt quá giới hạn 20MB.';
    } else if (!err.message) {
      err.message = 'Dữ liệu upload không hợp lệ.';
    }
  }

  const status = err.status || 500;
  const payload = {
    message: err.message || 'Đã xảy ra lỗi không xác định.',
  };

  // Hiển thị stack trace trong môi trường development
  if (process.env.NODE_ENV !== 'production' && err.stack) {
    payload.stack = err.stack;
  }

  // Thêm chi tiết lỗi nếu có
  if (err.details) {
    payload.details = err.details;
  }

  res.status(status).json(payload);
};
