import cron from 'node-cron';
import Announcement from '../models/Announcement.js';
import Banner from '../models/Banner.js';
import VideoAd from '../models/VideoAd.js';

// Hàm đồng bộ trạng thái chung cho các collection (announcements, banners, video_ads)
const syncCollectionStatus = async (Model, collectionName) => {
    try {
        const now = new Date();
        const oneMinuteAgo = new Date(now.getTime() - 1 * 60000);

        // 1. Tự động bật (chỉ kiểm tra các item vừa tới giờ bắt đầu)
        const activated = await Model.updateMany(
            {
                startDate: { $lte: now, $gte: oneMinuteAgo },
                isActive: { $ne: true }
            },
            { $set: { isActive: true } }
        );

        // 2. Tự động tắt (chỉ kiểm tra các item vừa hết hạn)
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
        syncCollectionStatus(VideoAd, 'video_ads');
    });
    console.log('[CronJob] Hệ thống lập lịch đã sẵn sàng (chạy mỗi phút).');
};
