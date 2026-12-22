import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { DateTime } from 'luxon';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';
import { createApp } from '../src/app.js';
import { ROLES } from '../src/constants/roles.js';
import { BOOKING_STATUS, TABLE_TYPES } from '../src/constants/bookingStatus.js';
import { Booking } from '../src/models/Booking.js';

function getFutureOperatingDate(operatingDays = [0, 1, 2, 3, 4, 5, 6], daysAhead = 7) {
  let dt = DateTime.now().setZone('America/New_York').plus({ days: daysAhead });
  while (!operatingDays.includes(dt.weekday % 7)) {
    dt = dt.plus({ days: 1 });
  }
  return dt.toFormat('yyyy-MM-dd');
}

async function setupRestaurantWithTable(app, restaurantOverrides = {}) {
  const ownerReg = await request(app).post('/api/v1/auth/register').send({
    name: 'Chef Owner',
    email: `owner-${Date.now()}-${Math.random()}@test.com`,
    password: 'Password123',
    role: ROLES.OWNER,
  });
  const ownerToken = ownerReg.body.data.token;

  const restRes = await request(app)
    .post('/api/v1/restaurants')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({
      name: 'Bistro Lumiere',
      description: 'Seasonal French dining with local ingredients.',
      cuisineTypes: ['French'],
      priceRange: '$$$',
      address: {
        street: '55 Crosby St',
        city: 'New York',
        state: 'NY',
        postalCode: '10012',
        country: 'USA',
      },
      phone: '212-555-0188',
      timezone: 'America/New_York',
      operatingDays: [1, 2, 3, 4, 5, 6], // Mon-Sat (closed Sun = 0)
      openingTime: '12:00',
      closingTime: '22:00',
      reservationDurationMinutes: 90,
      slotIntervalMinutes: 30,
      cancellationCutoffMinutes: 120,
      ...restaurantOverrides,
    });
  const restaurant = restRes.body.data.restaurant;

  const tableRes = await request(app)
    .post(`/api/v1/restaurants/${restaurant._id}/tables`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ tableNumber: 'T1', capacity: 4, tableType: TABLE_TYPES.INDOOR });
  const table = tableRes.body.data.table;

  const custReg = await request(app).post('/api/v1/auth/register').send({
    name: 'Diner One',
    email: `diner-${Date.now()}-${Math.random()}@test.com`,
    password: 'Password123',
    role: ROLES.CUSTOMER,
  });
  const customerToken = custReg.body.data.token;

  return { ownerToken, customerToken, restaurant, table };
}

