import { z } from 'zod';
import { idSchema } from 'shared/api/schemas';

// Exams trust boundary. Permissive passthrough: the client normalizes fields via normalizeExam, so
// validation only asserts the raw shape and logs drift (see shared/api/validate.ts).

export const examApiItemSchema = z
  .object({
    id: idSchema.optional(),
    _id: idSchema.optional(),
    name: z.string().optional(),
    category: z.string().optional(),
    status: z.string().optional(),
    type: z.string().optional(),
    time: z.union([z.string(), z.number()]).optional(),
    durationMinutes: z.union([z.string(), z.number()]).optional(),
    questions: z.array(z.unknown()).optional(),
    createdAt: z.union([z.string(), z.number()]).optional(),
    updatedAt: z.union([z.string(), z.number()]).optional(),
  })
  .passthrough();

export const examApiListSchema = z.array(examApiItemSchema);
