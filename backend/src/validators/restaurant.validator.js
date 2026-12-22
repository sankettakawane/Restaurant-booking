import { z } from 'zod';
import { PRICE_RANGES } from '../constants/bookingStatus.js';
import { getOperatingHoursMinutes, isValidIanaTimezone } from '../utils/time.js';

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const addressSchema = z.object({
  street: z.string().trim().min(2).max(200),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(1).max(100),
  postalCode: z.string().trim().min(2).max(20),
  country: z.string().trim().min(2).max(100).default('USA'),
});

const restaurantBodyBase = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(10).max(2000),
  menu: z.string().trim().max(10000).optional().default(''),
  cuisineTypes: z.array(z.string().trim().min(2).max(50)).min(1).max(10),
  priceRange: z.enum(PRICE_RANGES),
  address: addressSchema,
  phone: z.string().trim().min(5).max(25),
  timezone: z
    .string()
    .trim()
    .default('UTC')
    .refine(isValidIanaTimezone, 'Invalid IANA timezone identifier'),
  operatingDays: z
    .array(z.number().int().min(0).max(6))
    .min(1)
    .max(7)
    .transform((arr) => [...new Set(arr)].sort((a, b) => a - b)),
  openingTime: z.string().regex(HHMM_REGEX, 'openingTime must be in HH:mm format'),
  closingTime: z.string().regex(HHMM_REGEX, 'closingTime must be in HH:mm format'),
  reservationDurationMinutes: z.number().int().min(30).max(240).optional().default(90),
  slotIntervalMinutes: z.number().int().min(15).max(120).optional().default(30),
  cancellationCutoffMinutes: z.number().int().min(0).max(1440).optional().default(120),
});

export const createRestaurantSchema = {
  body: restaurantBodyBase.refine(
    (data) => {
      const { openMinutes, closeMinutes } = getOperatingHoursMinutes(
        data.openingTime,
        data.closingTime
      );
      return closeMinutes > openMinutes;
    },
    {
      message: 'closingTime must be later than openingTime',
      path: ['closingTime'],
    }
  ),
};

export const updateRestaurantSchema = {
  params: z.object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid restaurant ID'),
  }),
  body: restaurantBodyBase
    .partial()
    .extend({
      address: addressSchema.partial().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

export const toggleRestaurantStatusSchema = {
  params: z.object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid restaurant ID'),
  }),
  body: z.object({
    isActive: z.boolean(),
  }),
};

export const restaurantIdParamSchema = {
  params: z.object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid restaurant ID'),
  }),
};

export const removeRestaurantImageSchema = {
  params: z.object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid restaurant ID'),
  }),
  body: z.object({
    imagePath: z.string().trim().min(1),
  }),
};

export const menuImageUploadSchema = {
  params: z.object({ id: z.string().regex(OBJECT_ID_REGEX, 'Invalid restaurant ID') }),
  query: z.object({
    category: z.string().trim().min(2).max(60).optional().default('Menu'),
  }),
};

export const listRestaurantsQuerySchema = {
  query: z.object({
    search: z.string().trim().optional(),
    cuisine: z.string().trim().optional(),
    location: z.string().trim().optional(),
    priceRange: z.enum(PRICE_RANGES).optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
};
