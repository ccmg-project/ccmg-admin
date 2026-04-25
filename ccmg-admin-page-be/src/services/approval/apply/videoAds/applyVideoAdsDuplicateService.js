export const createApprovalApplyVideoAdsDuplicateService = (deps = {}) => {
    const {
        sanitizeId,
        normalizeVideoAdTitle,
        createFlexibleRegex,
    } = deps;

    const checkDuplicateVideoAdTitleOnProduction = async (VideoAdModel, title, excludeId = '') => {
        const normalizedTitle = normalizeVideoAdTitle(title);
        if (!normalizedTitle) return false;

        const query = {
            title: { $regex: createFlexibleRegex(normalizedTitle) },
        };
        const normalizedExcludeId = sanitizeId(excludeId);
        if (normalizedExcludeId) {
            query._id = { $ne: normalizedExcludeId };
        }

        const exists = await VideoAdModel.exists(query);
        return Boolean(exists);
    };

    return { checkDuplicateVideoAdTitleOnProduction };
};

export default {
    createApprovalApplyVideoAdsDuplicateService,
};

