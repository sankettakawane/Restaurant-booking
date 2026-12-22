import * as notificationService from '../services/notification.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const list = asyncHandler(async (req, res) => {
  const { notifications, unreadCount, meta } = await notificationService.listUserNotifications(
    req.user.id,
    req.query
  );
  return sendSuccess(res, { notifications, unreadCount }, 200, meta);
});

export const markRead = asyncHandler(async (req, res) => {
  const notification = await notificationService.markNotificationAsRead(req.params.id, req.user.id);
  return sendSuccess(res, { notification }, 200);
});

export const markAllRead = asyncHandler(async (req, res) => {
  const result = await notificationService.markAllNotificationsAsRead(req.user.id);
  return sendSuccess(res, result, 200);
});
