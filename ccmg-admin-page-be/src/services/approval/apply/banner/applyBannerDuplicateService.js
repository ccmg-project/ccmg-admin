export const createApprovalApplyBannerDuplicateService = (deps = {}) => {
    const {
        sanitizeId,
        normalizeBannerTitle,
        createFlexibleRegex,
    } = deps;

    const checkDuplicateBannerTitleOnProduction = async (BannerModel, title, excludeId = '') => {
        const normalizedTitle = normalizeBannerTitle(title);
        if (!normalizedTitle) return false;

        const query = {
            title: { $regex: createFlexibleRegex(normalizedTitle) },
        };
        const normalizedExcludeId = sanitizeId(excludeId);
        if (normalizedExcludeId) {
            query._id = { $ne: normalizedExcludeId };
        }

        const exists = await BannerModel.exists(query);
        return Boolean(exists);
    };

    return { checkDuplicateBannerTitleOnProduction };
};

export default {
    createApprovalApplyBannerDuplicateService,
};

