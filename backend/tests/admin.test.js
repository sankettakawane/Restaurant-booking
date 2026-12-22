import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import { DateTime } from 'luxon';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { ROLES } from '../src/constants/roles.js';
import { TABLE_TYPES } from '../src/constants/bookingStatus.js';

describe('Phase 5: Super Admin API & Platform Management', () => {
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

  async function seedPlatform() {
    const adminHash = await bcrypt.hash('Password123', 10);
    const adminUser = await User.create({
      name: 'Super Admin',
      email: 'super@tableease.com',
      passwordHash: adminHash,
      role: ROLES.SUPER_ADMIN,
    });
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'super@tableease.com',
      password: 'Password123',
    });
    const adminToken = adminLogin.body.data.token;

    const ownerReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Owner Alpha',
      email: 'alpha@owner.com',
      password: 'Password123',
      role: ROLES.OWNER,
    });
    const ownerToken = ownerReg.body.data.token;

    const custReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Customer Beta',
      email: 'beta@customer.com',
      password: 'Password123',
      role: ROLES.CUSTOMER,
    });
    const customerToken = custReg.body.data.token;
    const customerId = custReg.body.data.user._id;

    const restRes = await request(app)
      .post('/api/v1/restaurants')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Amber Kitchen',
        description: 'Seasonal tasting menus and artisan cocktails.',
        cuisineTypes: ['Contemporary'],
        priceRange: '$$$',
        address: {
          street: '900 Market St',
          city: 'San Francisco',
          state: 'CA',
          postalCode: '94102',
          country: 'USA',
        },
        phone: '415-555-0133',
        timezone: 'America/Los_Angeles',
        operatingDays: [0, 1, 2, 3, 4, 5, 6],
        openingTime: '11:00',
        closingTime: '22:00',
      });
    const restaurant = restRes.body.data.restaurant;

    const tableRes = await request(app)
      .post(`/api/v1/restaurants/${restaurant._id}/tables`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ tableNumber: 'A1', capacity: 4, tableType: TABLE_TYPES.INDOOR });
    const table = tableRes.body.data.table;

    const bookingDate = DateTime.now()
      .setZone('America/Los_Angeles')
      .plus({ days: 3 })
      .toFormat('yyyy-MM-dd');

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

    return { adminUser, adminToken, ownerToken, customerToken, customerId, restaurant };
  }

  it('blocks non-admin users from admin routes and returns platform stats for Super Admin', async () => {
    const { adminToken, ownerToken, customerToken } = await seedPlatform();

    expect((await request(app).get('/api/v1/admin/stats').set('Authorization', `Bearer ${customerToken}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/stats').set('Authorization', `Bearer ${ownerToken}`)).status).toBe(403);

    const statsRes = await request(app)
      .get('/api/v1/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.users.total).toBe(3);
    expect(statsRes.body.data.restaurants.active).toBe(1);
    expect(statsRes.body.data.bookings.total).toBe(1);
    expect(statsRes.body.data.bookings.confirmed).toBe(1);
    expect(statsRes.body.data.topRestaurants[0].name).toBe('Amber Kitchen');
  });

  it('allows Super Admin to list/manage users and activate/deactivate restaurants', async () => {
    const { adminUser, adminToken, customerId, customerToken, restaurant } = await seedPlatform();

    const usersRes = await request(app)
      .get('/api/v1/admin/users?role=CUSTOMER')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(usersRes.status).toBe(200);
    expect(usersRes.body.data.users).toHaveLength(1);

    // Self-deactivation blocked
    const selfDeactivate = await request(app)
      .patch(`/api/v1/admin/users/${adminUser._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(selfDeactivate.status).toBe(400);

    // Deactivate customer -> revokes their active token
    const deactivateCust = await request(app)
      .patch(`/api/v1/admin/users/${customerId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(deactivateCust.status).toBe(200);
    expect(deactivateCust.body.data.user.isActive).toBe(false);

    const custMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custMe.status).toBe(403);

    // Deactivate restaurant via admin
    const restList = await request(app)
      .get('/api/v1/admin/restaurants')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(restList.status).toBe(200);
    expect(restList.body.data.restaurants).toHaveLength(1);

    const deactivateRest = await request(app)
      .patch(`/api/v1/admin/restaurants/${restaurant._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(deactivateRest.status).toBe(200);
    expect(deactivateRest.body.data.restaurant.isActive).toBe(false);
  });
});
