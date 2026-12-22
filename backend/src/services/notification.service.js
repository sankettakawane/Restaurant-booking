import { Notification } from '../models/Notification.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

export async function createNotifications(notifications, { session } = {}) {
  if (!notifications || notifications.length === 0) return [];
  const options = session ? { session } : {};
  return Notification.insertMany(notifications, options);
}

export async function listUserNotifications(userId, query = {}) {
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 20, maxLimit: 50 });
  const filter = { userId };
  if (query.unreadOnly) {
    filter.isRead = false;
  }

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('restaurantId', 'name slug')
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ userId, isRead: false }),
  ]);

  return {
    notifications,
    unreadCount,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function markNotificationAsRead(notificationId, userId) {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, userId },
    { isRead: true, readAt: new Date() },
    { new: true }
  );

  if (!notification) {
    throw new AppError('Notification not found', 404, 'NOTIFICATION_NOT_FOUND');
  }

  return notification.toJSON();
}

export async function markAllNotificationsAsRead(userId) {
  const result = await Notification.updateMany(
    { userId, isRead: false },
    { isRead: true, readAt: new Date() }
  );
  return { modifiedCount: result.modifiedCount };
}
