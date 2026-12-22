import fs from 'fs';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { User } from '../src/models/User.js';
import { Restaurant } from '../src/models/Restaurant.js';
import { Table } from '../src/models/Table.js';
import { Booking } from '../src/models/Booking.js';
import { Notification } from '../src/models/Notification.js';
import { Review } from '../src/models/Review.js';

let replSet;

export async function setupTestDB() {
  process.env.NODE_ENV = 'test';

  const systemBinary = fs.existsSync('/opt/homebrew/bin/mongod')
    ? '/opt/homebrew/bin/mongod'
    : undefined;

  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
    binary: systemBinary ? { systemBinary } : undefined,
  });

  const uri = replSet.getUri();
  await mongoose.connect(uri);

  await Promise.all([
    User.createIndexes(),
    Restaurant.createIndexes(),
    Table.createIndexes(),
    Booking.createIndexes(),
    Notification.createIndexes(),
    Review.createIndexes(),
  ]);
}

export async function clearTestDB() {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

export async function teardownTestDB() {
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
  }
}
