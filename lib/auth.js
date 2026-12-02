import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { dbConnect, isDbConnected } from './db.js';
import { RoleConfig, User } from './models.js';
import { hasAnyPermission, hasPermission, resolvePermissions } from './permissions.js';

const COOKIE = 'token';

function getSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set in production');
  }
  return 'teamday-xappsoft-local-dev-secret-change-me';
}

export function setAuthCookie(user, req = null) {
  const payload = {
    id: String(user._id || user.id),
    role: user.role,
    tv: user.tokenVersion || 0,
  };

  const isHttps =
    process.env.COOKIE_SECURE === 'true' ||
    req?.headers?.get?.('x-forwarded-proto') === 'https' ||
    (typeof req?.url === 'string' && req.url.startsWith('https://'));

  const token = jwt.sign(payload, getSecret(), { expiresIn: '7d' });
  cookies().set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 86400,
    secure: Boolean(isHttps),
  });
}

export const clearAuthCookie = () => cookies().delete(COOKIE);

export const publicUser = (u) => ({
  id: String(u._id || u.id),
  _id: String(u._id || u.id),
  employeeId: u.employeeId || '',
  name: u.name,
  email: u.email,
  role: u.role,
  department: u.department || '',
  designation: u.designation || '',
  phone: u.phone || '',
  joinDate: u.joinDate || '',
  isActive: u.isActive !== false,
  mustChangePassword: Boolean(u.mustChangePassword),
  leaveBalance: u.leaveBalance || { annual: 12, sick: 6, casual: 6 },
  permissions: u.permissions || [],
  permissionsOverride: u.permissionsOverride || { grant: [], revoke: [] },
  lastLoginAt: u.lastLoginAt || null,
  createdAt: u.createdAt || null,
});

export async function getRoleConfigMap() {
  const configs = await RoleConfig.find().lean();
  const map = {};
  for (const cfg of configs) {
    map[cfg.role] = cfg.permissions || [];
  }
  return map;
}

/** Generate a random temporary password with uppercase, lowercase, digits, and symbol. */
export function generateTempPassword(length = 10) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$%&*!';
  const all = upper + lower + digits + symbols;

  const chars = [
    upper[crypto.randomInt(upper.length)],
    lower[crypto.randomInt(lower.length)],
    digits[crypto.randomInt(digits.length)],
    symbols[crypto.randomInt(symbols.length)],
  ];
  for (let i = chars.length; i < length; i++) {
    chars.push(all[crypto.randomInt(all.length)]);
  }
  // Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

/** Generate next sequential Xappsoft employee ID (e.g., XAP-001). */
export async function generateNextEmployeeId() {
  const users = await User.find({ employeeId: /^XAP-\d+$/i })
    .select('employeeId')
    .lean();
  let maxNum = 0;
  for (const u of users) {
    const match = /^XAP-(\d+)$/i.exec(u.employeeId || '');
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `XAP-${String(maxNum + 1).padStart(3, '0')}`;
}

/** Current authenticated active user from MongoDB, or null. */
export async function getUser() {
  const token = cookies().get(COOKIE)?.value;
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, getSecret());
    await dbConnect();
    if (!isDbConnected()) return null;

    const user = await User.findById(decoded.id).select('-password').lean();
    if (!user) return null;
    if (user.isActive === false) return null;

    // Invalidate tokens when tokenVersion has been incremented (password reset/change/revoke)
    if ((decoded.tv || 0) !== (user.tokenVersion || 0)) {
      return null;
    }

    const roleConfigMap = await getRoleConfigMap();
    user.permissions = resolvePermissions(user, roleConfigMap);
    return user;
  } catch {
    return null;
  }
}

const fail = (e) => {
  const isDbErr =
    e?.name === 'MongooseServerSelectionError' ||
    e?.message?.includes('MONGO_URI') ||
    e?.message?.includes('ECONNREFUSED');
  if (isDbErr) {
    return NextResponse.json(
      { message: 'Database connection unavailable. Please ensure MongoDB is running.' },
      { status: 503 }
    );
  }
  const status = e?.name === 'ValidationError' || e?.name === 'CastError' ? 400 : e?.status || 500;
  return NextResponse.json({ message: e.message || 'Server error' }, { status });
};

/** Wrap an open route (login). Ensures DB is connected. */
export const open = (fn) => async (req, ctx) => {
  try {
    await dbConnect();
    return await fn(req, ctx);
  } catch (e) {
    return fail(e);
  }
};

/**
 * Wrap a protected route with authentication, active status, first-login password policy,
 * and role/permission enforcement.
 */
export const protect =
  (fn, { permission, anyPermission, roles, allowMustChangePassword = false } = {}) =>
  async (req, ctx) => {
    try {
      await dbConnect();
      const user = await getUser();
      if (!user) {
        return NextResponse.json({ message: 'Authentication required. Please log in.' }, { status: 401 });
      }
      if (!allowMustChangePassword && user.mustChangePassword) {
        return NextResponse.json(
          {
            code: 'PASSWORD_CHANGE_REQUIRED',
            message: 'You must change your temporary password before continuing.',
          },
          { status: 403 }
        );
      }
      if (roles && !roles.includes(user.role)) {
        return NextResponse.json({ message: 'Forbidden: insufficient role privileges' }, { status: 403 });
      }
      if (permission && !hasPermission(user, permission)) {
        return NextResponse.json({ message: `Forbidden: missing permission (${permission})` }, { status: 403 });
      }
      if (anyPermission && !hasAnyPermission(user, anyPermission)) {
        return NextResponse.json({ message: 'Forbidden: insufficient permissions' }, { status: 403 });
      }
      return await fn(req, { user, params: ctx?.params });
    } catch (e) {
      return fail(e);
    }
  };
