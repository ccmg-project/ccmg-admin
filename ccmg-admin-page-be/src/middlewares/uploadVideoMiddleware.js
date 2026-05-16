import multer from 'multer';

// Dùng memoryStorage để lưu file vào RAM trước khi đẩy lên dịch vụ lưu trữ media.
const storage = multer.memoryStorage();

// Chỉ chấp nhận file video
const fileFilter = (req, file, cb) => {
    if (file.mimetype.startsWith('video/')) {
        cb(null, true);
    } else {
        cb(new Error('Định dạng file không hợp lệ. Chỉ chấp nhận file video (mp4, mov, webm, ...).'), false);
    }
};

const uploadVideo = multer({
    storage,
    limits: {
        fileSize: 200 * 1024 * 1024, // Giới hạn 200MB
    },
    fileFilter,
});

export default uploadVideo;
