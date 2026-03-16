import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import VideoAd from '../models/VideoAd.js';
import { getStorage } from '../config/firebase.js';

const escapeRegex = (str) => {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

const createFlexibleRegex = (str) => {
    const escaped = escapeRegex(str.trim());
    const flexibleSpaces = escaped.replace(/\s+/g, '\\s+');
    return new RegExp(`^${flexibleSpaces}$`, 'i');
};

const mapVideoAdDoc = (doc) => {
    if (!doc) return null;
    return {
        id: doc.id,
        title: doc.title,
        description: doc.description,
        videoUrl: doc.videoUrl,
        linkUrl: doc.linkUrl,
        isActive: doc.isActive,
        priority: doc.priority,
        startDate: doc.startDate,
        endDate: doc.endDate,
        effectiveStatus: doc.effectiveStatus,
    };
};

// Chuẩn hóa lại thứ tự ưu tiên để không bị hở số
const normalizePriorities = async () => {
    const items = await VideoAd.find()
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
        await VideoAd.bulkWrite(ops);
    }
};

// Upload video lên Firebase Storage, trả về URL public
export const uploadVideoToStorage = async (file) => {
    if (!file) return null;

    const bucket = getStorage().bucket();
    const ext = path.extname(file.originalname);
    const fileName = `Advertisements/video_${uuidv4()}${ext}`;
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

// Tạo video ads
export const createVideoAd = async (data, file) => {
    const requiredFields = ['title', 'description', 'linkUrl', 'startDate', 'endDate'];
    for (const field of requiredFields) {
        if (!data[field]) {
            throw new Error(`Thiếu trường bắt buộc: ${field}`);
        }
    }

    if (!file && !data.videoUrl) {
        throw new Error('Thiếu video quảng cáo');
    }

    let videoUrl = data.videoUrl || '';
    if (file) {
        videoUrl = await uploadVideoToStorage(file);
    }

    const lastItem = await VideoAd.findOne().sort({ priority: -1 });
    const nextPriority = lastItem ? (lastItem.priority || 0) + 1 : 1;

    let { title, description, linkUrl } = data;
    if (title) title = title.trim().replace(/\s+/g, ' ');

    const videoAd = await VideoAd.create({
        title,
        description,
        videoUrl,
        linkUrl,
        isActive: data.isActive !== undefined ? (String(data.isActive) === 'true') : true,
        startDate: new Date(data.startDate),
        endDate: new Date(data.endDate),
        priority: nextPriority,
    });

    return mapVideoAdDoc(videoAd);
};

// Lấy danh sách video ads
export const getVideoAds = async () => {
    const videoAds = await VideoAd.find().sort({ priority: -1 });
    return videoAds.map(mapVideoAdDoc);
};

// Cập nhật video ads
export const updateVideoAd = async (id, data, file) => {
    const updates = { ...data };
    if (updates.title) updates.title = updates.title.trim().replace(/\s+/g, ' ');

    if (file) {
        updates.videoUrl = await uploadVideoToStorage(file);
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

    Object.keys(updates).forEach((key) => updates[key] === undefined && delete updates[key]);
    delete updates.statusChangedAt;

    const videoAd = await VideoAd.findByIdAndUpdate(id, updates, { new: true });
    if (!videoAd) throw new Error('Video ads không tồn tại');
    return mapVideoAdDoc(videoAd);
};

// Xóa video ads
export const deleteVideoAd = async (id) => {
    const doc = await VideoAd.findById(id);
    if (!doc) {
        throw new Error('Video ads không tồn tại');
    }

    if (doc.videoUrl && doc.videoUrl.includes('firebasestorage.googleapis.com')) {
        try {
            const bucket = getStorage().bucket();
            const regex = /\/o\/(.*?)\?alt=media/;
            const match = doc.videoUrl.match(regex);
            if (match && match[1]) {
                const filePath = decodeURIComponent(match[1]);
                await bucket.file(filePath).delete();
            }
        } catch (error) {
            console.error('Lỗi xóa video firebase:', error.message);
        }
    }

    await VideoAd.findByIdAndDelete(id);
    await normalizePriorities();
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
