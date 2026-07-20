import { z } from 'zod';
import { idSchema } from 'shared/api/schemas';

// Questions trust boundary. Permissive passthrough: the client re-maps every field via
// mapQuestionFromApi/mapEssayFromApi, so validation only asserts the raw payload shape and logs
// drift (see shared/api/validate.ts). Unknown backend fields must never fail a valid flow.

export const questionApiItemSchema = z
  .object({
    id: idSchema.optional(),
    _id: idSchema.optional(),
    translations: z.unknown().optional(),
    correctAnswerId: z.string().optional(),
    keywords: z.array(z.unknown()).optional(),
    category: z.string().optional(),
    annotations: z.array(z.unknown()).optional(),
    isVerified: z.boolean().optional(),
    youtubeUrl: z.string().optional(),
    audioKey: z.string().optional(),
    audioUrl: z.string().optional(),
    audioPresignedUrl: z.string().optional(),
    topicNumber: z.union([z.string(), z.number()]).nullable().optional(),
    status: z.string().optional(),
    usedInExams: z.array(z.unknown()).optional(),
    isLawUpdating: z.boolean().optional(),
    isPriority: z.boolean().optional(),
    createdAt: z.union([z.string(), z.number()]).optional(),
    updatedAt: z.union([z.string(), z.number()]).optional(),
    lastEditedBy: z.unknown().optional(),
  })
  .passthrough();

export const questionApiListSchema = z.array(questionApiItemSchema);

// Essays share the raw envelope minus multiple-choice-only fields; kept permissive for the same reason.
export const essayApiItemSchema = z
  .object({
    id: idSchema.optional(),
    _id: idSchema.optional(),
    translations: z.unknown().optional(),
    category: z.string().optional(),
    topicNumber: z.union([z.string(), z.number()]).nullable().optional(),
    annotations: z.array(z.unknown()).optional(),
    keywords: z.array(z.unknown()).optional(),
    isVerified: z.boolean().optional(),
    usedInExams: z.array(z.unknown()).optional(),
    isLawUpdating: z.boolean().optional(),
    isPriority: z.boolean().optional(),
    createdAt: z.union([z.string(), z.number()]).optional(),
    updatedAt: z.union([z.string(), z.number()]).optional(),
    lastEditedBy: z.unknown().optional(),
  })
  .passthrough();

export const essayApiListSchema = z.array(essayApiItemSchema);
