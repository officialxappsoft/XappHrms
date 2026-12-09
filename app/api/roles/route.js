import { NextResponse } from 'next/server';
import { AuditLog, RoleConfig, User } from '@/lib/models';
import { getRoleConfigMap, invalidateRoleConfigCache, invalidateUserAuthCache, protect, publicUser } from '@/lib/auth';
import {
  ALL_PERMISSION_KEYS,
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSIONS,
  resolvePermissions,
  ROLE_META,
  ROLES,
} from '@/lib/permissions';

export const dynamic = 'force-dynamic';

export const GET = protect(
  async () => {
    const roleConfigMap = await getRoleConfigMap();
    const rolePermissions = {
      owner: [...ALL_PERMISSION_KEYS],
      admin: roleConfigMap.admin || DEFAULT_ROLE_PERMISSIONS.admin,
      manager: roleConfigMap.manager || DEFAULT_ROLE_PERMISSIONS.manager,
      employee: roleConfigMap.employee || DEFAULT_ROLE_PERMISSIONS.employee,
    };

    const users = await User.find({ role: { $ne: 'owner' } })
      .select('-password')
      .sort({ name: 1 })
      .lean();

    const employees = users.map((u) => {
      const enriched = { ...u, permissions: resolvePermissions(u, roleConfigMap) };
      return publicUser(enriched);
    });

    return NextResponse.json({
      roles: ROLES,
      roleMeta: ROLE_META,
      permissionsCatalog: PERMISSIONS,
      rolePermissions,
      employees,
    });
  },
  { anyPermission: ['roles.manage', 'employees.manage'] }
);

export const PUT = protect(
  async (req, { user }) => {
    const body = await req.json();

    if (body.type === 'role') {
      const role = String(body.role || '').toLowerCase().trim();
      if (!['admin', 'manager', 'employee'].includes(role)) {
        return NextResponse.json(
          { message: 'Only admin, manager, and employee role permissions can be customized.' },
          { status: 400 }
        );
      }

      const rawPerms = Array.isArray(body.permissions) ? body.permissions : [];
      const cleanPerms = Array.from(
        new Set(rawPerms.filter((p) => ALL_PERMISSION_KEYS.includes(p)))
      );

      await RoleConfig.findOneAndUpdate(
        { role },
        { role, permissions: cleanPerms, updatedBy: user._id },
        { upsert: true, new: true }
      );
      invalidateRoleConfigCache();

      await AuditLog.create({
        actor: user._id,
        action: 'ROLE_PERMISSIONS_UPDATED',
        targetType: 'RoleConfig',
        targetId: role,
        details: `Updated ${role} permissions (${cleanPerms.length} enabled)`,
      }).catch(() => {});

      return NextResponse.json({ role, permissions: cleanPerms });
    }

    if (body.type === 'user') {
      const target = await User.findById(body.userId);
      if (!target) {
        return NextResponse.json({ message: 'Employee not found.' }, { status: 404 });
      }
      if (target.role === 'owner') {
        return NextResponse.json({ message: 'Owner always retains all permissions.' }, { status: 400 });
      }

      const grant = Array.isArray(body.grant)
        ? body.grant.filter((p) => ALL_PERMISSION_KEYS.includes(p))
        : [];
      const revoke = Array.isArray(body.revoke)
        ? body.revoke.filter((p) => ALL_PERMISSION_KEYS.includes(p) && !grant.includes(p))
        : [];

      target.permissionsOverride = { grant, revoke };
      await target.save();
      invalidateUserAuthCache(target._id);

      await AuditLog.create({
        actor: user._id,
        action: 'USER_PERMISSIONS_UPDATED',
        targetType: 'User',
        targetId: String(target._id),
        details: `Updated custom permissions for ${target.employeeId || target.email}`,
      }).catch(() => {});

      const roleConfigMap = await getRoleConfigMap();
      const obj = target.toObject();
      obj.permissions = resolvePermissions(obj, roleConfigMap);
      return NextResponse.json({ employee: publicUser(obj) });
    }

    return NextResponse.json({ message: 'Invalid update type.' }, { status: 400 });
  },
  { permission: 'roles.manage' }
);
