import { z } from 'zod';
import { ALL_ROLES } from '../constants/roles.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const listAdminUsersQuerySchema = {
  query: z.object({
    role: z.enum(ALL_ROLES).optional(),
    isActive: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => (v === undefined ? undefined : v === 'true')),
    search: z.string().trim().optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
};

export const updateAdminUserStatusSchema = {
  params: z.object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid user ID'),
  }),
  body: z.object({
    isActive: z.boolean(),
  }),
};

export const updateAdminUserRoleSchema = {
  params: z.object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid user ID'),
  }),
  body: z.object({
    role: z.enum(ALL_ROLES),
  }),
};

export const listAdminRestaurantsQuerySchema = {
  query: z.object({
    isActive: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => (v === undefined ? undefined : v === 'true')),
    search: z.string().trim().optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
};

export const updateAdminRestaurantStatusSchema = {
  params: z.object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid restaurant ID'),
  }),
  body: z.object({
    isActive: z.boolean(),
  }),
};
