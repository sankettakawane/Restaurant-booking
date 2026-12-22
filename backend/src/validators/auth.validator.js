import { z } from 'zod';
import { ROLES } from '../constants/roles.js';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password cannot exceed 72 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/\d/, 'Password must contain at least one number');

export const registerSchema = {
  body: z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().toLowerCase(),
    phone: z.string().trim().max(25).optional().default(''),
    password: passwordSchema,
    role: z.enum([ROLES.CUSTOMER, ROLES.OWNER]).optional().default(ROLES.CUSTOMER),
  }),
};

export const loginSchema = {
  body: z.object({
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(1, 'Password is required'),
  }),
};

export const updateProfileSchema = {
  body: z
    .object({
      name: z.string().trim().min(2).max(80).optional(),
      phone: z.string().trim().max(25).optional(),
    })
    .refine((data) => data.name !== undefined || data.phone !== undefined, {
      message: 'At least one field (name or phone) must be provided',
    }),
};

export const changePasswordSchema = {
  body: z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordSchema,
  }),
};

export const forgotPasswordSchema = {
  body: z.object({
    email: z.string().trim().email().toLowerCase(),
  }),
};

export const resetPasswordSchema = {
  body: z.object({
    token: z.string().min(1, 'Reset token is required'),
    newPassword: passwordSchema,
  }),
};
