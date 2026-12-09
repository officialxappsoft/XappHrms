import { NextResponse } from 'next/server';
import { AuditLog, LeaveRequest } from '@/lib/models';
import { protect } from '@/lib/auth';
import { hasAnyPermission } from '@/lib/permissions';
import { calcLeaveDays, getMonthRange, LEAVE_TYPES } from '@/lib/shared';

export const dynamic = 'force-dynamic';

export const GET = protect(async (req, { user }) => {
  const { searchParams } = new URL(req.url);
  const scope = searchParams.get('scope');
  const status = searchParams.get('status');
  const userId = searchParams.get('userId');
  const month = searchParams.get('month');

  const canViewAll = hasAnyPermission(user, ['leaves.view_all', 'leaves.approve']);
  const query = {};

  if (!canViewAll || scope === 'mine') {
    query.user = user._id;
  } else if (userId) {
    query.user = userId;
  }

  if (status) query.status = status;
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    const { start, end } = getMonthRange(month);
    query.startDate = { $lte: end };
    query.endDate = { $gte: start };
  }

  const leaves = await LeaveRequest.find(query)
    .populate('user', 'name email employeeId role department designation leaveBalance')
    .populate('reviewedBy', 'name email role')
    .sort({ createdAt: -1 })
    .lean();

  return NextResponse.json(leaves);
});

export const POST = protect(
  async (req, { user }) => {
    if (user.role === 'owner') {
      return NextResponse.json(
        { message: 'Owners manage team leaves and do not apply for leave.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const leaveType = LEAVE_TYPES.includes(body.leaveType) ? body.leaveType : 'Casual';
    const startDate = String(body.startDate || '').trim();
    const endDate = String(body.endDate || startDate).trim();
    const isHalfDay = Boolean(body.isHalfDay);
    const reason = String(body.reason || '').trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      return NextResponse.json({ message: 'Valid start and end dates are required.' }, { status: 400 });
    }
    if (endDate < startDate) {
      return NextResponse.json({ message: 'End date cannot be earlier than start date.' }, { status: 400 });
    }
    if (!reason) {
      return NextResponse.json({ message: 'Please provide a reason for your leave request.' }, { status: 400 });
    }

    const totalDays = calcLeaveDays(startDate, endDate, isHalfDay);
    if (totalDays <= 0) {
      return NextResponse.json({ message: 'Invalid leave duration.' }, { status: 400 });
    }

    // Prevent overlapping pending/approved leave requests
    const overlap = await LeaveRequest.findOne({
      user: user._id,
      status: { $in: ['pending', 'approved'] },
      startDate: { $lte: endDate },
      endDate: { $gte: startDate },
    }).lean();

    if (overlap) {
      return NextResponse.json(
        {
          message: `You already have a ${overlap.status} leave request covering ${overlap.startDate} to ${overlap.endDate}.`,
        },
        { status: 409 }
      );
    }

    const created = await LeaveRequest.create({
      user: user._id,
      leaveType,
      startDate,
      endDate,
      totalDays,
      isHalfDay,
      reason,
      status: 'pending',
    });

    await AuditLog.create({
      actor: user._id,
      action: 'LEAVE_APPLIED',
      targetType: 'LeaveRequest',
      targetId: String(created._id),
      details: `Applied for ${totalDays} day(s) of ${leaveType} leave (${startDate} to ${endDate})`,
    }).catch(() => {});

    const populated = await LeaveRequest.findById(created._id)
      .populate('user', 'name email employeeId role department designation leaveBalance')
      .lean();

    return NextResponse.json(populated, { status: 201 });
  },
  { permission: 'leaves.apply' }
);
