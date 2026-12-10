'use client';
import { useEffect, useMemo, useState } from 'react';
import { Plus, Calendar, Trash2, MessageSquare, AlertCircle, CheckCircle2 } from 'lucide-react';
import {
  api,
  today,
  CATEGORIES,
  TASK_PRIORITY_META,
  ASSIGNED_STATUS_META,
  formatDateTime,
} from '@/lib/shared';
import { hasAnyPermission, hasPermission } from '@/lib/permissions';
import { toast } from '@/lib/toast';

export default function TasksManager({ currentUser }) {
  const [tasks, setTasks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

  const canAssign = hasPermission(currentUser, 'tasks.assign');
  const canViewAll = hasAnyPermission(currentUser, ['tasks.view_all', 'tasks.assign', 'tasks.manage_all']);
  const canManageAll = hasPermission(currentUser, 'tasks.manage_all');

  const [scope, setScope] = useState(canViewAll ? 'all' : 'mine');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');

  const [showCreate, setShowCreate] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [progressNote, setProgressNote] = useState('');
  const [progressVal, setProgressVal] = useState(0);
  const [statusVal, setStatusVal] = useState('todo');

  const [form, setForm] = useState({
    title: '',
    description: '',
    assignedTo: '',
    priority: 'medium',
    category: 'Development',
    deadline: today(),
    estimatedHours: '',
  });

  async function load() {
    setLoading(true);
    setErr('');
    try {
      const reqs = [api(`/assigned-tasks${scope === 'mine' ? '?mine=true' : ''}`)];
      if (canAssign || canViewAll) {
        reqs.push(api('/employees?activeOnly=true').catch(() => []));
      }
      const [taskData, empData] = await Promise.all(reqs);
      setTasks(taskData);
      if (empData) {
        setEmployees(empData);
        if (!form.assignedTo && empData.length) {
          setForm((prev) => ({ ...prev, assignedTo: empData[0].id }));
        }
      }
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [scope]);

  async function createTask(e) {
    e.preventDefault();
    setErr('');
    setOk('');
    try {
      const created = await api('/assigned-tasks', {
        method: 'POST',
        body: {
          ...form,
          estimatedHours: form.estimatedHours ? Number(form.estimatedHours) : 0,
        },
      });
      setTasks([created, ...tasks]);
      setShowCreate(false);
      setForm({
        title: '',
        description: '',
        assignedTo: employees[0]?.id || '',
        priority: 'medium',
        category: 'Development',
        deadline: today(),
        estimatedHours: '',
      });
      setOk(`Task "${created.title}" assigned successfully.`);
      toast.success(`Task "${created.title}" assigned successfully.`, 'Task Assigned');
    } catch (ex) {
      setErr(ex.message);
      toast.error(ex.message);
    }
  }

  function openInspector(t) {
    setSelectedTask(t);
    setStatusVal(t.status);
    setProgressVal(t.progress || 0);
    setProgressNote('');
  }

  async function submitUpdate(e) {
    e.preventDefault();
    if (!selectedTask) return;
    setErr('');
    try {
      const updated = await api(`/assigned-tasks/${selectedTask._id}`, {
        method: 'PATCH',
        body: {
          status: statusVal,
          progress: Number(progressVal),
          updateMessage: progressNote.trim(),
        },
      });
      setTasks(tasks.map((x) => (x._id === selectedTask._id ? updated : x)));
      setSelectedTask(updated);
      setProgressNote('');
      setOk('Task progress updated.');
      toast.success('Task progress updated.', 'Progress Saved');
    } catch (ex) {
      setErr(ex.message);
      toast.error(ex.message);
    }
  }

  async function deleteTask(taskId) {
    if (!confirm('Delete this assigned task permanently?')) return;
    try {
      await api(`/assigned-tasks/${taskId}`, { method: 'DELETE' });
      setTasks(tasks.filter((x) => x._id !== taskId));
      if (selectedTask?._id === taskId) setSelectedTask(null);
      toast.info('Assigned task deleted.');
    } catch (ex) {
      setErr(ex.message);
      toast.error(ex.message);
    }
  }

  const todayStr = today();

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      return true;
    });
  }, [tasks, statusFilter, priorityFilter]);

  const counts = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === 'completed').length;
    const inProgress = tasks.filter((t) => t.status === 'in_progress' || t.status === 'review').length;
    const overdue = tasks.filter((t) => t.status !== 'completed' && t.deadline < todayStr).length;
    return { total, completed, inProgress, overdue };
  }, [tasks, todayStr]);

  return (
    <div className="wrap">
      <div className="page-head">
        <div>
          <h1>Task Assignment &amp; Progress</h1>
          <div className="note">
            Assign tasks with deadlines and priorities, monitor team delivery, and update task progress.
          </div>
        </div>
        <div className="row">
          {canViewAll && (
            <>
              <button
                className={'tab' + (scope === 'all' ? ' on' : '')}
                onClick={() => setScope('all')}
              >
                All Team Tasks
              </button>
              <button
                className={'tab' + (scope === 'mine' ? ' on' : '')}
                onClick={() => setScope('mine')}
              >
                Assigned to Me
              </button>
            </>
          )}
          {canAssign && (
            <button className="btn" onClick={() => setShowCreate(true)}>
              <Plus size={16} />
              Assign Task
            </button>
          )}
        </div>
      </div>

      {err && <div className="warn">{err}</div>}
      {ok && <div className="success-box">{ok}</div>}

      <div className="grid kpis">
        <div className="card kpi">
          <b>{counts.total}</b>
          <span>Total Tasks</span>
        </div>
        <div className="card kpi">
          <b style={{ color: '#d97706' }}>{counts.inProgress}</b>
          <span>Active / In Review</span>
        </div>
        <div className="card kpi">
          <b style={{ color: '#16a34a' }}>{counts.completed}</b>
          <span>Completed</span>
        </div>
        <div className="card kpi">
          <b style={{ color: '#dc2626' }}>{counts.overdue}</b>
          <span>Overdue Tasks</span>
        </div>
      </div>

      <div className="card">
        <div className="row" style={{ marginBottom: 14, justifyContent: 'space-between' }}>
          <div className="row">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Statuses</option>
              {Object.entries(ASSIGNED_STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
            <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
              <option value="all">All Priorities</option>
              {Object.entries(TASK_PRIORITY_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
          <span className="note">Click any task to update progress or view timeline</span>
        </div>

        {loading ? (
          <div className="empty">Loading assigned tasks...</div>
        ) : !filtered.length ? (
          <div className="empty">No assigned tasks found for the selected filter.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Assignee</th>
                  <th>Priority</th>
                  <th>Deadline</th>
                  <th>Progress</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => {
                  const pMeta = TASK_PRIORITY_META[t.priority] || TASK_PRIORITY_META.medium;
                  const sMeta = ASSIGNED_STATUS_META[t.status] || ASSIGNED_STATUS_META.todo;
                  const isOverdue = t.status !== 'completed' && t.deadline < todayStr;
                  const canDelete =
                    canManageAll ||
                    currentUser?.role === 'owner' ||
                    currentUser?.role === 'admin' ||
                    (canAssign && String(t.assignedBy?._id || t.assignedBy) === String(currentUser?.id));

                  return (
                    <tr key={t._id} style={{ cursor: 'pointer' }} onClick={() => openInspector(t)}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{t.title}</div>
                        <div className="note" style={{ fontSize: 12 }}>
                          {t.category} · Assigned by {t.assignedBy?.name || 'Manager'}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{t.assignedTo?.name || 'Employee'}</div>
                        <div className="note" style={{ fontSize: 12 }}>{t.assignedTo?.employeeId || ''}</div>
                      </td>
                      <td>
                        <span className="badge" style={{ color: pMeta.color, background: pMeta.bg, borderColor: pMeta.border }}>
                          {pMeta.label}
                        </span>
                      </td>
                      <td>
                        <span style={{ color: isOverdue ? '#dc2626' : 'var(--tx)', fontWeight: isOverdue ? 700 : 500, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Calendar size={13} />
                          {t.deadline}
                          {isOverdue && <AlertCircle size={13} />}
                        </span>
                      </td>
                      <td style={{ minWidth: 120 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{ flex: 1, height: 7, background: '#e2e8f0', borderRadius: 4, overflow: 'hidden' }}>
                            <div
                              style={{
                                width: `${t.progress || 0}%`,
                                height: '100%',
                                background: t.status === 'completed' ? '#16a34a' : '#2563eb',
                              }}
                            />
                          </div>
                          <span style={{ fontSize: 12, fontWeight: 600 }}>{t.progress || 0}%</span>
                        </div>
                      </td>
                      <td>
                        <span className="badge" style={{ color: sMeta.color, background: sMeta.bg, borderColor: sMeta.border }}>
                          {sMeta.label}
                        </span>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="row" style={{ gap: 6 }}>
                          <button className="btn-secondary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => openInspector(t)}>
                            Update
                          </button>
                          {canDelete && (
                            <button className="ghost" style={{ color: '#dc2626' }} onClick={() => deleteTask(t._id)} title="Delete task">
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Assign Task Modal */}
      {showCreate && (
        <div className="modal-overlay" onClick={() => setShowCreate(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Assign New Task</h3>
              <button className="modal-close" onClick={() => setShowCreate(false)}>
                ✕
              </button>
            </div>
            <form className="modal-body" onSubmit={createTask}>
              <div style={{ marginBottom: 12 }}>
                <label className="field-label">Task Title *</label>
                <input
                  className="full"
                  required
                  placeholder="e.g. Build HealthxMart client onboarding API"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>

              <div className="form-grid" style={{ marginBottom: 12 }}>
                <div>
                  <label className="field-label">Assign To *</label>
                  <select
                    className="full"
                    required
                    value={form.assignedTo}
                    onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
                  >
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name} ({e.employeeId || e.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="field-label">Priority *</label>
                  <select
                    className="full"
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>

                <div>
                  <label className="field-label">Category</label>
                  <select
                    className="full"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="field-label">Deadline *</label>
                  <input
                    type="date"
                    className="full"
                    required
                    value={form.deadline}
                    onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                  />
                </div>

                <div>
                  <label className="field-label">Estimated Hours</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    className="full"
                    value={form.estimatedHours}
                    onChange={(e) => setForm({ ...form, estimatedHours: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ marginBottom: 16 }}>
                <label className="field-label">Description &amp; Acceptance Criteria</label>
                <textarea
                  rows={3}
                  className="full"
                  placeholder="Provide clear deliverables, links, or expectations..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>

              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn-secondary" onClick={() => setShowCreate(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn">
                  Assign Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Task Inspector & Progress Update Modal */}
      {selectedTask && (
        <div className="modal-overlay" onClick={() => setSelectedTask(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 style={{ margin: 0 }}>{selectedTask.title}</h3>
                <div className="note" style={{ fontSize: 12 }}>
                  Assigned to <strong>{selectedTask.assignedTo?.name}</strong> · Due {selectedTask.deadline}
                </div>
              </div>
              <button className="modal-close" onClick={() => setSelectedTask(null)}>
                ✕
              </button>
            </div>

            <div className="modal-body">
              {selectedTask.description && (
                <div style={{ background: '#f8fafc', border: '1px solid var(--bd)', padding: 12, borderRadius: 8, marginBottom: 14 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--mut)', marginBottom: 4 }}>DESCRIPTION</div>
                  <div>{selectedTask.description}</div>
                </div>
              )}

              <form onSubmit={submitUpdate} style={{ marginBottom: 18, paddingBottom: 16, borderBottom: '1px solid var(--bd)' }}>
                <h3>Update Progress &amp; Status</h3>
                <div className="form-grid" style={{ marginBottom: 10 }}>
                  <div>
                    <label className="field-label">Status</label>
                    <select
                      className="full"
                      value={statusVal}
                      onChange={(e) => {
                        const v = e.target.value;
                        setStatusVal(v);
                        if (v === 'completed') setProgressVal(100);
                      }}
                    >
                      {Object.entries(ASSIGNED_STATUS_META).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="field-label">Progress: {progressVal}%</label>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      className="full"
                      value={progressVal}
                      onChange={(e) => setProgressVal(Number(e.target.value))}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: 10 }}>
                  <label className="field-label">Progress Comment / Work Update</label>
                  <input
                    className="full"
                    placeholder="What progress was made or what is blocking this task?"
                    value={progressNote}
                    onChange={(e) => setProgressNote(e.target.value)}
                  />
                </div>

                <button type="submit" className="btn">
                  <CheckCircle2 size={15} />
                  Save Task Update
                </button>
              </form>

              <h3>Activity Timeline ({selectedTask.updates?.length || 0})</h3>
              {!selectedTask.updates?.length ? (
                <div className="note">No activity logged yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {[...selectedTask.updates].reverse().map((u, idx) => (
                    <div
                      key={u._id || idx}
                      style={{
                        background: '#f8fafc',
                        border: '1px solid var(--bd)',
                        borderRadius: 8,
                        padding: '9px 12px',
                        fontSize: 13,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                        <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <MessageSquare size={13} color="#2563eb" />
                          {u.userName || 'Team Member'}
                        </strong>
                        <span className="note" style={{ fontSize: 11.5 }}>{formatDateTime(u.createdAt)}</span>
                      </div>
                      <div>{u.message}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
