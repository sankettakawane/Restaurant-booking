import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const restaurantReviewsQuerySchema = {
  params: z.object({ id: z.string().regex(OBJECT_ID_REGEX, 'Invalid restaurant ID') }),
  query: z.object({
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(50).optional(),
  }),
};

export const createReviewSchema = {
  params: z.object({ id: z.string().regex(OBJECT_ID_REGEX, 'Invalid restaurant ID') }),
  body: z.object({
    rating: z.coerce.number().int().min(1).max(5),
    comment: z.string().trim().max(2000).optional().default(''),
  }),
};
