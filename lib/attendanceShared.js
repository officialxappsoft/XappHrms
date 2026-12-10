import { hasPermission } from './permissions.js';

export const DEFAULT_ATTENDANCE_SETTINGS = {
  officeName: 'HealthxMart Office',
  latitude: 20.288659,
  longitude: 85.843598,
  geofenceRadiusMeters: 100,
  maxAccuracyMeters: 50,
};

export const GPS_WATCH_TIMEOUT_MS = 25000;
export const GPS_SETTLE_WINDOW_MS = 2000;

/**
 * Watch browser GPS with high accuracy and zero cache, collecting multiple readings
 * for up to timeoutMs and resolving with the reading that has the lowest accuracy value.
 * Stops early once a sufficiently accurate reading (<= targetAccuracyMeters) is obtained
 * after comparing readings (or after a short settle window for single-fix devices).
 */
export function watchBrowserLocation({
  targetAccuracyMeters = DEFAULT_ATTENDANCE_SETTINGS.maxAccuracyMeters,
  timeoutMs = GPS_WATCH_TIMEOUT_MS,
  settleWindowMs = GPS_SETTLE_WINDOW_MS,
  minReadingsForEarlyStop = 2,
  onUpdate,
  signal,
  geolocation,
} = {}) {
  return new Promise((resolve, reject) => {
    const geo =
      geolocation ||
      (typeof window !== 'undefined' && 'geolocation' in navigator ? navigator.geolocation : null);

    if (!geo) {
      reject(new Error('Browser Geolocation API is not supported on this device.'));
      return;
    }

    if (signal?.aborted) {
      const abortErr = new Error('GPS collection cancelled.');
      abortErr.name = 'AbortError';
      reject(abortErr);
      return;
    }

    const targetAcc =
      Number.isFinite(Number(targetAccuracyMeters)) && Number(targetAccuracyMeters) > 0
        ? Number(targetAccuracyMeters)
        : DEFAULT_ATTENDANCE_SETTINGS.maxAccuracyMeters;
    const maxWaitMs = Math.max(5000, Number(timeoutMs) || GPS_WATCH_TIMEOUT_MS);

    let settled = false;
    let watchId = null;
    let masterTimer = null;
    let settleTimer = null;
    let readingsCount = 0;
    let bestReading = null;
    let latestReading = null;

    const cleanup = () => {
      if (watchId !== null) {
        try {
          geo.clearWatch(watchId);
        } catch {
          // Ignore clearWatch errors on teardown
        }
        watchId = null;
      }
      if (masterTimer) {
        clearTimeout(masterTimer);
        masterTimer = null;
      }
      if (settleTimer) {
        clearTimeout(settleTimer);
        settleTimer = null;
      }
      if (signal) {
        signal.removeEventListener('abort', handleAbort);
      }
    };

    const finish = (timedOut) => {
      if (settled) return;
      settled = true;
      cleanup();

      if (!bestReading) {
        reject(
          new Error(
            'GPS request timed out before receiving a location reading. Please enable high-accuracy GPS and try again in an open area.'
          )
        );
        return;
      }

      resolve({
        ...bestReading,
        readingsCount,
        latestAccuracy: latestReading?.accuracy ?? bestReading.accuracy,
        timedOut,
      });
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    function handleAbort() {
      const abortErr = new Error('GPS collection cancelled.');
      abortErr.name = 'AbortError';
      fail(abortErr);
    }

    if (signal) {
      signal.addEventListener('abort', handleAbort, { once: true });
    }

    masterTimer = setTimeout(() => {
      finish(true);
    }, maxWaitMs);

    const handleSuccess = (pos) => {
      if (settled) return;
      const latitude = Number(pos?.coords?.latitude);
      const longitude = Number(pos?.coords?.longitude);
      const accuracy = Number(pos?.coords?.accuracy);

      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        !Number.isFinite(accuracy) ||
        accuracy < 0
      ) {
        return;
      }

      const reading = {
        latitude,
        longitude,
        accuracy,
        capturedAt: Date.now(),
      };

      readingsCount += 1;
      latestReading = reading;

      if (!bestReading || reading.accuracy <= bestReading.accuracy) {
        bestReading = reading;
      }

      if (typeof onUpdate === 'function') {
        onUpdate({
          best: bestReading,
          latest: latestReading,
          readingsCount,
        });
      }

      if (bestReading.accuracy <= targetAcc) {
        if (readingsCount >= minReadingsForEarlyStop) {
          finish(false);
        } else if (!settleTimer) {
          settleTimer = setTimeout(() => {
            finish(false);
          }, settleWindowMs);
        }
      }
    };

    const handleError = (err) => {
      if (settled) return;
      if (err?.code === 1) {
        fail(
          new Error(
            'Location permission denied. Please allow GPS / location access in your browser to punch in or out.'
          )
        );
        return;
      }
      if (err?.code === 2) {
        if (!bestReading) {
          fail(
            new Error(
              'Location unavailable. Please turn on device GPS / location services and try again.'
            )
          );
        }
        return;
      }
      if (err?.code === 3) {
        if (bestReading) {
          finish(true);
        } else {
          fail(new Error('GPS request timed out. Please try again in an open area.'));
        }
        return;
      }
      if (!bestReading) {
        fail(new Error(err?.message || 'Failed to read GPS location.'));
      }
    };

    const returnedWatchId = geo.watchPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      timeout: maxWaitMs,
      maximumAge: 0,
    });

    if (settled) {
      if (returnedWatchId != null) {
        try {
          geo.clearWatch(returnedWatchId);
        } catch {
          // Ignore clearWatch errors on teardown
        }
      }
    } else {
      watchId = returnedWatchId;
    }
  });
}

