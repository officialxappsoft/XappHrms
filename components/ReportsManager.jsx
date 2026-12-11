'use client';
import { useEffect, useState } from 'react';
import { FileDown, FileSpreadsheet, FileText } from 'lucide-react';
import { api, currentMonth } from '@/lib/shared';
import { hasPermission } from '@/lib/permissions';
import { exportMonthlyPdf } from '@/lib/reportExport';
import { normalizeTaskDocument } from '@/lib/documents';
import { toast } from '@/lib/toast';
import DocumentAttachment from '@/components/DocumentAttachment';
import DocumentPreviewModal from '@/components/DocumentPreviewModal';

export default function ReportsManager({ currentUser }) {
  const canExportAny = hasPermission(currentUser, 'reports.export');

  const [month, setMonth] = useState(currentMonth());
  const [selectedUserId, setSelectedUserId] = useState(canExportAny ? '' : currentUser?.id || '');
  const [employees, setEmployees] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [previewDoc, setPreviewDoc] = useState(null);

  function loadEmployees() {
    if (!canExportAny) return;
    api('/employees')
      .then((list) => setEmployees(list))
      .catch(() => {});
  }

  function loadReport() {
    setLoading(true);
    setErr('');
    const qs = new URLSearchParams({ month });
    if (selectedUserId) qs.set('userId', selectedUserId);
    else if (!canExportAny && currentUser?.id) qs.set('userId', currentUser.id);

    api(`/reports/monthly?${qs.toString()}`)
      .then((data) => setReport(data))
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadEmployees();
  }, [canExportAny]);

  useEffect(() => {
    loadReport();
  }, [month, selectedUserId, canExportAny, currentUser?.id]);

  function downloadServerFormat(format) {
    const qs = new URLSearchParams({ month, format });
    if (selectedUserId) qs.set('userId', selectedUserId);
    else if (!canExportAny && currentUser?.id) qs.set('userId', currentUser.id);
    toast.success(`Downloading ${format.toUpperCase()} report...`, 'Export Started');
    window.location.href = `/api/reports/monthly?${qs.toString()}`;
  }

  return (
    <div className="wrap">
      <div className="page-head">
        <div>
          <h1>Monthly Performance Reports</h1>
          <div className="note">
            Generate and export employee-wise or company-wide monthly reports in PDF, Excel (.xlsx), and CSV formats.
          </div>
        </div>

        {report && (
          <div className="row">
            <button
              className="btn"
              onClick={() => {
                exportMonthlyPdf(report);
                toast.success('Monthly PDF report downloaded.', 'Export Ready');
              }}
            >
              <FileText size={16} />
              Download PDF
            </button>
            <button className="btn-secondary" onClick={() => downloadServerFormat('xlsx')}>
              <FileSpreadsheet size={16} color="#16a34a" />
              Download Excel (.xlsx)
            </button>
            <button className="btn-secondary" onClick={() => downloadServerFormat('csv')}>
              <FileDown size={16} />
              Download CSV
            </button>
          </div>
        )}
      </div>

      {err && <div className="warn">{err}</div>}

      <div className="card">
        <div className="row" style={{ gap: 16 }}>
          <div>
            <label className="field-label">Select Month</label>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          </div>

          {canExportAny && (
            <div style={{ flex: 1, minWidth: 220, maxWidth: '100%' }}>
              <label className="field-label">Report Scope</label>
              <select
                className="full"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
              >
                <option value="">Company-Wide (All Employees)</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    Employee: {e.name} ({e.employeeId || e.email})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="card empty">Generating monthly report preview...</div>
      ) : !report ? (
        <div className="card empty">
          <div style={{ marginBottom: err ? 12 : 0 }}>
            {err ? 'Could not load monthly report right now.' : 'No report data available.'}
          </div>
          {err && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (canExportAny && !employees.length) loadEmployees();
                loadReport();
              }}
            >
              Retry
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid kpis">
            <div className="card kpi">
              <b>{report.totals.employeesCount}</b>
              <span>Employees Included</span>
            </div>
            <div className="card kpi">
              <b>{report.totals.dailyLogsTotal}</b>
              <span>Daily Work Entries</span>
            </div>
            <div className="card kpi">
              <b style={{ color: '#16a34a' }}>{report.totals.dailyLogsDone}</b>
              <span>Entries Completed</span>
            </div>
            <div className="card kpi">
              <b style={{ color: '#2563eb' }}>{report.totals.hoursLogged}h</b>
              <span>Hours Logged</span>
            </div>
            <div className="card kpi">
              <b>
                {report.totals.assignedTasksCompleted}/{report.totals.assignedTasksTotal}
              </b>
              <span>Assigned Tasks Done</span>
            </div>
            <div className="card kpi">
              <b style={{ color: '#d97706' }}>{report.totals.approvedLeaveDays}</b>
              <span>Approved Leave Days</span>
            </div>
          </div>

          <div className="card">
            <h2>
              Employee-Wise Monthly Breakdown ({report.month})
            </h2>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Emp ID</th>
                    <th>Name</th>
                    <th>Department</th>
                    <th>Days Reported</th>
                    <th>Daily Logs</th>
                    <th>Completion</th>
                    <th>Hours</th>
                    <th>Office / WFH</th>
                    <th>Assigned Tasks</th>
                    <th>Leave Days</th>
                  </tr>
                </thead>
                <tbody>
                  {report.employeeSummaries.map((r) => (
                    <tr key={r.id}>
                      <td style={{ fontFamily: 'monospace', fontWeight: 700 }}>{r.employeeId}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{r.name}</div>
                        <div className="note" style={{ fontSize: 12 }}>{r.email}</div>
                      </td>
                      <td>{r.department}</td>
                      <td>{r.daysReported}</td>
                      <td>
                        {r.dailyLogsDone}/{r.dailyLogsTotal}
                      </td>
                      <td>
                        <strong>{r.dailyCompletionRate}%</strong>
                      </td>
                      <td>{r.hoursLogged}h</td>
                      <td>
                        {r.officeLogs} Office / {r.wfhLogs} WFH
                      </td>
                      <td>
                        {r.assignedCompleted}/{r.assignedTotal}
                        {r.assignedOverdue > 0 && (
                          <span style={{ color: '#dc2626', fontSize: 12, marginLeft: 5 }}>
                            ({r.assignedOverdue} overdue)
                          </span>
                        )}
                      </td>
                      <td>{r.leaveDaysApproved}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid two">
            <div className="card">
              <h2>Daily Work Logs ({report.dailyLogs.length})</h2>
              {!report.dailyLogs.length ? (
                <div className="empty">No daily work logs for this month.</div>
              ) : (
                <div className="table-wrap" style={{ maxHeight: 360 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Employee</th>
                        <th>Work Title</th>
                        <th>Document</th>
                        <th>Mode</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.dailyLogs.slice(0, 60).map((d) => {
                        const rowDoc = normalizeTaskDocument(d);
                        return (
                        <tr key={d.id}>
                          <td style={{ whiteSpace: 'nowrap' }}>{d.date}</td>
                          <td>{d.employeeName}</td>
                          <td style={{ whiteSpace: 'pre-wrap' }}>{d.title}</td>
                          <td>
                            {rowDoc ? (
                              <DocumentAttachment
                                compact
                                doc={rowDoc}
                                onPreview={setPreviewDoc}
                              />
                            ) : (
                              '—'
                            )}
                          </td>
                          <td>{d.workMode}</td>
                          <td>{d.status}</td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="card">
              <h2>Leave Records ({report.leaveRequests.length})</h2>
              {!report.leaveRequests.length ? (
                <div className="empty">No leave requests in this month.</div>
              ) : (
                <div className="table-wrap" style={{ maxHeight: 360 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Employee</th>
                        <th>Type</th>
                        <th>Dates</th>
                        <th>Days</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.leaveRequests.map((l) => (
                        <tr key={l.id}>
                          <td>{l.employeeName}</td>
                          <td>{l.leaveType}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {l.startDate} → {l.endDate}
                          </td>
                          <td>{l.totalDays}</td>
                          <td>{l.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}
