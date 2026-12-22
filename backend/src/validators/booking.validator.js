import { z } from 'zod';
import { ALL_BOOKING_STATUSES, BOOKING_STATUS } from '../constants/bookingStatus.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const MONTH_REGEX = /^\d{4}-\d{2}$/;

export const availabilityQuerySchema = {
  params: z.object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid restaurant ID'),
  }),
  query: z.object({
    date: z.string().regex(DATE_REGEX, 'date must be in YYYY-MM-DD format'),
    guests: z.coerce.number().int().min(1).max(30),
  }),
};

export const createBookingSchema = {
  body: z.object({
    restaurantId: z.string().regex(OBJECT_ID_REGEX, 'Invalid restaurant ID'),
    tableId: z.string().regex(OBJECT_ID_REGEX, 'Invalid table ID'),
    bookingDate: z.string().regex(DATE_REGEX, 'bookingDate must be in YYYY-MM-DD format'),
    startTime: z.string().regex(HHMM_REGEX, 'startTime must be in HH:mm format'),
    guests: z.number().int().min(1).max(30),
    specialRequests: z.string().trim().max(500).optional().default(''),
  }),
};

export const bookingIdParamSchema = {
  params: z.object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid booking ID'),
  }),
};

export const myBookingsQuerySchema = {
  query: z.object({
    tab: z.enum(['upcoming', 'past', 'cancelled', 'all']).optional().default('all'),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
};

export const cancelBookingSchema = {
  params: bookingIdParamSchema.params,
  body: z
    .object({
      reason: z.string().trim().max(300).optional().default(''),
    })
    .optional()
    .default({ reason: '' }),
};

export const ownerBookingsQuerySchema = {
  params: z.object({
    restaurantId: z.string().regex(OBJECT_ID_REGEX, 'Invalid restaurant ID'),
  }),
  query: z.object({
    date: z.string().regex(DATE_REGEX).optional(),
    status: z.enum(ALL_BOOKING_STATUSES).optional(),
    search: z.string().trim().optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
};

export const ownerCalendarQuerySchema = {
  params: z.object({
    restaurantId: z.string().regex(OBJECT_ID_REGEX, 'Invalid restaurant ID'),
  }),
  query: z.object({
    month: z.string().regex(MONTH_REGEX, 'month must be in YYYY-MM format'),
  }),
};

export const ownerCustomersQuerySchema = {
  params: z.object({
    restaurantId: z.string().regex(OBJECT_ID_REGEX, 'Invalid restaurant ID'),
  }),
  query: z.object({
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
};

export const updateBookingStatusSchema = {
  params: bookingIdParamSchema.params,
  body: z.object({
    status: z.enum([
      BOOKING_STATUS.CONFIRMED,
      BOOKING_STATUS.CANCELLED,
      BOOKING_STATUS.COMPLETED,
      BOOKING_STATUS.NO_SHOW,
    ]),
    reason: z.string().trim().max(300).optional().default(''),
  }),
};
