import { z } from 'zod';
import { ALL_TABLE_TYPES } from '../constants/bookingStatus.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const restaurantTablesParamSchema = {
  params: z.object({
    restaurantId: z.string().regex(OBJECT_ID_REGEX, 'Invalid restaurant ID'),
  }),
};

export const tableItemParamSchema = {
  params: z.object({
    restaurantId: z.string().regex(OBJECT_ID_REGEX, 'Invalid restaurant ID'),
    tableId: z.string().regex(OBJECT_ID_REGEX, 'Invalid table ID'),
  }),
};

export const createTableSchema = {
  params: restaurantTablesParamSchema.params,
  body: z.object({
    tableNumber: z.string().trim().min(1).max(30),
    capacity: z.number().int().min(1).max(30),
    tableType: z.enum(ALL_TABLE_TYPES),
    isActive: z.boolean().optional().default(true),
  }),
};

export const updateTableSchema = {
  params: tableItemParamSchema.params,
  body: z
    .object({
      tableNumber: z.string().trim().min(1).max(30).optional(),
      capacity: z.number().int().min(1).max(30).optional(),
      tableType: z.enum(ALL_TABLE_TYPES).optional(),
      isActive: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

export const toggleTableStatusSchema = {
  params: tableItemParamSchema.params,
  body: z.object({
    isActive: z.boolean(),
  }),
};
