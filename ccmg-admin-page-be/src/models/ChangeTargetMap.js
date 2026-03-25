import mongoose from 'mongoose';
import { getApprovalConnection } from '../config/approvalDatabase.js';
import { CHANGE_MODULE } from './ChangeRequest.js';

const changeTargetMapSchema = new mongoose.Schema(
    {
        module: {
            type: String,
            enum: Object.values(CHANGE_MODULE),
            required: true,
            index: true,
        },
        productionTargetId: {
            type: String,
            required: true,
            trim: true,
        },
        testTargetId: {
            type: String,
            required: true,
            trim: true,
        },
        sourceRequestId: {
            type: String,
            default: '',
            trim: true,
        },
    },
    {
        timestamps: true,
        strict: true,
    }
);

changeTargetMapSchema.index({ module: 1, productionTargetId: 1 }, { unique: true });
changeTargetMapSchema.index({ module: 1, testTargetId: 1 });

let ChangeTargetMapModel = null;

export const getChangeTargetMapModel = () => {
    if (ChangeTargetMapModel) return ChangeTargetMapModel;

    const approvalConnection = getApprovalConnection();
    ChangeTargetMapModel = approvalConnection.model('ChangeTargetMap', changeTargetMapSchema, 'change_target_maps');
    return ChangeTargetMapModel;
};

export default {
    getChangeTargetMapModel,
};
