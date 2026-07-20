import { z } from 'zod';

// Approvals trust boundary. Permissive passthrough with optional fields (nested objects kept as
// unknown) so backend shape drift is logged, not fatal (see shared/api/validate.ts).

export const approvalRequestItemSchema = z
  .object({
    requestId: z.string().optional(),
    module: z.string().optional(),
    category: z.string().optional(),
    targetId: z.string().optional(),
    targetLabel: z.string().optional(),
    operation: z.string().optional(),
    status: z.string().optional(),
    summary: z.string().optional(),
    createdAt: z.union([z.string(), z.number()]).optional(),
    requestedBy: z.unknown().optional(),
    dependencyState: z.unknown().optional(),
    apply: z.unknown().optional(),
    rollback: z.unknown().optional(),
    review: z.unknown().optional(),
  })
  .passthrough();

export const approvalBatchItemSchema = z
  .object({
    batchId: z.string().optional(),
    module: z.string().optional(),
    category: z.string().optional(),
    fileName: z.string().optional(),
    sheetName: z.string().optional(),
    status: z.string().optional(),
    summary: z.unknown().optional(),
    createdBy: z.unknown().optional(),
    createdAt: z.union([z.string(), z.number()]).optional(),
  })
  .passthrough();

export const approvalBatchDetailSchema = approvalBatchItemSchema.extend({
  requests: z.array(approvalRequestItemSchema).optional(),
});

// The list endpoints return a normalized { items, page, limit, total, totalPages } envelope.
export const approvalRequestPaginatedSchema = z
  .object({
    items: z.array(approvalRequestItemSchema).optional(),
    page: z.number().optional(),
    limit: z.number().optional(),
    total: z.number().optional(),
    totalPages: z.number().optional(),
  })
  .passthrough();

export const approvalBatchPaginatedSchema = z
  .object({
    items: z.array(approvalBatchItemSchema).optional(),
    page: z.number().optional(),
    limit: z.number().optional(),
    total: z.number().optional(),
    totalPages: z.number().optional(),
  })
  .passthrough();
