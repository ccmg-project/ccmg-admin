import cron from 'node-cron';
import Announcement from '../../models/Announcement.js';
import Banner from '../../models/Banner.js';
import VideoAd from '../../models/VideoAd.js';
import { isApprovalEnabled } from '../approval/approvalConfig.js';
import {
    getProductionAnnouncementModel,
    getProductionBannerModel,
    getProductionVideoAdModel,
} from '../production/productionModelService.js';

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

const resolveCurrentScheduleStatus = (item = {}) => {
    const normalizedStatus = String(item?.status || '').trim().toLowerCase();
    if (normalizedStatus === 'active' || normalizedStatus === 'inactive') return normalizedStatus;
    return 'inactive';
};

const buildScheduleStatusUpdate = (nextStatus = 'inactive') => ({ status: nextStatus });

// Đồng bộ trạng thái hiển thị theo mốc startDate/endDate cho collection có lịch hiệu lực.
const syncScheduledCollectionStatus = async (Model, collectionName) => {
    try {
        const now = new Date();
        const candidates = await Model.find(
            {
                $or: [
                    { startDate: { $lte: now } },
                    { endDate: { $ne: null, $lte: now } },
                ],
            },
            '_id status startDate endDate autoStartExecutedAt autoEndExecutedAt'
        ).lean();

        if (!Array.isArray(candidates) || candidates.length === 0) return;

        const operations = [];
        for (const item of candidates) {
            let nextStatus = resolveCurrentScheduleStatus(item);
            const setData = {};
            let hasUpdate = false;

            if (shouldExecuteStart(item, now)) {
                nextStatus = 'active';
                setData.autoStartExecutedAt = now;
                hasUpdate = true;
            }
            if (shouldExecuteEnd(item, now)) {
                nextStatus = 'inactive';
                setData.autoEndExecutedAt = now;
                hasUpdate = true;
            }

            if (!hasUpdate) continue;
            if (nextStatus !== resolveCurrentScheduleStatus(item)) {
                Object.assign(setData, buildScheduleStatusUpdate(nextStatus));
            }

            operations.push({
                updateOne: {
                    filter: { _id: item._id },
                    update: { $set: setData },
                },
            });
        }

        if (operations.length === 0) return;

        const result = await Model.bulkWrite(operations, { ordered: false });
        const updatedCount = Number(result?.modifiedCount || 0);
        if (updatedCount > 0) {
            console.log(`[CronJob] [${collectionName}] Đã đồng bộ ${updatedCount} bản ghi theo lịch.`);
        }
    } catch (error) {
        console.error(`[CronJob] Lỗi đồng bộ lịch cho ${collectionName}:`, error);
    }
};

let isAnnouncementSyncRunning = false;
let isMediaSyncRunning = false;

const runAnnouncementSyncCycle = async () => {
    // Chặn chồng lệnh để tránh ghi trạng thái sai thứ tự.
    if (isAnnouncementSyncRunning) return;
    isAnnouncementSyncRunning = true;

    try {
        await syncScheduledCollectionStatus(Announcement, 'announcements-main');

        if (isApprovalEnabled()) {
            try {
                const ProductionAnnouncementModel = getProductionAnnouncementModel();
                await syncScheduledCollectionStatus(ProductionAnnouncementModel, 'announcements-production');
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
        await syncScheduledCollectionStatus(Banner, 'banners-main');
        await syncScheduledCollectionStatus(VideoAd, 'video_ads-main');

        if (isApprovalEnabled()) {
            try {
                const ProductionBannerModel = getProductionBannerModel();
                const ProductionVideoAdModel = getProductionVideoAdModel();
                await syncScheduledCollectionStatus(ProductionBannerModel, 'banners-production');
                await syncScheduledCollectionStatus(ProductionVideoAdModel, 'video_ads-production');
            } catch (error) {
                console.error('[CronJob] Lỗi đồng bộ media production:', error);
            }
        }
    } finally {
        isMediaSyncRunning = false;
    }
};

// Khởi động cron job.
export const startCronJobs = () => {
    if (!isApprovalEnabled()) {
        console.log('[CronJob] APPROVAL_ENABLED=false nên bỏ qua đồng bộ dữ liệu production.');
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
