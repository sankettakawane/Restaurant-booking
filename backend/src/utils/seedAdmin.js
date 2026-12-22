import bcrypt from 'bcrypt';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { ROLES } from '../constants/roles.js';
import { User } from '../models/User.js';

async function seedAdmin() {
  const email = (process.env.SEED_ADMIN_EMAIL || 'admin@tableease.com').toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || 'Admin@12345';
  const name = process.env.SEED_ADMIN_NAME || 'Platform Super Admin';

  await connectDB(env.MONGODB_URI);

  const existing = await User.findOne({ email });
  if (existing) {
    console.log(`Super Admin already exists: ${email}`);
    await disconnectDB();
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await User.create({
    name,
    email,
    passwordHash,
    role: ROLES.SUPER_ADMIN,
  });

  console.log(`Seeded Super Admin: ${email}`);
  await disconnectDB();
}

seedAdmin().catch(async (err) => {
  console.error('Failed to seed Super Admin:', err);
  await disconnectDB();
  process.exit(1);
});
