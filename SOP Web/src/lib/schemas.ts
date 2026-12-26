import { z } from 'zod';
import { isValidTimezone } from '@/src/lib/time';

export const signInSchema = z.object({
  fullName: z.string().trim().min(1, 'Enter your full name.'),
  email: z.string().trim().email('Enter a valid email address.'),
  code: z.string().min(6, 'Code must be at least 6 characters.'),
});

export const changeCodeSchema = z
  .object({
    newCode: z.string().min(6, 'New code must be at least 6 characters.'),
    confirmCode: z.string().min(6, 'Confirm your new code.'),
  })
  .refine((val) => val.newCode === val.confirmCode, {
    message: 'Codes do not match.',
    path: ['confirmCode'],
  });

export const resetEmailSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

export const verifyResetOtpSchema = z.object({
  token: z
    .string()
    .trim()
    .regex(/^\d{6,8}$/, 'Enter the 6- to 8-digit verification code from your email.'),
});

export const employeeSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter the employee full name.').max(120),
  email: z.string().trim().email('Enter a valid email address.').max(160),
});

export const checklistSchema = z.object({
  name: z.string().trim().min(1, 'Checklist name is required.').max(80),
});

export const taskSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required.').max(160),
  instructions: z.string().trim().max(500).optional(),
  scheduled_time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'Select a valid 24h time (00:00–23:59).'),
  days_of_week: z
    .array(z.number().int().min(0).max(6))
    .min(1, 'Select at least one scheduled day.'),
  requires_note: z.boolean(),
});

export const companySettingsSchema = z.object({
  timezone: z.string().refine((tz) => isValidTimezone(tz), {
    message: 'Select a valid timezone.',
  }),
  grace_minutes: z.number().int().min(0).max(180),
  undo_minutes: z.number().int().min(0).max(60),
  day_cutoff_hours: z.number().int().min(0).max(12),
  notice: z.string().max(500).nullable(),
});

export const createCompanySchema = z.object({
  name: z.string().trim().min(2, 'Company name is required.').max(120),
  admin_email: z.string().trim().email('Enter a valid admin email address.'),
  plan: z.enum(['basic', 'pro', 'premium']),
});
