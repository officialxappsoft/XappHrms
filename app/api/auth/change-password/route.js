import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { AuditLog, User } from '@/lib/models';
import { protect, setAuthCookie, publicUser, getRoleConfigMap, invalidateUserAuthCache } from '@/lib/auth';
import { resolvePermissions } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

export const POST = protect(
  async (req, { user }) => {
    const { currentPassword, newPassword } = await req.json();

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { message: 'Current password and new password are required.' },
        { status: 400 }
      );
    }

    if (String(newPassword).length < 8) {
      return NextResponse.json(
        { message: 'New password must be at least 8 characters long.' },
        { status: 400 }
      );
    }

    if (currentPassword === newPassword) {
      return NextResponse.json(
        { message: 'New password must be different from your temporary or current password.' },
        { status: 400 }
      );
    }

    const dbUser = await User.findById(user._id);
    if (!dbUser) {
      return NextResponse.json({ message: 'User not found.' }, { status: 404 });
    }

    const ok = await bcrypt.compare(String(currentPassword), dbUser.password);
    if (!ok) {
      return NextResponse.json({ message: 'Current password is incorrect.' }, { status: 401 });
    }

    dbUser.password = await bcrypt.hash(String(newPassword), 12);
    dbUser.mustChangePassword = false;
    dbUser.passwordChangedAt = new Date();
    dbUser.tokenVersion = (dbUser.tokenVersion || 0) + 1;
    await dbUser.save();

    await AuditLog.create({
      actor: dbUser._id,
      action: 'PASSWORD_CHANGED',
      targetType: 'User',
      targetId: String(dbUser._id),
      details: `${dbUser.employeeId || dbUser.email} updated their password`,
    }).catch(() => {});

    const roleConfigMap = await getRoleConfigMap();
    const userObj = dbUser.toObject();
    userObj.permissions = resolvePermissions(userObj, roleConfigMap);

    invalidateUserAuthCache(dbUser._id);
    const res = NextResponse.json({ user: publicUser(userObj), message: 'Password updated successfully.' });
    setAuthCookie(userObj, req, res);
    return res;
  },
  { allowMustChangePassword: true }
);
