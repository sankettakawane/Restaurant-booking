import crypto from 'crypto';
import mongoose from 'mongoose';
import { DateTime } from 'luxon';
import { env } from '../config/env.js';
import { ACTIVE_BOOKING_STATUSES, BOOKING_STATUS } from '../constants/bookingStatus.js';
import { NOTIFICATION_TYPES } from '../constants/notificationTypes.js';
import { ROLES } from '../constants/roles.js';
import { Booking } from '../models/Booking.js';
import { Restaurant } from '../models/Restaurant.js';
import { Table } from '../models/Table.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import {
  computeBookingInstants,
  getOperatingHoursMinutes,
  getLocalDayOfWeek,
} from '../utils/time.js';
import { createNotifications } from './notification.service.js';
import { sendBookingMessages } from './message.service.js';
import { assertRestaurantOwnership } from './restaurant.service.js';

const ALLOWED_OWNER_TRANSITIONS = Object.freeze({
  [BOOKING_STATUS.PENDING]: new Set([BOOKING_STATUS.CANCELLED]),
  [BOOKING_STATUS.CONFIRMED]: new Set([
    BOOKING_STATUS.CANCELLED,
    BOOKING_STATUS.COMPLETED,
    BOOKING_STATUS.NO_SHOW,
  ]),
  [BOOKING_STATUS.CANCELLED]: new Set(),
  [BOOKING_STATUS.COMPLETED]: new Set(),
  [BOOKING_STATUS.NO_SHOW]: new Set(),
});

