import { AttendanceSettings, DEFAULT_OFFICE_COORDS } from './models.js';
import { DEFAULT_ATTENDANCE_SETTINGS, evaluateGpsPosition } from './attendanceShared.js';

const SETTINGS_TTL_MS = 30_000;
const settingsCache = (globalThis._attendanceSettingsCache ||= { value: null, expiresAt: 0 });

export function invalidateAttendanceSettingsCache() {
  settingsCache.value = null;
  settingsCache.expiresAt = 0;
}

export function serializeAttendanceSettings(doc) {
  if (!doc) return { ...DEFAULT_ATTENDANCE_SETTINGS };
  return {
    officeName: doc.officeName || DEFAULT_ATTENDANCE_SETTINGS.officeName,
    latitude: Number(doc.latitude ?? DEFAULT_ATTENDANCE_SETTINGS.latitude),
    longitude: Number(doc.longitude ?? DEFAULT_ATTENDANCE_SETTINGS.longitude),
    geofenceRadiusMeters: Number(
      doc.geofenceRadiusMeters ?? DEFAULT_ATTENDANCE_SETTINGS.geofenceRadiusMeters
    ),
    maxAccuracyMeters: Number(
      doc.maxAccuracyMeters ?? DEFAULT_ATTENDANCE_SETTINGS.maxAccuracyMeters
    ),
    updatedAt: doc.updatedAt || null,
  };
}

export async function getAttendanceSettings({ fresh = false } = {}) {
  const now = Date.now();
  if (!fresh && settingsCache.value && settingsCache.expiresAt > now) {
    return settingsCache.value;
  }

  let doc = await AttendanceSettings.findOne({ key: 'default' }).lean();
  if (!doc) {
    doc = await AttendanceSettings.findOneAndUpdate(
      { key: 'default' },
      { $setOnInsert: { key: 'default', ...DEFAULT_OFFICE_COORDS } },
      { upsert: true, new: true }
    ).lean();
  }

  const serialized = serializeAttendanceSettings(doc);
  settingsCache.value = serialized;
  settingsCache.expiresAt = now + SETTINGS_TTL_MS;
  return serialized;
}

export function validatePunchLocation(coords, settings) {
  return evaluateGpsPosition(coords, settings);
}