describe('Phase 4: Availability, Booking Business Logic & Notifications', () => {
  const app = createApp();

  beforeAll(async () => {
    await setupTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  it('calculates availability, rejects closed days, prevents overlaps, and frees cancelled slots', async () => {
    const { customerToken, restaurant, table } = await setupRestaurantWithTable(app);
    const openDate = getFutureOperatingDate([1, 2, 3, 4, 5, 6], 7);
    const closedSunday = getFutureOperatingDate([0], 7);

    const closedRes = await request(app).get(
      `/api/v1/restaurants/${restaurant._id}/availability?date=${closedSunday}&guests=2`
    );
    expect(closedRes.status).toBe(200);
    expect(closedRes.body.data.isOpen).toBe(false);
    expect(closedRes.body.data.slots).toHaveLength(0);

    const openRes = await request(app).get(
      `/api/v1/restaurants/${restaurant._id}/availability?date=${openDate}&guests=2`
    );
    expect(openRes.status).toBe(200);
    expect(openRes.body.data.isOpen).toBe(true);
    expect(openRes.body.data.slots.length).toBeGreaterThan(0);

    // Book 18:00 (runs 18:00 - 19:30)
    const createRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        restaurantId: restaurant._id,
        tableId: table._id,
        bookingDate: openDate,
        startTime: '18:00',
        guests: 2,
        specialRequests: 'Window if possible',
      });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.data.booking._id;
    expect(createRes.body.data.booking.status).toBe(BOOKING_STATUS.CONFIRMED);
    expect(createRes.body.data.booking.endTime).toBe('19:30');

    // Partially overlapping booking at 19:00 (19:00 - 20:30) must fail with 409
    const overlapRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        restaurantId: restaurant._id,
        tableId: table._id,
        bookingDate: openDate,
        startTime: '19:00',
        guests: 2,
      });
    expect(overlapRes.status).toBe(409);
    expect(overlapRes.body.error.code).toBe('TABLE_UNAVAILABLE');

    // Non-overlapping booking at 19:30 (19:30 - 21:00) succeeds
    const adjacentRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        restaurantId: restaurant._id,
        tableId: table._id,
        bookingDate: openDate,
        startTime: '19:30',
        guests: 2,
      });
    expect(adjacentRes.status).toBe(201);

    // Cancel first booking -> frees 18:00 slot
    const cancelRes = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'Plans changed' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.booking.status).toBe(BOOKING_STATUS.CANCELLED);

    // Re-booking 18:00 now succeeds because cancelled bookings do not block availability
    const rebookRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        restaurantId: restaurant._id,
        tableId: table._id,
        bookingDate: openDate,
        startTime: '18:00',
        guests: 2,
      });
    expect(rebookRes.status).toBe(201);
  });

  it('rejects insufficient capacity, outside operating hours, past bookings, and expired cancellation deadlines', async () => {
    const { customerToken, restaurant, table } = await setupRestaurantWithTable(app);
    const openDate = getFutureOperatingDate([1, 2, 3, 4, 5, 6], 7);
    const pastDate = DateTime.now().minus({ days: 2 }).toFormat('yyyy-MM-dd');

    // Over capacity
    const capRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        restaurantId: restaurant._id,
        tableId: table._id,
        bookingDate: openDate,
        startTime: '18:00',
        guests: 6,
      });
    expect(capRes.status).toBe(400);
    expect(capRes.body.error.code).toBe('INSUFFICIENT_TABLE_CAPACITY');

    // Outside operating hours (21:00 + 90m = 22:30 > 22:00 closing)
    const hoursRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        restaurantId: restaurant._id,
        tableId: table._id,
        bookingDate: openDate,
        startTime: '21:00',
        guests: 2,
      });
    expect(hoursRes.status).toBe(400);
    expect(hoursRes.body.error.code).toBe('OUTSIDE_OPERATING_HOURS');

    // Past booking
    const pastRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        restaurantId: restaurant._id,
        tableId: table._id,
        bookingDate: pastDate,
        startTime: '18:00',
        guests: 2,
      });
    expect(pastRes.status).toBe(400);
    expect(pastRes.body.error.code).toBe('PAST_BOOKING_NOT_ALLOWED');

    // Cancellation deadline passed
    const bookingRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        restaurantId: restaurant._id,
        tableId: table._id,
        bookingDate: openDate,
        startTime: '18:00',
        guests: 2,
      });
    const bookingId = bookingRes.body.data.booking._id;
    await Booking.findByIdAndUpdate(bookingId, {
      cancellationDeadlineAt: new Date(Date.now() - 60 * 1000),
    });

    const lateCancel = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({});
    expect(lateCancel.status).toBe(400);
    expect(lateCancel.body.error.code).toBe('CANCELLATION_DEADLINE_PASSED');
  });

  it('supports reservations ending exactly at midnight', async () => {
    const { customerToken, restaurant, table } = await setupRestaurantWithTable(app, {
      openingTime: '10:00',
      closingTime: '00:00',
    });
    const openDate = getFutureOperatingDate([1, 2, 3, 4, 5, 6], 7);

    const availability = await request(app).get(
      `/api/v1/restaurants/${restaurant._id}/availability?date=${openDate}&guests=2`
    );
    expect(availability.status).toBe(200);
    expect(availability.body.data.slots.at(-1)).toMatchObject({
      startTime: '22:30',
      endTime: '00:00',
    });

    const booking = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        restaurantId: restaurant._id,
        tableId: table._id,
        bookingDate: openDate,
        startTime: '22:30',
        guests: 2,
      });
    expect(booking.status).toBe(201);
    expect(booking.body.data.booking.endTime).toBe('00:00');
  });

  it('supports owner status transitions, analytics, and in-app notifications', async () => {
    const { ownerToken, customerToken, restaurant, table } = await setupRestaurantWithTable(app);
    const openDate = getFutureOperatingDate([1, 2, 3, 4, 5, 6], 7);

    const createRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        restaurantId: restaurant._id,
        tableId: table._id,
        bookingDate: openDate,
        startTime: '18:00',
        guests: 2,
      });
    const bookingId = createRes.body.data.booking._id;

    // Customer cannot view owner dashboard bookings
    const custOwnerAttempt = await request(app)
      .get(`/api/v1/bookings/restaurant/${restaurant._id}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custOwnerAttempt.status).toBe(403);

    // New bookings are confirmed immediately, and legacy pending bookings cannot be accepted.
    await Booking.findByIdAndUpdate(bookingId, { status: BOOKING_STATUS.PENDING });
    const confirmRes = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: BOOKING_STATUS.CONFIRMED });
    expect(confirmRes.status).toBe(400);
    expect(confirmRes.body.error.code).toBe('INVALID_STATUS_TRANSITION');
    await Booking.findByIdAndUpdate(bookingId, { status: BOOKING_STATUS.CONFIRMED });

    // Owner marks booking completed
    const completeRes = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: BOOKING_STATUS.COMPLETED });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.booking.status).toBe(BOOKING_STATUS.COMPLETED);

    // Terminal state cannot transition further
    const invalidTransition = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: BOOKING_STATUS.CANCELLED });
    expect(invalidTransition.status).toBe(400);
    expect(invalidTransition.body.error.code).toBe('INVALID_STATUS_TRANSITION');

    // Owner dashboard & calendar
    const ownerDash = await request(app)
      .get(`/api/v1/bookings/restaurant/${restaurant._id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerDash.status).toBe(200);
    expect(ownerDash.body.data.stats.totalBookings).toBe(1);
    expect(ownerDash.body.data.stats.completedBookings).toBe(1);

    const month = openDate.slice(0, 7);
    const calRes = await request(app)
      .get(`/api/v1/bookings/restaurant/${restaurant._id}/calendar?month=${month}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(calRes.status).toBe(200);
    expect(calRes.body.data.days).toHaveLength(1);

    // Customer notifications: CONFIRMED on creation, then STATUS_CHANGED on completion
    const notifRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.unreadCount).toBe(2);

    const firstNotifId = notifRes.body.data.notifications[0]._id;
    const readOne = await request(app)
      .patch(`/api/v1/notifications/${firstNotifId}/read`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(readOne.status).toBe(200);
    expect(readOne.body.data.notification.isRead).toBe(true);

    const readAll = await request(app)
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(readAll.status).toBe(200);
    expect(readAll.body.data.modifiedCount).toBe(1);
  });

  it('lets an owner view and search only customers who booked at their restaurant', async () => {
    const { ownerToken, customerToken, restaurant, table } = await setupRestaurantWithTable(app);
    const bookingDate = getFutureOperatingDate([1, 2, 3, 4, 5, 6], 7);

    await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        restaurantId: restaurant._id,
        tableId: table._id,
        bookingDate,
        startTime: '18:00',
        guests: 2,
      });

    const customersRes = await request(app)
      .get(`/api/v1/bookings/restaurant/${restaurant._id}/customers`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(customersRes.status).toBe(200);
    expect(customersRes.body.data.customers).toHaveLength(1);
    expect(customersRes.body.data.customers[0]).toMatchObject({
      name: 'Diner One',
      totalBookings: 1,
      upcomingBookings: 1,
    });
    expect(customersRes.body.data.customers[0].email).toContain('@test.com');

    const noMatches = await request(app)
      .get(`/api/v1/bookings/restaurant/${restaurant._id}/customers?search=not-a-customer`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(noMatches.status).toBe(200);
    expect(noMatches.body.data.customers).toHaveLength(0);

    const customerDenied = await request(app)
      .get(`/api/v1/bookings/restaurant/${restaurant._id}/customers`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(customerDenied.status).toBe(403);
  });
});
