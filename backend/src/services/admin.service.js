import { BOOKING_STATUS } from '../constants/bookingStatus.js';
import { ROLES } from '../constants/roles.js';
import { Booking } from '../models/Booking.js';
import { Restaurant } from '../models/Restaurant.js';
import { Table } from '../models/Table.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function getPlatformStats() {
  const startOfDayUtc = new Date();
  startOfDayUtc.setUTCHours(0, 0, 0, 0);

  const [
    userRoleCounts,
    totalRestaurants,
    activeRestaurants,
    totalTables,
    bookingStatusCounts,
    bookingsCreatedToday,
    topRestaurantsRaw,
  ] = await Promise.all([
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    Restaurant.countDocuments(),
    Restaurant.countDocuments({ isActive: true }),
    Table.countDocuments(),
    Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Booking.countDocuments({ createdAt: { $gte: startOfDayUtc } }),
    Booking.aggregate([
      { $group: { _id: '$restaurantId', totalBookings: { $sum: 1 } } },
      { $sort: { totalBookings: -1 } },
      { $limit: 5 },
      {
        $lookup: {
          from: 'restaurants',
          localField: '_id',
          foreignField: '_id',
          as: 'restaurant',
        },
      },
      { $unwind: '$restaurant' },
      {
        $project: {
          _id: '$restaurant._id',
          name: '$restaurant.name',
          city: '$restaurant.address.city',
          isActive: '$restaurant.isActive',
          totalBookings: 1,
        },
      },
    ]),
  ]);

  const usersByRole = userRoleCounts.reduce((acc, row) => {
    acc[row._id] = row.count;
    return acc;
  }, {});

  const bookingsByStatus = bookingStatusCounts.reduce((acc, row) => {
    acc[row._id] = row.count;
    return acc;
  }, {});

  const totalUsers = Object.values(usersByRole).reduce((sum, n) => sum + n, 0);
  const totalBookings = Object.values(bookingsByStatus).reduce((sum, n) => sum + n, 0);

  return {
    users: {
      total: totalUsers,
      customers: usersByRole[ROLES.CUSTOMER] || 0,
      owners: usersByRole[ROLES.OWNER] || 0,
      superAdmins: usersByRole[ROLES.SUPER_ADMIN] || 0,
    },
    restaurants: {
      total: totalRestaurants,
      active: activeRestaurants,
      inactive: totalRestaurants - activeRestaurants,
      totalTables,
    },
    bookings: {
      total: totalBookings,
      createdToday: bookingsCreatedToday,
      pending: bookingsByStatus[BOOKING_STATUS.PENDING] || 0,
      confirmed: bookingsByStatus[BOOKING_STATUS.CONFIRMED] || 0,
      cancelled: bookingsByStatus[BOOKING_STATUS.CANCELLED] || 0,
      completed: bookingsByStatus[BOOKING_STATUS.COMPLETED] || 0,
      noShow: bookingsByStatus[BOOKING_STATUS.NO_SHOW] || 0,
    },
    topRestaurants: topRestaurantsRaw,
  };
}

export async function listUsers(query = {}) {
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 20, maxLimit: 100 });
  const filter = {};

  if (query.role) {
    filter.role = query.role;
  }
  if (query.isActive !== undefined) {
    filter.isActive = query.isActive;
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: regex }, { email: regex }];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);

  return {
    users,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function updateUserStatus(targetUserId, actingAdminId, isActive) {
  if (targetUserId === actingAdminId && !isActive) {
    throw new AppError('You cannot deactivate your own admin account', 400, 'SELF_ACTION_BLOCKED');
  }

  const update = { isActive };
  if (!isActive) {
    update.$inc = { tokenVersion: 1 };
  }

  const user = await User.findByIdAndUpdate(targetUserId, update, { new: true });
  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  return user.toJSON();
}

export async function updateUserRole(targetUserId, actingAdminId, role) {
  if (targetUserId === actingAdminId && role !== ROLES.SUPER_ADMIN) {
    throw new AppError('You cannot demote your own admin account', 400, 'SELF_ACTION_BLOCKED');
  }

  const user = await User.findByIdAndUpdate(
    targetUserId,
    { role, $inc: { tokenVersion: 1 } },
    { new: true, runValidators: true }
  );
  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  return user.toJSON();
}

export async function listAllRestaurants(query = {}) {
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 20, maxLimit: 100 });
  const filter = {};

  if (query.isActive !== undefined) {
    filter.isActive = query.isActive;
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: regex }, { 'address.city': regex }, { cuisineTypes: regex }];
  }

  const [restaurants, total] = await Promise.all([
    Restaurant.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('ownerId', 'name email')
      .lean(),
    Restaurant.countDocuments(filter),
  ]);

  const restaurantIds = restaurants.map((r) => r._id);
  const bookingCounts = await Booking.aggregate([
    { $match: { restaurantId: { $in: restaurantIds } } },
    { $group: { _id: '$restaurantId', count: { $sum: 1 } } },
  ]);
  const countsMap = new Map(bookingCounts.map((b) => [b._id.toString(), b.count]));

  const enriched = restaurants.map((r) => ({
    ...r,
    totalBookings: countsMap.get(r._id.toString()) || 0,
  }));

  return {
    restaurants: enriched,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function setRestaurantStatusByAdmin(restaurantId, isActive) {
  const restaurant = await Restaurant.findByIdAndUpdate(
    restaurantId,
    { isActive },
    { new: true }
  ).populate('ownerId', 'name email');

  if (!restaurant) {
    throw new AppError('Restaurant not found', 404, 'RESTAURANT_NOT_FOUND');
  }

  return restaurant.toJSON();
}