function generateBookingCode() {
  return `TE-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function createBooking(customerId, payload) {
  const { restaurantId, tableId, bookingDate, startTime, guests, specialRequests } = payload;

  const restaurant = await Restaurant.findOne({ _id: restaurantId, isActive: true }).lean();
  if (!restaurant) {
    throw new AppError('Restaurant not found or currently inactive', 404, 'RESTAURANT_NOT_FOUND');
  }

  const dayOfWeek = getLocalDayOfWeek(bookingDate, restaurant.timezone);
  if (!restaurant.operatingDays.includes(dayOfWeek)) {
    throw new AppError(
      'Restaurant is closed on the selected booking date',
      400,
      'RESTAURANT_CLOSED'
    );
  }

  const { openMinutes, closeMinutes } = getOperatingHoursMinutes(
    restaurant.openingTime,
    restaurant.closingTime
  );

  const instants = computeBookingInstants({
    bookingDate,
    startTime,
    durationMinutes: restaurant.reservationDurationMinutes,
    cancellationCutoffMinutes: restaurant.cancellationCutoffMinutes,
    timezone: restaurant.timezone,
  });

  if (instants.startMinutes < openMinutes || instants.endMinutes > closeMinutes) {
    throw new AppError(
      `Reservation must fall within operating hours (${restaurant.openingTime} - ${restaurant.closingTime})`,
      400,
      'OUTSIDE_OPERATING_HOURS'
    );
  }

  if (instants.startAt <= new Date()) {
    throw new AppError('Cannot create a reservation in the past', 400, 'PAST_BOOKING_NOT_ALLOWED');
  }

  const session = await mongoose.startSession();
  let createdBooking;
  let createdTableNumber;

  try {
    await session.withTransaction(async () => {
      // Acquire a document-level WiredTiger write lock on the target table inside
      // the transaction so concurrent requests for the same table serialize cleanly.
      const table = await Table.findOneAndUpdate(
        { _id: tableId, restaurantId: restaurant._id },
        { $inc: { bookingLockVersion: 1 } },
        { session, new: true }
      );

      if (!table) {
        throw new AppError('Table not found at this restaurant', 404, 'TABLE_NOT_FOUND');
      }

      if (!table.isActive) {
        throw new AppError('Selected table is currently unavailable', 400, 'TABLE_INACTIVE');
      }

      if (table.capacity < guests) {
        throw new AppError(
          `Table ${table.tableNumber} accommodates up to ${table.capacity} guests`,
          400,
          'INSUFFICIENT_TABLE_CAPACITY'
        );
      }
      createdTableNumber = table.tableNumber;

      const overlappingBooking = await Booking.findOne({
        tableId: table._id,
        status: { $in: ACTIVE_BOOKING_STATUSES },
        startAt: { $lt: instants.endAt },
        endAt: { $gt: instants.startAt },
      }).session(session);

      if (overlappingBooking) {
        throw new AppError(
          'Selected table is no longer available for this time slot',
          409,
          'TABLE_UNAVAILABLE'
        );
      }

      const bookingCode = generateBookingCode();
      const [bookingDoc] = await Booking.create(
        [
          {
            bookingCode,
            customerId,
            restaurantId: restaurant._id,
            tableId: table._id,
            bookingDate,
            startTime,
            endTime: instants.endTime,
            startAt: instants.startAt,
            endAt: instants.endAt,
            cancellationDeadlineAt: instants.cancellationDeadlineAt,
            guests,
            specialRequests,
            status: BOOKING_STATUS.CONFIRMED,
          },
        ],
        { session }
      );

      await createNotifications(
        [
          {
            userId: customerId,
            bookingId: bookingDoc._id,
            restaurantId: restaurant._id,
            type: NOTIFICATION_TYPES.BOOKING_CONFIRMED,
            title: 'Reservation Confirmed',
            message: `Your reservation ${bookingCode} at ${restaurant.name} for ${bookingDate} at ${startTime} (Table ${table.tableNumber}) is confirmed.`,
          },
          {
            userId: restaurant.ownerId,
            bookingId: bookingDoc._id,
            restaurantId: restaurant._id,
            type: NOTIFICATION_TYPES.BOOKING_CREATED,
            title: 'New Reservation Confirmed',
            message: `New reservation ${bookingCode} for ${guests} guest(s) on ${bookingDate} at ${startTime} (Table ${table.tableNumber}).`,
          },
        ],
        { session }
      );

      createdBooking = bookingDoc;
    });
  } catch (err) {
    if (err.code === 11000 && err.keyPattern?.tableId && err.keyPattern?.startAt) {
      throw new AppError(
        'Selected table is no longer available for this time slot',
        409,
        'TABLE_UNAVAILABLE'
      );
    }
    throw err;
  } finally {
    await session.endSession();
  }

  const [customer, owner] = await Promise.all([
    User.findById(customerId).select('name email phone').lean(),
    User.findById(restaurant.ownerId).select('name email phone').lean(),
  ]);
  if (!customer?.phone) {
    console.warn(`SMS delivery for booking ${createdBooking.bookingCode} skipped: customer has no phone number; add one under Profile & Security.`);
  } else if (!/^\+[1-9]\d{7,14}$/.test(customer.phone.replace(/[\s()-]/g, ''))) {
    console.warn(`SMS delivery for booking ${createdBooking.bookingCode} may fail: update the customer's number under Profile & Security to international format, e.g. +919876543210.`);
  }
  const hasTwilioSender = env.TWILIO_MESSAGING_SERVICE_SID || env.TWILIO_FROM;
  if (!env.MAIL_HOST || !env.MAIL_FROM || !env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !hasTwilioSender) {
    console.warn(
      'Booking notifications need SMTP (MAIL_HOST, MAIL_FROM) and Twilio (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, plus TWILIO_MESSAGING_SERVICE_SID or a Twilio-owned TWILIO_FROM number).'
    );
  }
  await sendBookingMessages({
    emails: [
      {
        to: owner?.email,
        subject: `New confirmed reservation ${createdBooking.bookingCode}`,
        text: `Hello ${owner?.name || 'Restaurant owner'},\n\nA new reservation has been automatically confirmed.\n\nCustomer: ${customer?.name || 'Customer'} (${customer?.email || 'no email'})\nReservation: ${createdBooking.bookingCode}\nRestaurant: ${restaurant.name}\nDate and time: ${bookingDate} at ${startTime}\nTable: ${createdTableNumber}\nGuests: ${guests}${specialRequests ? `\nSpecial requests: ${specialRequests}` : ''}`,
      },
      {
        to: customer?.email,
        subject: `Reservation confirmed: ${restaurant.name}`,
        text: `Hello ${customer?.name || 'there'},\n\nYour reservation is confirmed.\n\nConfirmation: ${createdBooking.bookingCode}\nRestaurant: ${restaurant.name}\nDate and time: ${bookingDate} at ${startTime}\nTable: ${createdTableNumber}\nGuests: ${guests}${specialRequests ? `\nSpecial requests: ${specialRequests}` : ''}`,
      },
    ],
    sms: [
      {
        to: customer?.phone,
        body: `TableEase: Your reservation at ${restaurant.name} on ${bookingDate} at ${startTime} is confirmed. Code: ${createdBooking.bookingCode}.`,
      },
      {
        to: owner?.phone,
        body: `TableEase: New reservation ${createdBooking.bookingCode} at ${restaurant.name} for ${customer?.name || 'a customer'} on ${bookingDate} at ${startTime}, Table ${createdTableNumber}, ${guests} guest(s).`,
      },
    ],
    context: `booking ${createdBooking.bookingCode}`,
  });

  return Booking.findById(createdBooking._id)
    .populate('restaurantId', 'name slug address phone images timezone cancellationCutoffMinutes')
    .populate('tableId', 'tableNumber capacity tableType')
    .lean();
}

