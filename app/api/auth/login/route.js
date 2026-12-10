import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { AuditLog, User } from '@/lib/models';
import { open, setAuthCookie, publicUser, getRoleConfigMap, invalidateUserAuthCache } from '@/lib/auth';
import { resolvePermissions } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

export const POST = open(async (req) => {
  const body = await req.json();
  const identifier = String(body.identifier || body.email || body.employeeId || '').trim();
  const password = String(body.password || '');

  if (!identifier || !password) {
    return NextResponse.json(
      { message: 'Login ID (or email) and password are required.' },
      { status: 400 }
    );
  }

  const lower = identifier.toLowerCase();
  const upper = identifier.toUpperCase();

  const user = await User.findOne({
    $or: [{ email: lower }, { employeeId: upper }],
  });

  if (!user || !(await bcrypt.compare(password, user.password))) {
    return NextResponse.json({ message: 'Invalid login ID/email or password.' }, { status: 401 });
  }

  if (user.isActive === false) {
    return NextResponse.json(
      { message: 'Your account has been disabled. Please contact HealthxMart Admin or Owner.' },
      { status: 403 }
    );
  }

  user.lastLoginAt = new Date();
  await user.save();

  await AuditLog.create({
    actor: user._id,
    action: 'USER_LOGIN',
    targetType: 'User',
    targetId: String(user._id),
    details: `${user.employeeId || user.email} logged in`,
  }).catch(() => {});

  const roleConfigMap = await getRoleConfigMap();
  const userObj = user.toObject();
  userObj.permissions = resolvePermissions(userObj, roleConfigMap);

  invalidateUserAuthCache(user._id);
  const res = NextResponse.json({ user: publicUser(userObj) });
  setAuthCookie(userObj, req, res);
  return res;
});
