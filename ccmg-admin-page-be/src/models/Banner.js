import mongoose from 'mongoose';

const bannerSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
        },
        description: {
            type: String,
            default: '',
        },
        imageUrl: {
            type: String,
            required: true,
        },
        linkUrl: {
            type: String,
            default: '',
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        priority: {
            type: Number,
            default: 1,
        },
        startDate: {
            type: Date,
            default: Date.now,
        },
        endDate: {
            type: Date,
            default: null,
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

// Tính toán effectiveStatus ảo
bannerSchema.virtual('effectiveStatus').get(function () {
    if (!this.isActive) return false;
    const now = new Date();
    if (this.startDate && now < this.startDate) return false;
    if (this.endDate && now > this.endDate) return false;
    return true;
});

bannerSchema.virtual('id').get(function () {
    return this._id.toHexString();
});

const Banner = mongoose.model('Banner', bannerSchema, 'banners');
export default Banner;
