import { NextResponse } from 'next/server';
import { User } from '@/lib/models';
import { protect } from '@/lib/auth';

export const GET = protect(
  async () => {
    const users = await User.find({ role: { $ne: 'owner' }, isActive: { $ne: false } })
      .select('name email employeeId role department designation isActive')
      .sort('name')
      .lean();
    return NextResponse.json(users);
  },
  { anyPermission: ['employees.view', 'employees.manage', 'dashboard.view', 'tasks.view_all'] }
);
