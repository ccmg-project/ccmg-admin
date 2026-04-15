// Tiện ích chuẩn hóa thứ tự ưu tiên thông báo để tránh trùng/hở số.

const parsePriority = (value, fallback = 0) => {
    const parsed = Number.parseInt(value, 10);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

/**
 * Chuẩn hóa toàn bộ priority của collection announcements về dãy 1..N.
 * Quy tắc sắp xếp:
 * - priority tăng dần (mức ưu tiên cao hơn ở số nhỏ hơn)
 * - nếu trùng priority thì ưu tiên bản ghi cập nhật gần nhất
 * - fallback theo createdAt và _id để luôn ổn định thứ tự
 */
export const normalizeAnnouncementPriorities = async (AnnouncementModel) => {
    if (!AnnouncementModel) {
        const error = new Error('Model announcement không hợp lệ để chuẩn hóa priority.');
        error.status = 500;
        throw error;
    }

    const items = await AnnouncementModel.find({}, '_id priority updatedAt createdAt')
        .sort({ priority: 1, updatedAt: -1, createdAt: 1, _id: 1 })
        .lean();

    const bulkOps = [];
    items.forEach((item, index) => {
        const desiredPriority = index + 1;
        const currentPriority = parsePriority(item?.priority, 0);

        if (currentPriority !== desiredPriority) {
            bulkOps.push({
                updateOne: {
                    filter: { _id: item._id },
                    update: { $set: { priority: desiredPriority } },
                },
            });
        }
    });

    if (bulkOps.length > 0) {
        await AnnouncementModel.bulkWrite(bulkOps, { ordered: true });
    }

    return {
        total: items.length,
        normalizedCount: bulkOps.length,
    };
};

export default {
    normalizeAnnouncementPriorities,
};

