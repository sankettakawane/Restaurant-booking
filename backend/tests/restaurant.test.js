import fs from 'fs/promises';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';
import { createApp } from '../src/app.js';
import { ROLES } from '../src/constants/roles.js';
import { UPLOADS_DIR } from '../src/config/upload.js';

const sampleRestaurantPayload = (overrides = {}) => ({
  name: 'Osteria Luna',
  description: 'Handmade pasta and wood-fired dishes in an intimate setting.',
  cuisineTypes: ['Italian', 'Mediterranean'],
  priceRange: '$$$',
  address: {
    street: '240 Mercer St',
    city: 'New York',
    state: 'NY',
    postalCode: '10012',
    country: 'USA',
  },
  phone: '+1-212-555-0142',
  timezone: 'America/New_York',
  operatingDays: [1, 2, 3, 4, 5, 6],
  openingTime: '12:00',
  closingTime: '22:30',
  reservationDurationMinutes: 90,
  slotIntervalMinutes: 30,
  cancellationCutoffMinutes: 120,
  ...overrides,
});

async function registerAndToken(app, { name, email, role }) {
  const res = await request(app).post('/api/v1/auth/register').send({
    name,
    email,
    password: 'Password123',
    role,
  });
  return res.body.data.token;
}

describe('Phase 3: Restaurant Management & Discovery', () => {
  const app = createApp();
  const uploadedFiles = [];

  beforeAll(async () => {
    await setupTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    for (const filePath of uploadedFiles) {
      const full = path.resolve(UPLOADS_DIR, path.basename(filePath));
      await fs.unlink(full).catch(() => {});
    }
    await teardownTestDB();
  });

  it('allows owner to create, update, toggle status, and enforces ownership', async () => {
    const owner1Token = await registerAndToken(app, {
      name: 'Owner One',
      email: 'owner1@test.com',
      role: ROLES.OWNER,
    });
    const owner2Token = await registerAndToken(app, {
      name: 'Owner Two',
      email: 'owner2@test.com',
      role: ROLES.OWNER,
    });
    const customerToken = await registerAndToken(app, {
      name: 'Customer One',
      email: 'cust1@test.com',
      role: ROLES.CUSTOMER,
    });

    const custCreate = await request(app)
      .post('/api/v1/restaurants')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(sampleRestaurantPayload());
    expect(custCreate.status).toBe(403);

    const createRes = await request(app)
      .post('/api/v1/restaurants')
      .set('Authorization', `Bearer ${owner1Token}`)
      .send(sampleRestaurantPayload());
    expect(createRes.status).toBe(201);
    const restaurantId = createRes.body.data.restaurant._id;
    expect(createRes.body.data.restaurant.slug).toContain('osteria-luna');

    // Another owner cannot edit
    const hijackRes = await request(app)
      .patch(`/api/v1/restaurants/${restaurantId}`)
      .set('Authorization', `Bearer ${owner2Token}`)
      .send({ name: 'Hijacked Name' });
    expect(hijackRes.status).toBe(403);

    // Owner updates restaurant
    const updateRes = await request(app)
      .patch(`/api/v1/restaurants/${restaurantId}`)
      .set('Authorization', `Bearer ${owner1Token}`)
      .send({ priceRange: '$$$$', address: { city: 'Brooklyn' } });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.restaurant.priceRange).toBe('$$$$');
    expect(updateRes.body.data.restaurant.address.city).toBe('Brooklyn');
    expect(updateRes.body.data.restaurant.address.street).toBe('240 Mercer St');

    const midnightCloseRes = await request(app)
      .patch(`/api/v1/restaurants/${restaurantId}`)
      .set('Authorization', `Bearer ${owner1Token}`)
      .send({ closingTime: '00:00' });
    expect(midnightCloseRes.status).toBe(200);
    expect(midnightCloseRes.body.data.restaurant.closingTime).toBe('00:00');

    // Owner deactivates restaurant -> hidden from public endpoints
    const deactivateRes = await request(app)
      .patch(`/api/v1/restaurants/${restaurantId}/status`)
      .set('Authorization', `Bearer ${owner1Token}`)
      .send({ isActive: false });
    expect(deactivateRes.status).toBe(200);
    expect(deactivateRes.body.data.restaurant.isActive).toBe(false);

    const publicDetail = await request(app).get(`/api/v1/restaurants/${restaurantId}`);
    expect(publicDetail.status).toBe(404);

    const ownerDetail = await request(app)
      .get(`/api/v1/restaurants/owner/${restaurantId}`)
      .set('Authorization', `Bearer ${owner1Token}`);
    expect(ownerDetail.status).toBe(200);
  });

  it('supports public discovery filters (cuisine, location, priceRange, search) and pagination', async () => {
    const ownerToken = await registerAndToken(app, {
      name: 'Multi Owner',
      email: 'multi@test.com',
      role: ROLES.OWNER,
    });

    await request(app)
      .post('/api/v1/restaurants')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send(sampleRestaurantPayload({ name: 'Osteria Roma', cuisineTypes: ['Italian'], priceRange: '$$$' }));

    await request(app)
      .post('/api/v1/restaurants')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send(
        sampleRestaurantPayload({
          name: 'Sakura Izakaya',
          description: 'Authentic robata grill and fresh sashimi in downtown Austin.',
          cuisineTypes: ['Japanese'],
          priceRange: '$$',
          address: { street: '400 Congress Ave', city: 'Austin', state: 'TX', postalCode: '78701', country: 'USA' },
        })
      );

    await request(app)
      .post('/api/v1/restaurants')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send(
        sampleRestaurantPayload({
          name: 'Taco Verde',
          description: 'Modern street tacos and mezcal pairings in Austin.',
          cuisineTypes: ['Mexican'],
          priceRange: '$',
          address: { street: '112 South Congress', city: 'Austin', state: 'TX', postalCode: '78704', country: 'USA' },
        })
      );

    const byCuisine = await request(app).get('/api/v1/restaurants?cuisine=Japanese');
    expect(byCuisine.status).toBe(200);
    expect(byCuisine.body.data.restaurants).toHaveLength(1);
    expect(byCuisine.body.data.restaurants[0].name).toBe('Sakura Izakaya');

    const byLocationAndPrice = await request(app).get(
      '/api/v1/restaurants?location=Austin&priceRange=$'
    );
    expect(byLocationAndPrice.status).toBe(200);
    expect(byLocationAndPrice.body.data.restaurants).toHaveLength(1);
    expect(byLocationAndPrice.body.data.restaurants[0].name).toBe('Taco Verde');

    const paginated = await request(app).get('/api/v1/restaurants?page=1&limit=2');
    expect(paginated.status).toBe(200);
    expect(paginated.body.data.restaurants).toHaveLength(2);
    expect(paginated.body.meta.total).toBe(3);
    expect(paginated.body.meta.totalPages).toBe(2);
  });

  it('lets customers add one review and reads restaurant menus and similar recommendations', async () => {
    const ownerToken = await registerAndToken(app, {
      name: 'Review Owner',
      email: 'review-owner@test.com',
      role: ROLES.OWNER,
    });
    const customerToken = await registerAndToken(app, {
      name: 'Reviewer One',
      email: 'reviewer-one@test.com',
      role: ROLES.CUSTOMER,
    });

    const first = await request(app)
      .post('/api/v1/restaurants')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send(sampleRestaurantPayload({ menu: 'Pasta — ₹400' }));
    const second = await request(app)
      .post('/api/v1/restaurants')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send(sampleRestaurantPayload({ name: 'Osteria Due' }));
    const restaurantId = first.body.data.restaurant._id;

    const publicDetail = await request(app).get(`/api/v1/restaurants/${restaurantId}`);
    expect(publicDetail.status).toBe(200);
    expect(publicDetail.body.data.restaurant.menu).toBe('Pasta — ₹400');
    expect(publicDetail.body.data.similarRestaurants.map((item) => item._id)).toContain(
      second.body.data.restaurant._id
    );

    const pngBuffer = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex'
    );
    const menuUpload = await request(app)
      .post(`/api/v1/restaurants/${restaurantId}/menu-images`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .query({ category: 'Food' })
      .attach('images', pngBuffer, { filename: 'menu-page.png', contentType: 'image/png' });
    expect(menuUpload.status).toBe(200);
    expect(menuUpload.body.data.restaurant.menuImages).toHaveLength(1);
    expect(menuUpload.body.data.restaurant.menuPages[0].category).toBe('Food');
    uploadedFiles.push(menuUpload.body.data.restaurant.menuImages[0]);

    const publicDetailWithMenuImage = await request(app).get(`/api/v1/restaurants/${restaurantId}`);
    expect(publicDetailWithMenuImage.body.data.restaurant.menuImages).toHaveLength(1);

    const menuRemove = await request(app)
      .delete(`/api/v1/restaurants/${restaurantId}/menu-images`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ imagePath: menuUpload.body.data.restaurant.menuImages[0] });
    expect(menuRemove.status).toBe(200);
    expect(menuRemove.body.data.restaurant.menuImages).toHaveLength(0);

    const createReview = await request(app)
      .post(`/api/v1/restaurants/${restaurantId}/reviews`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ rating: 5, comment: 'Lovely dinner.' });
    expect(createReview.status).toBe(201);
    expect(createReview.body.data.review.rating).toBe(5);

    const duplicateReview = await request(app)
      .post(`/api/v1/restaurants/${restaurantId}/reviews`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ rating: 4, comment: 'Updating is not supported.' });
    expect(duplicateReview.status).toBe(409);

    const reviews = await request(app).get(`/api/v1/restaurants/${restaurantId}/reviews`);
    expect(reviews.status).toBe(200);
    expect(reviews.body.data.summary).toMatchObject({ averageRating: 5, count: 1 });
    expect(reviews.body.data.reviews[0].userId.name).toBe('Reviewer One');
  });

  it('uploads and removes restaurant images for owner', async () => {
    const ownerToken = await registerAndToken(app, {
      name: 'Image Owner',
      email: 'imgowner@test.com',
      role: ROLES.OWNER,
    });

    const createRes = await request(app)
      .post('/api/v1/restaurants')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send(sampleRestaurantPayload());
    const restaurantId = createRes.body.data.restaurant._id;

    // Minimal valid 1x1 PNG buffer
    const pngBuffer = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex'
    );

    const uploadRes = await request(app)
      .post(`/api/v1/restaurants/${restaurantId}/images`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .attach('images', pngBuffer, { filename: 'dining-room.png', contentType: 'image/png' });

    expect(uploadRes.status).toBe(200);
    expect(uploadRes.body.data.restaurant.images).toHaveLength(1);
    const savedImage = uploadRes.body.data.restaurant.images[0];
    uploadedFiles.push(savedImage);

    const removeRes = await request(app)
      .delete(`/api/v1/restaurants/${restaurantId}/images`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ imagePath: savedImage });
    expect(removeRes.status).toBe(200);
    expect(removeRes.body.data.restaurant.images).toHaveLength(0);
  });
});
