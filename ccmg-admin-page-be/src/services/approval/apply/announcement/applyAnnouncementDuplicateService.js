export const createApprovalApplyAnnouncementDuplicateService = (deps = {}) => {
    const {
        sanitizeId,
        normalizeQuestionContent,
        createFlexibleRegex,
    } = deps;

    const checkDuplicateAnnouncementTitleOnProduction = async (AnnouncementModel, title, excludeId = '') => {
        const normalizedTitle = normalizeQuestionContent(title);
        if (!normalizedTitle) return false;

        const query = {
            title: { $regex: createFlexibleRegex(normalizedTitle) },
        };

        const normalizedExcludeId = sanitizeId(excludeId);
        if (normalizedExcludeId) {
            query._id = { $ne: normalizedExcludeId };
        }

        const exists = await AnnouncementModel.exists(query);
        return Boolean(exists);
    };

    return { checkDuplicateAnnouncementTitleOnProduction };
};

export default {
    createApprovalApplyAnnouncementDuplicateService,
};

