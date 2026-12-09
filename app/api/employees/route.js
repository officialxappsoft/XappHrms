import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { AuditLog, User } from '@/lib/models';
import {
  generateNextEmployeeId,
  generateTempPassword,
  getRoleConfigMap,
  protect,
  publicUser,
} from '@/lib/auth';
import { resolvePermissions, ROLES } from '@/lib/permissions';
import { today } from '@/lib/shared';

export const dynamic = 'force-dynamic';

export const GET = protect(
  async (req, { user }) => {
    const { searchParams } = new URL(req.url);
    const activeOnly = searchParams.get('activeOnly') === 'true';

    const query = activeOnly
      ? { role: { $ne: 'owner' }, isActive: { $ne: false } }
      : { role: { $ne: 'owner' } };
    const users = await User.find(query).select('-password').sort({ isActive: -1, name: 1 }).lean();
    const roleConfigMap = await getRoleConfigMap();

    const list = users.map((u) => {
      const enriched = { ...u, permissions: resolvePermissions(u, roleConfigMap) };
      return publicUser(enriched);
    });

    return NextResponse.json(list);
  },
  { anyPermission: ['employees.view', 'employees.manage', 'tasks.assign', 'dashboard.view'] }
);

export const POST = protect(
  async (req, { user }) => {
    const body = await req.json();
    const name = String(body.name || '').trim();
    const email = String(body.email || '').toLowerCase().trim();
    const requestedEmpId = String(body.employeeId || '').toUpperCase().trim();
    const role = String(body.role || 'employee').toLowerCase().trim();
    const department = String(body.department || '').trim();
    const designation = String(body.designation || '').trim();
    const phone = String(body.phone || '').trim();
    const joinDate = String(body.joinDate || today()).trim();
    const customPassword = body.temporaryPassword ? String(body.temporaryPassword) : '';

    if (!name || !email) {
      return NextResponse.json({ message: 'Full name and email are required.' }, { status: 400 });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ message: 'Please provide a valid work email address.' }, { status: 400 });
    }

    if (!ROLES.includes(role) || role === 'owner') {
      return NextResponse.json(
        { message: 'Role must be admin, manager, or employee.' },
        { status: 400 }
      );
    }

    if (role === 'admin' && user.role !== 'owner') {
      return NextResponse.json(
        { message: 'Only the Owner can create Admin accounts.' },
        { status: 403 }
      );
    }

    if (customPassword && customPassword.length < 8) {
      return NextResponse.json(
        { message: 'Temporary password must be at least 8 characters.' },
        { status: 400 }
      );
    }

    const existingEmail = await User.findOne({ email });
    if (existingEmail) {
      return NextResponse.json({ message: 'An account with this email already exists.' }, { status: 409 });
    }

    const employeeId = requestedEmpId || (await generateNextEmployeeId());
    const existingId = await User.findOne({ employeeId });
    if (existingId) {
      return NextResponse.json(
        { message: `Employee ID ${employeeId} is already in use.` },
        { status: 409 }
      );
    }

    const temporaryPassword = customPassword || generateTempPassword(10);
    const hashedPassword = await bcrypt.hash(temporaryPassword, 12);

    const leaveBalance = {
      annual: Number(body.leaveBalance?.annual ?? 12),
      sick: Number(body.leaveBalance?.sick ?? 6),
      casual: Number(body.leaveBalance?.casual ?? 6),
    };

    const created = await User.create({
      name,
      email,
      employeeId,
      password: hashedPassword,
      role,
      department,
      designation,
      phone,
      joinDate,
      isActive: true,
      mustChangePassword: true,
      leaveBalance,
    });

    await AuditLog.create({
      actor: user._id,
      action: 'EMPLOYEE_CREATED',
      targetType: 'User',
      targetId: String(created._id),
      details: `Created ${role} account ${employeeId} (${email})`,
    }).catch(() => {});

    const roleConfigMap = await getRoleConfigMap();
    const obj = created.toObject();
    obj.permissions = resolvePermissions(obj, roleConfigMap);

    return NextResponse.json(
      {
        employee: publicUser(obj),
        credentials: {
          loginId: created.employeeId,
          email: created.email,
          temporaryPassword,
        },
      },
      { status: 201 }
    );
  },
  { roles: ['owner', 'admin'], permission: 'employees.manage' }
);
