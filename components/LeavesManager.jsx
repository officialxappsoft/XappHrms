'use client';
import { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Check, X, Ban } from 'lucide-react';
import { api, calcLeaveDays, formatDateTime, LEAVE_STATUS_META, LEAVE_TYPES, today } from '@/lib/shared';
import { hasAnyPermission, hasPermission } from '@/lib/permissions';
import { toast } from '@/lib/toast';

export default function LeavesManager({ currentUser }) {
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

  const isOwner = currentUser?.role === 'owner';
  const canViewAll = hasAnyPermission(currentUser, ['leaves.view_all', 'leaves.approve']);
  const canApprove = hasPermission(currentUser, 'leaves.approve');
  const [scope, setScope] = useState(canViewAll ? 'all' : 'mine');
  const [statusFilter, setStatusFilter] = useState('all');

  const [reviewModal, setReviewModal] = useState(null);
  const [reviewNote, setReviewNote] = useState('');

  const [form, setForm] = useState({
    leaveType: 'Casual',
    startDate: today(),
    endDate: today(),
    isHalfDay: false,
    reason: '',
  });

  async function load() {
    setLoading(true);
    setErr('');
    try {
      const data = await api(`/leaves${scope === 'mine' ? '?scope=mine' : ''}`);
      setLeaves(data);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [scope]);

  const estimatedDays = useMemo(
    () => calcLeaveDays(form.startDate, form.endDate, form.isHalfDay),
    [form.startDate, form.endDate, form.isHalfDay]
  );

  async function submitLeave(e) {
    e.preventDefault();
    setErr('');
    setOk('');
    try {
      const created = await api('/leaves', {
        method: 'POST',
        body: form,
      });
      setLeaves([created, ...leaves]);
      setForm({
        leaveType: 'Casual',
        startDate: today(),
        endDate: today(),
        isHalfDay: false,
        reason: '',
      });
      setOk('Leave request submitted and pending approval.');
      toast.success('Leave request submitted and pending approval.', 'Leave Requested');
    } catch (ex) {
      setErr(ex.message);
      toast.error(ex.message, 'Submit Failed');
    }
  }

  async function handleAction(id, action, note = '') {
    setErr('');
    setOk('');
    try {
      const updated = await api(`/leaves/${id}`, {
        method: 'PATCH',
        body: { action, reviewNote: note },
      });
      setLeaves(leaves.map((l) => (l._id === id ? updated : l)));
      setReviewModal(null);
      setReviewNote('');
      const msg = `Leave request ${action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'cancelled'}.`;
      setOk(msg);
      toast.success(msg);
    } catch (ex) {
      setErr(ex.message);
      toast.error(ex.message);
    }
  }

  const filtered = useMemo(() => {
    return leaves.filter((l) => statusFilter === 'all' || l.status === statusFilter);
  }, [leaves, statusFilter]);

  const pendingApprovals = useMemo(
    () => leaves.filter((l) => l.status === 'pending'),
    [leaves]
  );

  const approvedCount = useMemo(
    () => leaves.filter((l) => l.status === 'approved').length,
    [leaves]
  );

  const rejectedCount = useMemo(
    () => leaves.filter((l) => l.status === 'rejected').length,
    [leaves]
  );

  const balance = currentUser?.leaveBalance || { annual: 12, sick: 6, casual: 6 };

  return (
    <div className="wrap">
      <div className="page-head">
        <div>
          <h1>Leave Management</h1>
          <div className="note">
            {isOwner
              ? 'Review, approve, or reject employee leave requests and manage team leave records.'
              : 'Apply for leave, track approval status, and manage team leave requests.'}
          </div>
        </div>
        {canViewAll && !isOwner && (
          <div className="row">
            <button className={'tab' + (scope === 'all' ? ' on' : '')} onClick={() => setScope('all')}>
              All Team Requests
            </button>
            <button className={'tab' + (scope === 'mine' ? ' on' : '')} onClick={() => setScope('mine')}>
              My Leave History
            </button>
          </div>
        )}
      </div>

      {err && <div className="warn">{err}</div>}
      {ok && <div className="success-box">{ok}</div>}

      {/* Leave Balances / Owner Team Summary */}
      {isOwner ? (
        <div className="grid kpis">
          <div className="card kpi">
            <b style={{ color: '#d97706' }}>{pendingApprovals.length}</b>
            <span>Pending Requests</span>
          </div>
          <div className="card kpi">
            <b style={{ color: '#16a34a' }}>{approvedCount}</b>
            <span>Approved Leaves</span>
          </div>
          <div className="card kpi">
            <b style={{ color: '#dc2626' }}>{rejectedCount}</b>
            <span>Rejected Leaves</span>
          </div>
          <div className="card kpi">
            <b style={{ color: '#2563eb' }}>{leaves.length}</b>
            <span>Total Requests</span>
          </div>
        </div>
      ) : (
        <div className="grid kpis">
          <div className="card kpi">
            <b style={{ color: '#2563eb' }}>{balance.annual ?? 12}</b>
            <span>Annual Leave Balance</span>
          </div>
          <div className="card kpi">
            <b style={{ color: '#0891b2' }}>{balance.casual ?? 6}</b>
            <span>Casual Leave Balance</span>
          </div>
          <div className="card kpi">
            <b style={{ color: '#7c3aed' }}>{balance.sick ?? 6}</b>
            <span>Sick Leave Balance</span>
          </div>
          <div className="card kpi">
            <b style={{ color: '#d97706' }}>{pendingApprovals.length}</b>
            <span>Pending Requests</span>
          </div>
        </div>
      )}

      {/* Apply for Leave Form (hidden for Owner) */}
      {!isOwner && (
        <form className="card" onSubmit={submitLeave}>
          <h2>Apply for Leave</h2>
          <div className="form-grid" style={{ marginBottom: 12 }}>
            <div>
              <label className="field-label">Leave Type</label>
              <select
                className="full"
                value={form.leaveType}
                onChange={(e) => setForm({ ...form, leaveType: e.target.value })}
              >
                {LEAVE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t} Leave
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">Start Date</label>
              <input
                type="date"
                className="full"
                required
                value={form.startDate}
                onChange={(e) => {
                  const start = e.target.value;
                  setForm({ ...form, startDate: start, endDate: form.endDate < start ? start : form.endDate });
                }}
              />
            </div>

            <div>
              <label className="field-label">End Date</label>
              <input
                type="date"
                className="full"
                required
                min={form.startDate}
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', paddingBottom: 8 }}>
                <input
                  type="checkbox"
                  checked={form.isHalfDay}
                  onChange={(e) => setForm({ ...form, isHalfDay: e.target.checked })}
                />
                <span style={{ fontSize: 13.5, fontWeight: 500 }}>
                  Half-day leave ({estimatedDays} {estimatedDays === 1 ? 'day' : 'days'})
                </span>
              </label>
            </div>
          </div>

          <div style={{ marginBottom: 12 }}>
            <label className="field-label">Reason *</label>
            <textarea
              rows={2}
              className="full"
              required
              placeholder="Reason for leave request..."
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
            />
          </div>

          <button className="btn" type="submit">
            <CalendarPlus size={16} />
            Submit Leave Request ({estimatedDays} {estimatedDays === 1 ? 'day' : 'days'})
          </button>
        </form>
      )}

      {/* Leave History & Approval Queue */}
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>
            {scope === 'all' && canViewAll ? 'Team Leave Requests & History' : 'My Leave History'}
          </h2>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        {loading ? (
          <div className="empty">Loading leave records...</div>
        ) : !filtered.length ? (
          <div className="empty">No leave requests found.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Type</th>
                  <th>Dates</th>
                  <th>Days</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Reviewed By</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((l) => {
                  const sMeta = LEAVE_STATUS_META[l.status] || LEAVE_STATUS_META.pending;
                  const isMine = String(l.user?._id || l.user) === String(currentUser?.id);
                  const canProcess =
                    canApprove &&
                    l.status === 'pending' &&
                    (!isMine || currentUser?.role === 'owner');

                  return (
                    <tr key={l._id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{l.user?.name || 'Employee'}</div>
                        <div className="note" style={{ fontSize: 12 }}>
                          {l.user?.employeeId || ''} {l.user?.department ? `· ${l.user.department}` : ''}
                        </div>
                      </td>
                      <td>{l.leaveType}</td>
                      <td>
                        <div>
                          {l.startDate} {l.endDate !== l.startDate ? `→ ${l.endDate}` : ''}
                        </div>
                        {l.isHalfDay && <div className="note" style={{ fontSize: 11.5 }}>Half Day</div>}
                      </td>
                      <td style={{ fontWeight: 600 }}>{l.totalDays}</td>
                      <td style={{ maxWidth: 260 }}>
                        <div>{l.reason}</div>
                        {l.reviewNote && (
                          <div className="note" style={{ fontSize: 12 }}>
                            Note: {l.reviewNote}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="badge" style={{ color: sMeta.color, background: sMeta.bg, borderColor: sMeta.border }}>
                          {sMeta.label}
                        </span>
                      </td>
                      <td className="note" style={{ fontSize: 12 }}>
                        {l.reviewedBy?.name ? (
                          <>
                            <div>{l.reviewedBy.name}</div>
                            <div>{formatDateTime(l.reviewedAt)}</div>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <div className="row" style={{ gap: 6 }}>
                          {canProcess && (
                            <>
                              <button
                                className="btn-success"
                                style={{ padding: '5px 10px', fontSize: 12 }}
                                onClick={() => {
                                  setReviewModal({ leave: l, action: 'approve' });
                                  setReviewNote('');
                                }}
                              >
                                <Check size={13} /> Approve
                              </button>
                              <button
                                className="btn-danger"
                                style={{ padding: '5px 10px', fontSize: 12 }}
                                onClick={() => {
                                  setReviewModal({ leave: l, action: 'reject' });
                                  setReviewNote('');
                                }}
                              >
                                <X size={13} /> Reject
                              </button>
                            </>
                          )}
                          {isMine && l.status === 'pending' && (
                            <button
                              className="btn-secondary"
                              style={{ padding: '5px 10px', fontSize: 12 }}
                              onClick={() => handleAction(l._id, 'cancel')}
                            >
                              <Ban size={13} /> Cancel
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

      {/* Review Leave Modal */}
      {reviewModal && (
        <div className="modal-overlay" onClick={() => setReviewModal(null)}>
          <div className="modal-box" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>
                {reviewModal.action === 'approve' ? 'Approve Leave Request' : 'Reject Leave Request'}
              </h3>
              <button className="modal-close" onClick={() => setReviewModal(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body">
              <p style={{ marginTop: 0 }}>
                <strong>{reviewModal.leave.user?.name}</strong> requested{' '}
                <strong>{reviewModal.leave.totalDays} day(s)</strong> of{' '}
                <strong>{reviewModal.leave.leaveType}</strong> leave ({reviewModal.leave.startDate} to{' '}
                {reviewModal.leave.endDate}).
              </p>
              <div style={{ marginBottom: 14 }}>
                <label className="field-label">Review Note (Optional)</label>
                <textarea
                  rows={3}
                  className="full"
                  placeholder="Add an approval/rejection note for the employee..."
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                />
              </div>
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button className="btn-secondary" onClick={() => setReviewModal(null)}>
                  Cancel
                </button>
                <button
                  className={reviewModal.action === 'approve' ? 'btn-success' : 'btn-danger'}
                  onClick={() => handleAction(reviewModal.leave._id, reviewModal.action, reviewNote)}
                >
                  Confirm {reviewModal.action === 'approve' ? 'Approval' : 'Rejection'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
