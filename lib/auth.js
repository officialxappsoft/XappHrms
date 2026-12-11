import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { dbConnect, isDbConnected, isTransientDbError } from './db.js';
import { RoleConfig, User } from './models.js';
import { hasAnyPermission, hasPermission, resolvePermissions } from './permissions.js';

const COOKIE = 'token';
const ROLE_CONFIG_TTL_MS = 60_000;
const USER_AUTH_TTL_MS = 8_000;

const roleConfigCache = (globalThis._roleConfigCache ||= { map: null, expiresAt: 0 });
const userAuthCache = (globalThis._userAuthCache ||= new Map());

function getSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set in production');
  }
  return 'teamday-healthxmart-local-dev-secret-change-me';
}

function getCookieOptions(req = null) {
  const explicit = process.env.COOKIE_SECURE;
  const proto = req?.headers?.get?.('x-forwarded-proto') || '';
  const isHttps =
    explicit === 'true'
      ? true
      : explicit === 'false'
        ? false
        : proto.includes('https') ||
          (typeof req?.url === 'string' && req.url.startsWith('https://'));

  return {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 86400,
    secure: Boolean(isHttps),
  };
}

export function setAuthCookie(user, req = null, res = null) {
  const payload = {
    id: String(user._id || user.id),
    role: user.role,
    tv: user.tokenVersion || 0,
  };

  const token = jwt.sign(payload, getSecret(), { expiresIn: '7d' });
  const opts = getCookieOptions(req);
  if (res?.cookies) {
    res.cookies.set(COOKIE, token, opts);
  } else {
    cookies().set(COOKIE, token, opts);
  }
}

export function clearAuthCookie(res = null) {
  if (res?.cookies) {
    res.cookies.set(COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 });
  } else {
    cookies().delete(COOKIE);
  }
}

export function invalidateRoleConfigCache() {
  roleConfigCache.map = null;
  roleConfigCache.expiresAt = 0;
  userAuthCache.clear();
}

export function invalidateUserAuthCache(userId) {
  if (!userId) return;
  const prefix = `${String(userId)}:`;
  for (const key of userAuthCache.keys()) {
    if (key.startsWith(prefix)) {
      userAuthCache.delete(key);
    }
  }
}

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

export async function getRoleConfigMap({ fresh = false } = {}) {
  const now = Date.now();
  if (!fresh && roleConfigCache.map && roleConfigCache.expiresAt > now) {
    return roleConfigCache.map;
  }
  const configs = await RoleConfig.find().lean();
  const map = {};
  for (const cfg of configs) {
    map[cfg.role] = cfg.permissions || [];
  }
  roleConfigCache.map = map;
  roleConfigCache.expiresAt = now + ROLE_CONFIG_TTL_MS;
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
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

/** Generate next sequential HealthxMart employee ID (e.g., XAP-001). */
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

function verifyTokenFromCookie() {
  const token = cookies().get(COOKIE)?.value;
  if (!token) return null;
  try {
    return jwt.verify(token, getSecret());
  } catch {
    return null;
  }
}

async function withDbRetry(fn, { allowRetry = true } = {}) {
  try {
    await dbConnect();
    return await fn();
  } catch (err) {
    if (!allowRetry || !isTransientDbError(err) || String(err?.message || '').includes('MONGO_URI')) {
      throw err;
    }
    await dbConnect({ forceReset: true });
    return await fn();
  }
}

/** Current authenticated active user from MongoDB, or null. */
export async function getUser({ throwOnDbError = false } = {}) {
  const decoded = verifyTokenFromCookie();
  if (!decoded?.id) return null;

  const cacheKey = `${decoded.id}:${decoded.tv || 0}`;
  const cached = userAuthCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.user;
  }

  try {
    const [user, roleConfigMap] = await withDbRetry(async () => {
      if (!isDbConnected()) {
        throw new Error('Database connection unavailable');
      }
      return await Promise.all([
        User.findById(decoded.id).select('-password').lean(),
        getRoleConfigMap(),
      ]);
    });

    if (!user || user.isActive === false) return null;

    if ((decoded.tv || 0) !== (user.tokenVersion || 0)) {
      return null;
    }

    user.permissions = resolvePermissions(user, roleConfigMap);

    if (userAuthCache.size > 500) {
      userAuthCache.clear();
    }
    userAuthCache.set(cacheKey, {
      user,
      expiresAt: Date.now() + USER_AUTH_TTL_MS,
    });

    return user;
  } catch (err) {
    if (throwOnDbError) throw err;
    return null;
  }
}

const fail = (e) => {
  if (isTransientDbError(e)) {
    return NextResponse.json(
      { message: 'Database connection unavailable. Please try again in a moment.' },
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
    if (!isDbConnected()) {
      await dbConnect({ forceReset: true });
    }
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
      const user = await getUser({ throwOnDbError: true });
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
      const isReadMethod = !req?.method || req.method === 'GET' || req.method === 'HEAD';
      return await withDbRetry(
        async () => {
          if (!isDbConnected()) {
            throw new Error('Database connection unavailable');
          }
          return await fn(req, { user, params: ctx?.params });
        },
        { allowRetry: isReadMethod }
      );
    } catch (e) {
      return fail(e);
    }
  };
