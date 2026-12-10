import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export function exportMonthlyPdf(report) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

  doc.setFontSize(18);
  doc.setTextColor(37, 99, 235);
  doc.text(`HealthxMart TeamDay - Monthly Performance Report (${report.month})`, 40, 42);

  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  const scopeLabel =
    report.scope === 'employee'
      ? `Employee: ${report.targetEmployee?.name} (${report.targetEmployee?.employeeId || report.targetEmployee?.email})`
      : `Scope: Company-Wide (${report.totals.employeesCount} employees)`;
  doc.text(`${scopeLabel}   |   Period: ${report.period.start} to ${report.period.end}   |   Generated: ${new Date(report.generatedAt).toLocaleString()}`, 40, 62);

  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Totals: ${report.totals.dailyLogsTotal} Daily Logs (${report.totals.dailyLogsDone} Done)  |  ${report.totals.hoursLogged} Hours  |  ${report.totals.assignedTasksCompleted}/${report.totals.assignedTasksTotal} Assigned Tasks Done  |  ${report.totals.approvedLeaveDays} Approved Leave Days`,
    40,
    82
  );

  autoTable(doc, {
    startY: 98,
    head: [[
      'Emp ID',
      'Name',
      'Role',
      'Dept',
      'Days',
      'Logs',
      'Done',
      'Rate',
      'Hours',
      'Office',
      'WFH',
      'Tasks Done',
      'Overdue',
      'Leave Days',
    ]],
    body: report.employeeSummaries.map((r) => [
      r.employeeId,
      r.name,
      r.role,
      r.department,
      r.daysReported,
      r.dailyLogsTotal,
      r.dailyLogsDone,
      `${r.dailyCompletionRate}%`,
      r.hoursLogged,
      r.officeLogs,
      r.wfhLogs,
      `${r.assignedCompleted}/${r.assignedTotal}`,
      r.assignedOverdue,
      r.leaveDaysApproved,
    ]),
    styles: { fontSize: 8.5, cellPadding: 4 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  if (report.dailyLogs?.length) {
    doc.addPage();
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(`Daily Work Logs (${report.dailyLogs.length})`, 40, 38);
    autoTable(doc, {
      startY: 50,
      head: [['Date', 'Employee', 'Work Title', 'Category', 'Location', 'Hours', 'Status', 'Notes']],
      body: report.dailyLogs.map((d) => [
        d.date,
        `${d.employeeName} (${d.employeeId})`,
        d.title,
        d.category,
        d.workMode,
        d.hours,
        d.status,
        d.notes,
      ]),
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [37, 99, 235], textColor: 255 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });
  }

  if (report.assignedTasks?.length || report.leaveRequests?.length) {
    doc.addPage();
    let nextY = 38;
    if (report.assignedTasks?.length) {
      doc.setFontSize(13);
      doc.text(`Assigned Tasks (${report.assignedTasks.length})`, 40, nextY);
      autoTable(doc, {
        startY: nextY + 12,
        head: [['Title', 'Assignee', 'Assigned By', 'Priority', 'Deadline', 'Progress', 'Status']],
        body: report.assignedTasks.map((a) => [
          a.title,
          a.assigneeName,
          a.assignedByName,
          a.priority,
          a.deadline,
          `${a.progress}%`,
          a.status,
        ]),
        styles: { fontSize: 8.5, cellPadding: 4 },
        headStyles: { fillColor: [37, 99, 235], textColor: 255 },
      });
      nextY = (doc.lastAutoTable?.finalY || 200) + 28;
    }

    if (report.leaveRequests?.length) {
      doc.setFontSize(13);
      doc.text(`Leave Records (${report.leaveRequests.length})`, 40, nextY);
      autoTable(doc, {
        startY: nextY + 12,
        head: [['Employee', 'Type', 'Start', 'End', 'Days', 'Status', 'Reason']],
        body: report.leaveRequests.map((l) => [
          l.employeeName,
          l.leaveType,
          l.startDate,
          l.endDate,
          l.totalDays,
          l.status,
          l.reason,
        ]),
        styles: { fontSize: 8.5, cellPadding: 4 },
        headStyles: { fillColor: [37, 99, 235], textColor: 255 },
      });
    }
  }

  const fileSlug =
    report.scope === 'employee'
      ? `healthxmart-report-${(report.targetEmployee?.employeeId || report.targetEmployee?.name || 'employee').replace(/[^a-zA-Z0-9_-]/g, '_')}-${report.month}`
      : `HealthxMart-company-report-${report.month}`;

  doc.save(`${fileSlug}.pdf`);
}
