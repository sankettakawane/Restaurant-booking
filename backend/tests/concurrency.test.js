import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { DateTime } from 'luxon';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';
import { createApp } from '../src/app.js';
import { ROLES } from '../src/constants/roles.js';
import { ACTIVE_BOOKING_STATUSES, TABLE_TYPES } from '../src/constants/bookingStatus.js';
import { Booking } from '../src/models/Booking.js';

describe('Phase 4: Concurrent Booking Requests & Double-Booking Prevention', () => {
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

  async function seedRestaurantAndCustomers(customerCount) {
    const ownerReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Concurrency Owner',
      email: `conc-owner-${Date.now()}@test.com`,
      password: 'Password123',
      role: ROLES.OWNER,
    });
    const ownerToken = ownerReg.body.data.token;

    const restRes = await request(app)
      .post('/api/v1/restaurants')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Prime Steakhouse',
        description: 'Dry-aged steaks and vintage wines.',
        cuisineTypes: ['Steakhouse'],
        priceRange: '$$$$',
        address: {
          street: '700 Fifth Ave',
          city: 'New York',
          state: 'NY',
          postalCode: '10019',
          country: 'USA',
        },
        phone: '212-555-0177',
        timezone: 'America/New_York',
        operatingDays: [0, 1, 2, 3, 4, 5, 6],
        openingTime: '11:00',
        closingTime: '23:00',
        reservationDurationMinutes: 90,
        slotIntervalMinutes: 30,
      });
    const restaurant = restRes.body.data.restaurant;

    const tableRes = await request(app)
      .post(`/api/v1/restaurants/${restaurant._id}/tables`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ tableNumber: 'VIP-1', capacity: 4, tableType: TABLE_TYPES.WINDOW_SIDE });
    const table = tableRes.body.data.table;

    const customerTokens = [];
    for (let i = 0; i < customerCount; i += 1) {
      const custRes = await request(app).post('/api/v1/auth/register').send({
        name: `Guest ${i}`,
        email: `guest-${i}-${Date.now()}@test.com`,
        password: 'Password123',
        role: ROLES.CUSTOMER,
      });
      customerTokens.push(custRes.body.data.token);
    }

    const bookingDate = DateTime.now().setZone('America/New_York').plus({ days: 5 }).toFormat('yyyy-MM-dd');
    return { restaurant, table, customerTokens, bookingDate };
  }

  it('allows only 1 booking when 10 customers concurrently request the exact same table and slot', async () => {
    const { restaurant, table, customerTokens, bookingDate } = await seedRestaurantAndCustomers(10);

    const responses = await Promise.all(
      customerTokens.map((token) =>
        request(app)
          .post('/api/v1/bookings')
          .set('Authorization', `Bearer ${token}`)
          .send({
            restaurantId: restaurant._id,
            tableId: table._id,
            bookingDate,
            startTime: '19:00',
            guests: 2,
          })
      )
    );

    const created = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);

    expect(created).toHaveLength(1);
    expect(conflicts).toHaveLength(9);

    const dbCount = await Booking.countDocuments({
      tableId: table._id,
      status: { $in: ACTIVE_BOOKING_STATUSES },
    });
    expect(dbCount).toBe(1);
  });

  it('serializes concurrent partially-overlapping requests for the same table without write skew', async () => {
    const { restaurant, table, customerTokens, bookingDate } = await seedRestaurantAndCustomers(4);

    // Different start times (18:00, 18:30, 19:00, 19:00) that all overlap each other (90 min duration)
    const startTimes = ['18:00', '18:30', '19:00', '19:00'];

    const responses = await Promise.all(
      customerTokens.map((token, idx) =>
        request(app)
          .post('/api/v1/bookings')
          .set('Authorization', `Bearer ${token}`)
          .send({
            restaurantId: restaurant._id,
            tableId: table._id,
            bookingDate,
            startTime: startTimes[idx],
            guests: 2,
          })
      )
    );

    const created = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);

    expect(created).toHaveLength(1);
    expect(conflicts).toHaveLength(3);

    const dbCount = await Booking.countDocuments({
      tableId: table._id,
      status: { $in: ACTIVE_BOOKING_STATUSES },
    });
    expect(dbCount).toBe(1);
  });
});
