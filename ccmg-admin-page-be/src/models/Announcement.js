import mongoose from 'mongoose';

export const ANNOUNCEMENT_STATUS = Object.freeze({
    ACTIVE: 'active',
    INACTIVE: 'inactive',
});

const announcementSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
        },
        targetUrl: {
            type: String,
            default: '',
        },
        type: {
            type: String,
            default: 'info',
        },
        status: {
            type: String,
            enum: Object.values(ANNOUNCEMENT_STATUS),
            default: ANNOUNCEMENT_STATUS.ACTIVE,
        },
        order: {
            type: Number,
            default: 0,
            min: 0,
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
announcementSchema.virtual('effectiveStatus').get(function () {
    const rawStatus = typeof this.status === 'string' ? this.status : ANNOUNCEMENT_STATUS.INACTIVE;
    if (rawStatus !== ANNOUNCEMENT_STATUS.ACTIVE) return false;
    const now = new Date();
    if (this.startDate && now < this.startDate) return false;
    if (this.endDate && now > this.endDate) return false;
    return true;
});

announcementSchema.virtual('id').get(function () {
    return this._id.toHexString();
});

const Announcement = mongoose.model('Announcement', announcementSchema, 'announcements');
export default Announcement;
