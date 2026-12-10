'use client';
import { useEffect, useMemo, useState } from 'react';
import { UserPlus, KeyRound, Edit3, Ban, CheckCircle2, Copy, Check, Search } from 'lucide-react';
import { api, formatDateTime, today } from '@/lib/shared';
import { hasPermission, ROLE_META } from '@/lib/permissions';
import { toast } from '@/lib/toast';

export default function EmployeesManager({ currentUser }) {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editingEmp, setEditingEmp] = useState(null);
  const [credentialsPopup, setCredentialsPopup] = useState(null);
  const [copied, setCopied] = useState(false);

  const canManage =
    hasPermission(currentUser, 'employees.manage') &&
    (currentUser?.role === 'owner' || currentUser?.role === 'admin');

  const [createForm, setCreateForm] = useState({
    name: '',
    email: '',
    employeeId: '',
    role: 'employee',
    department: '',
    designation: '',
    phone: '',
    joinDate: today(),
    temporaryPassword: '',
    annual: 12,
    sick: 6,
    casual: 6,
  });

  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    employeeId: '',
    role: 'employee',
    department: '',
    designation: '',
    phone: '',
    joinDate: '',
    annual: 12,
    sick: 6,
    casual: 6,
  });

  async function loadEmployees() {
    setLoading(true);
    setErr('');
    try {
      const data = await api('/employees');
      setEmployees(data);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEmployees();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    if (creating) return;
    setErr('');
    setCreating(true);
    try {
      const res = await api('/employees', {
        method: 'POST',
        body: {
          name: createForm.name,
          email: createForm.email,
          employeeId: createForm.employeeId,
          role: createForm.role,
          department: createForm.department,
          designation: createForm.designation,
          phone: createForm.phone,
          joinDate: createForm.joinDate,
          temporaryPassword: createForm.temporaryPassword || undefined,
          leaveBalance: {
            annual: Number(createForm.annual),
            sick: Number(createForm.sick),
            casual: Number(createForm.casual),
          },
        },
      });
      setEmployees([res.employee, ...employees]);
      setShowCreateModal(false);
      setCreateForm({
        name: '',
        email: '',
        employeeId: '',
        role: 'employee',
        department: '',
        designation: '',
        phone: '',
        joinDate: today(),
        temporaryPassword: '',
        annual: 12,
        sick: 6,
        casual: 6,
      });
      setCredentialsPopup({
        title: `Account Created for ${res.employee.name}`,
        ...res.credentials,
      });
      toast.success(`Employee account created for ${res.employee.name}.`, 'Employee Added');
    } catch (ex) {
      setErr(ex.message);
      toast.error(ex.message);
    } finally {
      setCreating(false);
    }
  }

  function openEdit(emp) {
    setErr('');
    setEditingEmp(emp);
    setEditForm({
      name: emp.name || '',
      email: emp.email || '',
      employeeId: emp.employeeId || '',
      role: emp.role || 'employee',
      department: emp.department || '',
      designation: emp.designation || '',
      phone: emp.phone || '',
      joinDate: emp.joinDate || '',
      annual: emp.leaveBalance?.annual ?? 12,
      sick: emp.leaveBalance?.sick ?? 6,
      casual: emp.leaveBalance?.casual ?? 6,
    });
  }

  async function handleEditSave(e) {
    e.preventDefault();
    if (!editingEmp || savingEdit) return;
    setErr('');
    setSavingEdit(true);
    try {
      const res = await api(`/employees/${editingEmp.id}`, {
        method: 'PATCH',
        body: {
          name: editForm.name,
          email: editForm.email,
          employeeId: editForm.employeeId,
          role: editForm.role,
          department: editForm.department,
          designation: editForm.designation,
          phone: editForm.phone,
          joinDate: editForm.joinDate,
          leaveBalance: {
            annual: Number(editForm.annual),
            sick: Number(editForm.sick),
            casual: Number(editForm.casual),
          },
        },
      });
      setEmployees(employees.map((x) => (x.id === editingEmp.id ? res.employee : x)));
      setEditingEmp(null);
      toast.success(`Profile updated for ${res.employee.name}.`, 'Changes Saved');
    } catch (ex) {
      setErr(ex.message);
      toast.error(ex.message);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleResetPassword(emp) {
    if (!confirm(`Reset password for ${emp.name} (${emp.employeeId || emp.email})? They will be required to change it on next login.`)) {
      return;
    }
    setErr('');
    try {
      const res = await api(`/employees/${emp.id}/reset-password`, { method: 'POST', body: {} });
      setEmployees(
        employees.map((x) => (x.id === emp.id ? { ...x, mustChangePassword: true } : x))
      );
      setCredentialsPopup({
        title: `Temporary Password Reset for ${emp.name}`,
        ...res.credentials,
      });
      toast.success(`Temporary password reset for ${emp.name}.`);
    } catch (ex) {
      setErr(ex.message);
      toast.error(ex.message);
    }
  }

  async function handleToggleActive(emp) {
    const nextState = !emp.isActive;
    const verb = nextState ? 'enable' : 'disable';
    if (!confirm(`Are you sure you want to ${verb} ${emp.name}'s account?`)) return;
    setErr('');
    try {
      const res = await api(`/employees/${emp.id}`, {
        method: 'PATCH',
        body: { isActive: nextState },
      });
      setEmployees(employees.map((x) => (x.id === emp.id ? res.employee : x)));
      toast.success(`${emp.name}'s account ${nextState ? 'enabled' : 'disabled'}.`);
    } catch (ex) {
      setErr(ex.message);
      toast.error(ex.message);
    }
  }

  function copyCreds() {
    if (!credentialsPopup) return;
    const text = `HealthxMart TeamDay Login Credentials\nLogin ID: ${credentialsPopup.loginId}\nEmail: ${credentialsPopup.email}\nTemporary Password: ${credentialsPopup.temporaryPassword}\nNote: Please change your password after your first login.`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    toast.success('Login credentials copied to clipboard.');
    setTimeout(() => setCopied(false), 2000);
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return employees.filter((e) => {
      if (roleFilter !== 'all' && e.role !== roleFilter) return false;
      if (statusFilter === 'active' && !e.isActive) return false;
      if (statusFilter === 'disabled' && e.isActive) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        (e.employeeId || '').toLowerCase().includes(q) ||
        (e.department || '').toLowerCase().includes(q)
      );
    });
  }, [employees, search, roleFilter, statusFilter]);

  const activeCount = employees.filter((e) => e.isActive).length;
  const disabledCount = employees.length - activeCount;

  return (
    <div className="wrap">
      <div className="page-head">
        <div>
          <h1>Employee Management</h1>
          <div className="note">
            Manage HealthxMart employee accounts, login credentials, departments, and account access.
          </div>
        </div>
        {canManage && (
          <button
            className="btn"
            onClick={() => {
              setErr('');
              setShowCreateModal(true);
            }}
          >
            <UserPlus size={16} />
            Add Employee
          </button>
        )}
      </div>

      {err && <div className="warn">{err}</div>}

      <div className="grid kpis">
        <div className="card kpi">
          <b>{employees.length}</b>
          <span>Total Accounts</span>
        </div>
        <div className="card kpi">
          <b style={{ color: '#16a34a' }}>{activeCount}</b>
          <span>Active Employees</span>
        </div>
        <div className="card kpi">
          <b style={{ color: '#dc2626' }}>{disabledCount}</b>
          <span>Disabled Accounts</span>
        </div>
        <div className="card kpi">
          <b style={{ color: '#d97706' }}>{employees.filter((e) => e.mustChangePassword).length}</b>
          <span>Pending First Password Change</span>
        </div>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="row" style={{ marginBottom: 14 }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
            <Search size={15} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--mut)' }} />
            <input
              className="full"
              style={{ paddingLeft: 32 }}
              placeholder="Search by name, employee ID, email, or department..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="all">All Roles</option>
            <option value="admin">Admin</option>
            <option value="manager">Manager</option>
            <option value="employee">Employee</option>
          </select>

          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="disabled">Disabled Only</option>
          </select>
        </div>

        {loading ? (
          <div className="empty">Loading employees...</div>
        ) : !filtered.length ? (
          <div className="empty">No employees match your filter.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Login ID</th>
                  <th>Employee</th>
                  <th>Role</th>
                  <th>Department / Title</th>
                  <th>Status</th>
                  <th>Last Login</th>
                  {canManage && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((emp) => {
                  const rMeta = ROLE_META[emp.role] || ROLE_META.employee;
                  const isSelf = String(emp.id) === String(currentUser?.id);
                  const canTouchTarget =
                    canManage &&
                    !(emp.role === 'owner' && currentUser?.role !== 'owner') &&
                    !(emp.role === 'admin' && currentUser?.role !== 'owner' && !isSelf);

                  return (
                    <tr key={emp.id} style={{ opacity: emp.isActive ? 1 : 0.65 }}>
                      <td style={{ fontWeight: 700, fontFamily: 'monospace' }}>
                        {emp.employeeId || '-'}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{emp.name}</div>
                        <div className="note" style={{ fontSize: 12 }}>{emp.email}</div>
                      </td>
                      <td>
                        <span
                          className="badge"
                          style={{ color: rMeta.color, background: rMeta.bg, borderColor: rMeta.border }}
                        >
                          {rMeta.label}
                        </span>
                      </td>
                      <td>
                        <div>{emp.department || '—'}</div>
                        <div className="note" style={{ fontSize: 12 }}>{emp.designation || ''}</div>
                      </td>
                      <td>
                        <div className="row" style={{ gap: 4 }}>
                          <span
                            className="badge"
                            style={
                              emp.isActive
                                ? { color: '#15803d', background: '#f0fdf4', borderColor: '#bbf7d0' }
                                : { color: '#b91c1c', background: '#fef2f2', borderColor: '#fecaca' }
                            }
                          >
                            {emp.isActive ? 'Active' : 'Disabled'}
                          </span>
                          {emp.mustChangePassword && (
                            <span
                              className="badge"
                              style={{ color: '#b45309', background: '#fffbeb', borderColor: '#fde68a' }}
                              title="Employee must change temporary password on next login"
                            >
                              Temp PW
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="note" style={{ fontSize: 12 }}>
                        {emp.lastLoginAt ? formatDateTime(emp.lastLoginAt) : 'Never'}
                      </td>
                      {canManage && (
                        <td>
                          <div className="row" style={{ gap: 6 }}>
                            {canTouchTarget && (
                              <>
                                <button
                                  className="btn-secondary"
                                  style={{ padding: '5px 9px', fontSize: 12 }}
                                  onClick={() => openEdit(emp)}
                                  title="Edit details"
                                >
                                  <Edit3 size={13} /> Edit
                                </button>
                                <button
                                  className="btn-secondary"
                                  style={{ padding: '5px 9px', fontSize: 12 }}
                                  onClick={() => handleResetPassword(emp)}
                                  title="Reset temporary password"
                                >
                                  <KeyRound size={13} /> Reset PW
                                </button>
                                {!isSelf && emp.role !== 'owner' && (
                                  <button
                                    className={emp.isActive ? 'btn-danger' : 'btn-success'}
                                    style={{ padding: '5px 9px', fontSize: 12 }}
                                    onClick={() => handleToggleActive(emp)}
                                  >
                                    {emp.isActive ? <Ban size={13} /> : <CheckCircle2 size={13} />}
                                    {emp.isActive ? 'Disable' : 'Enable'}
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Employee Modal */}
      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Add New HealthxMart Employee</h3>
              <button className="modal-close" onClick={() => setShowCreateModal(false)}>
                ✕
              </button>
            </div>
            <form className="modal-body" onSubmit={handleCreate}>
              <div className="form-grid" style={{ marginBottom: 14 }}>
                <div>
                  <label className="field-label">Full Name *</label>
                  <input
                    className="full"
                    required
                    value={createForm.name}
                    onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Work Email *</label>
                  <input
                    type="email"
                    className="full"
                    required
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Login / Employee ID (optional, auto if blank)</label>
                  <input
                    className="full"
                    placeholder="e.g. XAP-001"
                    value={createForm.employeeId}
                    onChange={(e) => setCreateForm({ ...createForm, employeeId: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Role *</label>
                  <select
                    className="full"
                    value={createForm.role}
                    onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
                  >
                    <option value="employee">Employee</option>
                    <option value="manager">Manager</option>
                    {currentUser?.role === 'owner' && <option value="admin">Admin</option>}
                  </select>
                </div>
                <div>
                  <label className="field-label">Department</label>
                  <input
                    className="full"
                    placeholder="e.g. Engineering, Design"
                    value={createForm.department}
                    onChange={(e) => setCreateForm({ ...createForm, department: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Designation</label>
                  <input
                    className="full"
                    placeholder="e.g. Senior Developer"
                    value={createForm.designation}
                    onChange={(e) => setCreateForm({ ...createForm, designation: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Phone</label>
                  <input
                    className="full"
                    value={createForm.phone}
                    onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Join Date</label>
                  <input
                    type="date"
                    className="full"
                    value={createForm.joinDate}
                    onChange={(e) => setCreateForm({ ...createForm, joinDate: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Temporary Password (auto-generated if blank)</label>
                  <input
                    className="full"
                    placeholder="Min 8 chars or leave blank"
                    value={createForm.temporaryPassword}
                    onChange={(e) => setCreateForm({ ...createForm, temporaryPassword: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-grid" style={{ marginBottom: 16 }}>
                <div>
                  <label className="field-label">Annual Leave Quota</label>
                  <input
                    type="number"
                    min="0"
                    className="full"
                    value={createForm.annual}
                    onChange={(e) => setCreateForm({ ...createForm, annual: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Sick Leave Quota</label>
                  <input
                    type="number"
                    min="0"
                    className="full"
                    value={createForm.sick}
                    onChange={(e) => setCreateForm({ ...createForm, sick: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Casual Leave Quota</label>
                  <input
                    type="number"
                    min="0"
                    className="full"
                    value={createForm.casual}
                    onChange={(e) => setCreateForm({ ...createForm, casual: e.target.value })}
                  />
                </div>
              </div>

              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn-secondary" onClick={() => setShowCreateModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn" disabled={creating}>
                  {creating ? 'Creating...' : 'Create Employee & Generate Credentials'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Employee Modal */}
      {editingEmp && (
        <div className="modal-overlay" onClick={() => setEditingEmp(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Edit Employee: {editingEmp.name}</h3>
              <button className="modal-close" onClick={() => setEditingEmp(null)}>
                ✕
              </button>
            </div>
            <form className="modal-body" onSubmit={handleEditSave}>
              <div className="form-grid" style={{ marginBottom: 14 }}>
                <div>
                  <label className="field-label">Full Name *</label>
                  <input
                    className="full"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Work Email *</label>
                  <input
                    type="email"
                    className="full"
                    required
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Employee / Login ID</label>
                  <input
                    className="full"
                    value={editForm.employeeId}
                    onChange={(e) => setEditForm({ ...editForm, employeeId: e.target.value })}
                  />
                </div>
                {editingEmp.role !== 'owner' && String(editingEmp.id) !== String(currentUser?.id) && (
                  <div>
                    <label className="field-label">Role</label>
                    <select
                      className="full"
                      value={editForm.role}
                      onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                    >
                      <option value="employee">Employee</option>
                      <option value="manager">Manager</option>
                      {currentUser?.role === 'owner' && <option value="admin">Admin</option>}
                    </select>
                  </div>
                )}
                <div>
                  <label className="field-label">Department</label>
                  <input
                    className="full"
                    value={editForm.department}
                    onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Designation</label>
                  <input
                    className="full"
                    value={editForm.designation}
                    onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Phone</label>
                  <input
                    className="full"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Join Date</label>
                  <input
                    type="date"
                    className="full"
                    value={editForm.joinDate}
                    onChange={(e) => setEditForm({ ...editForm, joinDate: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-grid" style={{ marginBottom: 16 }}>
                <div>
                  <label className="field-label">Annual Leave Balance</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    className="full"
                    value={editForm.annual}
                    onChange={(e) => setEditForm({ ...editForm, annual: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Sick Leave Balance</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    className="full"
                    value={editForm.sick}
                    onChange={(e) => setEditForm({ ...editForm, sick: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Casual Leave Balance</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    className="full"
                    value={editForm.casual}
                    onChange={(e) => setEditForm({ ...editForm, casual: e.target.value })}
                  />
                </div>
              </div>

              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn-secondary" onClick={() => setEditingEmp(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn" disabled={savingEdit}>
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Credentials Display Modal */}
      {credentialsPopup && (
        <div className="modal-overlay" onClick={() => setCredentialsPopup(null)}>
          <div className="modal-box" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{credentialsPopup.title}</h3>
              <button className="modal-close" onClick={() => setCredentialsPopup(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body">
              <div className="info-box">
                Share these credentials securely with the employee. They will be forced to change this temporary
                password upon logging in.
              </div>
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid var(--bd)',
                  borderRadius: 10,
                  padding: 14,
                  fontFamily: 'monospace',
                  fontSize: 13.5,
                  lineHeight: 1.8,
                  marginBottom: 14,
                }}
              >
                <div><strong>Login ID:</strong> {credentialsPopup.loginId}</div>
                <div><strong>Work Email:</strong> {credentialsPopup.email}</div>
                <div><strong>Temporary Password:</strong> {credentialsPopup.temporaryPassword}</div>
              </div>

              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn-secondary" onClick={copyCreds}>
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? 'Copied!' : 'Copy Credentials'}
                </button>
                <button type="button" className="btn" onClick={() => setCredentialsPopup(null)}>
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
