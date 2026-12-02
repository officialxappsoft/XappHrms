import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { RoleConfig, User } from './models.js';
import { DEFAULT_ROLE_PERMISSIONS } from './permissions.js';

const cache = (globalThis._mongoCache ||= { promise: null, seeded: false });

async function ensureSeedData() {
  if (cache.seeded) return;

  // Seed default role permission templates if missing
  for (const role of ['admin', 'manager', 'employee']) {
    const existing = await RoleConfig.findOne({ role });
    if (!existing) {
      await RoleConfig.create({
        role,
        permissions: DEFAULT_ROLE_PERMISSIONS[role],
      });
    }
  }

  // Ensure initial Owner account from environment variables if no owner exists yet
  const { OWNER_NAME = 'Xappsoft Owner', OWNER_EMAIL, OWNER_PASSWORD } = process.env;
  if (OWNER_EMAIL && OWNER_PASSWORD) {
    const existingOwner = await User.findOne({
      $or: [{ email: OWNER_EMAIL.toLowerCase().trim() }, { role: 'owner' }],
    });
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

  cache.seeded = true;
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
    await ensureSeedData();
    return mongoose;
  }

  try {
    cache.promise ||= mongoose
      .connect(uri, {
        serverSelectionTimeoutMS: 5000,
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
