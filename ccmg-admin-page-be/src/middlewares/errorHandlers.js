// Middleware xu ly loi 404 - route khong ton tai
export const notFoundHandler = (req, res, next) => {
  const error = new Error(`Khong tim thay duong dan: ${req.originalUrl}`);
  error.status = 404;
  next(error);
};

// Middleware xu ly loi chung - bat tat ca cac loi
export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  // Chuan hoa loi upload file de API tra dung ma va thong diep
  if (err?.name === 'MulterError') {
    err.status = 400;
    if (err.code === 'LIMIT_FILE_SIZE') {
      const fileSizeLimit = Number(err?.limit || 0);
      const limitInMb = fileSizeLimit > 0 ? Math.ceil(fileSizeLimit / (1024 * 1024)) : 0;
      err.message = limitInMb > 0
        ? `Dung luong file vuot qua gioi han ${limitInMb}MB.`
        : 'Dung luong file vuot qua gioi han cho phep.';
    } else if (!err.message) {
      err.message = 'Du lieu upload khong hop le.';
    }
  }

  const status = err.status || 500;
  const payload = {
    message: err.message || 'Da xay ra loi khong xac dinh.',
  };

  // Hien thi stack trace trong moi truong development
  if (process.env.NODE_ENV !== 'production' && err.stack) {
    payload.stack = err.stack;
  }

  // Them chi tiet loi neu co
  if (err.details) {
    payload.details = err.details;
  }

  res.status(status).json(payload);
};
