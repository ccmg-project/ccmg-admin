import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Banner, { BANNER_POSITIONS, BANNER_STATUS } from '../../models/Banner.js';
import { deleteS3ObjectByUrl, uploadBufferToS3 } from '../storage/s3StorageService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

const normalizeBannerStatusInput = (value, fallback = BANNER_STATUS.ACTIVE) => {
    const normalizedValue = String(value || '').trim().toLowerCase();
    if (Object.values(BANNER_STATUS).includes(normalizedValue)) return normalizedValue;
    return fallback;
};

const normalizeBannerOrderInput = (value, fallback = 0) => {
    const parsedOrder = Number.parseInt(value, 10);
    if (Number.isInteger(parsedOrder) && parsedOrder >= 0) return parsedOrder;
    return fallback;
};

const normalizeBannerPositionInput = (value, fallback = BANNER_POSITIONS.HOME) => {
    const normalizedValue = String(value || '').trim().toUpperCase();
    if (Object.values(BANNER_POSITIONS).includes(normalizedValue)) return normalizedValue;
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

const mapBannerDoc = (doc) => {
    if (!doc) return null;

    return {
        id: doc.id || doc._id?.toString(),
        title: doc.title,
        description: doc.description,
        imageUrl: doc.imageUrl,
        linkUrl: doc.linkUrl,
        status: normalizeBannerStatusInput(doc.status, BANNER_STATUS.INACTIVE),
        order: normalizeBannerOrderInput(doc.order, 0),
        position: normalizeBannerPositionInput(doc.position, BANNER_POSITIONS.HOME),
        startDate: doc.startDate,
        endDate: doc.endDate,
        autoStartExecutedAt: doc.autoStartExecutedAt || null,
        autoEndExecutedAt: doc.autoEndExecutedAt || null,
        effectiveStatus: doc.effectiveStatus,
    };
};

// Chuẩn hóa lại thứ tự hiển thị để không bị hở số.
const normalizeOrders = async () => {
    const items = await Banner.find()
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
        await Banner.bulkWrite(ops);
    }
};

/**
 * Upload ảnh banner lên S3 và trả về URL public (qua CDN nếu có cấu hình).
 */
export const uploadImageToStorage = async (file) => {
    if (!file) return null;

    const uploadResult = await uploadBufferToS3({
        buffer: file.buffer,
        contentType: file.mimetype,
        folder: 'banners',
        baseName: 'banner',
        originalName: file.originalname,
    });

    return uploadResult.url;
};

export const createBanner = async (data, file) => {
    const requiredFields = ['title', 'description', 'linkUrl', 'startDate'];
    for (const field of requiredFields) {
        if (!data[field]) {
            throw createHttpError(`Thiếu trường bắt buộc: ${field}`, 400);
        }
    }
    if (!file && !data.imageUrl) {
        throw createHttpError('Thiếu hình ảnh quảng cáo', 400);
    }

    let imageUrl = data.imageUrl || '';
    if (file) {
        imageUrl = await uploadImageToStorage(file);
    }

    const lastItem = await Banner.findOne({}, { order: 1 })
        .sort({ order: -1, createdAt: -1 })
        .lean();
    const nextOrder = normalizeBannerOrderInput(lastItem?.order, 0) + 1;

    let { title, description, linkUrl } = data;
    title = (title || '').trim().replace(/\s+/g, ' ');
    if (!title) {
        throw createHttpError('Tiêu đề banner không được để trống.', 400);
    }

    const startDate = normalizeDateInput(data.startDate, null);
    const endDate = normalizeDateInput(data.endDate, null);
    ensureDateRangeValid(startDate, endDate);

    const status = normalizeBannerStatusInput(data.status, BANNER_STATUS.ACTIVE);
    const order = normalizeBannerOrderInput(data.order, nextOrder);
    const position = normalizeBannerPositionInput(data.position, BANNER_POSITIONS.HOME);

    const banner = await Banner.create({
        title,
        description,
        imageUrl,
        linkUrl,
        status,
        order,
        position,
        startDate: startDate || new Date(),
        endDate,
        autoStartExecutedAt: null,
        autoEndExecutedAt: null,
    });

    return mapBannerDoc(banner);
};

export const getBanners = async () => {
    const banners = await Banner.find().sort({ order: -1, createdAt: -1 }).lean();
    return banners.map(mapBannerDoc);
};

export const updateBanner = async (id, data, file) => {
    const existingDoc = await Banner.findById(id).lean();
    if (!existingDoc) throw createHttpError('Banner không tồn tại', 404);

    const updates = { ...data };
    if (Object.prototype.hasOwnProperty.call(updates, 'title')) {
        updates.title = (updates.title || '').trim().replace(/\s+/g, ' ');
        if (!updates.title) {
            throw createHttpError('Tiêu đề banner không được để trống.', 400);
        }
    }

    if (file) {
        updates.imageUrl = await uploadImageToStorage(file);
    }

    if (Object.prototype.hasOwnProperty.call(updates, 'status')) {
        const status = normalizeBannerStatusInput(updates.status, null);
        if (!status) {
            throw createHttpError('Trạng thái banner không hợp lệ.', 400);
        }
        updates.status = status;
    }

    if (Object.prototype.hasOwnProperty.call(updates, 'order')) {
        const parsedOrder = normalizeBannerOrderInput(updates.order, null);
        if (parsedOrder === null) {
            throw createHttpError('Thứ tự hiển thị phải là số nguyên từ 0 trở lên.', 400);
        }
        updates.order = parsedOrder;
    }

    if (Object.prototype.hasOwnProperty.call(updates, 'position')) {
        const position = normalizeBannerPositionInput(updates.position, null);
        if (!position) {
            throw createHttpError('Vị trí banner không hợp lệ.', 400);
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

    const banner = await Banner.findByIdAndUpdate(id, updates, { returnDocument: 'after' });
    return mapBannerDoc(banner);
};

export const deleteBanner = async (id) => {
    const doc = await Banner.findById(id);
    if (!doc) {
        throw createHttpError('Banner không tồn tại', 404);
    }

    if (doc.imageUrl && doc.imageUrl.startsWith('/uploads/')) {
        try {
            const fileName = doc.imageUrl.replace('/uploads/', '');
            const filePath = path.join(__dirname, '../../../public/uploads', fileName);
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
        } catch (error) {
            console.error('Lỗi xóa ảnh local:', error.message);
        }
    } else if (doc.imageUrl) {
        try {
            await deleteS3ObjectByUrl(doc.imageUrl);
        } catch (error) {
            console.error('Lỗi xóa ảnh trên S3:', error.message);
        }
    }

    await Banner.findByIdAndDelete(id);
    await normalizeOrders();
    return { id };
};

export const checkDuplicateTitle = async (title, excludeId = null) => {
    if (!title) return false;
    const regex = createFlexibleRegex(title);

    const query = { title: { $regex: regex } };
    if (excludeId) query._id = { $ne: excludeId };

    const exists = await Banner.exists(query);
    return !!exists;
};

export default {
    createBanner,
    getBanners,
    updateBanner,
    deleteBanner,
    uploadImageToStorage,
    checkDuplicateTitle,
};
