import { NextResponse } from 'next/server';
import { Task } from '@/lib/models';
import { protect } from '@/lib/auth';

// GET /api/owner/tasks?from=YYYY-MM-DD  (omit "from" for all time)
export const GET = protect(
  async (req) => {
    const from = new URL(req.url).searchParams.get('from');
    const q = /^\d{4}-\d{2}-\d{2}$/.test(from || '') ? { date: { $gte: from } } : {};

    const tasks = await Task.find(q)
      .populate('user', 'name email employeeId role department designation')
      .populate('assignedTask', 'title priority status deadline')
      .sort({ date: -1, createdAt: -1 })
      .lean();

    return NextResponse.json(tasks);
  },
  { anyPermission: ['reports.view_daily', 'tasks.view_all', 'dashboard.view'] }
);
