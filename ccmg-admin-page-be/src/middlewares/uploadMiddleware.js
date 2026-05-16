import multer from 'multer';

// Sử dụng memoryStorage để lưu file vào RAM trước khi đẩy lên dịch vụ lưu trữ media.
const storage = multer.memoryStorage();

// Filter chỉ chấp nhận file ảnh
const fileFilter = (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
        cb(null, true);
    } else {
        cb(new Error('Định dạng file không hợp lệ. Chỉ chấp nhận file ảnh (jpg, jpeg, png, gif, webp).'), false);
    }
};

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 20 * 1024 * 1024, // Giới hạn 20MB
    },
    fileFilter: fileFilter
});

export default upload;
