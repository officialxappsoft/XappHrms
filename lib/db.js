import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { AttendanceSettings, DEFAULT_OFFICE_COORDS, RoleConfig, User } from './models.js';
import { DEFAULT_ROLE_PERMISSIONS } from './permissions.js';

const cache = (globalThis._mongoCache ||= { promise: null, seeded: false, seedPromise: null });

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

    const { OWNER_NAME = 'Xappsoft Owner', OWNER_EMAIL, OWNER_PASSWORD } = process.env;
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
  return mongoose.connection && mongoose.connection.readyState === 1;
}

export async function dbConnect() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error('MONGO_URI environment variable is not configured');
  }

  if (isDbConnected()) {
    if (!cache.seeded) {
      await ensureSeedData();
    }
    return mongoose;
  }

  if (mongoose.connection?.readyState === 2 && cache.promise) {
    return await cache.promise;
  }

  try {
    cache.promise ||= mongoose
      .connect(uri, {
        serverSelectionTimeoutMS: 15000,
        connectTimeoutMS: 10000,
        socketTimeoutMS: 45000,
        maxPoolSize: 10,
      })
      .then(async (m) => {
        await ensureSeedData();
        return m;
      })
      .catch((e) => {
        cache.promise = null;
        throw e;
      });

    return await cache.promise;
  } catch (err) {
    cache.promise = null;
    throw err;
  }
}
