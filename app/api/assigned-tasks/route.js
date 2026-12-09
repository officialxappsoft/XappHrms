import { NextResponse } from 'next/server';
import { AssignedTask, AuditLog, User } from '@/lib/models';
import { protect } from '@/lib/auth';
import { hasAnyPermission } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

export const GET = protect(async (req, { user }) => {
  const { searchParams } = new URL(req.url);
  const mine = searchParams.get('mine') === 'true';
  const assignedTo = searchParams.get('assignedTo');
  const status = searchParams.get('status');
  const priority = searchParams.get('priority');

  const canViewAll = hasAnyPermission(user, ['tasks.view_all', 'tasks.assign', 'tasks.manage_all']);
  const query = {};

  if (!canViewAll || mine) {
    query.assignedTo = user._id;
  } else if (assignedTo) {
    query.assignedTo = assignedTo;
  }

  if (status) query.status = status;
  if (priority) query.priority = priority;

  const tasks = await AssignedTask.find(query)
    .populate('assignedTo', 'name email employeeId role department designation')
    .populate('assignedBy', 'name email employeeId role')
    .sort({ deadline: 1, createdAt: -1 })
    .lean();

  return NextResponse.json(tasks);
});

export const POST = protect(
  async (req, { user }) => {
    const body = await req.json();
    const title = String(body.title || '').trim();
    const description = String(body.description || '').trim();
    const assignedTo = body.assignedTo;
    const deadline = String(body.deadline || '').trim();
    const priority = ['low', 'medium', 'high', 'urgent'].includes(body.priority)
      ? body.priority
      : 'medium';
    const category = body.category || 'Development';
    const estimatedHours = Math.max(0, Number(body.estimatedHours) || 0);

    if (!title || !assignedTo || !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
      return NextResponse.json(
        { message: 'Title, assignee, and valid deadline (YYYY-MM-DD) are required.' },
        { status: 400 }
      );
    }

    const assignee = await User.findById(assignedTo).lean();
    if (!assignee || assignee.isActive === false) {
      return NextResponse.json({ message: 'Selected employee is not active or does not exist.' }, { status: 404 });
    }

    const created = await AssignedTask.create({
      title,
      description,
      assignedTo,
      assignedBy: user._id,
      category,
      priority,
      status: 'todo',
      deadline,
      progress: 0,
      estimatedHours,
      updates: [
        {
          user: user._id,
          userName: user.name,
          message: `Task assigned to ${assignee.name} (Priority: ${priority}, Deadline: ${deadline})`,
          status: 'todo',
          progress: 0,
        },
      ],
    });

    await AuditLog.create({
      actor: user._id,
      action: 'TASK_ASSIGNED',
      targetType: 'AssignedTask',
      targetId: String(created._id),
      details: `Assigned "${title}" to ${assignee.employeeId || assignee.email} due ${deadline}`,
    }).catch(() => {});

    const populated = await AssignedTask.findById(created._id)
      .populate('assignedTo', 'name email employeeId role department designation')
      .populate('assignedBy', 'name email employeeId role')
      .lean();

    return NextResponse.json(populated, { status: 201 });
  },
  { permission: 'tasks.assign' }
);
