import { NextResponse } from 'next/server';
import { AttendanceSession, User } from '@/lib/models';
import { protect } from '@/lib/auth';
import { daysAgo, today } from '@/lib/shared';
import { canViewAllAttendance, computeDailyAttendanceSummary } from '@/lib/attendanceShared';
import { getAttendanceSettings } from '@/lib/attendanceServer';

export const dynamic = 'force-dynamic';

export const GET = protect(async (req, { user }) => {
  const { searchParams } = new URL(req.url);
  const requestedScope = searchParams.get('scope') || (user.role === 'owner' ? 'team' : 'mine');
  const dateParam = searchParams.get('date');
  const targetDate = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : today();

  const settings = await getAttendanceSettings();
  const now = new Date();

  if (requestedScope === 'team') {
    if (!canViewAllAttendance(user)) {
      return NextResponse.json(
        { message: 'Forbidden: you do not have permission to view team attendance.' },
        { status: 403 }
      );
    }

    const [employees, sessions] = await Promise.all([
      User.find({ role: { $ne: 'owner' }, isActive: { $ne: false } })
        .select('name email employeeId role department designation')
        .sort('name')
        .lean(),
      AttendanceSession.find({ date: targetDate }).sort({ 'punchIn.timestamp': 1 }).lean(),
    ]);

    const sessionsByUser = new Map();
    for (const s of sessions) {
      const uid = String(s.user);
      if (!sessionsByUser.has(uid)) sessionsByUser.set(uid, []);
      sessionsByUser.get(uid).push(s);
    }

    const isTargetToday = targetDate === today();
    const rows = employees.map((emp) => {
      const uid = String(emp._id);
      const empSessions = sessionsByUser.get(uid) || [];
      const summary = computeDailyAttendanceSummary(
        empSessions,
        isTargetToday ? now : new Date(`${targetDate}T23:59:59`)
      );
      return {
        id: uid,
        name: emp.name,
        email: emp.email,
        employeeId: emp.employeeId || '',
        role: emp.role,
        department: emp.department || '',
        designation: emp.designation || '',
        sessions: empSessions,
        summary,
      };
    });

    const kpis = {
      totalEmployees: rows.length,
      punchedInCount: rows.filter((r) => r.summary.status === 'punched_in').length,
      punchedOutCount: rows.filter((r) => r.summary.status === 'punched_out').length,
      notStartedCount: rows.filter((r) => r.summary.status === 'not_started').length,
      totalSessions: sessions.length,
    };

    return NextResponse.json({
      scope: 'team',
      date: targetDate,
      settings,
      kpis,
      employees: rows,
    });
  }

  const fromDate = daysAgo(13);
  const [daySessions, recentSessions] = await Promise.all([
    AttendanceSession.find({ user: user._id, date: targetDate })
      .sort({ 'punchIn.timestamp': 1 })
      .lean(),
    AttendanceSession.find({ user: user._id, date: { $gte: fromDate } })
      .sort({ date: -1, 'punchIn.timestamp': 1 })
      .lean(),
  ]);

  const isTargetToday = targetDate === today();
  const summary = computeDailyAttendanceSummary(
    daySessions,
    isTargetToday ? now : new Date(`${targetDate}T23:59:59`)
  );

  const byDate = new Map();
  for (const s of recentSessions) {
    if (!byDate.has(s.date)) byDate.set(s.date, []);
    byDate.get(s.date).push(s);
  }

  const recentDays = Array.from(byDate.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([d, list]) => ({
      date: d,
      sessions: list,
      summary: computeDailyAttendanceSummary(
        list,
        d === today() ? now : new Date(`${d}T23:59:59`)
      ),
    }));

  return NextResponse.json({
    scope: 'mine',
    date: targetDate,
    settings,
    sessions: daySessions,
    summary,
    recentDays,
  });
});
