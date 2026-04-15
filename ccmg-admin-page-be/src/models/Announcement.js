import mongoose from 'mongoose';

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
        // Danh dau da chay auto bat theo moc startDate de tranh lap lai khong can thiet.
        autoStartExecutedAt: {
            type: Date,
            default: null,
        },
        // Danh dau da chay auto tat theo moc endDate de tranh lap lai khong can thiet.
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
announcementSchema.virtual('effectiveStatus').get(function () {
    if (!this.isActive) return false;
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
