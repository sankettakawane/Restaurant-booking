import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { ROLES } from '../src/constants/roles.js';

describe('Phase 2: Authentication & Profile Management', () => {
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

  it('registers a customer, hashes password, and never returns passwordHash', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Jane Diner',
      email: 'Jane@Example.com',
      phone: '+1-555-0101',
      password: 'Password123',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTypeOf('string');
    expect(res.body.data.user.email).toBe('jane@example.com');
    expect(res.body.data.user.role).toBe(ROLES.CUSTOMER);
    expect(res.body.data.user.passwordHash).toBeUndefined();

    const dbUser = await User.findOne({ email: 'jane@example.com' }).select('+passwordHash');
    expect(dbUser.passwordHash).not.toBe('Password123');
    expect(await bcrypt.compare('Password123', dbUser.passwordHash)).toBe(true);
  });

  it('blocks self-registration as SUPER_ADMIN and duplicate emails', async () => {
    const adminAttempt = await request(app).post('/api/v1/auth/register').send({
      name: 'Sneaky User',
      email: 'sneaky@example.com',
      password: 'Password123',
      role: ROLES.SUPER_ADMIN,
    });
    expect(adminAttempt.status).toBe(400);
    expect(adminAttempt.body.error.code).toBe('VALIDATION_ERROR');

    await request(app).post('/api/v1/auth/register').send({
      name: 'Owner One',
      email: 'owner1@example.com',
      password: 'Password123',
      role: ROLES.OWNER,
    });

    const duplicate = await request(app).post('/api/v1/auth/register').send({
      name: 'Owner Duplicate',
      email: 'owner1@example.com',
      password: 'Password123',
      role: ROLES.OWNER,
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('EMAIL_IN_USE');
  });

  it('logs in valid user, rejects invalid password, and blocks deactivated user', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Active User',
      email: 'active@example.com',
      password: 'Password123',
    });

    const badPass = await request(app).post('/api/v1/auth/login').send({
      email: 'active@example.com',
      password: 'WrongPassword1',
    });
    expect(badPass.status).toBe(401);

    const goodLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'active@example.com',
      password: 'Password123',
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.data.token).toBeTruthy();

    await User.updateOne({ email: 'active@example.com' }, { isActive: false });
    const inactiveLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'active@example.com',
      password: 'Password123',
    });
    expect(inactiveLogin.status).toBe(403);
    expect(inactiveLogin.body.error.code).toBe('ACCOUNT_DEACTIVATED');
  });

  it('revokes JWT on logout and supports profile updates & password changes', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Profile User',
      email: 'profile@example.com',
      password: 'Password123',
    });
    const token = reg.body.data.token;

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.name).toBe('Profile User');

    const updateRes = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Updated Name', phone: '555-9999' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.user.name).toBe('Updated Name');
    expect(updateRes.body.data.user.phone).toBe('555-9999');

    const changePwRes = await request(app)
      .patch('/api/v1/auth/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'Password123', newPassword: 'NewPassword456' });
    expect(changePwRes.status).toBe(200);
    const newToken = changePwRes.body.data.token;

    const oldTokenAttempt = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(oldTokenAttempt.status).toBe(401);
    expect(oldTokenAttempt.body.error.code).toBe('TOKEN_REVOKED');

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${newToken}`);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${newToken}`);
    expect(afterLogout.status).toBe(401);
  });

  it('completes forgot-password and reset-password flow and invalidates old tokens', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Reset User',
      email: 'reset@example.com',
      password: 'Password123',
    });
    const oldToken = reg.body.data.token;

    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'reset@example.com' });
    expect(forgotRes.status).toBe(200);
    const resetToken = forgotRes.body.data.resetToken;
    expect(resetToken).toBeTypeOf('string');

    const badReset = await request(app).post('/api/v1/auth/reset-password').send({
      token: 'invalid-token',
      newPassword: 'ResetPassword99',
    });
    expect(badReset.status).toBe(400);

    const goodReset = await request(app).post('/api/v1/auth/reset-password').send({
      token: resetToken,
      newPassword: 'ResetPassword99',
    });
    expect(goodReset.status).toBe(200);

    const oldSessionRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${oldToken}`);
    expect(oldSessionRes.status).toBe(401);

    const loginWithNewPw = await request(app).post('/api/v1/auth/login').send({
      email: 'reset@example.com',
      password: 'ResetPassword99',
    });
    expect(loginWithNewPw.status).toBe(200);
  });
});
