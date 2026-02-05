import cron from 'node-cron';
import { getFirestore } from '../config/firebase.js';

const firestore = getFirestore();


// Hàm đồng bộ trạng thái chung cho các collection (announcements, banners)
const syncCollectionStatus = async (collectionName) => {
    try {
        const now = new Date();
        const collectionRef = firestore.collection(collectionName);
        const batch = firestore.batch();
        let updateCount = 0;

        // Xác định cửa sổ thời gian (1 phút trước)
        const oneMinuteAgo = new Date(now.getTime() - 1 * 60000);

        // 1. TỰ ĐỘNG BẬT (Chỉ kiểm tra những cái VỪA MỚI tới giờ bắt đầu)
        const pendingRef = collectionRef
            .where('startDate', '<=', now)
            .where('startDate', '>=', oneMinuteAgo);

        const pendingSnapshot = await pendingRef.get();

        pendingSnapshot.forEach(doc => {
            const data = doc.data();
            // Chỉ xử lý nếu đang Tắt (hoặc chưa có field)
            if (!data.isActive) {
                batch.update(doc.ref, { isActive: true });
                updateCount++;
            }
        });

        // 2. TỰ ĐỘNG TẮT (Chỉ kiểm tra những cái VỪA MỚI hết hạn)
        const expiringRef = collectionRef
            .where('endDate', '<=', now)
            .where('endDate', '>=', oneMinuteAgo);

        const expiringSnapshot = await expiringRef.get();

        expiringSnapshot.forEach(doc => {
            const data = doc.data();
            // Chỉ xử lý nếu đang Bật
            if (data.isActive !== false) {
                batch.update(doc.ref, { isActive: false });
                updateCount++;
            }
        });

        // Commit nếu có thay đổi
        if (updateCount > 0) {
            await batch.commit();
            console.log(`[CronJob] [${collectionName}] Đã tự động cập nhật ${updateCount} items.`);
        }

    } catch (error) {
        console.error(`[CronJob] Lỗi khi chạy cron job cho ${collectionName}:`, error);
    }
};

// Khởi động Cron Job
export const startCronJobs = () => {
    // Chạy mỗi phút (* * * * *)
    cron.schedule('* * * * *', () => {
        syncCollectionStatus('announcements');
        syncCollectionStatus('banners');
    });
    console.log('[CronJob] Hệ thống lập lịch đã sẵn sàng (chạy mỗi phút).');
};
