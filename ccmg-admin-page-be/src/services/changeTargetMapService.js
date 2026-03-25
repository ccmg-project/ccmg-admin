import { getChangeTargetMapModel } from '../models/ChangeTargetMap.js';
import { CHANGE_MODULE } from '../models/ChangeRequest.js';

const sanitizeId = (value) => (
    typeof value === 'string' || typeof value === 'number'
        ? value.toString().trim()
        : ''
);

const validateModule = (module) => {
    if (!Object.values(CHANGE_MODULE).includes(module)) {
        const error = new Error('Module mapping không hợp lệ.');
        error.status = 400;
        throw error;
    }
};

export const getMappedTestTargetId = async (module, productionTargetId) => {
    validateModule(module);

    const normalizedProdId = sanitizeId(productionTargetId);
    if (!normalizedProdId) return '';

    const ChangeTargetMap = getChangeTargetMapModel();
    const mapDoc = await ChangeTargetMap.findOne({ module, productionTargetId: normalizedProdId });
    return sanitizeId(mapDoc?.testTargetId);
};

export const getMappedProductionTargetId = async (module, testTargetId) => {
    validateModule(module);

    const normalizedTestId = sanitizeId(testTargetId);
    if (!normalizedTestId) return '';

    const ChangeTargetMap = getChangeTargetMapModel();
    const mapDoc = await ChangeTargetMap.findOne({ module, testTargetId: normalizedTestId });
    return sanitizeId(mapDoc?.productionTargetId);
};

export const upsertChangeTargetMap = async ({
    module,
    productionTargetId,
    testTargetId,
    sourceRequestId = '',
}) => {
    validateModule(module);

    const normalizedProdId = sanitizeId(productionTargetId);
    const normalizedTestId = sanitizeId(testTargetId);
    if (!normalizedProdId || !normalizedTestId) return null;

    const ChangeTargetMap = getChangeTargetMapModel();
    return ChangeTargetMap.findOneAndUpdate(
        { module, productionTargetId: normalizedProdId },
        {
            $set: {
                testTargetId: normalizedTestId,
                sourceRequestId: sanitizeId(sourceRequestId),
            },
        },
        {
            new: true,
            upsert: true,
            setDefaultsOnInsert: true,
        }
    );
};

export const removeChangeTargetMap = async (module, productionTargetId) => {
    validateModule(module);

    const normalizedProdId = sanitizeId(productionTargetId);
    if (!normalizedProdId) return;

    const ChangeTargetMap = getChangeTargetMapModel();
    await ChangeTargetMap.deleteOne({ module, productionTargetId: normalizedProdId });
};

export default {
    getMappedTestTargetId,
    getMappedProductionTargetId,
    upsertChangeTargetMap,
    removeChangeTargetMap,
};
