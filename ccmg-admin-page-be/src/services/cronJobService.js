import cron from 'node-cron';
import Announcement from '../models/Announcement.js';
import Banner from '../models/Banner.js';
import VideoAd from '../models/VideoAd.js';
import { isApprovalEnabled } from './approvalConfig.js';
import { getProductionAnnouncementModel } from './productionModelService.js';

const ANNOUNCEMENT_CRON_EXPRESSION = '*/10 * * * * *';
const MEDIA_CRON_EXPRESSION = '* * * * *';

const toValidDate = (value) => {
    if (!value) return null;
    const parsedDate = value instanceof Date ? value : new Date(value);
    return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
};

const shouldExecuteStart = (item, now) => {
    const startDate = toValidDate(item?.startDate);
    if (!startDate || now < startDate) return false;

    const autoStartExecutedAt = toValidDate(item?.autoStartExecutedAt);
    if (!autoStartExecutedAt) return true;
    return autoStartExecutedAt.getTime() < startDate.getTime();
};

const shouldExecuteEnd = (item, now) => {
    const endDate = toValidDate(item?.endDate);
    if (!endDate || now < endDate) return false;

    const autoEndExecutedAt = toValidDate(item?.autoEndExecutedAt);
    if (!autoEndExecutedAt) return true;
    return autoEndExecutedAt.getTime() < endDate.getTime();
};

// Đồng bộ isActive cho announcement theo mốc startDate/endDate.
// Chạy chu kỳ ngắn để tránh trễ nhịp với các khoảng hiệu lực ngắn.
const syncAnnouncementStatus = async (Model, collectionName) => {
    try {
        const now = new Date();
        const candidates = await Model.find(
            {
                $or: [
                    { startDate: { $lte: now } },
                    { endDate: { $ne: null, $lte: now } },
                ],
            },
            '_id isActive startDate endDate autoStartExecutedAt autoEndExecutedAt'
        ).lean();

        if (!Array.isArray(candidates) || candidates.length === 0) return;

        const operations = [];
        for (const item of candidates) {
            let nextIsActive = Boolean(item?.isActive);
            const setData = {};
            let hasUpdate = false;

            if (shouldExecuteStart(item, now)) {
                nextIsActive = true;
                setData.autoStartExecutedAt = now;
                hasUpdate = true;
            }
            if (shouldExecuteEnd(item, now)) {
                nextIsActive = false;
                setData.autoEndExecutedAt = now;
                hasUpdate = true;
            }

            if (hasUpdate) {
                if (nextIsActive !== Boolean(item?.isActive)) {
                    setData.isActive = nextIsActive;
                }
                operations.push({
                    updateOne: {
                        filter: { _id: item._id },
                        update: { $set: setData },
                    },
                });
            }
        }

        if (operations.length === 0) return;

        const result = await Model.bulkWrite(operations, { ordered: false });
        const updatedCount = Number(result?.modifiedCount || 0);
        if (updatedCount > 0) {
            console.log(`[CronJob] [${collectionName}] Đã đồng bộ ${updatedCount} announcement.`);
        }
    } catch (error) {
        console.error(`[CronJob] Lỗi đồng bộ announcement cho ${collectionName}:`, error);
    }
};

// Đồng bộ trạng thái cho banner/video ad theo chu kỳ phút.
const syncCollectionStatus = async (Model, collectionName) => {
    try {
        const now = new Date();

        const activated = await Model.updateMany(
            {
                startDate: { $lte: now },
                isActive: { $ne: true },
            },
            { $set: { isActive: true } }
        );

        const deactivated = await Model.updateMany(
            {
                endDate: { $ne: null, $lte: now },
                isActive: { $ne: false },
            },
            { $set: { isActive: false } }
        );

        const updateCount = Number(activated?.modifiedCount || 0) + Number(deactivated?.modifiedCount || 0);
        if (updateCount > 0) {
            console.log(`[CronJob] [${collectionName}] Đã tự động cập nhật ${updateCount} items.`);
        }
    } catch (error) {
        console.error(`[CronJob] Lỗi khi chạy cron job cho ${collectionName}:`, error);
    }
};

let isAnnouncementSyncRunning = false;
let isMediaSyncRunning = false;

const runAnnouncementSyncCycle = async () => {
    // Chặn chồng lệnh khi chu kỳ trước chưa xong để tránh ghi trạng thái sai thứ tự.
    if (isAnnouncementSyncRunning) return;
    isAnnouncementSyncRunning = true;

    try {
        await syncAnnouncementStatus(Announcement, 'announcements-main');

        if (isApprovalEnabled()) {
            try {
                const ProductionAnnouncementModel = getProductionAnnouncementModel();
                await syncAnnouncementStatus(ProductionAnnouncementModel, 'announcements-production');
            } catch (error) {
                console.error('[CronJob] Lỗi đồng bộ announcement production:', error);
            }
        }
    } finally {
        isAnnouncementSyncRunning = false;
    }
};

const runMediaSyncCycle = async () => {
    if (isMediaSyncRunning) return;
    isMediaSyncRunning = true;

    try {
        await syncCollectionStatus(Banner, 'banners');
        await syncCollectionStatus(VideoAd, 'video_ads');
    } finally {
        isMediaSyncRunning = false;
    }
};

// Khởi động cron job.
export const startCronJobs = () => {
    if (!isApprovalEnabled()) {
        console.log('[CronJob] APPROVAL_ENABLED=false nên bỏ qua đồng bộ announcement production.');
    }

    // Chạy ngay khi khởi động để không phải chờ tới nhịp kế tiếp.
    void runAnnouncementSyncCycle();
    void runMediaSyncCycle();

    cron.schedule(ANNOUNCEMENT_CRON_EXPRESSION, async () => {
        await runAnnouncementSyncCycle();
    });

    cron.schedule(MEDIA_CRON_EXPRESSION, async () => {
        await runMediaSyncCycle();
    });

    console.log(
        `[CronJob] Hệ thống lập lịch đã sẵn sàng (announcement: ${ANNOUNCEMENT_CRON_EXPRESSION}, media: ${MEDIA_CRON_EXPRESSION}).`
    );
};

export default {
    startCronJobs,
};
