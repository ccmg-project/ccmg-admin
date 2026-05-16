import VideoAd, { VIDEO_AD_POSITIONS, VIDEO_AD_STATUS } from '../../models/VideoAd.js';
import { deleteS3ObjectByUrl, uploadBufferToS3 } from '../storage/s3StorageService.js';

const createHttpError = (message, status = 400) => {
    const error = new Error(message);
    error.status = status;
    return error;
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const createFlexibleRegex = (str) => {
    const escaped = escapeRegex(str.trim());
    const flexibleSpaces = escaped.replace(/\s+/g, '\\s+');
    return new RegExp(`^${flexibleSpaces}$`, 'i');
};

const normalizeDateInput = (value, fallback = null) => {
    if (value === null || value === undefined || value === '') return fallback;
    const parsed = value instanceof Date ? value : new Date(value);
    return Number.isNaN(parsed.getTime()) ? fallback : parsed;
};

const normalizeVideoAdStatusInput = (value, fallback = VIDEO_AD_STATUS.ACTIVE) => {
    const normalizedValue = String(value || '').trim().toLowerCase();
    if (Object.values(VIDEO_AD_STATUS).includes(normalizedValue)) return normalizedValue;
    return fallback;
};

const normalizeVideoAdOrderInput = (value, fallback = 0) => {
    const parsedOrder = Number.parseInt(value, 10);
    if (Number.isInteger(parsedOrder) && parsedOrder >= 0) return parsedOrder;
    return fallback;
};

const normalizeVideoAdPositionInput = (value, fallback = VIDEO_AD_POSITIONS.HOME) => {
    const normalizedValue = String(value || '').trim().toUpperCase();
    if (Object.values(VIDEO_AD_POSITIONS).includes(normalizedValue)) return normalizedValue;
    return fallback;
};

const isDifferentDate = (oldValue, newValue) => {
    const oldDate = normalizeDateInput(oldValue, null);
    const nextDate = normalizeDateInput(newValue, null);
    if (!oldDate && !nextDate) return false;
    if (!oldDate || !nextDate) return true;
    return oldDate.getTime() !== nextDate.getTime();
};

const ensureDateRangeValid = (startDate, endDate) => {
    if (startDate && endDate && endDate.getTime() <= startDate.getTime()) {
        throw createHttpError('Ngày kết thúc phải sau ngày bắt đầu.', 400);
    }
};

const mapVideoAdDoc = (doc) => {
    if (!doc) return null;

    return {
        id: doc.id || doc._id?.toString(),
        title: doc.title,
        description: doc.description,
        videoUrl: doc.videoUrl,
        linkUrl: doc.linkUrl,
        status: normalizeVideoAdStatusInput(doc.status, VIDEO_AD_STATUS.INACTIVE),
        order: normalizeVideoAdOrderInput(doc.order, 0),
        position: normalizeVideoAdPositionInput(doc.position, VIDEO_AD_POSITIONS.HOME),
        startDate: doc.startDate,
        endDate: doc.endDate,
        autoStartExecutedAt: doc.autoStartExecutedAt || null,
        autoEndExecutedAt: doc.autoEndExecutedAt || null,
        effectiveStatus: doc.effectiveStatus,
    };
};

// Chuẩn hóa lại thứ tự hiển thị để không bị hở số.
const normalizeOrders = async () => {
    const items = await VideoAd.find()
        .sort({ order: -1, createdAt: -1 })
        .select('_id order')
        .lean();

    const total = items.length;
    const ops = [];

    items.forEach((item, index) => {
        const desiredOrder = total - index;
        if (item.order !== desiredOrder) {
            ops.push({
                updateOne: {
                    filter: { _id: item._id },
                    update: { $set: { order: desiredOrder } },
                },
            });
        }
    });

    if (ops.length > 0) {
        await VideoAd.bulkWrite(ops);
    }
};

/**
 * Upload video ads lên S3 và trả về URL public (qua CDN nếu có cấu hình).
 */
export const uploadVideoToStorage = async (file) => {
    if (!file) return null;

    const uploadResult = await uploadBufferToS3({
        buffer: file.buffer,
        contentType: file.mimetype,
        folder: 'video-ads',
        baseName: 'video',
        originalName: file.originalname,
    });

    return uploadResult.url;
};

export const createVideoAd = async (data, file) => {
    const requiredFields = ['title', 'description', 'linkUrl', 'startDate'];
    for (const field of requiredFields) {
        if (!data[field]) {
            throw createHttpError(`Thiếu trường bắt buộc: ${field}`, 400);
        }
    }
    if (!file && !data.videoUrl) {
        throw createHttpError('Thiếu video quảng cáo', 400);
    }

    let videoUrl = data.videoUrl || '';
    if (file) {
        videoUrl = await uploadVideoToStorage(file);
    }

    const lastItem = await VideoAd.findOne({}, { order: 1 })
        .sort({ order: -1, createdAt: -1 })
        .lean();
    const nextOrder = normalizeVideoAdOrderInput(lastItem?.order, 0) + 1;

    let { title, description, linkUrl } = data;
    title = (title || '').trim().replace(/\s+/g, ' ');
    if (!title) {
        throw createHttpError('Tiêu đề video ads không được để trống.', 400);
    }

    const startDate = normalizeDateInput(data.startDate, null);
    const endDate = normalizeDateInput(data.endDate, null);
    ensureDateRangeValid(startDate, endDate);

    const status = normalizeVideoAdStatusInput(data.status, VIDEO_AD_STATUS.ACTIVE);
    const order = normalizeVideoAdOrderInput(data.order, nextOrder);
    const position = normalizeVideoAdPositionInput(data.position, VIDEO_AD_POSITIONS.HOME);

    const videoAd = await VideoAd.create({
        title,
        description,
        videoUrl,
        linkUrl,
        status,
        order,
        position,
        startDate: startDate || new Date(),
        endDate,
        autoStartExecutedAt: null,
        autoEndExecutedAt: null,
    });

    return mapVideoAdDoc(videoAd);
};

export const getVideoAds = async () => {
    const videoAds = await VideoAd.find().sort({ order: -1, createdAt: -1 }).lean();
    return videoAds.map(mapVideoAdDoc);
};

export const updateVideoAd = async (id, data, file) => {
    const existingDoc = await VideoAd.findById(id).lean();
    if (!existingDoc) throw createHttpError('Video ads không tồn tại', 404);

    const updates = { ...data };
    if (Object.prototype.hasOwnProperty.call(updates, 'title')) {
        updates.title = (updates.title || '').trim().replace(/\s+/g, ' ');
        if (!updates.title) {
            throw createHttpError('Tiêu đề video ads không được để trống.', 400);
        }
    }

    if (file) {
        updates.videoUrl = await uploadVideoToStorage(file);
    }

    if (Object.prototype.hasOwnProperty.call(updates, 'status')) {
        const status = normalizeVideoAdStatusInput(updates.status, null);
        if (!status) {
            throw createHttpError('Trạng thái video ads không hợp lệ.', 400);
        }
        updates.status = status;
    }

    if (Object.prototype.hasOwnProperty.call(updates, 'order')) {
        const parsedOrder = normalizeVideoAdOrderInput(updates.order, null);
        if (parsedOrder === null) {
            throw createHttpError('Thứ tự hiển thị phải là số nguyên từ 0 trở lên.', 400);
        }
        updates.order = parsedOrder;
    }

    if (Object.prototype.hasOwnProperty.call(updates, 'position')) {
        const position = normalizeVideoAdPositionInput(updates.position, null);
        if (!position) {
            throw createHttpError('Vị trí video ads không hợp lệ.', 400);
        }
        updates.position = position;
    }

    const hasStartDate = Object.prototype.hasOwnProperty.call(updates, 'startDate');
    const hasEndDate = Object.prototype.hasOwnProperty.call(updates, 'endDate');
    if (hasStartDate) {
        updates.startDate = normalizeDateInput(updates.startDate, existingDoc.startDate || new Date());
    }
    if (hasEndDate) {
        updates.endDate = normalizeDateInput(updates.endDate, null);
    }

    const nextStartDate = hasStartDate ? updates.startDate : existingDoc.startDate;
    const nextEndDate = hasEndDate ? updates.endDate : existingDoc.endDate;
    ensureDateRangeValid(nextStartDate, nextEndDate);

    // Khi đổi mốc thời gian, cần reset marker để cron đồng bộ đúng lịch mới.
    if (hasStartDate && isDifferentDate(existingDoc.startDate, updates.startDate)) {
        updates.autoStartExecutedAt = null;
    }
    if (hasEndDate && isDifferentDate(existingDoc.endDate, updates.endDate)) {
        updates.autoEndExecutedAt = null;
    }

    Object.keys(updates).forEach((key) => updates[key] === undefined && delete updates[key]);

    const videoAd = await VideoAd.findByIdAndUpdate(id, updates, { returnDocument: 'after' });
    return mapVideoAdDoc(videoAd);
};

export const deleteVideoAd = async (id) => {
    const doc = await VideoAd.findById(id);
    if (!doc) {
        throw createHttpError('Video ads không tồn tại', 404);
    }

    if (doc.videoUrl) {
        try {
            await deleteS3ObjectByUrl(doc.videoUrl);
        } catch (error) {
            console.error('Lỗi xóa video trên S3:', error.message);
        }
    }

    await VideoAd.findByIdAndDelete(id);
    await normalizeOrders();
    return { id };
};

export const checkDuplicateTitle = async (title, excludeId = null) => {
    if (!title) return false;
    const regex = createFlexibleRegex(title);

    const query = { title: { $regex: regex } };
    if (excludeId) query._id = { $ne: excludeId };

    const exists = await VideoAd.exists(query);
    return !!exists;
};

export default {
    createVideoAd,
    getVideoAds,
    updateVideoAd,
    deleteVideoAd,
    uploadVideoToStorage,
    checkDuplicateTitle,
};
