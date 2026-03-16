import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { fileURLToPath } from 'url';
import Banner from '../models/Banner.js';
import { getStorage } from '../config/firebase.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
        effectiveStatus: doc.effectiveStatus
    };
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
    const requiredFields = ['title', 'description', 'linkUrl', 'startDate', 'endDate'];
    for (const field of requiredFields) {
        if (!data[field]) {
            throw new Error(`Thiếu trường bắt buộc: ${field}`);
        }
    }
    if (!file && !data.imageUrl) {
        throw new Error('Thiếu hình ảnh quảng cáo');
    }

    let imageUrl = data.imageUrl || '';
    if (file) {
        imageUrl = await uploadImageToStorage(file);
    }

    const lastItem = await Banner.findOne().sort({ priority: -1 });
    const nextPriority = lastItem ? (lastItem.priority || 0) + 1 : 1;

    let { title, description, linkUrl } = data;
    if (title) title = title.trim().replace(/\s+/g, ' ');

    const banner = await Banner.create({
        title,
        description,
        imageUrl,
        linkUrl,
        isActive: data.isActive !== undefined ? (String(data.isActive) === 'true') : true,
        startDate: new Date(data.startDate),
        endDate: new Date(data.endDate),
        priority: nextPriority
    });

    return mapBannerDoc(banner);
};

export const getBanners = async () => {
    const banners = await Banner.find().sort({ priority: -1 });
    return banners.map(mapBannerDoc);
};

export const updateBanner = async (id, data, file) => {
    const updates = { ...data };
    if (updates.title) updates.title = updates.title.trim().replace(/\s+/g, ' ');

    if (file) {
        updates.imageUrl = await uploadImageToStorage(file);
    }

    if (updates.priority !== undefined) {
        updates.priority = parseInt(updates.priority, 10);
    }

    if (updates.startDate) updates.startDate = new Date(updates.startDate);
    if (updates.endDate) updates.endDate = new Date(updates.endDate);

    if (updates.isActive !== undefined) {
        updates.isActive = String(updates.isActive) === 'true';
    }

    if (updates.status !== undefined && updates.isActive === undefined) {
        updates.isActive = updates.status === 'active';
        delete updates.status;
    }

    Object.keys(updates).forEach(key => updates[key] === undefined && delete updates[key]);
    delete updates.statusChangedAt;

    const banner = await Banner.findByIdAndUpdate(id, updates, { new: true });

    if (!banner) throw new Error('Banner không tồn tại');
    return mapBannerDoc(banner);
};

export const deleteBanner = async (id) => {
    const doc = await Banner.findById(id);
    if (!doc) {
        throw new Error('Banner không tồn tại');
    }

    if (doc.imageUrl && doc.imageUrl.startsWith('/uploads/')) {
        try {
            const fileName = doc.imageUrl.replace('/uploads/', '');
            const filePath = path.join(__dirname, '../../public/uploads', fileName);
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
