import { NextResponse } from 'next/server';
import { AttendanceSettings, AuditLog } from '@/lib/models';
import { protect } from '@/lib/auth';
import { canManageAttendanceSettings } from '@/lib/attendanceShared';
import {
  getAttendanceSettings,
  invalidateAttendanceSettingsCache,
  serializeAttendanceSettings,
} from '@/lib/attendanceServer';

export const dynamic = 'force-dynamic';

export const GET = protect(async () => {
  const settings = await getAttendanceSettings();
  return NextResponse.json({ settings });
});

export const PUT = protect(async (req, { user }) => {
  if (!canManageAttendanceSettings(user)) {
    return NextResponse.json(
      { message: 'Forbidden: only Owner or Admin can configure office GPS settings.' },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const officeName = String(body.officeName || 'HealthxMart Office').trim().slice(0, 120);
  const latitude = Number(body.latitude);
  const longitude = Number(body.longitude);
  const geofenceRadiusMeters = Number(body.geofenceRadiusMeters);
  const maxAccuracyMeters = Number(body.maxAccuracyMeters);

  if (!officeName) {
    return NextResponse.json({ message: 'Office name is required.' }, { status: 400 });
  }
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return NextResponse.json(
      { message: 'Latitude must be a valid number between -90 and 90.' },
      { status: 400 }
    );
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return NextResponse.json(
      { message: 'Longitude must be a valid number between -180 and 180.' },
      { status: 400 }
    );
  }
  if (!Number.isFinite(geofenceRadiusMeters) || geofenceRadiusMeters < 10 || geofenceRadiusMeters > 50000) {
    return NextResponse.json(
      { message: 'Geofence radius must be between 10 and 50,000 metres.' },
      { status: 400 }
    );
  }
  if (!Number.isFinite(maxAccuracyMeters) || maxAccuracyMeters < 5 || maxAccuracyMeters > 5000) {
    return NextResponse.json(
      { message: 'Maximum GPS accuracy must be between 5 and 5,000 metres.' },
      { status: 400 }
    );
  }

  const updated = await AttendanceSettings.findOneAndUpdate(
    { key: 'default' },
    {
      $set: {
        key: 'default',
        officeName,
        latitude,
        longitude,
        geofenceRadiusMeters: Math.round(geofenceRadiusMeters),
        maxAccuracyMeters: Math.round(maxAccuracyMeters),
        updatedBy: user._id,
      },
    },
    { upsert: true, new: true, runValidators: true }
  ).lean();

  invalidateAttendanceSettingsCache();

  await AuditLog.create({
    actor: user._id,
    action: 'ATTENDANCE_SETTINGS_UPDATED',
    targetType: 'AttendanceSettings',
    targetId: 'default',
    details: `${officeName}: (${latitude}, ${longitude}), radius ${Math.round(geofenceRadiusMeters)}m, max accuracy ${Math.round(maxAccuracyMeters)}m`,
  }).catch(() => {});

  return NextResponse.json({
    settings: serializeAttendanceSettings(updated),
    message: 'Office GPS & geofence settings saved.',
  });
});
