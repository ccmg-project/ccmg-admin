import mongoose from 'mongoose';
import { getApprovalConnection } from '../config/approvalDatabase.js';
import { CHANGE_BATCH_TYPE, CHANGE_MODULE } from './ChangeRequest.js';

export const IMPORT_BATCH_STATUS = {
    PENDING_ALL: 'PENDING_ALL',
    PENDING_PARTIAL: 'PENDING_PARTIAL',
    APPLIED_ALL: 'APPLIED_ALL',
    REJECTED_ALL: 'REJECTED_ALL',
    PARTIAL_DONE: 'PARTIAL_DONE',
};

const requesterSchema = new mongoose.Schema(
    {
        id: { type: String, required: true, trim: true },
        username: { type: String, required: true, trim: true },
        displayName: { type: String, default: '', trim: true },
        roles: { type: [String], default: [] },
    },
    { _id: false }
);

const summarySchema = new mongoose.Schema(
    {
        total: { type: Number, default: 0, min: 0 },
        createCount: { type: Number, default: 0, min: 0 },
        updateCount: { type: Number, default: 0, min: 0 },
        warningCount: { type: Number, default: 0, min: 0 },
        errorCount: { type: Number, default: 0, min: 0 },
        skippedCount: { type: Number, default: 0, min: 0 },
        pendingCount: { type: Number, default: 0, min: 0 },
        appliedCount: { type: Number, default: 0, min: 0 },
        rejectedCount: { type: Number, default: 0, min: 0 },
        failedCount: { type: Number, default: 0, min: 0 },
    },
    { _id: false }
);

const importBatchSchema = new mongoose.Schema(
    {
        batchId: { type: String, required: true, unique: true, trim: true },
        module: {
            type: String,
            enum: Object.values(CHANGE_MODULE),
            required: true,
        },
        batchType: {
            type: String,
            enum: Object.values(CHANGE_BATCH_TYPE),
            required: true,
        },
        category: { type: String, default: '', trim: true },
        fileName: { type: String, default: '', trim: true },
        sheetName: { type: String, default: '', trim: true },
        createdBy: { type: requesterSchema, required: true },
        status: {
            type: String,
            enum: Object.values(IMPORT_BATCH_STATUS),
            default: IMPORT_BATCH_STATUS.PENDING_ALL,
            required: true,
        },
        summary: { type: summarySchema, default: () => ({}) },
    },
    {
        timestamps: true,
        strict: true,
    }
);

importBatchSchema.index({ status: 1, createdAt: -1 });
importBatchSchema.index({ module: 1, createdAt: -1 });
importBatchSchema.index({ category: 1, createdAt: -1 });
importBatchSchema.index({ 'createdBy.username': 1, createdAt: -1 });

let ImportBatchModel = null;

export const getImportBatchModel = () => {
    if (ImportBatchModel) return ImportBatchModel;

    const approvalConnection = getApprovalConnection();
    ImportBatchModel = approvalConnection.model('ImportBatch', importBatchSchema, 'import_batches');
    return ImportBatchModel;
};

export default {
    getImportBatchModel,
    IMPORT_BATCH_STATUS,
};

