import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Restaurant } from '../src/models/Restaurant.js';
import { Table } from '../src/models/Table.js';
import { Booking } from '../src/models/Booking.js';
import { Notification } from '../src/models/Notification.js';
import { ROLES } from '../src/constants/roles.js';
import { BOOKING_STATUS, TABLE_TYPES } from '../src/constants/bookingStatus.js';
import { NOTIFICATION_TYPES } from '../src/constants/notificationTypes.js';

describe('Phase 1: App Health, Schemas, Indexes & Transactions', () => {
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

  it('responds on GET /api/v1/health', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
  });

  it('strips sensitive fields from User JSON serialization', async () => {
    const user = await User.create({
      name: 'Alice Customer',
      email: 'alice@example.com',
      passwordHash: 'hashed-secret',
      role: ROLES.CUSTOMER,
      resetPasswordTokenHash: 'token-hash',
    });

    const json = user.toJSON();
    expect(json.passwordHash).toBeUndefined();
    expect(json.resetPasswordTokenHash).toBeUndefined();
    expect(json.email).toBe('alice@example.com');
  });

  it('validates Restaurant operating hours and IANA timezone', async () => {
    const owner = await User.create({
      name: 'Bob Owner',
      email: 'bob@example.com',
      passwordHash: 'hashed-secret',
      role: ROLES.OWNER,
    });

    await expect(
      Restaurant.create({
        ownerId: owner._id,
        name: 'Bad Hours Bistro',
        slug: 'bad-hours-bistro',
        description: 'Test',
        cuisineTypes: ['Italian'],
        priceRange: '$$',
        address: {
          street: '123 Main St',
          city: 'New York',
          state: 'NY',
          postalCode: '10001',
          country: 'USA',
        },
        phone: '555-0100',
        timezone: 'Invalid/Zone',
        operatingDays: [1, 2, 3, 4, 5],
        openingTime: '18:00',
        closingTime: '10:00',
      })
    ).rejects.toThrow();
  });

  it('enforces unique tableNumber per restaurant and partial unique active bookings', async () => {
    const owner = await User.create({
      name: 'Owner',
      email: 'owner@example.com',
      passwordHash: 'hash',
      role: ROLES.OWNER,
    });
    const customer = await User.create({
      name: 'Customer',
      email: 'cust@example.com',
      passwordHash: 'hash',
      role: ROLES.CUSTOMER,
    });
    const restaurant = await Restaurant.create({
      ownerId: owner._id,
      name: 'Saffron Table',
      slug: 'saffron-table',
      description: 'Fine dining',
      cuisineTypes: ['Modern American'],
      priceRange: '$$$',
      address: {
        street: '10 Broadway',
        city: 'New York',
        state: 'NY',
        postalCode: '10004',
        country: 'USA',
      },
      phone: '555-0199',
      timezone: 'America/New_York',
      operatingDays: [0, 1, 2, 3, 4, 5, 6],
      openingTime: '11:00',
      closingTime: '22:00',
    });

    const table = await Table.create({
      restaurantId: restaurant._id,
      tableNumber: 'T1',
      capacity: 4,
      tableType: TABLE_TYPES.WINDOW_SIDE,
    });

    await expect(
      Table.create({
        restaurantId: restaurant._id,
        tableNumber: 'T1',
        capacity: 2,
        tableType: TABLE_TYPES.INDOOR,
      })
    ).rejects.toThrow();

    const startAt = new Date('2027-01-10T18:00:00.000Z');
    const endAt = new Date('2027-01-10T19:30:00.000Z');
    const deadline = new Date('2027-01-10T16:00:00.000Z');

    const cancelled = await Booking.create({
      bookingCode: 'TE-CAN001',
      customerId: customer._id,
      restaurantId: restaurant._id,
      tableId: table._id,
      bookingDate: '2027-01-10',
      startTime: '13:00',
      endTime: '14:30',
      startAt,
      endAt,
      cancellationDeadlineAt: deadline,
      guests: 2,
      status: BOOKING_STATUS.CANCELLED,
    });
    expect(cancelled.status).toBe(BOOKING_STATUS.CANCELLED);

    const active = await Booking.create({
      bookingCode: 'TE-ACT001',
      customerId: customer._id,
      restaurantId: restaurant._id,
      tableId: table._id,
      bookingDate: '2027-01-10',
      startTime: '13:00',
      endTime: '14:30',
      startAt,
      endAt,
      cancellationDeadlineAt: deadline,
      guests: 2,
      status: BOOKING_STATUS.CONFIRMED,
    });

    await expect(
      Booking.create({
        bookingCode: 'TE-ACT002',
        customerId: customer._id,
        restaurantId: restaurant._id,
        tableId: table._id,
        bookingDate: '2027-01-10',
        startTime: '13:00',
        endTime: '14:30',
        startAt,
        endAt,
        cancellationDeadlineAt: deadline,
        guests: 2,
        status: BOOKING_STATUS.PENDING,
      })
    ).rejects.toThrow();

    const notif = await Notification.create({
      userId: customer._id,
      bookingId: active._id,
      restaurantId: restaurant._id,
      type: NOTIFICATION_TYPES.BOOKING_CONFIRMED,
      title: 'Reservation Confirmed',
      message: 'Your table T1 is confirmed.',
    });
    expect(notif.isRead).toBe(false);
  });

  it('supports multi-document MongoDB replica set transactions', async () => {
    const session = await mongoose.startSession();
    let createdUserId;
    await session.withTransaction(async () => {
      const [user] = await User.create(
        [
          {
            name: 'Tx User',
            email: 'tx@example.com',
            passwordHash: 'hash',
          },
        ],
        { session }
      );
      createdUserId = user._id;
    });
    await session.endSession();

    const found = await User.findById(createdUserId);
    expect(found).not.toBeNull();
    expect(found.email).toBe('tx@example.com');
  });
});
