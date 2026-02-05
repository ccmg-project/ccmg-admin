import { getFirestore, getStorage } from '../config/firebase.js';
import { v4 as uuidv4 } from 'uuid';

const db = getFirestore();
const storage = getStorage();
const bannersCollection = db.collection('banners');

/**
 * Logic status - startDate & endDate
 * - Trước startDate → Hidden (false)
 * - Trong khoảng startDate-endDate:
 *   + isActive = true → Visible (true)
 *   + isActive = false → Hidden (false)
 * - Sau endDate → Hidden (false)
 */
const getEffectiveStatus = (isActive, startDate, endDate) => {
    const now = new Date();

    // 1. Kiểm tra isActive (Manual Switch)
    if (!isActive) return false; // Nếu tắt thủ công thì tắt luôn

    // 2. Kiểm tra khoảng thời gian
    if (startDate && now < startDate) return false; // Chưa tới giờ
    if (endDate && now > endDate) return false;     // Quá giờ

    // 3. Đủ điều kiện
    return true;
};

// Helper map document
const mapBannerDoc = (doc) => {
    const data = doc.data();
    const startDate = data.startDate?.toDate ? data.startDate.toDate() : (data.startDate ? new Date(data.startDate) : null);
    const endDate = data.endDate?.toDate ? data.endDate.toDate() : (data.endDate ? new Date(data.endDate) : null);

    // Fallback cho data cũ: nếu không có isActive, dùng status='active' để set true
    const isActive = data.isActive !== undefined ? data.isActive : (data.status === 'active');

    return {
        id: doc.id,
        ...data,
        startDate,
        endDate,
        isActive,
        // Trạng thái hiệu lực (tính toán động)
        effectiveStatus: getEffectiveStatus(isActive, startDate, endDate)
    };
};

/**
 * Upload file lên Storage, trả về URL public
 */
export const uploadImageToStorage = async (file) => {
    if (!file) return null;

    const fileName = `banners/${uuidv4()}_${file.originalname}`;
    const bucket = storage.bucket();
    const fileUpload = bucket.file(fileName);

    const stream = fileUpload.createWriteStream({
        metadata: {
            contentType: file.mimetype,
        },
    });

    return new Promise((resolve, reject) => {
        stream.on('error', (error) => {
            reject(error);
        });

        stream.on('finish', async () => {
            try {
                // Public file và tạo URL
                await fileUpload.makePublic();
                const publicUrl = `https://storage.googleapis.com/${bucket.name}/${fileName}`;
                resolve(publicUrl);
            } catch (error) {
                reject(error);
            }
        });

        stream.end(file.buffer);
    });
};

/**
 * Tạo banner mới
 */
export const createBanner = async (data, file) => {
    // Validate required fields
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

    // Ưu tiên dùng file upload nếu có
    if (file) {
        imageUrl = await uploadImageToStorage(file);
    }

    // Tự động tính priority: max(priority) + 1
    const snapshot = await bannersCollection.orderBy('priority', 'desc').limit(1).get();
    let nextPriority = 1;
    if (!snapshot.empty) {
        const lastBanner = snapshot.docs[0].data();
        nextPriority = (lastBanner.priority || 0) + 1;
    }

    const newBanner = {
        title: data.title,
        description: data.description,
        imageUrl: imageUrl,
        linkUrl: data.linkUrl,
        isActive: data.isActive !== undefined ? (String(data.isActive) === 'true') : true, // Mặc định bật
        startDate: new Date(data.startDate),
        endDate: new Date(data.endDate),
        priority: nextPriority
    };

    const docRef = await bannersCollection.add(newBanner);
    const newDoc = await docRef.get();
    return mapBannerDoc(newDoc);
};

/**
 * Lấy danh sách banners
 */
export const getBanners = async () => {
    // Sắp xếp theo priority giảm dần
    const snapshot = await bannersCollection.orderBy('priority', 'desc').get();
    return snapshot.docs.map(mapBannerDoc);
};

/**
 * Cập nhật banner
 */
export const updateBanner = async (id, data, file) => {
    let updates = {
        ...data
    };

    if (file) {
        updates.imageUrl = await uploadImageToStorage(file);
    }

    if (updates.priority !== undefined) {
        updates.priority = parseInt(updates.priority);
    }

    // Convert dates
    if (updates.startDate) updates.startDate = new Date(updates.startDate);
    if (updates.endDate) updates.endDate = new Date(updates.endDate);

    // Xử lý isActive
    if (updates.isActive !== undefined) {
        updates.isActive = String(updates.isActive) === 'true';
    }

    // Xử lý status
    if (updates.status !== undefined && updates.isActive === undefined) {
        updates.isActive = updates.status === 'active';
        delete updates.status;
    }

    // Xóa trường undefined
    Object.keys(updates).forEach(key => updates[key] === undefined && delete updates[key]);

    // Clean legacy fields
    delete updates.statusChangedAt;

    await bannersCollection.doc(id).update(updates);

    // Trả về dữ liệu mới nhất
    const doc = await bannersCollection.doc(id).get();
    return mapBannerDoc(doc);
};

/**
 * Xóa banner và ảnh trong Storage
 */
export const deleteBanner = async (id) => {
    // Lấy banner để có URL ảnh
    const doc = await bannersCollection.doc(id).get();
    if (!doc.exists) {
        throw new Error('Banner không tồn tại');
    }

    const bannerData = doc.data();

    // Xóa ảnh trong Storage nếu có
    if (bannerData.imageUrl && bannerData.imageUrl.includes('storage.googleapis.com')) {
        try {
            // Lấy path từ URL: https://storage.googleapis.com/bucket-name/banners/xxx.jpg
            const url = new URL(bannerData.imageUrl);
            const filePath = url.pathname.split('/').slice(2).join('/'); // Bỏ bucket name
            const bucket = storage.bucket();
            await bucket.file(filePath).delete();
        } catch (error) {
            console.error('Lỗi xóa ảnh trong Storage:', error.message);
        }
    }

    // Xóa banner trong Firestore
    await bannersCollection.doc(id).delete();
    return { id };
};

/**
 * Kiểm tra trùng tiêu đề banner
 */
export const checkDuplicateTitle = async (title, excludeId = null) => {
    const titleToCheck = (title || '').trim();
    if (!titleToCheck) return false;

    const snapshot = await bannersCollection.where('title', '==', titleToCheck).get();

    if (!snapshot.empty) {
        if (!excludeId) return true;
        // Nếu có excludeId, kiểm tra xem có doc nào KHÁC excludeId mà trùng title không
        return snapshot.docs.some(doc => doc.id !== excludeId);
    }

    return false;
};
