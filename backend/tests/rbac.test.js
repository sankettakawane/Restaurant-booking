import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import bcrypt from 'bcrypt';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';
import { User } from '../src/models/User.js';
import { ROLES } from '../src/constants/roles.js';
import { authenticate } from '../src/middleware/auth.middleware.js';
import { authorize } from '../src/middleware/role.middleware.js';
import { errorHandler } from '../src/middleware/error.middleware.js';
import authRoutes from '../src/routes/auth.routes.js';

function createRbacTestApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/auth', authRoutes);
  app.get('/api/v1/test/customer', authenticate, authorize(ROLES.CUSTOMER), (_req, res) =>
    res.json({ ok: true })
  );
  app.get(
    '/api/v1/test/owner',
    authenticate,
    authorize(ROLES.OWNER, ROLES.SUPER_ADMIN),
    (_req, res) => res.json({ ok: true })
  );
  app.get('/api/v1/test/admin', authenticate, authorize(ROLES.SUPER_ADMIN), (_req, res) =>
    res.json({ ok: true })
  );
  app.use(errorHandler);
  return app;
}

describe('Phase 2: Role-Based Access Control Middleware', () => {
  const app = createRbacTestApp();

  beforeAll(async () => {
    await setupTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  it('enforces authentication and role authorization across CUSTOMER, OWNER, and SUPER_ADMIN', async () => {
    const unauth = await request(app).get('/api/v1/test/customer');
    expect(unauth.status).toBe(401);

    const custReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Cust',
      email: 'cust@example.com',
      password: 'Password123',
      role: ROLES.CUSTOMER,
    });
    const custToken = custReg.body.data.token;

    const ownerReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Owner',
      email: 'owner@example.com',
      password: 'Password123',
      role: ROLES.OWNER,
    });
    const ownerToken = ownerReg.body.data.token;

    const passwordHash = await bcrypt.hash('Password123', 10);
    await User.create({
      name: 'Admin',
      email: 'admin@example.com',
      passwordHash,
      role: ROLES.SUPER_ADMIN,
    });
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@example.com',
      password: 'Password123',
    });
    const adminToken = adminLogin.body.data.token;

    expect((await request(app).get('/api/v1/test/customer').set('Authorization', `Bearer ${custToken}`)).status).toBe(200);
    expect((await request(app).get('/api/v1/test/owner').set('Authorization', `Bearer ${custToken}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/test/admin').set('Authorization', `Bearer ${custToken}`)).status).toBe(403);

    expect((await request(app).get('/api/v1/test/owner').set('Authorization', `Bearer ${ownerToken}`)).status).toBe(200);
    expect((await request(app).get('/api/v1/test/admin').set('Authorization', `Bearer ${ownerToken}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/test/customer').set('Authorization', `Bearer ${ownerToken}`)).status).toBe(403);

    expect((await request(app).get('/api/v1/test/admin').set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).get('/api/v1/test/owner').set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
  });
});
