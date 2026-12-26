import 'dotenv/config';
import mongoose from 'mongoose';
import User from '../src/models/User.js';
import Subject from '../src/models/Subject.js';
import StudySession from '../src/models/StudySession.js';
import Task from '../src/models/Task.js';
import Friendship from '../src/models/Friendship.js';
import StudyRoom from '../src/models/StudyRoom.js';
import { resetPresenceStore } from '../src/socket/index.js';

const TEST_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017';
const TEST_DB_NAME = 'focusclock_test';

export const connectTestDb = async () => {
  process.env.NODE_ENV = 'test';
  if (!process.env.JWT_SECRET) {
    process.env.JWT_SECRET = 'focusclock-test-only-jwt-secret';
  }

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(TEST_URI, {
      dbName: TEST_DB_NAME,
      serverSelectionTimeoutMS: 5000,
    });
  }

  await Promise.all([
    User.syncIndexes(),
    Subject.syncIndexes(),
    StudySession.syncIndexes(),
    Task.syncIndexes(),
    Friendship.syncIndexes(),
    StudyRoom.syncIndexes(),
  ]);
};

export const clearTestDb = async () => {
  resetPresenceStore();
  if (mongoose.connection.readyState !== 1) return;
  await Promise.all([
    User.deleteMany({}),
    Subject.deleteMany({}),
    StudySession.deleteMany({}),
    Task.deleteMany({}),
    Friendship.deleteMany({}),
    StudyRoom.deleteMany({}),
  ]);
};

export const disconnectTestDb = async () => {
  resetPresenceStore();
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};
