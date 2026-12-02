'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  Users,
  Building2,
  Home,
  CalendarOff,
  CheckCircle2,
  Clock,
  Check,
  X,
  FileBarChart2,
} from 'lucide-react';
import {
  api,
  currentMonth,
  today,
  STATUS,
  STATUS_COLOR,
  CAT_COLOR,
  ASSIGNED_STATUS_META,
  TASK_PRIORITY_META,
  formatTime,
  formatDateHeading,
} from '@/lib/shared';
import { hasPermission } from '@/lib/permissions';

export default function Dashboard({ currentUser }) {
  const [range, setRange] = useState('today');
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [showDirectoryModal, setShowDirectoryModal] = useState(false);
  const [empSearch, setEmpSearch] = useState('');

  const canApproveLeaves = hasPermission(currentUser, 'leaves.approve');

  async function loadDashboard() {
    setLoading(true);
    setErr('');
    try {
      const res = await api(`/dashboard?range=${range}&month=${month}`);
      setData(res);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, [range, month]);

  async function quickLeaveAction(leaveId, action) {
    try {
      await api(`/leaves/${leaveId}`, {
        method: 'PATCH',
        body: { action },
      });
      await loadDashboard();
    } catch (e) {
      setErr(e.message);
    }
  }

  const dailyByEmployee = useMemo(() => {
    if (!data?.dailyReports?.tasks) return [];
    const byEmp = {};
    for (const t of data.dailyReports.tasks) {
      const empId = String(t.user?._id || t.user?.id || 'unknown');
      const e = (byEmp[empId] ||= {
        id: empId,
        name: t.user?.name || 'Employee',
        email: t.user?.email || '',
        employeeId: t.user?.employeeId || '',
        department: t.user?.department || '',
        planned: 0,
        in_progress: 0,
        done: 0,
        wfhCount: 0,
        officeCount: 0,
        list: [],
      });
      if (e[t.status] !== undefined) e[t.status]++;
      if (t.workMode === 'wfh') e.wfhCount++;
      else e.officeCount++;
      e.list.push(t);
    }
    return Object.values(byEmp).sort((a, b) => b.list.length - a.list.length);
  }, [data]);

  const selectedEmpGroupedTasks = useMemo(() => {
    if (!selectedEmployee || !data?.dailyReports?.tasks) return [];
    const map = {};
    const empTasks = data.dailyReports.tasks.filter(
      (t) => String(t.user?._id || t.user?.id || t.user) === String(selectedEmployee.id)
    );
    for (const t of empTasks) {
      const dKey = t.date || today();
      (map[dKey] ||= []).push(t);
    }
    return Object.entries(map).sort(([a], [b]) => b.localeCompare(a));
  }, [selectedEmployee, data]);

  const filteredDirectory = useMemo(() => {
    const list = data?.attendanceToday?.list || [];
    const q = empSearch.toLowerCase().trim();
    if (!q) return list;
    return list.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        (e.employeeId || '').toLowerCase().includes(q)
    );
  }, [data, empSearch]);

  const completionPct = data?.dailyReports?.total
    ? Math.round((data.dailyReports.done / data.dailyReports.total) * 100)
    : 0;

  return (
    <div className="wrap">
      <div className="page-head">
        <div>
          <h1>Xappsoft Company Dashboard</h1>
          <div className="note">
            Live overview of employee activity, daily reports, assigned task progress, leaves, attendance, and monthly performance.
          </div>
        </div>
        <div className="row">
          <select value={range} onChange={(e) => setRange(e.target.value)} title="Daily reports timeframe">
            <option value="today">Today</option>
            <option value="week">Last 7 Days</option>
            <option value="month">Last 30 Days</option>
            <option value="all">All Time</option>
          </select>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            title="Monthly performance month"
          />
          <Link href="/reports" className="btn-secondary">
            <FileBarChart2 size={15} />
            Export Reports
          </Link>
        </div>
      </div>

      {err && <div className="warn">{err}</div>}

      {loading && !data ? (
        <div className="card empty">Loading Xappsoft dashboard metrics...</div>
      ) : data ? (
        <>
          {/* Top KPI Row */}
          <div className="grid kpis">
            <div className="card kpi card-interactive" onClick={() => setShowDirectoryModal(true)}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <b>{data.employeeStats.active}</b>
                <Users size={18} color="#2563eb" />
              </div>
              <span>
                Active Employees ({data.employeeStats.disabled} disabled)
              </span>
            </div>

            <div className="card kpi">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <b>{data.attendanceToday.reportingCount}</b>
                <CheckCircle2 size={18} color="#16a34a" />
              </div>
              <span>
                Reported Today ({data.attendanceToday.officeCount} Office · {data.attendanceToday.wfhCount} WFH)
              </span>
            </div>

            <div className="card kpi">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <b>{data.dailyReports.total}</b>
                <Clock size={18} color="#4f46e5" />
              </div>
              <span>Daily Work Logs ({completionPct}% Done)</span>
            </div>

            <div className="card kpi">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <b>
                  {data.taskProgress.summary.completed}/{data.taskProgress.summary.total}
                </b>
                <span className="note" style={{ fontWeight: 700, color: data.taskProgress.summary.overdue ? '#dc2626' : '#16a34a' }}>
                  {data.taskProgress.summary.overdue} overdue
                </span>
              </div>
              <span>Assigned Tasks Completed</span>
            </div>

            <div className="card kpi">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <b style={{ color: data.leavesSummary.pendingCount ? '#d97706' : '#0f172a' }}>
                  {data.leavesSummary.pendingCount}
                </b>
                <CalendarOff size={18} color="#d97706" />
              </div>
              <span>
                Pending Leaves ({data.leavesSummary.onLeaveTodayCount} on leave today)
              </span>
            </div>
          </div>

          {/* Charts + Today Attendance & Work Locations */}
          <div className="grid two">
            <div className="card">
              <h2>Daily Work Trend</h2>
              <div style={{ width: '100%', height: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.dailyReports.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748b' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="total" name="Logged" fill="#93c5fd" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="done" name="Completed" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h2 style={{ margin: 0 }}>Today&apos;s Attendance &amp; Work Locations</h2>
                <button className="btn-secondary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setShowDirectoryModal(true)}>
                  Directory ({data.attendanceToday.list.length})
                </button>
              </div>

              <div className="row" style={{ marginBottom: 12 }}>
                <span className="tag-office"><Building2 size={12} /> Office: {data.attendanceToday.officeCount}</span>
                <span className="tag-wfh"><Home size={12} /> WFH: {data.attendanceToday.wfhCount}</span>
                <span className="badge" style={{ color: '#b45309', background: '#fffbeb', borderColor: '#fde68a' }}>
                  On Leave: {data.attendanceToday.onLeaveCount}
                </span>
                <span className="badge" style={{ color: '#475569', background: '#f1f5f9', borderColor: '#cbd5e1' }}>
                  Not Reported: {data.attendanceToday.notReportedCount}
                </span>
              </div>

              <div style={{ maxHeight: 195, overflowY: 'auto' }}>
                {data.attendanceToday.list.map((emp) => (
                  <div
                    key={emp.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '7px 0',
                      borderTop: '1px solid var(--bd)',
                      fontSize: 13,
                    }}
                  >
                    <div>
                      <strong>{emp.name}</strong>{' '}
                      <span className="note" style={{ fontSize: 11.5 }}>{emp.department || emp.role}</span>
                    </div>
                    {emp.locationStatus === 'office' && (
                      <span className="tag-office"><Building2 size={11} /> Office ({emp.todayTasksCount})</span>
                    )}
                    {emp.locationStatus === 'wfh' && (
                      <span className="tag-wfh"><Home size={11} /> WFH ({emp.todayTasksCount})</span>
                    )}
                    {emp.locationStatus === 'on_leave' && (
                      <span className="badge" style={{ color: '#b45309', background: '#fffbeb', borderColor: '#fde68a' }}>
                        On Leave
                      </span>
                    )}
                    {emp.locationStatus === 'not_reported' && (
                      <span className="badge" style={{ color: '#64748b', background: '#f1f5f9', borderColor: '#cbd5e1' }}>
                        Pending
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Pending Leave Approvals + Assigned Task Progress */}
          <div className="grid two">
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h2 style={{ margin: 0 }}>Pending Leave Requests ({data.leavesSummary.pendingCount})</h2>
                <Link href="/leaves" style={{ color: 'var(--pri)', fontSize: 13, fontWeight: 600 }}>
                  All leaves ↗
                </Link>
              </div>
              {!data.leavesSummary.pendingList.length ? (
                <div className="empty">No pending leave requests.</div>
              ) : (
                data.leavesSummary.pendingList.map((l) => {
                  const isMine = String(l.user?._id || l.user) === String(currentUser?.id);
                  const canAct = canApproveLeaves && (!isMine || currentUser?.role === 'owner');
                  return (
                    <div className="task" key={l._id}>
                      <div className="tt">
                        <div style={{ fontWeight: 600 }}>
                          {l.user?.name || 'Employee'}{' '}
                          <span className="note" style={{ fontWeight: 400 }}>
                            · {l.leaveType} ({l.totalDays}d)
                          </span>
                        </div>
                        <div className="note" style={{ fontSize: 12 }}>
                          {l.startDate} → {l.endDate} · {l.reason}
                        </div>
                      </div>
                      {canAct && (
                        <div className="row" style={{ gap: 5 }}>
                          <button
                            className="btn-success"
                            style={{ padding: '4px 8px', fontSize: 12 }}
                            onClick={() => quickLeaveAction(l._id, 'approve')}
                          >
                            <Check size={13} />
                          </button>
                          <button
                            className="btn-danger"
                            style={{ padding: '4px 8px', fontSize: 12 }}
                            onClick={() => quickLeaveAction(l._id, 'reject')}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h2 style={{ margin: 0 }}>
                  Assigned Task Progress ({data.taskProgress.summary.avgProgress}% avg)
                </h2>
                <Link href="/tasks" style={{ color: 'var(--pri)', fontSize: 13, fontWeight: 600 }}>
                  Manage tasks ↗
                </Link>
              </div>
              {!data.taskProgress.recentTasks.length ? (
                <div className="empty">No assigned tasks created yet.</div>
              ) : (
                data.taskProgress.recentTasks.slice(0, 6).map((t) => {
                  const sMeta = ASSIGNED_STATUS_META[t.status] || ASSIGNED_STATUS_META.todo;
                  const pMeta = TASK_PRIORITY_META[t.priority] || TASK_PRIORITY_META.medium;
                  const isOverdue = t.status !== 'completed' && t.deadline < data.today;
                  return (
                    <div className="task" key={t._id}>
                      <span className="badge" style={{ color: pMeta.color, background: pMeta.bg, borderColor: pMeta.border }}>
                        {pMeta.label}
                      </span>
                      <div className="tt">
                        <div style={{ fontWeight: 600 }}>{t.title}</div>
                        <div className="note" style={{ fontSize: 12 }}>
                          {t.assignedTo?.name} · Due{' '}
                          <span style={{ color: isOverdue ? '#dc2626' : 'inherit', fontWeight: isOverdue ? 700 : 400 }}>
                            {t.deadline}
                          </span>{' '}
                          · {t.progress || 0}%
                        </div>
                      </div>
                      <span className="badge" style={{ color: sMeta.color, background: sMeta.bg, borderColor: sMeta.border }}>
                        {sMeta.label}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Daily Work Reports by Employee */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h2 style={{ margin: 0 }}>Daily Work Reports by Employee</h2>
                <div className="note">Click any employee card to inspect submitted daily tasks and timestamps.</div>
              </div>
            </div>

            {!dailyByEmployee.length ? (
              <div className="empty">No daily work logs submitted in this timeframe.</div>
            ) : (
              <div className="grid three">
                {dailyByEmployee.map((e) => {
                  const total = e.list.length;
                  const pct = total ? Math.round((e.done / total) * 100) : 0;
                  return (
                    <div
                      key={e.id}
                      className="card card-interactive"
                      style={{ padding: 14 }}
                      onClick={() => setSelectedEmployee(e)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <div style={{ fontWeight: 700 }}>{e.name}</div>
                          <div className="note" style={{ fontSize: 12 }}>{e.employeeId || e.email}</div>
                        </div>
                        <span className={e.wfhCount >= e.officeCount ? 'tag-wfh' : 'tag-office'}>
                          {e.wfhCount >= e.officeCount ? 'WFH' : 'Office'}
                        </span>
                      </div>

                      <div className="row" style={{ gap: 6, margin: '10px 0 8px' }}>
                        <span className="pill" style={{ background: '#16a34a' }}>{e.done} Done</span>
                        <span className="pill" style={{ background: '#d97706' }}>{e.in_progress} Prog</span>
                        <span className="pill" style={{ background: '#64748b' }}>{e.planned} Plan</span>
                      </div>

                      <div style={{ background: '#e2e8f0', borderRadius: 4, height: 6, overflow: 'hidden' }}>
                        <div style={{ background: '#16a34a', width: `${pct}%`, height: '100%' }} />
                      </div>
                      <div style={{ marginTop: 8, fontSize: 12, color: 'var(--pri)', fontWeight: 600 }}>
                        {total} entries · Inspect ↗
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Monthly Performance Table */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ margin: 0 }}>Monthly Performance Summary ({data.month})</h2>
              <Link href="/reports" style={{ color: 'var(--pri)', fontSize: 13, fontWeight: 600 }}>
                Download PDF / Excel ↗
              </Link>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Department</th>
                    <th>Days Reported</th>
                    <th>Daily Tasks</th>
                    <th>Completion</th>
                    <th>Hours</th>
                    <th>Assigned Tasks</th>
                    <th>Leaves Approved</th>
                  </tr>
                </thead>
                <tbody>
                  {data.monthlyPerformance.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{p.name}</div>
                        <div className="note" style={{ fontSize: 12 }}>{p.employeeId || p.email}</div>
                      </td>
                      <td>{p.department || '—'}</td>
                      <td>{p.daysReported}</td>
                      <td>{p.dailyLogsDone}/{p.dailyLogsTotal}</td>
                      <td><strong>{p.dailyCompletionRate}%</strong></td>
                      <td>{p.hoursLogged}h</td>
                      <td>
                        {p.assignedCompleted}/{p.assignedTotal}
                        {p.assignedOverdue > 0 && (
                          <span style={{ color: '#dc2626', fontSize: 12 }}> ({p.assignedOverdue} overdue)</span>
                        )}
                      </td>
                      <td>{p.leaveDaysApproved}d</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}

      {/* Employee Directory Modal */}
      {showDirectoryModal && (
        <div className="modal-overlay" onClick={() => setShowDirectoryModal(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Active Employees Attendance ({filteredDirectory.length})</h3>
              <button className="modal-close" onClick={() => setShowDirectoryModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body">
              <input
                className="full"
                placeholder="Search by name, email, or employee ID..."
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
                style={{ marginBottom: 12 }}
              />
              {filteredDirectory.map((emp) => (
                <div
                  key={emp.id}
                  className="card-interactive"
                  onClick={() => {
                    setShowDirectoryModal(false);
                    setSelectedEmployee(emp);
                  }}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '10px 12px',
                    border: '1px solid var(--bd)',
                    borderRadius: 8,
                    marginBottom: 8,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{emp.name}</div>
                    <div className="note" style={{ fontSize: 12 }}>
                      {emp.employeeId || emp.email} · {emp.department || emp.role}
                    </div>
                  </div>
                  <span style={{ color: 'var(--pri)', fontSize: 13, fontWeight: 600 }}>Inspect ↗</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Employee Work Inspector Modal */}
      {selectedEmployee && (
        <div className="modal-overlay" onClick={() => setSelectedEmployee(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 style={{ margin: 0 }}>Daily Work Log: {selectedEmployee.name}</h3>
                <div className="note" style={{ fontSize: 12 }}>{selectedEmployee.email}</div>
              </div>
              <button className="modal-close" onClick={() => setSelectedEmployee(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body">
              {!selectedEmpGroupedTasks.length ? (
                <div className="empty">No work entries found in the selected timeframe.</div>
              ) : (
                selectedEmpGroupedTasks.map(([dateKey, dayTasks]) => (
                  <div key={dateKey} style={{ marginBottom: 16 }}>
                    <div className="date-badge">
                      <span>{formatDateHeading(dateKey)}</span>
                      <span>({dayTasks.length})</span>
                    </div>
                    {dayTasks.map((t) => (
                      <div className="task" key={t._id}>
                        <span className="pill" style={{ background: CAT_COLOR[t.category] || '#64748b' }}>
                          {t.category}
                        </span>
                        <span className={t.workMode === 'wfh' ? 'tag-wfh' : 'tag-office'}>
                          {t.workMode === 'wfh' ? 'WFH' : 'Office'}
                        </span>
                        <div className="tt">
                          <div style={{ fontWeight: 600 }}>{t.title}</div>
                          {t.notes && <div className="note" style={{ fontSize: 12.5 }}>{t.notes}</div>}
                          <div className="note" style={{ fontSize: 11.5 }}>
                            Submitted: {formatTime(t.createdAt) || t.date}
                            {Number(t.hours) > 0 ? ` · ${t.hours}h` : ''}
                          </div>
                        </div>
                        <span className="pill" style={{ background: STATUS_COLOR[t.status] || '#64748b' }}>
                          {STATUS[t.status] || t.status}
                        </span>
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
