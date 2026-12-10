import { NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { AssignedTask, LeaveRequest, Task, User } from '@/lib/models';
import { protect } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { currentMonth, getMonthRange, today } from '@/lib/shared';

export const dynamic = 'force-dynamic';

function escapeCsv(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function buildCsv(report) {
  const lines = [];
  lines.push(`HealthxMart TeamDay - Monthly Performance Report (${report.month})`);
  lines.push(`Scope,${escapeCsv(report.scope === 'employee' ? report.targetEmployee?.name : 'Company-Wide')}`);
  lines.push(`Generated At,${escapeCsv(report.generatedAt)}`);
  lines.push('');

  lines.push('EMPLOYEE SUMMARY');
  lines.push(
    [
      'Employee ID',
      'Name',
      'Email',
      'Role',
      'Department',
      'Days Reported',
      'Daily Logs Total',
      'Daily Logs Done',
      'Daily Completion %',
      'Hours Logged',
      'Office Logs',
      'WFH Logs',
      'Assigned Tasks',
      'Assigned Completed',
      'Assigned Overdue',
      'Approved Leave Days',
    ].join(',')
  );

  for (const row of report.employeeSummaries) {
    lines.push(
      [
        row.employeeId,
        row.name,
        row.email,
        row.role,
        row.department,
        row.daysReported,
        row.dailyLogsTotal,
        row.dailyLogsDone,
        `${row.dailyCompletionRate}%`,
        row.hoursLogged,
        row.officeLogs,
        row.wfhLogs,
        row.assignedTotal,
        row.assignedCompleted,
        row.assignedOverdue,
        row.leaveDaysApproved,
      ]
        .map(escapeCsv)
        .join(',')
    );
  }

  lines.push('');
  lines.push('DAILY WORK LOGS');
  lines.push(['Date', 'Employee ID', 'Employee Name', 'Title', 'Category', 'Work Mode', 'Hours', 'Status', 'Notes', 'Document'].join(','));
  for (const d of report.dailyLogs) {
    const docLabel = d.document?.name || (d.image ? 'Uploaded Picture' : '');
    lines.push(
      [d.date, d.employeeId, d.employeeName, d.title, d.category, d.workMode, d.hours, d.status, d.notes, docLabel]
        .map(escapeCsv)
        .join(',')
    );
  }

  lines.push('');
  lines.push('ASSIGNED TASKS');
  lines.push(['Title', 'Assignee', 'Assigned By', 'Priority', 'Deadline', 'Progress %', 'Status'].join(','));
  for (const a of report.assignedTasks) {
    lines.push(
      [a.title, a.assigneeName, a.assignedByName, a.priority, a.deadline, `${a.progress}%`, a.status]
        .map(escapeCsv)
        .join(',')
    );
  }

  lines.push('');
  lines.push('LEAVE REQUESTS');
  lines.push(['Employee', 'Leave Type', 'Start Date', 'End Date', 'Days', 'Status', 'Reason'].join(','));
  for (const l of report.leaveRequests) {
    lines.push(
      [l.employeeName, l.leaveType, l.startDate, l.endDate, l.totalDays, l.status, l.reason]
        .map(escapeCsv)
        .join(',')
    );
  }

  return '\uFEFF' + lines.join('\r\n');
}

async function buildExcelBuffer(report) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'HealthxMart TeamDay';
  wb.created = new Date();

  const styleHeader = (row) => {
    row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
    row.alignment = { vertical: 'middle' };
  };

  // Sheet 1: Summary
  const s1 = wb.addWorksheet('Monthly Summary');
  s1.addRow([`HealthxMart TeamDay - Monthly Report (${report.month})`]).font = { bold: true, size: 14 };
  s1.addRow([
    `Scope: ${report.scope === 'employee' ? report.targetEmployee?.name : 'Company-Wide'}`,
    `Period: ${report.period.start} to ${report.period.end}`,
    `Generated: ${report.generatedAt}`,
  ]);
  s1.addRow([]);

  const h1 = s1.addRow([
    'Employee ID',
    'Name',
    'Email',
    'Role',
    'Department',
    'Days Reported',
    'Daily Logs',
    'Logs Done',
    'Completion %',
    'Hours Logged',
    'Office Logs',
    'WFH Logs',
    'Assigned Total',
    'Assigned Done',
    'Overdue',
    'Leave Days',
  ]);
  styleHeader(h1);

  for (const r of report.employeeSummaries) {
    s1.addRow([
      r.employeeId,
      r.name,
      r.email,
      r.role,
      r.department,
      r.daysReported,
      r.dailyLogsTotal,
      r.dailyLogsDone,
      `${r.dailyCompletionRate}%`,
      r.hoursLogged,
      r.officeLogs,
      r.wfhLogs,
      r.assignedTotal,
      r.assignedCompleted,
      r.assignedOverdue,
      r.leaveDaysApproved,
    ]);
  }
  s1.columns.forEach((c) => { c.width = 16; });

  // Sheet 2: Daily Work Logs
  const s2 = wb.addWorksheet('Daily Work Logs');
  const h2 = s2.addRow(['Date', 'Employee ID', 'Employee', 'Work Title', 'Category', 'Location', 'Hours', 'Status', 'Notes', 'Document']);
  styleHeader(h2);
  for (const d of report.dailyLogs) {
    const docLabel = d.document?.name || (d.image ? 'Uploaded Picture' : '');
    s2.addRow([d.date, d.employeeId, d.employeeName, d.title, d.category, d.workMode, d.hours, d.status, d.notes, docLabel]);
  }
  s2.columns.forEach((c, idx) => { c.width = idx === 3 || idx === 8 ? 34 : idx === 9 ? 24 : 15; });

  // Sheet 3: Assigned Tasks
  const s3 = wb.addWorksheet('Assigned Tasks');
  const h3 = s3.addRow(['Task Title', 'Assignee', 'Assigned By', 'Category', 'Priority', 'Deadline', 'Progress %', 'Status']);
  styleHeader(h3);
  for (const a of report.assignedTasks) {
    s3.addRow([a.title, a.assigneeName, a.assignedByName, a.category, a.priority, a.deadline, a.progress, a.status]);
  }
  s3.columns.forEach((c, idx) => { c.width = idx === 0 ? 34 : 16; });

  // Sheet 4: Leave Records
  const s4 = wb.addWorksheet('Leave Records');
  const h4 = s4.addRow(['Employee', 'Type', 'Start Date', 'End Date', 'Days', 'Status', 'Reason', 'Review Note']);
  styleHeader(h4);
  for (const l of report.leaveRequests) {
    s4.addRow([l.employeeName, l.leaveType, l.startDate, l.endDate, l.totalDays, l.status, l.reason, l.reviewNote]);
  }
  s4.columns.forEach((c, idx) => { c.width = idx === 6 ? 34 : 16; });

  return Buffer.from(await wb.xlsx.writeBuffer());
}

export const GET = protect(async (req, { user }) => {
  const { searchParams } = new URL(req.url);
  const month = /^\d{4}-\d{2}$/.test(searchParams.get('month') || '')
    ? searchParams.get('month')
    : currentMonth();
  const format = (searchParams.get('format') || 'json').toLowerCase();
  const requestedUserId = searchParams.get('userId') || '';

  const canExportAny = hasPermission(user, 'reports.export');
  if (!canExportAny && (!requestedUserId || String(requestedUserId) !== String(user._id))) {
    if (requestedUserId && String(requestedUserId) !== String(user._id)) {
      return NextResponse.json(
        { message: 'Forbidden: you can only export your own monthly report.' },
        { status: 403 }
      );
    }
    if (!requestedUserId) {
      return NextResponse.json(
        { message: 'Forbidden: company-wide report export requires reports.export permission.' },
        { status: 403 }
      );
    }
  }

  const { start, end } = getMonthRange(month);
  const todayStr = today();
  const scope = requestedUserId ? 'employee' : 'company';

  const userFilter = requestedUserId
    ? { _id: requestedUserId, role: { $ne: 'owner' } }
    : { role: { $ne: 'owner' } };
  const employees = await User.find(userFilter)
    .select('name email employeeId role department designation isActive')
    .sort('name')
    .lean();

  if (requestedUserId && !employees.length) {
    return NextResponse.json({ message: 'Employee not found.' }, { status: 404 });
  }

  const empIds = employees.map((e) => e._id);
  const empById = Object.fromEntries(employees.map((e) => [String(e._id), e]));

  const isFileExport = format === 'csv' || format === 'xlsx';
  const taskQuery = Task.find({ user: { $in: empIds }, date: { $gte: start, $lte: end } })
    .sort({ date: -1, createdAt: -1 });
  if (isFileExport) {
    taskQuery.select('user date title category workMode hours status notes document.name');
  }

  const [dailyTasks, assignedTasks, leaveRequests] = await Promise.all([
    taskQuery.lean(),
    AssignedTask.find({
      assignedTo: { $in: empIds },
      $or: [
        { deadline: { $gte: start, $lte: end } },
        { createdAt: { $gte: new Date(`${start}T00:00:00Z`), $lte: new Date(`${end}T23:59:59Z`) } },
      ],
    })
      .populate('assignedTo', 'name employeeId email')
      .populate('assignedBy', 'name employeeId email')
      .sort({ deadline: 1 })
      .lean(),
    LeaveRequest.find({
      user: { $in: empIds },
      startDate: { $lte: end },
      endDate: { $gte: start },
    })
      .populate('user', 'name employeeId email')
      .sort({ startDate: 1 })
      .lean(),
  ]);

  const employeeSummaries = employees.map((e) => {
    const uid = String(e._id);
    const eDaily = dailyTasks.filter((t) => String(t.user) === uid);
    const eDone = eDaily.filter((t) => t.status === 'done').length;
    const eAssigned = assignedTasks.filter((a) => String(a.assignedTo?._id || a.assignedTo) === uid);
    const eAssignedDone = eAssigned.filter((a) => a.status === 'completed').length;
    const eAssignedOverdue = eAssigned.filter(
      (a) => a.status !== 'completed' && a.deadline < todayStr
    ).length;
    const eLeaves = leaveRequests.filter((l) => String(l.user?._id || l.user) === uid && l.status === 'approved');

    return {
      id: uid,
      employeeId: e.employeeId || '-',
      name: e.name,
      email: e.email,
      role: e.role,
      department: e.department || 'General',
      designation: e.designation || '-',
      isActive: e.isActive !== false,
      daysReported: new Set(eDaily.map((t) => t.date)).size,
      dailyLogsTotal: eDaily.length,
      dailyLogsDone: eDone,
      dailyCompletionRate: eDaily.length ? Math.round((eDone / eDaily.length) * 100) : 0,
      hoursLogged: Math.round(eDaily.reduce((s, t) => s + (Number(t.hours) || 0), 0) * 10) / 10,
      officeLogs: eDaily.filter((t) => t.workMode !== 'wfh').length,
      wfhLogs: eDaily.filter((t) => t.workMode === 'wfh').length,
      assignedTotal: eAssigned.length,
      assignedCompleted: eAssignedDone,
      assignedOverdue: eAssignedOverdue,
      leaveDaysApproved: eLeaves.reduce((s, l) => s + (Number(l.totalDays) || 0), 0),
    };
  });

  const report = {
    company: 'HealthxMart',
    month,
    period: { start, end },
    scope,
    targetEmployee: scope === 'employee' ? employeeSummaries[0] : null,
    generatedAt: new Date().toISOString(),
    totals: {
      employeesCount: employees.length,
      dailyLogsTotal: dailyTasks.length,
      dailyLogsDone: dailyTasks.filter((t) => t.status === 'done').length,
      hoursLogged: Math.round(dailyTasks.reduce((s, t) => s + (Number(t.hours) || 0), 0) * 10) / 10,
      assignedTasksTotal: assignedTasks.length,
      assignedTasksCompleted: assignedTasks.filter((a) => a.status === 'completed').length,
      approvedLeaveDays: leaveRequests
        .filter((l) => l.status === 'approved')
        .reduce((s, l) => s + (Number(l.totalDays) || 0), 0),
    },
    employeeSummaries,
    dailyLogs: dailyTasks.map((t) => {
      const emp = empById[String(t.user)] || {};
      return {
        id: String(t._id),
        date: t.date,
        employeeId: emp.employeeId || '-',
        employeeName: emp.name || 'Employee',
        title: t.title,
        category: t.category,
        workMode: t.workMode === 'wfh' ? 'WFH' : 'Office',
        hours: Number(t.hours) || 0,
        status: t.status,
        notes: t.notes || '',
        image: t.image || '',
        document: t.document?.dataUrl
          ? {
              dataUrl: t.document.dataUrl,
              name: t.document.name || 'Document',
              mimeType: t.document.mimeType || '',
              size: Number(t.document.size) || 0,
            }
          : null,
      };
    }),
    assignedTasks: assignedTasks.map((a) => ({
      id: String(a._id),
      title: a.title,
      assigneeName: a.assignedTo?.name || 'Employee',
      assignedByName: a.assignedBy?.name || 'Manager',
      category: a.category,
      priority: a.priority,
      deadline: a.deadline,
      progress: a.progress || 0,
      status: a.status,
    })),
    leaveRequests: leaveRequests.map((l) => ({
      id: String(l._id),
      employeeName: l.user?.name || 'Employee',
      leaveType: l.leaveType,
      startDate: l.startDate,
      endDate: l.endDate,
      totalDays: l.totalDays,
      status: l.status,
      reason: l.reason,
      reviewNote: l.reviewNote || '',
    })),
  };

  const fileSlug =
    scope === 'employee'
      ? `healthxmart-report-${(report.targetEmployee?.employeeId || report.targetEmployee?.name || 'employee').replace(/[^a-zA-Z0-9_-]/g, '_')}-${month}`
      : `healthxmart-company-report-${month}`;

  if (format === 'csv') {
    const csv = buildCsv(report);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${fileSlug}.csv"`,
      },
    });
  }

  if (format === 'xlsx') {
    const buf = await buildExcelBuffer(report);
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${fileSlug}.xlsx"`,
      },
    });
  }

  return NextResponse.json(report);
});
