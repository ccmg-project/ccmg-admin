// Tiện ích chuẩn hóa thứ tự hiển thị thông báo để tránh trùng hoặc hở số.

const parseOrder = (value, fallback = 0) => {
    const parsed = Number.parseInt(value, 10);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
};

/**
 * Chuẩn hóa toàn bộ `order` của collection announcements về dãy 1..N.
 * Quy tắc sắp xếp:
 * - order tăng dần (số nhỏ hiển thị trước)
 * - nếu trùng order thì ưu tiên bản ghi cập nhật gần nhất
 * - fallback theo createdAt và _id để luôn ổn định thứ tự
 */
export const normalizeAnnouncementOrders = async (AnnouncementModel) => {
    if (!AnnouncementModel) {
        const error = new Error('Model announcement không hợp lệ để chuẩn hóa thứ tự hiển thị.');
        error.status = 500;
        throw error;
    }

    const items = await AnnouncementModel.find({}, '_id order updatedAt createdAt')
        .sort({ order: 1, updatedAt: -1, createdAt: 1, _id: 1 })
        .lean();

    const bulkOps = [];
    items.forEach((item, index) => {
        const desiredOrder = index + 1;
        const currentOrder = parseOrder(item?.order, 0);

        if (currentOrder !== desiredOrder) {
            bulkOps.push({
                updateOne: {
                    filter: { _id: item._id },
                    update: { $set: { order: desiredOrder } },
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
    normalizeAnnouncementOrders,
};
