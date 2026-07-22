import { z } from 'zod';
import { idSchema } from 'shared/api/schemas';

// Topics + lessons trust boundary. Permissive passthrough: the client normalizes fields via
// normalizeTopic/normalizeLesson, so validation only asserts the raw shape and logs drift
// (see shared/api/validate.ts).

export const topicApiItemSchema = z
  .object({
    id: idSchema.optional(),
    _id: idSchema.optional(),
    category: z.string().optional(),
    topicName: z.string().optional(),
    name: z.string().optional(),
    description: z.string().optional(),
  })
  .passthrough();

export const topicApiListSchema = z.array(topicApiItemSchema);

export const lessonApiItemSchema = z
  .object({
    id: idSchema.optional(),
    _id: idSchema.optional(),
    lessonName: z.string().optional(),
    name: z.string().optional(),
    description: z.string().optional(),
    content: z.string().optional(),
    imageUrl: z.string().optional(),
    order: z.union([z.string(), z.number()]).optional(),
  })
  .passthrough();

export const lessonApiListSchema = z.array(lessonApiItemSchema);
