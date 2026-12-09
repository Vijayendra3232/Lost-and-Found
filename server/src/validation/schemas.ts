import { z } from 'zod';
import { ITEM_CATEGORIES, REPORT_SCOPES } from '../types/domain.js';

export const createReportSchema = z.object({
  type: z.enum(['lost', 'found']),
  scope: z.enum(REPORT_SCOPES).default('PUBLIC'),
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120).optional(),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(1500),
  category: z.enum(ITEM_CATEGORIES).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  zoneLabel: z.string().trim().min(2).max(120).optional(),
  occurredAt: z.string().datetime({ offset: true }).optional(),
  publicTags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
  privateTraits: z.array(z.string().trim().min(2).max(200)).max(10).optional(),
});

export const listReportsQuerySchema = z.object({
  type: z.enum(['lost', 'found']).optional(),
  scope: z.enum(REPORT_SCOPES).optional(),
  category: z.enum(ITEM_CATEGORIES).optional(),
  q: z.string().trim().max(100).optional(),
});

export const submitVerificationSchema = z.object({
  claimantAnswers: z
    .string()
    .trim()
    .min(5, 'Please provide specific details to verify ownership')
    .max(2000),
});

export const analyzeItemSchema = z.object({
  description: z.string().trim().max(1500).optional(),
});

export const confirmRecoveryOtpSchema = z.object({
  otpCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'OTP must be a 6-digit numeric code'),
});

export type CreateReportInput = z.infer<typeof createReportSchema>;
export type SubmitVerificationInput = z.infer<typeof submitVerificationSchema>;
export type ConfirmRecoveryOtpInput = z.infer<typeof confirmRecoveryOtpSchema>;
