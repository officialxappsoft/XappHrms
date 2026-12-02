import { NextResponse } from 'next/server';
import { AuditLog, LeaveRequest, User } from '@/lib/models';
import { protect } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';

export const PATCH = protect(async (req, { user, params }) => {
  const leave = await LeaveRequest.findById(params.id);
  if (!leave) {
    return NextResponse.json({ message: 'Leave request not found.' }, { status: 404 });
  }

  const body = await req.json();
  const action = String(body.action || '').toLowerCase().trim();
  const reviewNote = String(body.reviewNote || '').trim();
  const isOwnerOfRequest = String(leave.user) === String(user._id);

  if (action === 'cancel') {
    if (!isOwnerOfRequest) {
      return NextResponse.json({ message: 'You can only cancel your own leave request.' }, { status: 403 });
    }
    if (leave.status !== 'pending') {
      return NextResponse.json({ message: 'Only pending leave requests can be cancelled.' }, { status: 400 });
    }
    leave.status = 'cancelled';
    await leave.save();
  } else if (action === 'approve' || action === 'reject') {
    if (!hasPermission(user, 'leaves.approve')) {
      return NextResponse.json(
        { message: 'Forbidden: you do not have permission to approve or reject leaves.' },
        { status: 403 }
      );
    }
    if (leave.status !== 'pending') {
      return NextResponse.json({ message: 'This leave request has already been processed.' }, { status: 400 });
    }
    if (isOwnerOfRequest && user.role !== 'owner') {
      return NextResponse.json(
        { message: 'You cannot approve or reject your own leave request.' },
        { status: 403 }
      );
    }

    leave.status = action === 'approve' ? 'approved' : 'rejected';
    leave.reviewedBy = user._id;
    leave.reviewedAt = new Date();
    leave.reviewNote = reviewNote;
    await leave.save();

    // Deduct leave balance when approved for tracked leave types
    if (action === 'approve') {
      const balanceFieldMap = {
        Annual: 'annual',
        Sick: 'sick',
        Casual: 'casual',
      };
      const key = balanceFieldMap[leave.leaveType];
      if (key) {
        const applicant = await User.findById(leave.user);
        if (applicant) {
          const cur = Number(applicant.leaveBalance?.[key] ?? 0);
          applicant.leaveBalance = {
            annual: applicant.leaveBalance?.annual ?? 12,
            sick: applicant.leaveBalance?.sick ?? 6,
            casual: applicant.leaveBalance?.casual ?? 6,
            [key]: Math.max(0, cur - leave.totalDays),
          };
          await applicant.save();
        }
      }
    }

    await AuditLog.create({
      actor: user._id,
      action: action === 'approve' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
      targetType: 'LeaveRequest',
      targetId: String(leave._id),
      details: `${action.toUpperCase()} leave (${leave.startDate} to ${leave.endDate})`,
    }).catch(() => {});
  } else {
    return NextResponse.json({ message: 'Invalid action. Expected approve, reject, or cancel.' }, { status: 400 });
  }

  const populated = await LeaveRequest.findById(leave._id)
    .populate('user', 'name email employeeId role department designation leaveBalance')
    .populate('reviewedBy', 'name email role')
    .lean();

  return NextResponse.json(populated);
});
