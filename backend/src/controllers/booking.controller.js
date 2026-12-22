import * as bookingService from '../services/booking.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const create = asyncHandler(async (req, res) => {
  const booking = await bookingService.createBooking(req.user.id, req.body);
  return sendSuccess(res, { booking }, 201);
});

export const listMine = asyncHandler(async (req, res) => {
  const { bookings, meta } = await bookingService.listCustomerBookings(req.user.id, req.query);
  return sendSuccess(res, { bookings }, 200, meta);
});

export const getById = asyncHandler(async (req, res) => {
  const booking = await bookingService.getBookingById(req.params.id, req.user);
  return sendSuccess(res, { booking }, 200);
});

export const cancelByCustomer = asyncHandler(async (req, res) => {
  const booking = await bookingService.cancelCustomerBooking(
    req.params.id,
    req.user.id,
    req.body?.reason
  );
  return sendSuccess(res, { booking }, 200);
});

export const listByRestaurant = asyncHandler(async (req, res) => {
  const { bookings, upcomingBookings, stats, meta } = await bookingService.listRestaurantBookings(
    req.params.restaurantId,
    req.user,
    req.query
  );
  return sendSuccess(res, { bookings, upcomingBookings, stats }, 200, meta);
});

export const getCalendar = asyncHandler(async (req, res) => {
  const calendar = await bookingService.getRestaurantBookingCalendar(
    req.params.restaurantId,
    req.user,
    req.query.month
  );
  return sendSuccess(res, calendar, 200);
});

export const listRestaurantCustomers = asyncHandler(async (req, res) => {
  const result = await bookingService.listRestaurantCustomers(
    req.params.restaurantId,
    req.user,
    req.query
  );
  return sendSuccess(res, { customers: result.customers }, 200, result.meta);
});

export const updateStatus = asyncHandler(async (req, res) => {
  const booking = await bookingService.updateBookingStatusByOwner(
    req.params.id,
    req.user,
    req.body
  );
  return sendSuccess(res, { booking }, 200);
});
