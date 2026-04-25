import mongoose from 'mongoose';

const videoAdSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
        },
        description: {
            type: String,
            default: '',
        },
        videoUrl: {
            type: String,
            required: true, // Link Firebase Storage của video
        },
        linkUrl: {
            type: String,
            default: '', // Link đích khi người dùng click vào video (nếu có)
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        priority: {
            type: Number,
            default: 1, // Thứ tự hiển thị
        },
        startDate: {
            type: Date,
            default: Date.now,
        },
        endDate: {
            type: Date,
            default: null, // Null nghĩa là vô thời hạn nếu isActive = true
        },
        // Đánh dấu đã xử lý tự động bật theo mốc startDate để tránh lặp.
        autoStartExecutedAt: {
            type: Date,
            default: null,
        },
        // Đánh dấu đã xử lý tự động tắt theo mốc endDate để tránh lặp.
        autoEndExecutedAt: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

// Tính toán effectiveStatus ảo (trạng thái hiển thị thực tế dựa trên thời gian và cờ isActive)
videoAdSchema.virtual('effectiveStatus').get(function () {
    if (!this.isActive) return false;
    const now = new Date();
    if (this.startDate && now < this.startDate) return false;
    if (this.endDate && now > this.endDate) return false;
    return true;
});

videoAdSchema.virtual('id').get(function () {
    return this._id.toHexString();
});

const VideoAd = mongoose.model('VideoAd', videoAdSchema, 'video_ads');
export default VideoAd;
