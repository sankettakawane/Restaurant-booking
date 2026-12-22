import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const listNotificationsQuerySchema = {
  query: z.object({
    unreadOnly: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => v === 'true'),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(50).optional(),
  }),
};

export const notificationIdParamSchema = {
  params: z.object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid notification ID'),
  }),
};
