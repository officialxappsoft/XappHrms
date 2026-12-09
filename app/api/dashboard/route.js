import { NextResponse } from 'next/server';
import { AssignedTask, LeaveRequest, Task, User } from '@/lib/models';
import { protect } from '@/lib/auth';
import { currentMonth, daysAgo, getMonthRange, today } from '@/lib/shared';

export const dynamic = 'force-dynamic';

export const GET = protect(
  async (req) => {
    const { searchParams } = new URL(req.url);
    const range = searchParams.get('range') || 'today';
    const month = /^\d{4}-\d{2}$/.test(searchParams.get('month') || '')
      ? searchParams.get('month')
      : currentMonth();

    const todayStr = today();
    let fromDate = todayStr;
    if (range === 'week') fromDate = daysAgo(6);
    else if (range === 'month') fromDate = daysAgo(29);
    else if (range === 'all') fromDate = null;

    const { start: monthStart, end: monthEnd } = getMonthRange(month);

    const allUsers = await User.find({ role: { $ne: 'owner' } })
      .select('name email employeeId role department designation isActive lastLoginAt')
      .sort('name')
      .lean();
    const empIds = allUsers.map((u) => u._id);

    const [
      dailyTasksRange,
      dailyTasksToday,
      dailyTasksMonth,
      assignedTasks,
      pendingLeaves,
      approvedLeavesToday,
      approvedLeavesMonth,
    ] = await Promise.all([
      Task.find(fromDate ? { user: { $in: empIds }, date: { $gte: fromDate } } : { user: { $in: empIds } })
        .populate('user', 'name email employeeId role department designation')
        .sort({ date: -1, createdAt: -1 })
        .lean(),
      Task.find({ user: { $in: empIds }, date: todayStr })
        .select('user status workMode')
        .populate('user', 'name email employeeId role department')
        .lean(),
      Task.find({ user: { $in: empIds }, date: { $gte: monthStart, $lte: monthEnd } })
        .select('user date status workMode hours')
        .lean(),
      AssignedTask.find()
        .populate('assignedTo', 'name email employeeId role department')
        .populate('assignedBy', 'name email role')
        .sort({ deadline: 1, createdAt: -1 })
        .lean(),
      LeaveRequest.find({ user: { $in: empIds }, status: 'pending' })
        .populate('user', 'name email employeeId role department')
        .sort({ startDate: 1, createdAt: -1 })
        .lean(),
      LeaveRequest.find({
        user: { $in: empIds },
        status: 'approved',
        startDate: { $lte: todayStr },
        endDate: { $gte: todayStr },
      })
        .populate('user', 'name email employeeId role department')
        .lean(),
      LeaveRequest.find({
        user: { $in: empIds },
        status: 'approved',
        startDate: { $lte: monthEnd },
        endDate: { $gte: monthStart },
      }).lean(),
    ]);

    const activeUsers = allUsers.filter((u) => u.isActive !== false);
    const disabledUsers = allUsers.filter((u) => u.isActive === false);

    const roleCounts = { owner: 0, admin: 0, manager: 0, employee: 0 };
    const departmentMap = {};
    for (const u of activeUsers) {
      roleCounts[u.role] = (roleCounts[u.role] || 0) + 1;
      const dept = u.department || 'Unassigned';
      departmentMap[dept] = (departmentMap[dept] || 0) + 1;
    }

    // Today attendance & work locations
    const onLeaveIdsToday = new Set(approvedLeavesToday.map((l) => String(l.user?._id || l.user)));
    const todayByUser = {};
    for (const t of dailyTasksToday) {
      const uid = String(t.user?._id || t.user);
      if (!todayByUser[uid]) todayByUser[uid] = { office: 0, wfh: 0, tasks: 0, done: 0 };
      todayByUser[uid].tasks++;
      if (t.status === 'done') todayByUser[uid].done++;
      if (t.workMode === 'wfh') todayByUser[uid].wfh++;
      else todayByUser[uid].office++;
    }

    let officeToday = 0;
    let wfhToday = 0;
    let notReportedToday = 0;
    const attendanceList = activeUsers.map((u) => {
      const uid = String(u._id);
      const isLeave = onLeaveIdsToday.has(uid);
      const tStats = todayByUser[uid];
      let locationStatus = 'not_reported';
      if (isLeave) {
        locationStatus = 'on_leave';
      } else if (tStats) {
        locationStatus = tStats.wfh > tStats.office ? 'wfh' : 'office';
        if (locationStatus === 'wfh') wfhToday++;
        else officeToday++;
      } else {
        notReportedToday++;
      }
      return {
        id: uid,
        name: u.name,
        email: u.email,
        employeeId: u.employeeId || '',
        role: u.role,
        department: u.department || '',
        locationStatus,
        todayTasksCount: tStats?.tasks || 0,
        todayDoneCount: tStats?.done || 0,
      };
    });

    // Daily trend for chart (last 14 days or within range)
    const trendDays = range === 'today' ? 7 : range === 'month' ? 30 : 14;
    const trendStart = daysAgo(trendDays - 1);
    const trendSource =
      range === 'today'
        ? await Task.find({ user: { $in: empIds }, date: { $gte: trendStart } })
            .select('date status workMode')
            .lean()
        : dailyTasksRange.filter((t) => t.date >= trendStart);

    const trendMap = {};
    for (let i = trendDays - 1; i >= 0; i--) {
      const d = daysAgo(i);
      trendMap[d] = { date: d.slice(5), fullDate: d, total: 0, done: 0, office: 0, wfh: 0 };
    }
    for (const t of trendSource) {
      if (trendMap[t.date]) {
        trendMap[t.date].total++;
        if (t.status === 'done') trendMap[t.date].done++;
        if (t.workMode === 'wfh') trendMap[t.date].wfh++;
        else trendMap[t.date].office++;
      }
    }

    // Assigned tasks stats
    const assignedSummary = {
      total: assignedTasks.length,
      todo: 0,
      in_progress: 0,
      review: 0,
      completed: 0,
      blocked: 0,
      overdue: 0,
      avgProgress: 0,
    };
    let progressSum = 0;
    for (const at of assignedTasks) {
      assignedSummary[at.status] = (assignedSummary[at.status] || 0) + 1;
      progressSum += Number(at.progress || 0);
      if (at.status !== 'completed' && at.deadline < todayStr) {
        assignedSummary.overdue++;
      }
    }
    assignedSummary.avgProgress = assignedTasks.length
      ? Math.round(progressSum / assignedTasks.length)
      : 0;

    // Monthly performance per employee
    const monthlyPerf = activeUsers.map((u) => {
      const uid = String(u._id);
      const userDaily = dailyTasksMonth.filter((t) => String(t.user) === uid);
      const uniqueDays = new Set(userDaily.map((t) => t.date)).size;
      const dailyDone = userDaily.filter((t) => t.status === 'done').length;
      const dailyHours = userDaily.reduce((s, t) => s + (Number(t.hours) || 0), 0);
      const officeLogs = userDaily.filter((t) => t.workMode !== 'wfh').length;
      const wfhLogs = userDaily.filter((t) => t.workMode === 'wfh').length;

      const userAssigned = assignedTasks.filter(
        (a) => String(a.assignedTo?._id || a.assignedTo) === uid
      );
      const assignedDone = userAssigned.filter((a) => a.status === 'completed').length;
      const assignedOverdue = userAssigned.filter(
        (a) => a.status !== 'completed' && a.deadline < todayStr
      ).length;

      const userLeaves = approvedLeavesMonth.filter((l) => String(l.user) === uid);
      const leaveDays = userLeaves.reduce((s, l) => s + (Number(l.totalDays) || 0), 0);

      const completionRate = userDaily.length
        ? Math.round((dailyDone / userDaily.length) * 100)
        : 0;

      return {
        id: uid,
        name: u.name,
        email: u.email,
        employeeId: u.employeeId || '',
        role: u.role,
        department: u.department || '',
        daysReported: uniqueDays,
        dailyLogsTotal: userDaily.length,
        dailyLogsDone: dailyDone,
        dailyCompletionRate: completionRate,
        hoursLogged: Math.round(dailyHours * 10) / 10,
        officeLogs,
        wfhLogs,
        assignedTotal: userAssigned.length,
        assignedCompleted: assignedDone,
        assignedOverdue,
        leaveDaysApproved: leaveDays,
      };
    });

    return NextResponse.json({
      today: todayStr,
      month,
      employeeStats: {
        total: allUsers.length,
        active: activeUsers.length,
        disabled: disabledUsers.length,
        roleCounts,
        departments: Object.entries(departmentMap).map(([name, count]) => ({ name, count })),
      },
      attendanceToday: {
        reportingCount: officeToday + wfhToday,
        officeCount: officeToday,
        wfhCount: wfhToday,
        onLeaveCount: onLeaveIdsToday.size,
        notReportedCount: notReportedToday,
        list: attendanceList,
      },
      dailyReports: {
        tasks: dailyTasksRange,
        total: dailyTasksRange.length,
        done: dailyTasksRange.filter((t) => t.status === 'done').length,
        inProgress: dailyTasksRange.filter((t) => t.status === 'in_progress').length,
        planned: dailyTasksRange.filter((t) => t.status === 'planned').length,
        wfhCount: dailyTasksRange.filter((t) => t.workMode === 'wfh').length,
        officeCount: dailyTasksRange.filter((t) => t.workMode !== 'wfh').length,
        trend: Object.values(trendMap),
      },
      taskProgress: {
        summary: assignedSummary,
        recentTasks: assignedTasks.slice(0, 12),
      },
      leavesSummary: {
        pendingCount: pendingLeaves.length,
        pendingList: pendingLeaves.slice(0, 10),
        onLeaveTodayCount: approvedLeavesToday.length,
        onLeaveTodayList: approvedLeavesToday,
      },
      monthlyPerformance: monthlyPerf.sort((a, b) => b.dailyLogsTotal - a.dailyLogsTotal),
    });
  },
  { permission: 'dashboard.view' }
);
