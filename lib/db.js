import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { AttendanceSettings, DEFAULT_OFFICE_COORDS, RoleConfig, User } from './models.js';
import { DEFAULT_ROLE_PERMISSIONS } from './permissions.js';

const cache = (globalThis._mongoCache ||= {
  promise: null,
  seeded: false,
  seedPromise: null,
  resetPromise: null,
  listenersAttached: false,
});

export function isTransientDbError(err) {
  if (!err) return false;
  const name = String(err.name || '');
  const msg = String(err.message || '');
  const code = String(err.code || '');
  return (
    name === 'MongooseServerSelectionError' ||
    name === 'MongoServerSelectionError' ||
    name === 'MongoNetworkError' ||
    name === 'MongoNetworkTimeoutError' ||
    name === 'MongoNotConnectedError' ||
    name === 'MongoPoolClearedError' ||
    name === 'MongoWaitQueueTimeoutError' ||
    code === 'ECONNREFUSED' ||
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    code === 'ESOCKETTIMEDOUT' ||
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN' ||
    msg.includes('MONGO_URI') ||
    msg.includes('Database connection unavailable') ||
    msg.includes('Client must be connected before running operations') ||
    msg.includes('Topology is closed') ||
    msg.includes('pool is closed') ||
    msg.includes('buffering timed out') ||
    msg.includes('ECONNREFUSED') ||
    msg.includes('ECONNRESET') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('ENOTFOUND') ||
    msg.includes('EAI_AGAIN') ||
    msg.includes('querySrv')
  );
}

function attachConnectionListeners() {
  if (cache.listenersAttached || !mongoose.connection) return;
  cache.listenersAttached = true;

  const clearPromise = () => {
    cache.promise = null;
  };
  mongoose.connection.on('disconnected', clearPromise);
  mongoose.connection.on('close', clearPromise);
  mongoose.connection.on('error', clearPromise);
}

async function ensureSeedData() {
  if (cache.seeded) return;
  if (cache.seedPromise) return cache.seedPromise;

  cache.seedPromise = (async () => {
    const roles = ['admin', 'manager', 'employee'];
    const existingConfigs = await RoleConfig.find({ role: { $in: roles } })
      .select('role')
      .lean();
    const existingSet = new Set(existingConfigs.map((c) => c.role));

    const missing = roles.filter((r) => !existingSet.has(r));
    if (missing.length) {
      await RoleConfig.insertMany(
        missing.map((role) => ({
          role,
          permissions: DEFAULT_ROLE_PERMISSIONS[role],
        })),
        { ordered: false }
      ).catch(() => {});
    }

    const { OWNER_NAME = 'HealthxMart Owner', OWNER_EMAIL, OWNER_PASSWORD } = process.env;
    if (OWNER_EMAIL && OWNER_PASSWORD) {
      const existingOwner = await User.findOne({
        $or: [{ email: OWNER_EMAIL.toLowerCase().trim() }, { role: 'owner' }],
      })
        .select('_id')
        .lean();
      if (!existingOwner) {
        await User.create({
          name: OWNER_NAME,
          email: OWNER_EMAIL.toLowerCase().trim(),
          employeeId: 'XAP-000',
          password: await bcrypt.hash(OWNER_PASSWORD, 12),
          role: 'owner',
          department: 'Executive',
          designation: 'Founder / Owner',
          isActive: true,
          mustChangePassword: false,
        });
      }
    }

    await AttendanceSettings.findOneAndUpdate(
      { key: 'default' },
      { $setOnInsert: { key: 'default', ...DEFAULT_OFFICE_COORDS } },
      { upsert: true }
    ).catch(() => {});

    cache.seeded = true;
  })().finally(() => {
    cache.seedPromise = null;
  });

  return cache.seedPromise;
}

export function isDbConnected() {
  return Boolean(mongoose.connection && mongoose.connection.readyState === 1);
}

async function connectWithRetry(uri) {
  const opts = {
    serverSelectionTimeoutMS: 15000,
    connectTimeoutMS: 15000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10,
    minPoolSize: 1,
    maxIdleTimeMS: 60000,
    heartbeatFrequencyMS: 10000,
    retryReads: true,
    retryWrites: true,
  };

  try {
    const m = await mongoose.connect(uri, opts);
    if (!isDbConnected()) {
      throw new Error('Database connection unavailable');
    }
    return m;
  } catch (err) {
    if (!isTransientDbError(err) || String(err?.message || '').includes('MONGO_URI')) {
      throw err;
    }
    await mongoose.disconnect().catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 350));
    const m = await mongoose.connect(uri, opts);
    if (!isDbConnected()) {
      throw new Error('Database connection unavailable');
    }
    return m;
  }
}

export async function dbConnect({ forceReset = false } = {}) {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error('MONGO_URI environment variable is not configured');
  }

  attachConnectionListeners();

  if (forceReset) {
    if (!cache.resetPromise) {
      cache.resetPromise = (async () => {
        cache.promise = null;
        await mongoose.disconnect().catch(() => {});
      })().finally(() => {
        cache.resetPromise = null;
      });
    }
    await cache.resetPromise;
  } else if (cache.resetPromise) {
    await cache.resetPromise;
  }

  if (isDbConnected()) {
    cache.promise = null;
    if (!cache.seeded) {
      await ensureSeedData();
    }
    return mongoose;
  }

  if (mongoose.connection?.readyState === 2) {
    if (cache.promise) {
      await cache.promise.catch(() => {});
    } else {
      await mongoose.connection.asPromise().catch(() => {});
    }
    if (isDbConnected()) {
      if (!cache.seeded) {
        await ensureSeedData();
      }
      return mongoose;
    }
  }

  if (mongoose.connection?.readyState === 3) {
    cache.promise = null;
    await mongoose.disconnect().catch(() => {});
  }

  if (!cache.promise) {
    cache.promise = connectWithRetry(uri).finally(() => {
      cache.promise = null;
    });
  }

  await cache.promise;

  if (!isDbConnected()) {
    throw new Error('Database connection unavailable');
  }

  if (!cache.seeded) {
    await ensureSeedData();
  }

  return mongoose;
}
