import cron from 'node-cron';
import Announcement from '../models/Announcement.js';
import Banner from '../models/Banner.js';

// Hàm đồng bộ trạng thái chung cho các collection (announcements, banners)
const syncCollectionStatus = async (Model, collectionName) => {
    try {
        const now = new Date();
        const oneMinuteAgo = new Date(now.getTime() - 1 * 60000);

        // 1. TỰ ĐỘNG BẬT (Chỉ kiểm tra những cái VỪA MỚI tới giờ bắt đầu)
        const activated = await Model.updateMany(
            {
                startDate: { $lte: now, $gte: oneMinuteAgo },
                isActive: { $ne: true }
            },
            { $set: { isActive: true } }
        );

        // 2. TỰ ĐỘNG TẮT (Chỉ kiểm tra những cái VỪA MỚI hết hạn)
        const deactivated = await Model.updateMany(
            {
                endDate: { $lte: now, $gte: oneMinuteAgo },
                isActive: { $ne: false }
            },
            { $set: { isActive: false } }
        );

        const updateCount = (activated.modifiedCount || 0) + (deactivated.modifiedCount || 0);

        if (updateCount > 0) {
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
        syncCollectionStatus(Announcement, 'announcements');
        syncCollectionStatus(Banner, 'banners');
    });
    console.log('[CronJob] Hệ thống lập lịch đã sẵn sàng (chạy mỗi phút).');
};