export function canViewAllAttendance(user) {
  if (!user) return false;
  return user.role === 'owner' || user.role === 'admin' || hasPermission(user, 'attendance.view_all');
}

export function canManageAttendanceSettings(user) {
  if (!user) return false;
  return user.role === 'owner' || user.role === 'admin' || hasPermission(user, 'attendance.manage_settings');
}

/** Compute Haversine distance in metres between two WGS84 coordinates. */
export function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/** Validate raw GPS coordinates & accuracy against office geofence settings. */
export function evaluateGpsPosition(coords, settings = DEFAULT_ATTENDANCE_SETTINGS) {
  const lat = Number(coords?.latitude);
  const lng = Number(coords?.longitude);
  const accuracy = Number(coords?.accuracy);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { ok: false, status: 400, code: 'INVALID_COORDS', message: 'Valid GPS latitude is required.' };
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { ok: false, status: 400, code: 'INVALID_COORDS', message: 'Valid GPS longitude is required.' };
  }
  if (!Number.isFinite(accuracy) || accuracy < 0) {
    return { ok: false, status: 400, code: 'INVALID_ACCURACY', message: 'Valid GPS accuracy in metres is required.' };
  }

  const officeLat = Number(settings?.latitude ?? DEFAULT_ATTENDANCE_SETTINGS.latitude);
  const officeLng = Number(settings?.longitude ?? DEFAULT_ATTENDANCE_SETTINGS.longitude);
  const maxRadius = Number(settings?.geofenceRadiusMeters ?? DEFAULT_ATTENDANCE_SETTINGS.geofenceRadiusMeters);
  const maxAccuracy = Number(settings?.maxAccuracyMeters ?? DEFAULT_ATTENDANCE_SETTINGS.maxAccuracyMeters);
  const officeName = settings?.officeName || DEFAULT_ATTENDANCE_SETTINGS.officeName;

  const distanceMeters = calculateDistanceMeters(lat, lng, officeLat, officeLng);

  if (accuracy > maxAccuracy) {
    return {
      ok: false,
      status: 422,
      code: 'POOR_GPS_ACCURACY',
      latitude: lat,
      longitude: lng,
      accuracy: Math.round(accuracy * 10) / 10,
      distanceMeters,
      message: `GPS accuracy is too poor (${Math.round(accuracy)}m). Maximum allowed is ${maxAccuracy}m. Move to an open area or enable high-accuracy GPS and retry.`,
    };
  }

  if (distanceMeters > maxRadius) {
    return {
      ok: false,
      status: 403,
      code: 'OUTSIDE_GEOFENCE',
      latitude: lat,
      longitude: lng,
      accuracy: Math.round(accuracy * 10) / 10,
      distanceMeters,
      message: `You are ${Math.round(distanceMeters)}m away from ${officeName}, which is outside the ${maxRadius}m allowed geofence radius.`,
    };
  }

  return {
    ok: true,
    latitude: lat,
    longitude: lng,
    accuracy: Math.round(accuracy * 10) / 10,
    distanceMeters,
  };
}

/**
 * Compute daily working time, break time, and status from a day's sessions.
 * Working time = sum of (punchOut - punchIn) across closed sessions (+ active elapsed if open).
 * Break time = sum of gaps between consecutive sessions (next.punchIn - prev.punchOut).
 */
export function computeDailyAttendanceSummary(sessions = [], now = new Date()) {
  const sorted = [...sessions].sort(
    (a, b) => new Date(a.punchIn?.timestamp || 0).getTime() - new Date(b.punchIn?.timestamp || 0).getTime()
  );

  let completedWorkedMs = 0;
  let breakMs = 0;
  let openSession = null;

  for (let i = 0; i < sorted.length; i++) {
    const s = sorted[i];
    const inMs = new Date(s.punchIn?.timestamp || 0).getTime();

    if (s.status === 'closed' && s.punchOut?.timestamp) {
      const outMs = new Date(s.punchOut.timestamp).getTime();
      if (outMs > inMs) {
        completedWorkedMs += outMs - inMs;
      }
    } else if (s.status === 'open') {
      openSession = s;
    }

    if (i > 0) {
      const prev = sorted[i - 1];
      if (prev.punchOut?.timestamp && s.punchIn?.timestamp) {
        const prevOutMs = new Date(prev.punchOut.timestamp).getTime();
        if (inMs > prevOutMs) {
          breakMs += inMs - prevOutMs;
        }
      }
    }
  }

  const nowMs = now instanceof Date ? now.getTime() : Number(now) || Date.now();
  const activeElapsedMs = openSession?.punchIn?.timestamp
    ? Math.max(0, nowMs - new Date(openSession.punchIn.timestamp).getTime())
    : 0;
  const liveWorkedMs = completedWorkedMs + activeElapsedMs;

  const firstPunchIn = sorted[0]?.punchIn?.timestamp || null;
  const lastClosed = [...sorted].reverse().find((s) => s.punchOut?.timestamp);
  const lastPunchOut = lastClosed?.punchOut?.timestamp || null;

  let status = 'not_started';
  if (openSession) status = 'punched_in';
  else if (sorted.length > 0) status = 'punched_out';

  return {
    sessionCount: sorted.length,
    completedSessions: sorted.filter((s) => s.status === 'closed').length,
    breakCount: Math.max(0, sorted.length - 1),
    status,
    openSessionId: openSession ? String(openSession._id || openSession.id || '') : null,
    openSessionStart: openSession?.punchIn?.timestamp || null,
    firstPunchIn,
    lastPunchOut,
    completedWorkedMs,
    activeElapsedMs,
    liveWorkedMs,
    breakMs,
  };
}

export function formatDurationMs(ms) {
  const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, '0')}m`;
  return `${mins}m`;
}

export function formatDurationClock(ms) {
  const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
