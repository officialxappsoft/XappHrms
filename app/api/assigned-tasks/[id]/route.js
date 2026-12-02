import { NextResponse } from 'next/server';
import { AssignedTask, AuditLog, User } from '@/lib/models';
import { protect } from '@/lib/auth';
import { hasAnyPermission, hasPermission } from '@/lib/permissions';

export const PATCH = protect(async (req, { user, params }) => {
  const task = await AssignedTask.findById(params.id);
  if (!task) {
    return NextResponse.json({ message: 'Assigned task not found.' }, { status: 404 });
  }

  const isAssignee = String(task.assignedTo) === String(user._id);
  const canManage = hasAnyPermission(user, ['tasks.manage_all', 'tasks.assign']);

  if (!isAssignee && !canManage) {
    return NextResponse.json({ message: 'Forbidden: you cannot update this task.' }, { status: 403 });
  }

  const body = await req.json();

  if (canManage) {
    if (body.title !== undefined) {
      const title = String(body.title).trim();
      if (!title) return NextResponse.json({ message: 'Title cannot be empty.' }, { status: 400 });
      task.title = title;
    }
    if (body.description !== undefined) task.description = String(body.description).trim();
    if (body.category !== undefined) task.category = body.category;
    if (body.priority !== undefined && ['low', 'medium', 'high', 'urgent'].includes(body.priority)) {
      task.priority = body.priority;
    }
    if (body.deadline !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(body.deadline)) {
      task.deadline = body.deadline;
    }
    if (body.estimatedHours !== undefined) {
      task.estimatedHours = Math.max(0, Number(body.estimatedHours) || 0);
    }
    if (body.assignedTo !== undefined && String(body.assignedTo) !== String(task.assignedTo)) {
      const nextAssignee = await User.findById(body.assignedTo).lean();
      if (!nextAssignee || nextAssignee.isActive === false) {
        return NextResponse.json({ message: 'Target assignee not found or inactive.' }, { status: 404 });
      }
      task.assignedTo = body.assignedTo;
    }
  }

  const prevStatus = task.status;
  const prevProgress = task.progress;

  if (
    body.status !== undefined &&
    ['todo', 'in_progress', 'review', 'completed', 'blocked'].includes(body.status)
  ) {
    task.status = body.status;
    if (body.status === 'completed') {
      task.progress = 100;
      task.completedAt = task.completedAt || new Date();
    } else {
      task.completedAt = null;
    }
  }

  if (body.progress !== undefined && body.status !== 'completed') {
    task.progress = Math.min(100, Math.max(0, Number(body.progress) || 0));
    if (task.progress === 100 && task.status !== 'completed') {
      task.status = 'completed';
      task.completedAt = new Date();
    }
  }

  const updateNote = String(body.updateMessage || '').trim();
  if (updateNote || task.status !== prevStatus || task.progress !== prevProgress) {
    task.updates.push({
      user: user._id,
      userName: user.name,
      message: updateNote || `Status: ${task.status}, Progress: ${task.progress}%`,
      status: task.status,
      progress: task.progress,
    });
  }

  await task.save();

  const populated = await AssignedTask.findById(task._id)
    .populate('assignedTo', 'name email employeeId role department designation')
    .populate('assignedBy', 'name email employeeId role')
    .lean();

  return NextResponse.json(populated);
});

export const DELETE = protect(
  async (req, { user, params }) => {
    const task = await AssignedTask.findById(params.id);
    if (!task) {
      return NextResponse.json({ message: 'Assigned task not found.' }, { status: 404 });
    }

    const canManageAll = hasPermission(user, 'tasks.manage_all') || user.role === 'owner' || user.role === 'admin';
    const isCreator = String(task.assignedBy) === String(user._id);

    if (!canManageAll && !isCreator) {
      return NextResponse.json(
        { message: 'Only Owner/Admin or the task creator can delete this assigned task.' },
        { status: 403 }
      );
    }

    await AssignedTask.deleteOne({ _id: task._id });

    await AuditLog.create({
      actor: user._id,
      action: 'TASK_DELETED',
      targetType: 'AssignedTask',
      targetId: String(task._id),
      details: `Deleted assigned task "${task.title}"`,
    }).catch(() => {});

    return NextResponse.json({ ok: true });
  },
  { anyPermission: ['tasks.manage_all', 'tasks.assign'] }
);
