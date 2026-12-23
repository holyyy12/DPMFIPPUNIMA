import { z } from 'zod';

const threadKey = z
  .string()
  .trim()
  .regex(/^publication:[a-z0-9-]{3,160}$/);

export const commentCreateSchema = z.object({
  threadKey,
  parentId: z.string().uuid().nullable().optional(),
  anonymous: z.boolean(),
  body: z.string().trim().min(2).max(4000),
});
export const commentDeleteSchema = z.object({ commentId: z.string().uuid() });

export const commentReportSchema = z.object({
  commentId: z.string().uuid(),
  category: z.enum([
    'spam',
    'harassment',
    'privacy',
    'misinformation',
    'other',
  ]),
  detail: z.string().trim().max(500).optional().or(z.literal('')),
});
