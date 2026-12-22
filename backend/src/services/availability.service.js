import { ACTIVE_BOOKING_STATUSES } from '../constants/bookingStatus.js';
import { Booking } from '../models/Booking.js';
import { Restaurant } from '../models/Restaurant.js';
import { Table } from '../models/Table.js';
import { AppError } from '../utils/AppError.js';
import {
  computeBookingInstants,
  generateCandidateStartTimes,
  getLocalDayOfWeek,
} from '../utils/time.js';

export async function getRestaurantAvailability({ restaurantId, date, guests }) {
  const restaurant = await Restaurant.findOne({ _id: restaurantId, isActive: true }).lean();
  if (!restaurant) {
    throw new AppError('Restaurant not found or currently inactive', 404, 'RESTAURANT_NOT_FOUND');
  }

  const dayOfWeek = getLocalDayOfWeek(date, restaurant.timezone);
  if (!restaurant.operatingDays.includes(dayOfWeek)) {
    return {
      restaurant: {
        _id: restaurant._id,
        name: restaurant.name,
        timezone: restaurant.timezone,
        openingTime: restaurant.openingTime,
        closingTime: restaurant.closingTime,
        reservationDurationMinutes: restaurant.reservationDurationMinutes,
        cancellationCutoffMinutes: restaurant.cancellationCutoffMinutes,
      },
      date,
      guests,
      isOpen: false,
      reason: 'Restaurant is closed on the selected date.',
      slots: [],
    };
  }

  const eligibleTables = await Table.find({
    restaurantId: restaurant._id,
    isActive: true,
    capacity: { $gte: guests },
  })
    .sort({ capacity: 1, tableNumber: 1 })
    .lean();

  if (eligibleTables.length === 0) {
    return {
      restaurant: {
        _id: restaurant._id,
        name: restaurant.name,
        timezone: restaurant.timezone,
        openingTime: restaurant.openingTime,
        closingTime: restaurant.closingTime,
        reservationDurationMinutes: restaurant.reservationDurationMinutes,
        cancellationCutoffMinutes: restaurant.cancellationCutoffMinutes,
      },
      date,
      guests,
      isOpen: true,
      reason: 'No tables can accommodate the requested party size.',
      slots: [],
    };
  }

  const candidateStartTimes = generateCandidateStartTimes({
    openingTime: restaurant.openingTime,
    closingTime: restaurant.closingTime,
    durationMinutes: restaurant.reservationDurationMinutes,
    intervalMinutes: restaurant.slotIntervalMinutes,
  });

  const now = new Date();
  const futureSlots = [];

  for (const startTime of candidateStartTimes) {
    const instants = computeBookingInstants({
      bookingDate: date,
      startTime,
      durationMinutes: restaurant.reservationDurationMinutes,
      cancellationCutoffMinutes: restaurant.cancellationCutoffMinutes,
      timezone: restaurant.timezone,
    });

    if (instants.startAt > now) {
      futureSlots.push({
        startTime,
        endTime: instants.endTime,
        startAt: instants.startAt,
        endAt: instants.endAt,
      });
    }
  }

  if (futureSlots.length === 0) {
    return {
      restaurant: {
        _id: restaurant._id,
        name: restaurant.name,
        timezone: restaurant.timezone,
        openingTime: restaurant.openingTime,
        closingTime: restaurant.closingTime,
        reservationDurationMinutes: restaurant.reservationDurationMinutes,
        cancellationCutoffMinutes: restaurant.cancellationCutoffMinutes,
      },
      date,
      guests,
      isOpen: true,
      slots: [],
    };
  }

  const minStartAt = futureSlots[0].startAt;
  const maxEndAt = futureSlots[futureSlots.length - 1].endAt;
  const tableIds = eligibleTables.map((t) => t._id);

  // Single query to fetch all active overlapping bookings for the day window
  const existingBookings = await Booking.find({
    restaurantId: restaurant._id,
    tableId: { $in: tableIds },
    status: { $in: ACTIVE_BOOKING_STATUSES },
    startAt: { $lt: maxEndAt },
    endAt: { $gt: minStartAt },
  })
    .select('tableId startAt endAt')
    .lean();

  const slots = [];
  for (const slot of futureSlots) {
    const availableTables = eligibleTables.filter((table) => {
      const tableIdStr = table._id.toString();
      const hasOverlap = existingBookings.some(
        (b) =>
          b.tableId.toString() === tableIdStr &&
          b.startAt < slot.endAt &&
          b.endAt > slot.startAt
      );
      return !hasOverlap;
    });

    if (availableTables.length > 0) {
      slots.push({
        startTime: slot.startTime,
        endTime: slot.endTime,
        startAt: slot.startAt,
        endAt: slot.endAt,
        availableTables: availableTables.map((t) => ({
          _id: t._id,
          tableNumber: t.tableNumber,
          capacity: t.capacity,
          tableType: t.tableType,
        })),
      });
    }
  }

  return {
    restaurant: {
      _id: restaurant._id,
      name: restaurant.name,
      timezone: restaurant.timezone,
      openingTime: restaurant.openingTime,
      closingTime: restaurant.closingTime,
      reservationDurationMinutes: restaurant.reservationDurationMinutes,
      cancellationCutoffMinutes: restaurant.cancellationCutoffMinutes,
    },
    date,
    guests,
    isOpen: true,
    slots,
  };
}
