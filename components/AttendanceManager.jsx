'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Coffee,
  LocateFixed,
  LogIn,
  LogOut,
  MapPin,
  Navigation,
  RefreshCw,
  Settings,
  Users,
} from 'lucide-react';
import { api, formatDateHeading, today } from '@/lib/shared';
import { toast } from '@/lib/toast';
import {
  canManageAttendanceSettings,
  canViewAllAttendance,
  DEFAULT_ATTENDANCE_SETTINGS,
  evaluateGpsPosition,
  formatDurationClock,
  formatDurationMs,
  GPS_WATCH_TIMEOUT_MS,
  watchBrowserLocation,
} from '@/lib/attendanceShared';

function formatTimestamp(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function StatusBadge({ status }) {
  if (status === 'punched_in') {
    return (
      <span
        className="badge"
        style={{ color: '#15803d', background: '#f0fdf4', borderColor: '#bbf7d0' }}
      >
        Punched In
      </span>
    );
  }
  if (status === 'punched_out') {
    return (
      <span
        className="badge"
        style={{ color: '#b45309', background: '#fffbeb', borderColor: '#fde68a' }}
      >
        Punched Out
      </span>
    );
  }
  return (
    <span
      className="badge"
      style={{ color: '#475569', background: '#f1f5f9', borderColor: '#cbd5e1' }}
    >
      Not Started
    </span>
  );
}

export default function AttendanceManager({ currentUser }) {
  const isOwner = currentUser?.role === 'owner';
  const canViewTeam = canViewAllAttendance(currentUser);
  const canEditSettings = canManageAttendanceSettings(currentUser);

  const [tab, setTab] = useState(isOwner ? 'team' : 'mine');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [err, setErr] = useState('');

  // Personal attendance state
  const [mineData, setMineData] = useState(null);
  const [mineLoading, setMineLoading] = useState(!isOwner);
  const [punchingAction, setPunchingAction] = useState(''); // '' | 'in' | 'out'

  // Live GPS state
  const gpsAbortRef = useRef(null);
  const settingsGpsAbortRef = useRef(null);
  const targetAccuracyRef = useRef(DEFAULT_ATTENDANCE_SETTINGS.maxAccuracyMeters);
  const [gpsState, setGpsState] = useState({
    loading: false,
    coords: null,
    latestAccuracy: null,
    readingsCount: 0,
    startedAt: null,
    timeoutMs: GPS_WATCH_TIMEOUT_MS,
    timedOut: false,
    error: '',
  });
  const [capturingSettingsGps, setCapturingSettingsGps] = useState(false);

  // Team attendance state
  const [teamDate, setTeamDate] = useState(today());
  const [teamData, setTeamData] = useState(null);
  const [teamLoading, setTeamLoading] = useState(false);
  const [teamSearch, setTeamSearch] = useState('');
  const [teamStatusFilter, setTeamStatusFilter] = useState('all');
  const [inspectEmp, setInspectEmp] = useState(null);

  // Settings state
  const [settingsForm, setSettingsForm] = useState({ ...DEFAULT_ATTENDANCE_SETTINGS });
  const [savingSettings, setSavingSettings] = useState(false);

  // Tick every 1s for live clock & open session duration
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const activeSettings =
    mineData?.settings || teamData?.settings || settingsForm || DEFAULT_ATTENDANCE_SETTINGS;

  targetAccuracyRef.current = Number(
    activeSettings.maxAccuracyMeters ?? DEFAULT_ATTENDANCE_SETTINGS.maxAccuracyMeters
  );

  useEffect(() => {
    return () => {
      if (gpsAbortRef.current) {
        gpsAbortRef.current.abort();
        gpsAbortRef.current = null;
      }
      if (settingsGpsAbortRef.current) {
        settingsGpsAbortRef.current.abort();
        settingsGpsAbortRef.current = null;
      }
    };
  }, []);

  const syncSettingsForm = useCallback((s) => {
    if (!s) return;
    setSettingsForm({
      officeName: s.officeName || DEFAULT_ATTENDANCE_SETTINGS.officeName,
      latitude: String(s.latitude ?? DEFAULT_ATTENDANCE_SETTINGS.latitude),
      longitude: String(s.longitude ?? DEFAULT_ATTENDANCE_SETTINGS.longitude),
      geofenceRadiusMeters: String(
        s.geofenceRadiusMeters ?? DEFAULT_ATTENDANCE_SETTINGS.geofenceRadiusMeters
      ),
      maxAccuracyMeters: String(
        s.maxAccuracyMeters ?? DEFAULT_ATTENDANCE_SETTINGS.maxAccuracyMeters
      ),
    });
  }, []);

  const loadMine = useCallback(async () => {
    if (isOwner) return null;
    setMineLoading(true);
    setErr('');
    try {
      const res = await api(`/attendance?scope=mine&date=${today()}`);
      setMineData(res);
      syncSettingsForm(res.settings);
      return res;
    } catch (e) {
      setErr(e.message);
      return null;
    } finally {
      setMineLoading(false);
    }
  }, [isOwner, syncSettingsForm]);

  const loadTeam = useCallback(
    async (dateStr = teamDate) => {
      if (!canViewTeam) return;
      setTeamLoading(true);
      setErr('');
      try {
        const res = await api(`/attendance?scope=team&date=${dateStr}`);
        setTeamData(res);
        syncSettingsForm(res.settings);
      } catch (e) {
        setErr(e.message);
      } finally {
        setTeamLoading(false);
      }
    },
    [canViewTeam, teamDate, syncSettingsForm]
  );

  const collectGpsForTerminal = useCallback(async (targetAccuracyOverride) => {
    if (gpsAbortRef.current) {
      gpsAbortRef.current.abort();
    }
    const controller = new AbortController();
    gpsAbortRef.current = controller;

    const targetAccuracy = Number(targetAccuracyOverride ?? targetAccuracyRef.current);

    setGpsState({
      loading: true,
      coords: null,
      latestAccuracy: null,
      readingsCount: 0,
      startedAt: Date.now(),
      timeoutMs: GPS_WATCH_TIMEOUT_MS,
      timedOut: false,
      error: '',
    });

    try {
      const coords = await watchBrowserLocation({
        targetAccuracyMeters: targetAccuracy,
        timeoutMs: GPS_WATCH_TIMEOUT_MS,
        signal: controller.signal,
        onUpdate: ({ best, latest, readingsCount }) => {
          setGpsState((prev) => ({
            ...prev,
            coords: best,
            latestAccuracy: latest.accuracy,
            readingsCount,
          }));
        },
      });

      setGpsState((prev) => ({
        ...prev,
        loading: false,
        coords,
        latestAccuracy: coords.latestAccuracy,
        readingsCount: coords.readingsCount,
        timedOut: Boolean(coords.timedOut),
        error: '',
      }));
      return coords;
    } catch (e) {
      if (e?.name === 'AbortError') {
        throw e;
      }
      setGpsState((prev) => ({
        ...prev,
        loading: false,
        coords: null,
        error: e.message,
      }));
      throw e;
    } finally {
      if (gpsAbortRef.current === controller) {
        gpsAbortRef.current = null;
      }
    }
  }, []);

  const refreshGps = useCallback(
    async (targetAccuracyOverride) => {
      try {
        return await collectGpsForTerminal(targetAccuracyOverride);
      } catch {
        return null;
      }
    },
    [collectGpsForTerminal]
  );

  useEffect(() => {
    if (isOwner) return;
    let cancelled = false;
    (async () => {
      const res = await loadMine();
      if (!cancelled) {
        refreshGps(res?.settings?.maxAccuracyMeters);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOwner, loadMine, refreshGps]);

  useEffect(() => {
    if (tab === 'team' && canViewTeam) {
      loadTeam(teamDate);
    }
  }, [tab, teamDate, canViewTeam, loadTeam]);

  useEffect(() => {
    if (tab === 'settings' && canEditSettings) {
      api('/attendance/settings')
        .then((res) => syncSettingsForm(res.settings))
        .catch(() => {});
    }
  }, [tab, canEditSettings, syncSettingsForm]);

  const gpsEvaluation = useMemo(() => {
    if (!gpsState.coords) return null;
    return evaluateGpsPosition(gpsState.coords, activeSettings);
  }, [gpsState.coords, activeSettings]);

  const liveMineSummary = useMemo(() => {
    const s = mineData?.summary;
    if (!s) return null;
    const activeElapsed =
      s.status === 'punched_in' && s.openSessionStart
        ? Math.max(0, nowMs - new Date(s.openSessionStart).getTime())
        : 0;
    const liveWorkedMs = (s.completedWorkedMs || 0) + activeElapsed;
    return {
      ...s,
      activeElapsedMs: activeElapsed,
      liveWorkedMs,
    };
  }, [mineData, nowMs]);

  async function handlePunch(action) {
    if (punchingAction) return;
    setErr('');
    setPunchingAction(action);

    try {
      const coords = await collectGpsForTerminal();

      const res = await api('/attendance/punch', {
        method: 'POST',
        body: {
          action,
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
        },
      });

      toast.success(
        action === 'in'
          ? `Punched In at ${formatTimestamp(res.session?.punchIn?.timestamp)}`
          : `Punched Out at ${formatTimestamp(res.session?.punchOut?.timestamp)}`,
        action === 'in' ? 'Punch In Recorded' : 'Punch Out Recorded'
      );

      await loadMine();
      if (canViewTeam && teamData) {
        loadTeam(teamDate);
      }
    } catch (ex) {
      if (ex?.name === 'AbortError') return;
      setErr(ex.message);
      toast.error(ex.message, action === 'in' ? 'Punch In Rejected' : 'Punch Out Rejected');
    } finally {
      setPunchingAction('');
    }
  }

  async function saveSettings(e) {
    e.preventDefault();
    if (savingSettings) return;
    setErr('');
    setSavingSettings(true);
    try {
      const res = await api('/attendance/settings', {
        method: 'PUT',
        body: {
          officeName: settingsForm.officeName,
          latitude: Number(settingsForm.latitude),
          longitude: Number(settingsForm.longitude),
          geofenceRadiusMeters: Number(settingsForm.geofenceRadiusMeters),
          maxAccuracyMeters: Number(settingsForm.maxAccuracyMeters),
        },
      });
      syncSettingsForm(res.settings);
      toast.success('Office GPS coordinates and geofence rules updated.', 'Settings Saved');
      if (!isOwner) loadMine();
      if (canViewTeam) loadTeam(teamDate);
    } catch (ex) {
      setErr(ex.message);
      toast.error(ex.message);
    } finally {
      setSavingSettings(false);
    }
  }

  async function fillCurrentGpsIntoSettings() {
    if (capturingSettingsGps) return;
    if (settingsGpsAbortRef.current) {
      settingsGpsAbortRef.current.abort();
    }
    const controller = new AbortController();
    settingsGpsAbortRef.current = controller;
    setCapturingSettingsGps(true);

    try {
      const coords = await watchBrowserLocation({
        targetAccuracyMeters: Math.min(
          25,
          Number(settingsForm.maxAccuracyMeters) || DEFAULT_ATTENDANCE_SETTINGS.maxAccuracyMeters
        ),
        timeoutMs: GPS_WATCH_TIMEOUT_MS,
        signal: controller.signal,
      });
      setSettingsForm((prev) => ({
        ...prev,
        latitude: String(Number(coords.latitude.toFixed(6))),
        longitude: String(Number(coords.longitude.toFixed(6))),
      }));
      toast.info(
        `Filled current GPS (${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}, ±${Math.round(coords.accuracy)}m)`,
        'Coordinates Captured'
      );
    } catch (ex) {
      if (ex?.name !== 'AbortError') {
        toast.error(ex.message);
      }
    } finally {
      if (settingsGpsAbortRef.current === controller) {
        settingsGpsAbortRef.current = null;
      }
      setCapturingSettingsGps(false);
    }
  }

  const filteredTeam = useMemo(() => {
    const list = teamData?.employees || [];
    const q = teamSearch.toLowerCase().trim();
    return list.filter((emp) => {
      if (teamStatusFilter !== 'all' && emp.summary.status !== teamStatusFilter) return false;
      if (!q) return true;
      return (
        emp.name.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        (emp.employeeId || '').toLowerCase().includes(q) ||
        (emp.department || '').toLowerCase().includes(q)
      );
    });
  }, [teamData, teamSearch, teamStatusFilter]);

  const isCurrentlyPunchedIn = liveMineSummary?.status === 'punched_in';
  const gpsRemainingSec =
    gpsState.loading && gpsState.startedAt
      ? Math.min(
          Math.ceil((gpsState.timeoutMs || GPS_WATCH_TIMEOUT_MS) / 1000),
          Math.max(0, Math.ceil((gpsState.startedAt + gpsState.timeoutMs - nowMs) / 1000))
        )
      : 0;

  return (
    <div className="wrap">
      <div className="page-head">
        <div>
          <h1>GPS Attendance</h1>
          <div className="note">
            Geofenced Punch In / Punch Out attendance with break tracking and live GPS verification.
          </div>
        </div>

        <div className="row">
          {!isOwner && (
            <button
              type="button"
              className={'tab' + (tab === 'mine' ? ' on' : '')}
              onClick={() => setTab('mine')}
            >
              <MapPin size={15} />
              My Attendance
            </button>
          )}
          {canViewTeam && (
            <button
              type="button"
              className={'tab' + (tab === 'team' ? ' on' : '')}
              onClick={() => setTab('team')}
            >
              <Users size={15} />
              Team Attendance
            </button>
          )}
          {canEditSettings && (
            <button
              type="button"
              className={'tab' + (tab === 'settings' ? ' on' : '')}
              onClick={() => setTab('settings')}
            >
              <Settings size={15} />
              Office GPS Settings
            </button>
          )}
        </div>
      </div>

      {err && <div className="warn">{err}</div>}

      {/* PERSONAL PUNCH IN / PUNCH OUT TAB */}
      {tab === 'mine' && !isOwner && (
        <>
          <div className="grid kpis">
            <div className="card kpi">
              <b style={{ color: isCurrentlyPunchedIn ? '#16a34a' : '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
                {formatDurationClock(liveMineSummary?.liveWorkedMs || 0)}
              </b>
              <span>Total Working Time Today</span>
            </div>
            <div className="card kpi">
              <b style={{ color: '#d97706' }}>{formatDurationMs(liveMineSummary?.breakMs || 0)}</b>
              <span>
                Total Break Time ({liveMineSummary?.breakCount || 0}{' '}
                {(liveMineSummary?.breakCount || 0) === 1 ? 'break' : 'breaks'})
              </span>
            </div>
            <div className="card kpi">
              <b style={{ color: '#2563eb' }}>{liveMineSummary?.sessionCount || 0}</b>
              <span>Sessions Today</span>
            </div>
            <div className="card kpi">
              <div style={{ marginBottom: 6 }}>
                <StatusBadge status={liveMineSummary?.status || 'not_started'} />
              </div>
              <span>
                {isCurrentlyPunchedIn && liveMineSummary?.openSessionStart
                  ? `Active since ${formatTimestamp(liveMineSummary.openSessionStart)}`
                  : liveMineSummary?.lastPunchOut
                    ? `Last out at ${formatTimestamp(liveMineSummary.lastPunchOut)}`
                    : 'Ready to Punch In'}
              </span>
            </div>
          </div>

          {/* Punch Action + Live GPS Verification Card */}
          <div className="card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12,
                marginBottom: 14,
              }}
            >
              <div>
                <h2 style={{ margin: '0 0 2px' }}>
                  Punch Terminal · {activeSettings.officeName}
                </h2>
                <div className="note" style={{ fontSize: 12.5 }}>
                  Office: {Number(activeSettings.latitude).toFixed(6)},{' '}
                  {Number(activeSettings.longitude).toFixed(6)} · Radius:{' '}
                  <strong>{activeSettings.geofenceRadiusMeters}m</strong> · Max Accuracy:{' '}
                  <strong>{activeSettings.maxAccuracyMeters}m</strong>
                </div>
              </div>

              <div
                style={{
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                  fontWeight: 700,
                  fontSize: 18,
                  color: '#0f172a',
                  background: '#f8fafc',
                  border: '1px solid var(--bd)',
                  borderRadius: 10,
                  padding: '6px 12px',
                }}
                suppressHydrationWarning
              >
                {new Date(nowMs).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </div>
            </div>

            {/* Live GPS Box */}
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 10,
                border: `1px solid ${
                  gpsEvaluation?.ok
                    ? '#bbf7d0'
                    : gpsState.loading
                      ? '#bfdbfe'
                      : gpsState.error || gpsEvaluation
                        ? '#fecaca'
                        : 'var(--bd)'
                }`,
                background: gpsEvaluation?.ok
                  ? '#f0fdf4'
                  : gpsState.loading
                    ? '#eff6ff'
                    : gpsState.error || gpsEvaluation
                      ? '#fef2f2'
                      : '#f8fafc',
                marginBottom: 16,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: 1, minWidth: 220 }}>
                {gpsEvaluation?.ok ? (
                  <CheckCircle2 size={18} color="#16a34a" style={{ marginTop: 2, flexShrink: 0 }} />
                ) : gpsState.loading ? (
                  <LocateFixed size={18} color="#2563eb" style={{ marginTop: 2, flexShrink: 0 }} />
                ) : (
                  <AlertTriangle
                    size={18}
                    color={gpsState.error || gpsEvaluation ? '#dc2626' : '#64748b'}
                    style={{ marginTop: 2, flexShrink: 0 }}
                  />
                )}
                <div style={{ fontSize: 13 }}>
                  {gpsState.loading ? (
                    <>
                      <div
                        style={{
                          fontWeight: 700,
                          color: gpsEvaluation?.ok ? '#166534' : '#1e40af',
                        }}
                      >
                        Acquiring high-accuracy GPS signal... ({gpsRemainingSec}s left ·{' '}
                        {gpsState.readingsCount}{' '}
                        {gpsState.readingsCount === 1 ? 'reading' : 'readings'})
                      </div>
                      {gpsEvaluation ? (
                        <div className="note" style={{ fontSize: 12, marginTop: 3, color: '#1e3a8a' }}>
                          Live Distance: <strong>{gpsEvaluation.distanceMeters}m</strong> /{' '}
                          {activeSettings.geofenceRadiusMeters}m · Best Accuracy:{' '}
                          <strong>±{gpsEvaluation.accuracy}m</strong> /{' '}
                          {activeSettings.maxAccuracyMeters}m max
                          {gpsState.latestAccuracy != null &&
                            Math.round(gpsState.latestAccuracy * 10) / 10 !== gpsEvaluation.accuracy && (
                              <> · Latest: ±{Math.round(gpsState.latestAccuracy * 10) / 10}m</>
                            )}
                          {' · '}
                          {gpsEvaluation.accuracy > Number(activeSettings.maxAccuracyMeters)
                            ? `Waiting for accuracy ≤ ${activeSettings.maxAccuracyMeters}m...`
                            : 'Confirming best GPS fix...'}
                        </div>
                      ) : (
                        <div className="note" style={{ fontSize: 12, marginTop: 2, color: '#1e3a8a' }}>
                          Waiting for first uncached GPS reading (target ≤{' '}
                          {activeSettings.maxAccuracyMeters}m)...
                        </div>
                      )}
                    </>
                  ) : gpsState.error ? (
                    <div style={{ color: '#991b1b', fontWeight: 600 }}>{gpsState.error}</div>
                  ) : gpsEvaluation ? (
                    <>
                      <div
                        style={{
                          fontWeight: 700,
                          color: gpsEvaluation.ok ? '#166534' : '#991b1b',
                        }}
                      >
                        {gpsEvaluation.ok
                          ? 'GPS Verified: Inside Office Geofence'
                          : gpsEvaluation.message}
                      </div>
                      <div className="note" style={{ fontSize: 12, marginTop: 2 }}>
                        Coords: {gpsEvaluation.latitude.toFixed(6)}, {gpsEvaluation.longitude.toFixed(6)} ·
                        Distance: <strong>{gpsEvaluation.distanceMeters}m</strong> /{' '}
                        {activeSettings.geofenceRadiusMeters}m · Accuracy:{' '}
                        <strong>±{gpsEvaluation.accuracy}m</strong> /{' '}
                        {activeSettings.maxAccuracyMeters}m
                        {gpsState.readingsCount > 0 && (
                          <>
                            {' · '}Best of {gpsState.readingsCount}{' '}
                            {gpsState.readingsCount === 1 ? 'reading' : 'readings'}
                            {gpsState.timedOut ? ' (timeout reached)' : ''}
                          </>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="note">Click Refresh GPS to check your current location.</div>
                  )}
                </div>
              </div>

              <button
                type="button"
                className="btn-secondary"
                onClick={() => refreshGps()}
                disabled={gpsState.loading || Boolean(punchingAction)}
                style={{ padding: '7px 12px', fontSize: 12.5 }}
              >
                <RefreshCw size={14} />
                {gpsState.loading ? `Checking GPS (${gpsRemainingSec}s)...` : 'Refresh GPS'}
              </button>
            </div>

            {/* Only Punch In and Punch Out */}
            <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-success"
                style={{ padding: '12px 22px', fontSize: 15, fontWeight: 700 }}
                disabled={isCurrentlyPunchedIn || Boolean(punchingAction) || mineLoading}
                onClick={() => handlePunch('in')}
              >
                <LogIn size={18} />
                {punchingAction === 'in' ? 'Verifying GPS & Punching In...' : 'Punch In'}
              </button>

              <button
                type="button"
                className="btn-danger"
                style={{ padding: '12px 22px', fontSize: 15, fontWeight: 700 }}
                disabled={!isCurrentlyPunchedIn || Boolean(punchingAction) || mineLoading}
                onClick={() => handlePunch('out')}
              >
                <LogOut size={18} />
                {punchingAction === 'out' ? 'Verifying GPS & Punching Out...' : 'Punch Out'}
              </button>

              <span className="note" style={{ fontSize: 12.5 }}>
                {isCurrentlyPunchedIn
                  ? 'Taking a tea or lunch break? Punch Out when leaving and Punch In when back.'
                  : 'Multiple Punch In / Punch Out sessions are supported each day.'}
              </span>
            </div>
          </div>

          {/* Today's Sessions List */}
          <div className="card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 10,
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <h2 style={{ margin: 0 }}>Today&apos;s Sessions ({formatDateHeading(today())})</h2>
              <div className="row" style={{ gap: 8 }}>
                <span className="badge" style={{ color: '#15803d', background: '#f0fdf4', borderColor: '#bbf7d0' }}>
                  <Clock size={12} /> Work: {formatDurationMs(liveMineSummary?.liveWorkedMs || 0)}
                </span>
                <span className="badge" style={{ color: '#b45309', background: '#fffbeb', borderColor: '#fde68a' }}>
                  <Coffee size={12} /> Break: {formatDurationMs(liveMineSummary?.breakMs || 0)}
                </span>
              </div>
            </div>

            {mineLoading ? (
              <div className="empty">Loading today&apos;s attendance...</div>
            ) : !mineData?.sessions?.length ? (
              <div className="empty">No Punch In / Punch Out sessions recorded today yet.</div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Punch In</th>
                      <th>In GPS &amp; Distance</th>
                      <th>Punch Out</th>
                      <th>Out GPS &amp; Distance</th>
                      <th>Work Duration</th>
                      <th>Break After</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mineData.sessions.map((s, idx) => {
                      const next = mineData.sessions[idx + 1];
                      const breakAfterMs =
                        s.punchOut?.timestamp && next?.punchIn?.timestamp
                          ? Math.max(
                              0,
                              new Date(next.punchIn.timestamp).getTime() -
                                new Date(s.punchOut.timestamp).getTime()
                            )
                          : 0;
                      const sessionDuration =
                        s.status === 'open'
                          ? Math.max(0, nowMs - new Date(s.punchIn.timestamp).getTime())
                          : s.durationMs || 0;

                      return (
                        <tr key={s._id || idx}>
                          <td style={{ fontWeight: 700 }}>{idx + 1}</td>
                          <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                            {formatTimestamp(s.punchIn?.timestamp)}
                          </td>
                          <td className="note" style={{ fontSize: 12 }}>
                            {s.punchIn
                              ? `${s.punchIn.latitude.toFixed(6)}, ${s.punchIn.longitude.toFixed(6)} (${s.punchIn.distanceMeters}m · ±${s.punchIn.accuracy}m)`
                              : '—'}
                          </td>
                          <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                            {s.punchOut ? (
                              formatTimestamp(s.punchOut.timestamp)
                            ) : (
                              <span style={{ color: '#16a34a' }}>Active</span>
                            )}
                          </td>
                          <td className="note" style={{ fontSize: 12 }}>
                            {s.punchOut
                              ? `${s.punchOut.latitude.toFixed(6)}, ${s.punchOut.longitude.toFixed(6)} (${s.punchOut.distanceMeters}m · ±${s.punchOut.accuracy}m)`
                              : '—'}
                          </td>
                          <td style={{ fontWeight: 600 }}>
                            {s.status === 'open'
                              ? formatDurationClock(sessionDuration)
                              : formatDurationMs(sessionDuration)}
                          </td>
                          <td>{breakAfterMs > 0 ? formatDurationMs(breakAfterMs) : '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recent 14 Days Summary */}
          <div className="card">
            <h2 style={{ marginTop: 0 }}>Recent Daily Attendance Totals (Last 14 Days)</h2>
            {!mineData?.recentDays?.length ? (
              <div className="empty">No attendance history in the last 14 days.</div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Status</th>
                      <th>Sessions</th>
                      <th>First Punch In</th>
                      <th>Last Punch Out</th>
                      <th>Working Hours</th>
                      <th>Break Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mineData.recentDays.map((day) => (
                      <tr key={day.date}>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                          {formatDateHeading(day.date)} ({day.date})
                        </td>
                        <td>
                          <StatusBadge status={day.summary.status} />
                        </td>
                        <td>{day.summary.sessionCount}</td>
                        <td>{formatTimestamp(day.summary.firstPunchIn)}</td>
                        <td>{formatTimestamp(day.summary.lastPunchOut)}</td>
                        <td style={{ fontWeight: 700, color: '#15803d' }}>
                          {formatDurationMs(
                            day.date === today() && day.summary.status === 'punched_in'
                              ? liveMineSummary?.liveWorkedMs
                              : day.summary.completedWorkedMs
                          )}
                        </td>
                        <td style={{ color: '#b45309', fontWeight: 600 }}>
                          {formatDurationMs(day.summary.breakMs)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* TEAM ATTENDANCE TAB (OWNER / ADMIN) */}
      {tab === 'team' && canViewTeam && (
        <>
          <div className="grid kpis">
            <div className="card kpi">
              <b>{teamData?.kpis?.totalEmployees ?? 0}</b>
              <span>Active Employees</span>
            </div>
            <div className="card kpi">
              <b style={{ color: '#16a34a' }}>{teamData?.kpis?.punchedInCount ?? 0}</b>
              <span>Currently Punched In</span>
            </div>
            <div className="card kpi">
              <b style={{ color: '#d97706' }}>{teamData?.kpis?.punchedOutCount ?? 0}</b>
              <span>Punched Out</span>
            </div>
            <div className="card kpi">
              <b style={{ color: '#64748b' }}>{teamData?.kpis?.notStartedCount ?? 0}</b>
              <span>Not Punched ({teamDate})</span>
            </div>
          </div>

          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
              <div className="row" style={{ flex: 1, minWidth: 240 }}>
                <input
                  type="date"
                  value={teamDate}
                  max={today()}
                  onChange={(e) => setTeamDate(e.target.value)}
                />
                <input
                  className="full"
                  style={{ flex: 1, minWidth: 180 }}
                  placeholder="Search by employee name, ID, email, or department..."
                  value={teamSearch}
                  onChange={(e) => setTeamSearch(e.target.value)}
                />
                <select value={teamStatusFilter} onChange={(e) => setTeamStatusFilter(e.target.value)}>
                  <option value="all">All Statuses</option>
                  <option value="punched_in">Punched In</option>
                  <option value="punched_out">Punched Out</option>
                  <option value="not_started">Not Started</option>
                </select>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => loadTeam(teamDate)}
                disabled={teamLoading}
              >
                <RefreshCw size={14} />
                Refresh
              </button>
            </div>

            {teamLoading ? (
              <div className="empty">Loading employee attendance records...</div>
            ) : !filteredTeam.length ? (
              <div className="empty">No matching employee attendance records.</div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Emp ID</th>
                      <th>Employee</th>
                      <th>Status</th>
                      <th>Sessions</th>
                      <th>First In</th>
                      <th>Last Out</th>
                      <th>Working Hours</th>
                      <th>Break Time</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTeam.map((emp) => (
                      <tr key={emp.id}>
                        <td style={{ fontFamily: 'monospace', fontWeight: 700 }}>
                          {emp.employeeId || '—'}
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{emp.name}</div>
                          <div className="note" style={{ fontSize: 12 }}>
                            {emp.department || emp.email}
                          </div>
                        </td>
                        <td>
                          <StatusBadge status={emp.summary.status} />
                        </td>
                        <td>{emp.summary.sessionCount}</td>
                        <td>{formatTimestamp(emp.summary.firstPunchIn)}</td>
                        <td>{formatTimestamp(emp.summary.lastPunchOut)}</td>
                        <td style={{ fontWeight: 700, color: '#15803d' }}>
                          {formatDurationMs(
                            teamDate === today() && emp.summary.status === 'punched_in'
                              ? emp.summary.liveWorkedMs
                              : emp.summary.completedWorkedMs
                          )}
                        </td>
                        <td style={{ fontWeight: 600, color: '#b45309' }}>
                          {formatDurationMs(emp.summary.breakMs)}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: '5px 10px', fontSize: 12 }}
                            onClick={() => setInspectEmp(emp)}
                            disabled={!emp.sessions.length}
                          >
                            Sessions ({emp.sessions.length})
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* OFFICE GPS SETTINGS TAB (OWNER / ADMIN) */}
      {tab === 'settings' && canEditSettings && (
        <form className="card" onSubmit={saveSettings}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              marginBottom: 14,
            }}
          >
            <div>
              <h2 style={{ margin: '0 0 2px' }}>Office Geofence &amp; GPS Accuracy Settings</h2>
              <div className="note" style={{ fontSize: 12.5 }}>
                Every employee Punch In and Punch Out is validated against these coordinates and thresholds.
              </div>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={fillCurrentGpsIntoSettings}
                disabled={capturingSettingsGps}
              >
                <LocateFixed size={14} />
                {capturingSettingsGps ? 'Capturing GPS...' : 'Use My Current GPS'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => syncSettingsForm(DEFAULT_ATTENDANCE_SETTINGS)}
              >
                <Navigation size={14} />
                Reset Default
              </button>
            </div>
          </div>

          <div className="form-grid" style={{ marginBottom: 16 }}>
            <div>
              <label className="field-label">Office Name</label>
              <input
                className="full"
                required
                value={settingsForm.officeName}
                onChange={(e) => setSettingsForm({ ...settingsForm, officeName: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">Office Latitude (-90 to 90)</label>
              <input
                type="number"
                step="any"
                min="-90"
                max="90"
                className="full"
                required
                value={settingsForm.latitude}
                onChange={(e) => setSettingsForm({ ...settingsForm, latitude: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">Office Longitude (-180 to 180)</label>
              <input
                type="number"
                step="any"
                min="-180"
                max="180"
                className="full"
                required
                value={settingsForm.longitude}
                onChange={(e) => setSettingsForm({ ...settingsForm, longitude: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">Geofence Radius (metres)</label>
              <input
                type="number"
                min="10"
                max="50000"
                step="1"
                className="full"
                required
                value={settingsForm.geofenceRadiusMeters}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, geofenceRadiusMeters: e.target.value })
                }
              />
            </div>
            <div>
              <label className="field-label">Maximum Accepted GPS Accuracy (metres)</label>
              <input
                type="number"
                min="5"
                max="5000"
                step="1"
                className="full"
                required
                value={settingsForm.maxAccuracyMeters}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, maxAccuracyMeters: e.target.value })
                }
              />
              <div className="note" style={{ fontSize: 11.5, marginTop: 4 }}>
                Readings worse than this threshold are rejected (e.g. 50m strict outdoor GPS, 100–150m if indoor browser Wi-Fi accuracy is ~120m).
              </div>
            </div>
          </div>

          <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <span className="note" style={{ fontSize: 12.5 }}>
              Default Office: <code>20.288659, 85.843598</code> · Radius: <code>100m</code> · Max
              Accuracy: <code>50m</code>
            </span>
            <button type="submit" className="btn" disabled={savingSettings}>
              <Settings size={15} />
              {savingSettings ? 'Saving Settings...' : 'Save GPS Settings'}
            </button>
          </div>
        </form>
      )}

      {/* EMPLOYEE SESSIONS INSPECTOR MODAL */}
      {inspectEmp && (
        <div className="modal-overlay" onClick={() => setInspectEmp(null)}>
          <div className="modal-box" style={{ maxWidth: 880 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 style={{ margin: 0 }}>
                  Attendance Sessions: {inspectEmp.name} ({teamDate})
                </h3>
                <div className="note" style={{ fontSize: 12 }}>
                  {inspectEmp.employeeId || inspectEmp.email} · Work:{' '}
                  <strong>{formatDurationMs(inspectEmp.summary.liveWorkedMs)}</strong> · Break:{' '}
                  <strong>{formatDurationMs(inspectEmp.summary.breakMs)}</strong>
                </div>
              </div>
              <button type="button" className="modal-close" onClick={() => setInspectEmp(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body">
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Punch In</th>
                      <th>In Coordinates</th>
                      <th>Punch Out</th>
                      <th>Out Coordinates</th>
                      <th>Duration</th>
                      <th>Break After</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inspectEmp.sessions.map((s, idx) => {
                      const next = inspectEmp.sessions[idx + 1];
                      const breakAfterMs =
                        s.punchOut?.timestamp && next?.punchIn?.timestamp
                          ? Math.max(
                              0,
                              new Date(next.punchIn.timestamp).getTime() -
                                new Date(s.punchOut.timestamp).getTime()
                            )
                          : 0;
                      const dur =
                        s.status === 'open'
                          ? Math.max(0, nowMs - new Date(s.punchIn.timestamp).getTime())
                          : s.durationMs || 0;
                      return (
                        <tr key={s._id || idx}>
                          <td style={{ fontWeight: 700 }}>{idx + 1}</td>
                          <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                            {formatTimestamp(s.punchIn?.timestamp)}
                          </td>
                          <td className="note" style={{ fontSize: 12 }}>
                            {s.punchIn
                              ? `${s.punchIn.latitude.toFixed(6)}, ${s.punchIn.longitude.toFixed(6)} (${s.punchIn.distanceMeters}m · ±${s.punchIn.accuracy}m)`
                              : '—'}
                          </td>
                          <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                            {s.punchOut ? (
                              formatTimestamp(s.punchOut.timestamp)
                            ) : (
                              <span style={{ color: '#16a34a' }}>Active</span>
                            )}
                          </td>
                          <td className="note" style={{ fontSize: 12 }}>
                            {s.punchOut
                              ? `${s.punchOut.latitude.toFixed(6)}, ${s.punchOut.longitude.toFixed(6)} (${s.punchOut.distanceMeters}m · ±${s.punchOut.accuracy}m)`
                              : '—'}
                          </td>
                          <td style={{ fontWeight: 600 }}>{formatDurationMs(dur)}</td>
                          <td>{breakAfterMs > 0 ? formatDurationMs(breakAfterMs) : '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
