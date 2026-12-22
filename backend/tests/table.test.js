import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';
import { createApp } from '../src/app.js';
import { ROLES } from '../src/constants/roles.js';
import { BOOKING_STATUS, TABLE_TYPES } from '../src/constants/bookingStatus.js';
import { Booking } from '../src/models/Booking.js';
import { User } from '../src/models/User.js';

async function createOwnerAndRestaurant(app, email) {
  const reg = await request(app).post('/api/v1/auth/register').send({
    name: 'Table Owner',
    email,
    password: 'Password123',
    role: ROLES.OWNER,
  });
  const token = reg.body.data.token;

  const restRes = await request(app)
    .post('/api/v1/restaurants')
    .set('Authorization', `Bearer ${token}`)
    .send({
      name: 'Harbor Grill',
      description: 'Waterfront seafood and grilled steaks.',
      cuisineTypes: ['Seafood'],
      priceRange: '$$$',
      address: {
        street: '100 Pier Ave',
        city: 'Seattle',
        state: 'WA',
        postalCode: '98101',
        country: 'USA',
      },
      phone: '206-555-0190',
      timezone: 'America/Los_Angeles',
      operatingDays: [0, 1, 2, 3, 4, 5, 6],
      openingTime: '11:00',
      closingTime: '22:00',
    });

  return { token, restaurantId: restRes.body.data.restaurant._id };
}

describe('Phase 3: Table Management & Ownership Validation', () => {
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

  it('creates, lists, updates, toggles status, and deletes tables for the owning owner', async () => {
    const { token, restaurantId } = await createOwnerAndRestaurant(app, 'owner@harbor.com');

    const createRes = await request(app)
      .post(`/api/v1/restaurants/${restaurantId}/tables`)
      .set('Authorization', `Bearer ${token}`)
      .send({ tableNumber: 'W1', capacity: 4, tableType: TABLE_TYPES.WINDOW_SIDE });
    expect(createRes.status).toBe(201);
    const tableId = createRes.body.data.table._id;

    // Duplicate tableNumber rejected
    const dupRes = await request(app)
      .post(`/api/v1/restaurants/${restaurantId}/tables`)
      .set('Authorization', `Bearer ${token}`)
      .send({ tableNumber: 'W1', capacity: 2, tableType: TABLE_TYPES.INDOOR });
    expect(dupRes.status).toBe(409);

    const listRes = await request(app)
      .get(`/api/v1/restaurants/${restaurantId}/tables`)
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.tables).toHaveLength(1);

    const editRes = await request(app)
      .patch(`/api/v1/restaurants/${restaurantId}/tables/${tableId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ capacity: 6, tableType: TABLE_TYPES.OUTDOOR });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.table.capacity).toBe(6);
    expect(editRes.body.data.table.tableType).toBe(TABLE_TYPES.OUTDOOR);

    const toggleRes = await request(app)
      .patch(`/api/v1/restaurants/${restaurantId}/tables/${tableId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isActive: false });
    expect(toggleRes.status).toBe(200);
    expect(toggleRes.body.data.table.isActive).toBe(false);

    const delRes = await request(app)
      .delete(`/api/v1/restaurants/${restaurantId}/tables/${tableId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delRes.status).toBe(200);
  });

  it('prevents deleting a table with active future bookings and blocks non-owners', async () => {
    const { token: owner1Token, restaurantId } = await createOwnerAndRestaurant(
      app,
      'owner1@harbor.com'
    );
    const { token: owner2Token } = await createOwnerAndRestaurant(app, 'owner2@harbor.com');

    const tableRes = await request(app)
      .post(`/api/v1/restaurants/${restaurantId}/tables`)
      .set('Authorization', `Bearer ${owner1Token}`)
      .send({ tableNumber: 'T10', capacity: 4, tableType: TABLE_TYPES.INDOOR });
    const tableId = tableRes.body.data.table._id;

    // Another owner cannot access or create tables on owner1's restaurant
    const hijackCreate = await request(app)
      .post(`/api/v1/restaurants/${restaurantId}/tables`)
      .set('Authorization', `Bearer ${owner2Token}`)
      .send({ tableNumber: 'T99', capacity: 2, tableType: TABLE_TYPES.INDOOR });
    expect(hijackCreate.status).toBe(403);

    const customer = await User.create({
      name: 'Guest',
      email: 'guest@harbor.com',
      passwordHash: 'hash',
      role: ROLES.CUSTOMER,
    });

    const futureStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const futureEnd = new Date(futureStart.getTime() + 90 * 60 * 1000);
    await Booking.create({
      bookingCode: 'TE-FUT001',
      customerId: customer._id,
      restaurantId,
      tableId,
      bookingDate: '2027-06-15',
      startTime: '18:00',
      endTime: '19:30',
      startAt: futureStart,
      endAt: futureEnd,
      cancellationDeadlineAt: futureStart,
      guests: 2,
      status: BOOKING_STATUS.CONFIRMED,
    });

    const blockedDelete = await request(app)
      .delete(`/api/v1/restaurants/${restaurantId}/tables/${tableId}`)
      .set('Authorization', `Bearer ${owner1Token}`);
    expect(blockedDelete.status).toBe(409);
    expect(blockedDelete.body.error.code).toBe('TABLE_HAS_ACTIVE_BOOKINGS');
  });
});
