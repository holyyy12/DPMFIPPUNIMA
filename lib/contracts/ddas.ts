import { z } from 'zod';
import { ddasCategories } from '../domain/rules.mjs';

export const ddasSubmissionSchema = z.object({
  category: z.enum(ddasCategories),
  subject: z.string().trim().min(8).max(180),
  body: z.string().trim().min(20).max(12000),
  email: z.string().trim().email().max(254).optional().or(z.literal('')),
  whatsapp: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s()-]/g, ''))
    .pipe(z.string().regex(/^\+?[0-9]{8,15}$/))
    .optional()
    .or(z.literal('')),
  submissionMode: z.enum(['named', 'anonymous']).default('named'),
  anonymityReason: z.string().trim().max(1000).optional().or(z.literal('')),
  attachments: z
    .array(
      z.object({
        name: z.string().max(180),
        type: z.string().max(100),
        size: z.number().int().max(25_000_000),
      }),
    )
    .max(8)
    .default([]),
  consent: z.literal(true),
  notificationOptIn: z.boolean().default(false),
  idempotencyKey: z.string().uuid(),
  website: z.string().max(0).optional(),
});

export const ddasTrackingSchema = z.object({
  ticket: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^D-DAS-\d{4}-[A-Z0-9]{20,}$/),
  secret: z.string().trim().min(32).max(128),
});

/** What a reporter sends back with both codes: a reply or a rating. */
export const ddasResponseSchema = z.union([
  ddasTrackingSchema.extend({ message: z.string().trim().min(5).max(4000) }),
  ddasTrackingSchema.extend({
    rating: z.enum(['helped', 'partly', 'not_yet']),
  }),
]);
