import mongoose from 'mongoose';
import { getApprovalConnection } from '../config/approvalDatabase.js';

export const CHANGE_MODULE = {
    QUESTION: 'question',
    ESSAY: 'essay',
    EXAM: 'exam',
    DICTIONARY: 'dictionary',
    TOPIC: 'topic',
    LESSON: 'lesson',
    ANNOUNCEMENT: 'announcement',
    BANNER: 'banner',
    VIDEO_AD: 'video_ad',
};

export const CHANGE_OPERATION = {
    CREATE: 'CREATE',
    UPDATE: 'UPDATE',
    DELETE: 'DELETE',
};

export const CHANGE_BATCH_TYPE = {
    IMPORT_QUESTION: 'IMPORT_QUESTION',
    // Dùng cho các request được tạo từ import từ điển theo lô.
    IMPORT_DICTIONARY: 'IMPORT_DICTIONARY',
};

export const CHANGE_STATUS = {
    PENDING: 'PENDING',
    APPROVED: 'APPROVED',
    REJECTED: 'REJECTED',
    APPLIED: 'APPLIED',
    FAILED: 'FAILED',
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

const reviewSchema = new mongoose.Schema(
    {
        reviewedBy: { type: requesterSchema, default: null },
        reviewedAt: { type: Date, default: null },
        reviewNote: { type: String, default: '', trim: true },
    },
    { _id: false }
);

const applySchema = new mongoose.Schema(
    {
        appliedAt: { type: Date, default: null },
        appliedBy: { type: requesterSchema, default: null },
        applyResult: { type: mongoose.Schema.Types.Mixed, default: null },
        lastError: { type: String, default: '', trim: true },
    },
    { _id: false }
);

const rollbackSchema = new mongoose.Schema(
    {
        attemptedAt: { type: Date, default: null },
        rolledBackAt: { type: Date, default: null },
        status: {
            type: String,
            enum: ['', 'SUCCESS', 'FAILED'],
            default: '',
        },
        rollbackResult: { type: mongoose.Schema.Types.Mixed, default: null },
        lastError: { type: String, default: '', trim: true },
    },
    { _id: false }
);

const stagingSchema = new mongoose.Schema(
    {
        testTargetId: { type: String, default: '', trim: true },
        stagedAt: { type: Date, default: null },
    },
    { _id: false }
);

const changeRequestSchema = new mongoose.Schema(
    {
        requestId: { type: String, required: true, unique: true, trim: true },
        idempotencyKey: { type: String, required: true, unique: true, trim: true },
        module: {
            type: String,
            enum: Object.values(CHANGE_MODULE),
            required: true,
        },
        operation: {
            type: String,
            enum: Object.values(CHANGE_OPERATION),
            required: true,
        },
        status: {
            type: String,
            enum: Object.values(CHANGE_STATUS),
            default: CHANGE_STATUS.PENDING,
            required: true,
        },
        category: { type: String, default: '', trim: true },
        targetId: { type: String, default: '', trim: true },
        batchId: { type: String, default: '', trim: true },
        batchType: {
            type: String,
            enum: ['', ...Object.values(CHANGE_BATCH_TYPE)],
            default: '',
        },
        batchOrder: { type: Number, default: 0, min: 0 },
        // Lưu STT gốc trong file import để hiển thị ở màn chi tiết lô duyệt.
        batchStt: { type: String, default: '', trim: true },
        targetLabel: { type: String, default: '', trim: true },
        summary: { type: String, default: '', trim: true },
        payload: { type: mongoose.Schema.Types.Mixed, default: null },
        preview: {
            before: { type: mongoose.Schema.Types.Mixed, default: null },
            after: { type: mongoose.Schema.Types.Mixed, default: null },
            changedFields: { type: [String], default: [] },
        },
        requestedBy: { type: requesterSchema, required: true },
        staging: { type: stagingSchema, default: () => ({}) },
        review: { type: reviewSchema, default: () => ({}) },
        apply: { type: applySchema, default: () => ({}) },
        rollback: { type: rollbackSchema, default: () => ({}) },
    },
    {
        timestamps: true,
        strict: true,
    }
);

changeRequestSchema.index({ status: 1, createdAt: -1 });
changeRequestSchema.index({ module: 1, targetId: 1 });
changeRequestSchema.index({ batchId: 1, batchOrder: 1, createdAt: 1 });
changeRequestSchema.index({ 'requestedBy.username': 1, createdAt: -1 });

let ChangeRequestModel = null;

export const getChangeRequestModel = () => {
    if (ChangeRequestModel) return ChangeRequestModel;

    const approvalConnection = getApprovalConnection();
    ChangeRequestModel = approvalConnection.model('ChangeRequest', changeRequestSchema, 'change_requests');
    return ChangeRequestModel;
};

export default {
    getChangeRequestModel,
    CHANGE_MODULE,
    CHANGE_OPERATION,
    CHANGE_BATCH_TYPE,
    CHANGE_STATUS,
};
