import { NextResponse } from 'next/server';
import { AttendanceSession, AuditLog } from '@/lib/models';
import { protect } from '@/lib/auth';
import { today } from '@/lib/shared';
import { computeDailyAttendanceSummary } from '@/lib/attendanceShared';
import { getAttendanceSettings, validatePunchLocation } from '@/lib/attendanceServer';

export const dynamic = 'force-dynamic';

export const POST = protect(async (req, { user }) => {
  if (user.role === 'owner') {
    return NextResponse.json(
      { message: 'Owner accounts do not submit employee attendance punches.' },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || '').toLowerCase().trim();
  if (action !== 'in' && action !== 'out') {
    return NextResponse.json(
      { message: 'Invalid punch action. Only "in" (Punch In) or "out" (Punch Out) is allowed.' },
      { status: 400 }
    );
  }

  const settings = await getAttendanceSettings();
  const gpsCheck = validatePunchLocation(
    {
      latitude: body.latitude,
      longitude: body.longitude,
      accuracy: body.accuracy,
    },
    settings
  );

  if (!gpsCheck.ok) {
    return NextResponse.json(
      {
        code: gpsCheck.code,
        message: gpsCheck.message,
        distanceMeters: gpsCheck.distanceMeters,
        accuracy: gpsCheck.accuracy,
      },
      { status: gpsCheck.status }
    );
  }

  const now = new Date();
  const dateStr = today();
  const punchPoint = {
    timestamp: now,
    latitude: gpsCheck.latitude,
    longitude: gpsCheck.longitude,
    accuracy: gpsCheck.accuracy,
    distanceMeters: gpsCheck.distanceMeters,
  };

  const openSession = await AttendanceSession.findOne({
    user: user._id,
    date: dateStr,
    status: 'open',
  });

  let savedSession = null;

  if (action === 'in') {
    if (openSession) {
      return NextResponse.json(
        {
          code: 'ALREADY_PUNCHED_IN',
          message: 'You are already punched in. Please Punch Out before punching in again.',
        },
        { status: 409 }
      );
    }

    try {
      savedSession = await AttendanceSession.create({
        user: user._id,
        date: dateStr,
        status: 'open',
        punchIn: punchPoint,
      });
    } catch (err) {
      if (err?.code === 11000) {
        return NextResponse.json(
          {
            code: 'ALREADY_PUNCHED_IN',
            message: 'You are already punched in. Please Punch Out before punching in again.',
          },
          { status: 409 }
        );
      }
      throw err;
    }

    await AuditLog.create({
      actor: user._id,
      action: 'ATTENDANCE_PUNCH_IN',
      targetType: 'AttendanceSession',
      targetId: String(savedSession._id),
      details: `Punched in at ${gpsCheck.latitude.toFixed(6)}, ${gpsCheck.longitude.toFixed(6)} (${gpsCheck.distanceMeters}m from office, ±${gpsCheck.accuracy}m)`,
    }).catch(() => {});
  } else {
    if (!openSession) {
      return NextResponse.json(
        {
          code: 'NOT_PUNCHED_IN',
          message: 'No active Punch In session found for today. Please Punch In first.',
        },
        { status: 409 }
      );
    }

    const durationMs = Math.max(0, now.getTime() - new Date(openSession.punchIn.timestamp).getTime());
    savedSession = await AttendanceSession.findOneAndUpdate(
      { _id: openSession._id, status: 'open' },
      {
        $set: {
          status: 'closed',
          punchOut: punchPoint,
          durationMs,
        },
      },
      { new: true }
    ).lean();

    if (!savedSession) {
      return NextResponse.json(
        {
          code: 'NOT_PUNCHED_IN',
          message: 'Active session was already closed. Please refresh and try again.',
        },
        { status: 409 }
      );
    }

    await AuditLog.create({
      actor: user._id,
      action: 'ATTENDANCE_PUNCH_OUT',
      targetType: 'AttendanceSession',
      targetId: String(savedSession._id),
      details: `Punched out at ${gpsCheck.latitude.toFixed(6)}, ${gpsCheck.longitude.toFixed(6)} (${gpsCheck.distanceMeters}m from office, ±${gpsCheck.accuracy}m)`,
    }).catch(() => {});
  }

  const sessions = await AttendanceSession.find({ user: user._id, date: dateStr })
    .sort({ 'punchIn.timestamp': 1 })
    .lean();
  const summary = computeDailyAttendanceSummary(sessions, now);

  return NextResponse.json({
    ok: true,
    action,
    date: dateStr,
    session: savedSession,
    sessions,
    summary,
  });
});
