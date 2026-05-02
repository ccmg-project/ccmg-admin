import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { fileURLToPath } from 'url';
import Banner from '../../models/Banner.js';
import { getStorage } from '../../config/firebase.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const createHttpError = (message, status = 400) => {
    const error = new Error(message);
    error.status = status;
    return error;
};

const escapeRegex = (str) => {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

const createFlexibleRegex = (str) => {
    const escaped = escapeRegex(str.trim());
    const flexibleSpaces = escaped.replace(/\s+/g, '\\s+');
    return new RegExp(`^${flexibleSpaces}$`, 'i');
};

const mapBannerDoc = (doc) => {
    if (!doc) return null;
    return {
        id: doc.id,
        title: doc.title,
        description: doc.description,
        imageUrl: doc.imageUrl,
        linkUrl: doc.linkUrl,
        isActive: doc.isActive,
        priority: doc.priority,
        startDate: doc.startDate,
        endDate: doc.endDate,
        autoStartExecutedAt: doc.autoStartExecutedAt || null,
        autoEndExecutedAt: doc.autoEndExecutedAt || null,
        effectiveStatus: doc.effectiveStatus
    };
};

const normalizeBooleanInput = (value, fallback = false) => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase();
        if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
        if (['false', '0', 'no', 'off'].includes(normalized)) return false;
    }
    if (typeof value === 'number') return value !== 0;
    return fallback;
};

const normalizeDateInput = (value, fallback = null) => {
    if (value === null || value === undefined || value === '') return fallback;
    const parsed = value instanceof Date ? value : new Date(value);
    return Number.isNaN(parsed.getTime()) ? fallback : parsed;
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

// Chuẩn hóa lại thứ tự ưu tiên để không bị hở số
const normalizePriorities = async () => {
    const items = await Banner.find()
        .sort({ priority: -1, createdAt: -1 })
        .select('_id priority')
        .lean();

    const total = items.length;
    const ops = [];

    items.forEach((item, index) => {
        const desiredPriority = total - index;
        if (item.priority !== desiredPriority) {
            ops.push({
                updateOne: {
                    filter: { _id: item._id },
                    update: { $set: { priority: desiredPriority } }
                }
            });
        }
    });

    if (ops.length > 0) {
        await Banner.bulkWrite(ops);
    }
};

/**
 * Upload file lên Firebase Storage, trả về public URL
 */
export const uploadImageToStorage = async (file) => {
    if (!file) return null;

    const bucket = getStorage().bucket();
    const ext = path.extname(file.originalname);
    const fileName = `banners/banner_${uuidv4()}${ext}`;
    const fileUpload = bucket.file(fileName);
    const token = uuidv4();

    await fileUpload.save(file.buffer, {
        metadata: {
            contentType: file.mimetype,
            metadata: {
                firebaseStorageDownloadTokens: token,
            },
        },
        public: true,
    });

    return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(fileName)}?alt=media&token=${token}`;
};

// Tạo banner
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

    const lastItem = await Banner.findOne().sort({ priority: -1 });
    const nextPriority = lastItem ? (lastItem.priority || 0) + 1 : 1;

    let { title, description, linkUrl } = data;
    title = (title || '').trim().replace(/\s+/g, ' ');
    if (!title) {
        throw createHttpError('Tiêu đề banner không được để trống.', 400);
    }

    const startDate = normalizeDateInput(data.startDate, null);
    const endDate = normalizeDateInput(data.endDate, null);
    ensureDateRangeValid(startDate, endDate);

    const banner = await Banner.create({
        title,
        description,
        imageUrl,
        linkUrl,
        isActive: normalizeBooleanInput(data.isActive, true),
        startDate: startDate || new Date(),
        endDate,
        autoStartExecutedAt: null,
        autoEndExecutedAt: null,
        priority: nextPriority
    });

    return mapBannerDoc(banner);
};

export const getBanners = async () => {
    const banners = await Banner.find().sort({ priority: -1 });
    return banners.map(mapBannerDoc);
};

export const updateBanner = async (id, data, file) => {
    const existingDoc = await Banner.findById(id);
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

    if (updates.priority !== undefined) {
        const parsedPriority = Number.parseInt(updates.priority, 10);
        if (Number.isInteger(parsedPriority) && parsedPriority > 0) {
            updates.priority = parsedPriority;
        } else {
            delete updates.priority;
        }
    }

    const hasStartDate = Object.prototype.hasOwnProperty.call(updates, 'startDate');
    const hasEndDate = Object.prototype.hasOwnProperty.call(updates, 'endDate');
    if (hasStartDate) {
        updates.startDate = normalizeDateInput(updates.startDate, existingDoc.startDate || new Date());
    }
    if (hasEndDate) {
        updates.endDate = normalizeDateInput(updates.endDate, null);
    }

    if (updates.isActive !== undefined) {
        updates.isActive = normalizeBooleanInput(updates.isActive, Boolean(existingDoc.isActive));
    }

    if (updates.status !== undefined && updates.isActive === undefined) {
        updates.isActive = String(updates.status).toLowerCase() === 'active';
        delete updates.status;
    }

    const nextStartDate = hasStartDate ? updates.startDate : existingDoc.startDate;
    const nextEndDate = hasEndDate ? updates.endDate : existingDoc.endDate;
    ensureDateRangeValid(nextStartDate, nextEndDate);

    // Khi đổi mốc giờ, cần reset marker để cron tự động đánh giá lại theo lịch mới.
    if (hasStartDate && isDifferentDate(existingDoc.startDate, updates.startDate)) {
        updates.autoStartExecutedAt = null;
    }
    if (hasEndDate && isDifferentDate(existingDoc.endDate, updates.endDate)) {
        updates.autoEndExecutedAt = null;
    }

    Object.keys(updates).forEach(key => updates[key] === undefined && delete updates[key]);
    delete updates.statusChangedAt;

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
    } else if (doc.imageUrl && doc.imageUrl.includes('firebasestorage.googleapis.com')) {
        try {
            const bucket = getStorage().bucket();
            const regex = /\/o\/(.*?)\?alt=media/;
            const match = doc.imageUrl.match(regex);
            if (match && match[1]) {
                const filePath = decodeURIComponent(match[1]);
                await bucket.file(filePath).delete();
            }
        } catch (error) {
            console.error('Lỗi xóa ảnh firebase:', error.message);
        }
    }

    await Banner.findByIdAndDelete(id);
    await normalizePriorities();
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
    checkDuplicateTitle
};