export async function listCustomerBookings(customerId, query = {}) {
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 10, maxLimit: 50 });
  const now = new Date();
  const filter = { customerId };
  let sort = { startAt: -1 };

  if (query.tab === 'upcoming') {
    filter.status = { $in: ACTIVE_BOOKING_STATUSES };
    filter.endAt = { $gte: now };
    sort = { startAt: 1 };
  } else if (query.tab === 'past') {
    filter.$or = [
      { status: { $in: [BOOKING_STATUS.COMPLETED, BOOKING_STATUS.NO_SHOW] } },
      { status: { $in: ACTIVE_BOOKING_STATUSES }, endAt: { $lt: now } },
    ];
    sort = { startAt: -1 };
  } else if (query.tab === 'cancelled') {
    filter.status = BOOKING_STATUS.CANCELLED;
    sort = { updatedAt: -1 };
  }

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate('restaurantId', 'name slug address phone images timezone cancellationCutoffMinutes')
      .populate('tableId', 'tableNumber capacity tableType')
      .lean(),
    Booking.countDocuments(filter),
  ]);

  return {
    bookings,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function getBookingById(bookingId, user) {
  const booking = await Booking.findById(bookingId)
    .populate('restaurantId', 'name slug ownerId address phone images timezone cancellationCutoffMinutes')
    .populate('tableId', 'tableNumber capacity tableType')
    .populate('customerId', 'name email phone');

  if (!booking) {
    throw new AppError('Reservation not found', 404, 'BOOKING_NOT_FOUND');
  }

  const isCustomer = booking.customerId._id.toString() === user.id;
  const isOwner = booking.restaurantId.ownerId.toString() === user.id;
  const isAdmin = user.role === ROLES.SUPER_ADMIN;

  if (!isCustomer && !isOwner && !isAdmin) {
    throw new AppError('You do not have access to this reservation', 403, 'FORBIDDEN');
  }

  return booking.toJSON();
}

export async function cancelCustomerBooking(bookingId, userId, reason = '') {
  const booking = await Booking.findById(bookingId)
    .populate('restaurantId', 'name ownerId')
    .populate('tableId', 'tableNumber');

  if (!booking) {
    throw new AppError('Reservation not found', 404, 'BOOKING_NOT_FOUND');
  }

  if (booking.customerId.toString() !== userId) {
    throw new AppError('You can only cancel your own reservations', 403, 'FORBIDDEN');
  }

  if (!ACTIVE_BOOKING_STATUSES.includes(booking.status)) {
    throw new AppError(
      `Cannot cancel a reservation with status ${booking.status}`,
      400,
      'INVALID_BOOKING_STATUS'
    );
  }

  if (new Date() > booking.cancellationDeadlineAt) {
    throw new AppError(
      'Cancellation deadline has passed for this reservation',
      400,
      'CANCELLATION_DEADLINE_PASSED'
    );
  }

  booking.status = BOOKING_STATUS.CANCELLED;
  booking.cancelledBy = userId;
  booking.cancellationReason = reason || 'Cancelled by customer';
  await booking.save();

  await createNotifications([
    {
      userId,
      bookingId: booking._id,
      restaurantId: booking.restaurantId._id,
      type: NOTIFICATION_TYPES.BOOKING_CANCELLED,
      title: 'Reservation Cancelled',
      message: `Your reservation ${booking.bookingCode} at ${booking.restaurantId.name} on ${booking.bookingDate} at ${booking.startTime} has been cancelled.`,
    },
    {
      userId: booking.restaurantId.ownerId,
      bookingId: booking._id,
      restaurantId: booking.restaurantId._id,
      type: NOTIFICATION_TYPES.BOOKING_CANCELLED,
      title: 'Customer Cancelled Reservation',
      message: `Reservation ${booking.bookingCode} (Table ${booking.tableId.tableNumber}) on ${booking.bookingDate} at ${booking.startTime} was cancelled by the customer.`,
    },
  ]);

  const customer = await User.findById(userId).select('name email phone').lean();
  const owner = await User.findById(booking.restaurantId.ownerId).select('name email').lean();
  await sendBookingMessages({
    emails: [
      {
        to: customer?.email,
        subject: `Reservation cancelled: ${booking.restaurantId.name}`,
        text: `Hello ${customer?.name || 'there'},\n\nYour reservation ${booking.bookingCode} at ${booking.restaurantId.name} on ${booking.bookingDate} at ${booking.startTime} has been cancelled.${reason ? `\nReason: ${reason}` : ''}`,
      },
      {
        to: owner?.email,
        subject: `Reservation ${booking.bookingCode} was cancelled`,
        text: `Hello ${owner?.name || 'Restaurant owner'},\n\nCustomer ${customer?.name || 'A customer'} cancelled reservation ${booking.bookingCode} at ${booking.restaurantId.name} on ${booking.bookingDate} at ${booking.startTime} (Table ${booking.tableId.tableNumber}).${reason ? `\nReason: ${reason}` : ''}`,
      },
    ],
    sms: [
      {
        to: customer?.phone,
        body: `TableEase: Your reservation ${booking.bookingCode} at ${booking.restaurantId.name} on ${booking.bookingDate} at ${booking.startTime} has been cancelled.${reason ? ` Reason: ${reason}` : ''}`,
      },
      {
        to: owner?.phone,
        body: `TableEase: Customer ${customer?.name || ''} cancelled reservation ${booking.bookingCode} at ${booking.restaurantId.name} on ${booking.bookingDate} at ${booking.startTime}.${reason ? ` Reason: ${reason}` : ''}`,
      },
    ],
    context: `cancellation of booking ${booking.bookingCode}`,
  });

  return Booking.findById(booking._id)
    .populate('restaurantId', 'name slug address phone images timezone cancellationCutoffMinutes')
    .populate('tableId', 'tableNumber capacity tableType')
    .lean();
}

export async function listRestaurantBookings(restaurantId, user, query = {}) {
  const restaurant = await assertRestaurantOwnership(restaurantId, user);
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 15, maxLimit: 100 });

  const filter = { restaurantId: restaurant._id };
  if (query.date) {
    filter.bookingDate = query.date;
  }
  if (query.status) {
    filter.status = query.status;
  }

  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), 'i');
    const matchingCustomers = await User.find({
      $or: [{ name: searchRegex }, { email: searchRegex }],
    })
      .select('_id')
      .lean();
    const customerIds = matchingCustomers.map((u) => u._id);

    filter.$or = [{ bookingCode: searchRegex }, { customerId: { $in: customerIds } }];
  }

  const todayLocal = DateTime.now().setZone(restaurant.timezone).toFormat('yyyy-MM-dd');

  const [bookings, total, statusCounts, todaysBookings, activeTablesCount, upcomingBookings] =
    await Promise.all([
      Booking.find(filter)
        .sort({ startAt: 1 })
        .skip(skip)
        .limit(limit)
        .populate('customerId', 'name email phone')
        .populate('tableId', 'tableNumber capacity tableType')
        .lean(),
      Booking.countDocuments(filter),
      Booking.aggregate([
        { $match: { restaurantId: restaurant._id } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Booking.countDocuments({ restaurantId: restaurant._id, bookingDate: todayLocal }),
      Table.countDocuments({ restaurantId: restaurant._id, isActive: true }),
      Booking.find({
        restaurantId: restaurant._id,
        status: { $in: ACTIVE_BOOKING_STATUSES },
        endAt: { $gte: new Date() },
      })
        .sort({ startAt: 1 })
        .limit(5)
        .populate('customerId', 'name email phone')
        .populate('tableId', 'tableNumber capacity tableType')
        .lean(),
    ]);

  const countsByStatus = statusCounts.reduce((acc, row) => {
    acc[row._id] = row.count;
    return acc;
  }, {});

  const totalBookings = Object.values(countsByStatus).reduce((sum, n) => sum + n, 0);

  return {
    bookings,
    upcomingBookings,
    stats: {
      totalBookings,
      todaysBookings,
      pendingBookings: countsByStatus[BOOKING_STATUS.PENDING] || 0,
      confirmedBookings: countsByStatus[BOOKING_STATUS.CONFIRMED] || 0,
      cancelledBookings: countsByStatus[BOOKING_STATUS.CANCELLED] || 0,
      completedBookings: countsByStatus[BOOKING_STATUS.COMPLETED] || 0,
      noShowBookings: countsByStatus[BOOKING_STATUS.NO_SHOW] || 0,
      availableTables: activeTablesCount,
    },
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function getRestaurantBookingCalendar(restaurantId, user, month) {
  const restaurant = await assertRestaurantOwnership(restaurantId, user);
  const rows = await Booking.aggregate([
    {
      $match: {
        restaurantId: restaurant._id,
        bookingDate: { $regex: new RegExp(`^${escapeRegex(month)}-`) },
      },
    },
    {
      $group: {
        _id: { bookingDate: '$bookingDate', status: '$status' },
        count: { $sum: 1 },
      },
    },
    { $sort: { '_id.bookingDate': 1 } },
  ]);

  const byDate = {};
  for (const row of rows) {
    const date = row._id.bookingDate;
    if (!byDate[date]) {
      byDate[date] = { date, total: 0, PENDING: 0, CONFIRMED: 0, CANCELLED: 0, COMPLETED: 0, NO_SHOW: 0 };
    }
    byDate[date][row._id.status] = row.count;
    byDate[date].total += row.count;
  }

  return { month, days: Object.values(byDate) };
}

export async function listRestaurantCustomers(restaurantId, user, query = {}) {
  await assertRestaurantOwnership(restaurantId, user);
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 20, maxLimit: 100 });
  const search = query.search?.trim();
  const pipeline = [
    { $match: { restaurantId: new mongoose.Types.ObjectId(restaurantId) } },
    {
      $group: {
        _id: '$customerId',
        totalBookings: { $sum: 1 },
        lastBookingAt: { $max: '$startAt' },
        upcomingBookings: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $in: ['$status', ACTIVE_BOOKING_STATUSES] },
                  { $gte: ['$endAt', new Date()] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
    {
      $lookup: {
        from: 'users',
        let: { customerId: '$_id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$_id', '$$customerId'] } } },
          { $project: { name: 1, email: 1, phone: 1, isActive: 1, createdAt: 1 } },
        ],
        as: 'customer',
      },
    },
    { $unwind: '$customer' },
  ];

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    pipeline.push({
      $match: {
        $or: [
          { 'customer.name': regex },
          { 'customer.email': regex },
          { 'customer.phone': regex },
        ],
      },
    });
  }

  pipeline.push(
    { $sort: { lastBookingAt: -1, 'customer.name': 1 } },
    {
      $facet: {
        customers: [
          { $skip: skip },
          { $limit: limit },
          {
            $project: {
              _id: '$customer._id',
              name: '$customer.name',
              email: '$customer.email',
              phone: '$customer.phone',
              isActive: '$customer.isActive',
              customerSince: '$customer.createdAt',
              totalBookings: 1,
              upcomingBookings: 1,
              lastBookingAt: 1,
            },
          },
        ],
        total: [{ $count: 'count' }],
      },
    }
  );

  const [result] = await Booking.aggregate(pipeline);
  const total = result?.total?.[0]?.count || 0;
  return {
    customers: result?.customers || [],
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function updateBookingStatusByOwner(bookingId, user, { status, reason = '' }) {
  const booking = await Booking.findById(bookingId)
    .populate('restaurantId', 'name ownerId')
    .populate('tableId', 'tableNumber');

  if (!booking) {
    throw new AppError('Reservation not found', 404, 'BOOKING_NOT_FOUND');
  }

  await assertRestaurantOwnership(booking.restaurantId._id, user);

  const allowedNext = ALLOWED_OWNER_TRANSITIONS[booking.status];
  if (!allowedNext || !allowedNext.has(status)) {
    throw new AppError(
      `Invalid status transition from ${booking.status} to ${status}`,
      400,
      'INVALID_STATUS_TRANSITION'
    );
  }

  booking.status = status;
  if (status === BOOKING_STATUS.CANCELLED) {
    booking.cancelledBy = user.id;
    booking.cancellationReason = reason || 'Rejected/cancelled by restaurant';
  }
  await booking.save();

  let notifType = NOTIFICATION_TYPES.BOOKING_STATUS_CHANGED;
  let title = 'Reservation Status Updated';
  let message = `Your reservation ${booking.bookingCode} at ${booking.restaurantId.name} is now ${status}.`;

  if (status === BOOKING_STATUS.CONFIRMED) {
    notifType = NOTIFICATION_TYPES.BOOKING_CONFIRMED;
    title = 'Reservation Confirmed';
    message = `Great news! Your reservation ${booking.bookingCode} at ${booking.restaurantId.name} for ${booking.bookingDate} at ${booking.startTime} (Table ${booking.tableId.tableNumber}) has been confirmed.`;
  } else if (status === BOOKING_STATUS.CANCELLED) {
    notifType = NOTIFICATION_TYPES.BOOKING_CANCELLED;
    title = 'Reservation Cancelled';
    message = `Your reservation ${booking.bookingCode} at ${booking.restaurantId.name} for ${booking.bookingDate} at ${booking.startTime} was cancelled by the restaurant.${reason ? ` Reason: ${reason}` : ''}`;
  }

  await createNotifications([
    {
      userId: booking.customerId,
      bookingId: booking._id,
      restaurantId: booking.restaurantId._id,
      type: notifType,
      title,
      message,
    },
  ]);

  if ([BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.CANCELLED].includes(status)) {
    const [customer, owner] = await Promise.all([
      User.findById(booking.customerId).select('name email phone').lean(),
      User.findById(booking.restaurantId.ownerId).select('name email phone').lean(),
    ]);
    if (!customer?.phone) {
      console.warn(`SMS delivery for booking ${booking.bookingCode} skipped: customer has no phone number; add one under Profile & Security.`);
    } else if (!/^\+[1-9]\d{7,14}$/.test(customer.phone.replace(/[\s()-]/g, ''))) {
      console.warn(`SMS delivery for booking ${booking.bookingCode} may fail: update the customer's number under Profile & Security to international format, e.g. +919876543210.`);
    }
    await sendBookingMessages({
      emails: [
        {
          to: customer?.email,
          subject: `Reservation ${status.toLowerCase()}: ${booking.restaurantId.name}`,
          text: `Hello ${customer?.name || 'there'},\n\nYour reservation ${booking.bookingCode} at ${booking.restaurantId.name} on ${booking.bookingDate} at ${booking.startTime} is now ${status.toLowerCase()}.${status === BOOKING_STATUS.CANCELLED && reason ? `\nReason: ${reason}` : ''}`,
        },
        ...(status === BOOKING_STATUS.CANCELLED
          ? [{
              to: owner?.email,
              subject: `Reservation cancelled: ${booking.bookingCode}`,
              text: `Hello ${owner?.name || 'Restaurant owner'},\n\nYou cancelled reservation ${booking.bookingCode} at ${booking.restaurantId.name} for ${customer?.name || 'the customer'} on ${booking.bookingDate} at ${booking.startTime} (Table ${booking.tableId.tableNumber}).${reason ? `\nReason: ${reason}` : ''}`,
            }]
          : []),
      ],
      sms: [
        {
          to: customer?.phone,
          body: `TableEase: Your reservation ${booking.bookingCode} at ${booking.restaurantId.name} on ${booking.bookingDate} at ${booking.startTime} is now ${status.toLowerCase()}.${status === BOOKING_STATUS.CANCELLED && reason ? ` Reason: ${reason}` : ''}`,
        },
        ...(status === BOOKING_STATUS.CANCELLED
          ? [{
              to: owner?.phone,
              body: `TableEase: You cancelled reservation ${booking.bookingCode} at ${booking.restaurantId.name} for ${customer?.name || 'the customer'} on ${booking.bookingDate} at ${booking.startTime}.${reason ? ` Reason: ${reason}` : ''}`,
            }]
          : []),
      ],
      context: `${status.toLowerCase()} status update for booking ${booking.bookingCode}`,
    });
  }

  return Booking.findById(booking._id)
    .populate('customerId', 'name email phone')
    .populate('tableId', 'tableNumber capacity tableType')
    .populate('restaurantId', 'name slug address phone timezone')
    .lean();
}
