import { NextResponse } from 'next/server';
import { AuditLog, User } from '@/lib/models';
import { getRoleConfigMap, invalidateUserAuthCache, protect, publicUser } from '@/lib/auth';
import { hasPermission, resolvePermissions, ROLES } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

export const GET = protect(
  async (req, { params }) => {
    const target = await User.findById(params.id).select('-password').lean();
    if (!target) {
      return NextResponse.json({ message: 'Employee not found.' }, { status: 404 });
    }
    const roleConfigMap = await getRoleConfigMap();
    target.permissions = resolvePermissions(target, roleConfigMap);
    return NextResponse.json({ employee: publicUser(target) });
  },
  { anyPermission: ['employees.view', 'employees.manage'] }
);

export const PATCH = protect(
  async (req, { user, params }) => {
    const target = await User.findById(params.id);
    if (!target) {
      return NextResponse.json({ message: 'Employee not found.' }, { status: 404 });
    }

    if (target.role === 'owner' && user.role !== 'owner') {
      return NextResponse.json({ message: 'Only the Owner can modify the Owner account.' }, { status: 403 });
    }

    const body = await req.json();
    const isSelf = String(target._id) === String(user._id);

    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name) return NextResponse.json({ message: 'Name cannot be empty.' }, { status: 400 });
      target.name = name;
    }

    if (body.email !== undefined) {
      const email = String(body.email).toLowerCase().trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json({ message: 'Invalid email address.' }, { status: 400 });
      }
      const dup = await User.findOne({ email, _id: { $ne: target._id } });
      if (dup) return NextResponse.json({ message: 'Email already in use.' }, { status: 409 });
      target.email = email;
    }

    if (body.employeeId !== undefined) {
      const empId = String(body.employeeId).toUpperCase().trim();
      if (empId) {
        const dup = await User.findOne({ employeeId: empId, _id: { $ne: target._id } });
        if (dup) return NextResponse.json({ message: 'Employee ID already in use.' }, { status: 409 });
        target.employeeId = empId;
      }
    }

    if (body.role !== undefined && body.role !== target.role) {
      const nextRole = String(body.role).toLowerCase().trim();
      if (!ROLES.includes(nextRole) || nextRole === 'owner') {
        return NextResponse.json({ message: 'Invalid role selection.' }, { status: 400 });
      }
      if (isSelf) {
        return NextResponse.json({ message: 'You cannot change your own role.' }, { status: 400 });
      }
      if (target.role === 'owner') {
        return NextResponse.json({ message: 'Cannot change the Owner role.' }, { status: 403 });
      }
      if ((nextRole === 'admin' || target.role === 'admin') && user.role !== 'owner') {
        return NextResponse.json(
          { message: 'Only the Owner can promote to or demote from Admin.' },
          { status: 403 }
        );
      }
      target.role = nextRole;
    }

    if (body.department !== undefined) target.department = String(body.department).trim();
    if (body.designation !== undefined) target.designation = String(body.designation).trim();
    if (body.phone !== undefined) target.phone = String(body.phone).trim();
    if (body.joinDate !== undefined) target.joinDate = String(body.joinDate).trim();

    if (body.leaveBalance !== undefined) {
      target.leaveBalance = {
        annual: Math.max(0, Number(body.leaveBalance.annual ?? target.leaveBalance?.annual ?? 12)),
        sick: Math.max(0, Number(body.leaveBalance.sick ?? target.leaveBalance?.sick ?? 6)),
        casual: Math.max(0, Number(body.leaveBalance.casual ?? target.leaveBalance?.casual ?? 6)),
      };
    }

    let action = 'EMPLOYEE_UPDATED';
    if (body.isActive !== undefined) {
      const nextActive = Boolean(body.isActive);
      if (isSelf && !nextActive) {
        return NextResponse.json({ message: 'You cannot disable your own account.' }, { status: 400 });
      }
      if (target.role === 'owner' && !nextActive) {
        return NextResponse.json({ message: 'Cannot disable the Owner account.' }, { status: 403 });
      }
      if (target.isActive !== nextActive) {
        target.isActive = nextActive;
        if (!nextActive) {
          target.tokenVersion = (target.tokenVersion || 0) + 1;
          action = 'ACCOUNT_DISABLED';
        } else {
          action = 'ACCOUNT_ENABLED';
        }
      }
    }

    if (body.permissionsOverride !== undefined && hasPermission(user, 'roles.manage')) {
      const grant = Array.isArray(body.permissionsOverride.grant)
        ? body.permissionsOverride.grant.map(String)
        : [];
      const revoke = Array.isArray(body.permissionsOverride.revoke)
        ? body.permissionsOverride.revoke.map(String)
        : [];
      target.permissionsOverride = { grant, revoke };
    }

    await target.save();
    invalidateUserAuthCache(target._id);

    await AuditLog.create({
      actor: user._id,
      action,
      targetType: 'User',
      targetId: String(target._id),
      details: `${action} for ${target.employeeId || target.email}`,
    }).catch(() => {});

    const roleConfigMap = await getRoleConfigMap();
    const obj = target.toObject();
    obj.permissions = resolvePermissions(obj, roleConfigMap);

    return NextResponse.json({ employee: publicUser(obj) });
  },
  { roles: ['owner', 'admin'], permission: 'employees.manage' }
);
