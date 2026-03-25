import Joi from 'joi';
import { CHANGE_MODULE, CHANGE_OPERATION, CHANGE_STATUS } from '../models/ChangeRequest.js';

export const approvalActionSchema = Joi.object({
    reviewNote: Joi.string().trim().allow('').max(500).optional().default(''),
});

export const approvalListQuerySchema = Joi.object({
    status: Joi.string().trim().valid(...Object.values(CHANGE_STATUS)).optional(),
    module: Joi.string().trim().valid(...Object.values(CHANGE_MODULE)).optional(),
    operation: Joi.string().trim().valid(...Object.values(CHANGE_OPERATION)).optional(),
    search: Joi.string().trim().allow('').max(100).optional(),
    page: Joi.number().integer().min(1).optional(),
    limit: Joi.number().integer().min(1).max(100).optional(),
}).unknown(false);

export default {
    approvalActionSchema,
    approvalListQuerySchema,
};
