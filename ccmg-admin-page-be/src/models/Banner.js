import mongoose from 'mongoose';

export const BANNER_STATUS = Object.freeze({
    ACTIVE: 'active',
    INACTIVE: 'inactive',
});

export const BANNER_POSITIONS = Object.freeze({
    HOME: 'HOME',
    COURSE_HUB: 'COURSE_HUB',
    EXAM_HUB: 'EXAM_HUB',
    POPUP: 'POPUP',
});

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
        status: {
            type: String,
            enum: Object.values(BANNER_STATUS),
            default: BANNER_STATUS.ACTIVE,
        },
        order: {
            type: Number,
            default: 0,
            min: 0,
        },
        position: {
            type: String,
            enum: Object.values(BANNER_POSITIONS),
            default: BANNER_POSITIONS.HOME,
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

// Tính trạng thái hiển thị thực tế theo cấu hình và mốc thời gian.
bannerSchema.virtual('effectiveStatus').get(function () {
    const rawStatus = typeof this.status === 'string' ? this.status : BANNER_STATUS.INACTIVE;
    if (rawStatus !== BANNER_STATUS.ACTIVE) return false;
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
