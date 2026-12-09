import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { AuditLog, User } from '@/lib/models';
import { generateTempPassword, invalidateUserAuthCache, protect } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const POST = protect(
  async (req, { user, params }) => {
    const target = await User.findById(params.id);
    if (!target) {
      return NextResponse.json({ message: 'Employee not found.' }, { status: 404 });
    }

    if (target.role === 'owner' && user.role !== 'owner') {
      return NextResponse.json(
        { message: 'Only the Owner can reset the Owner password.' },
        { status: 403 }
      );
    }

    if (target.role === 'admin' && user.role !== 'owner' && String(target._id) !== String(user._id)) {
      return NextResponse.json(
        { message: 'Only the Owner can reset an Admin password.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const customPassword = body.temporaryPassword ? String(body.temporaryPassword) : '';
    if (customPassword && customPassword.length < 8) {
      return NextResponse.json(
        { message: 'Temporary password must be at least 8 characters.' },
        { status: 400 }
      );
    }

    const temporaryPassword = customPassword || generateTempPassword(10);
    target.password = await bcrypt.hash(temporaryPassword, 12);
    target.mustChangePassword = true;
    target.passwordChangedAt = new Date();
    target.tokenVersion = (target.tokenVersion || 0) + 1;
    await target.save();
    invalidateUserAuthCache(target._id);

    await AuditLog.create({
      actor: user._id,
      action: 'PASSWORD_RESET',
      targetType: 'User',
      targetId: String(target._id),
      details: `Reset temporary password for ${target.employeeId || target.email}`,
    }).catch(() => {});

    return NextResponse.json({
      message: 'Temporary password reset successfully. Employee must change it on next login.',
      credentials: {
        loginId: target.employeeId || target.email,
        email: target.email,
        temporaryPassword,
      },
    });
  },
  { roles: ['owner', 'admin'], permission: 'employees.manage' }
);
