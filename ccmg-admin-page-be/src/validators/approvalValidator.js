import Joi from 'joi';
import { CHANGE_BATCH_TYPE, CHANGE_MODULE, CHANGE_OPERATION, CHANGE_STATUS } from '../models/ChangeRequest.js';
import { IMPORT_BATCH_STATUS } from '../models/ImportBatch.js';

export const approvalActionSchema = Joi.object({
    reviewNote: Joi.string().trim().allow('').max(500).optional().default(''),
});

export const approvalRequestBulkApproveSchema = Joi.object({
    reviewNote: Joi.string().trim().allow('').max(500).optional().default(''),
    mode: Joi.string().trim().valid('strict', 'best_effort').optional().default('strict'),
    // Mặc định xử lý nền để tránh timeout khi duyệt số lượng lớn.
    async: Joi.boolean().optional().default(true),
    status: Joi.string().trim().valid(CHANGE_STATUS.PENDING, CHANGE_STATUS.FAILED).optional(),
    module: Joi.string().trim().valid(...Object.values(CHANGE_MODULE)).optional(),
    operation: Joi.string().trim().valid(...Object.values(CHANGE_OPERATION)).optional(),
    search: Joi.string().trim().allow('').max(100).optional(),
}).unknown(false);

export const approvalListQuerySchema = Joi.object({
    status: Joi.string().trim().valid(...Object.values(CHANGE_STATUS)).optional(),
    module: Joi.string().trim().valid(...Object.values(CHANGE_MODULE)).optional(),
    operation: Joi.string().trim().valid(...Object.values(CHANGE_OPERATION)).optional(),
    search: Joi.string().trim().allow('').max(100).optional(),
    page: Joi.number().integer().min(1).optional(),
    limit: Joi.number().integer().min(1).max(100).optional(),
}).unknown(false);

export const approvalBatchListQuerySchema = Joi.object({
    status: Joi.string().trim().valid(...Object.values(IMPORT_BATCH_STATUS)).optional(),
    module: Joi.string().trim().valid(...Object.values(CHANGE_MODULE)).optional(),
    batchType: Joi.string().trim().valid(...Object.values(CHANGE_BATCH_TYPE)).optional(),
    search: Joi.string().trim().allow('').max(200).optional(),
    page: Joi.number().integer().min(1).optional(),
    limit: Joi.number().integer().min(1).max(100).optional(),
}).unknown(false);

export const approvalBatchActionSchema = Joi.object({
    reviewNote: Joi.string().trim().allow('').max(500).optional().default(''),
    mode: Joi.string().trim().valid('strict', 'best_effort').optional().default('best_effort'),
    // Cho phép gọi xử lý nền để tránh timeout khi duyệt số lượng lớn.
    async: Joi.boolean().optional().default(true),
});

export const approvalBatchSelectedActionSchema = Joi.object({
    reviewNote: Joi.string().trim().allow('').max(500).optional().default(''),
    mode: Joi.string().trim().valid('strict', 'best_effort').optional().default('best_effort'),
    // Cho phép gọi xử lý nền để tránh timeout khi duyệt số lượng lớn.
    async: Joi.boolean().optional().default(true),
    requestIds: Joi.array().items(Joi.string().trim().min(1)).min(1).required(),
});

export default {
    approvalActionSchema,
    approvalRequestBulkApproveSchema,
    approvalListQuerySchema,
    approvalBatchListQuerySchema,
    approvalBatchActionSchema,
    approvalBatchSelectedActionSchema,
};
