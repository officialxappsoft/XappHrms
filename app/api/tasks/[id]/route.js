import { NextResponse } from 'next/server';
import { Task } from '@/lib/models';
import { protect } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';

const ALLOWED = ['title', 'category', 'status', 'workMode', 'notes', 'blockers', 'hours'];

export const PATCH = protect(async (req, { user, params }) => {
  const body = await req.json();
  const patch = Object.fromEntries(Object.entries(body).filter(([k]) => ALLOWED.includes(k)));

  if (patch.hours !== undefined) {
    patch.hours = Math.min(24, Math.max(0, Number(patch.hours) || 0));
  }

  const filter = hasPermission(user, 'tasks.manage_all')
    ? { _id: params.id }
    : { _id: params.id, user: user._id };

  const task = await Task.findOneAndUpdate(filter, patch, { new: true, runValidators: true })
    .populate('assignedTask', 'title priority status deadline')
    .lean();

  return task
    ? NextResponse.json(task)
    : NextResponse.json({ message: 'Work log not found.' }, { status: 404 });
});

export const DELETE = protect(async (req, { user, params }) => {
  const filter = hasPermission(user, 'tasks.manage_all')
    ? { _id: params.id }
    : { _id: params.id, user: user._id };

  const r = await Task.deleteOne(filter);
  return r.deletedCount
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ message: 'Work log not found.' }, { status: 404 });
});
