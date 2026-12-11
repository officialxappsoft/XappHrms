'use client';
import { Fragment, useEffect, useState } from 'react';
import { ShieldCheck, Save, UserCheck } from 'lucide-react';
import { api } from '@/lib/shared';
import { ROLE_META } from '@/lib/permissions';
import { toast } from '@/lib/toast';

export default function RolesManager() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [tab, setTab] = useState('roles');
  const [selectedUserId, setSelectedUserId] = useState('');

  async function load() {
    setLoading(true);
    setErr('');
    try {
      const res = await api('/roles');
      setData(res);
      if (res.employees?.length && !selectedUserId) {
        setSelectedUserId(res.employees[0].id);
      }
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function toggleRolePerm(role, permKey) {
    if (!data) return;
    const current = new Set(data.rolePermissions[role] || []);
    if (current.has(permKey)) current.delete(permKey);
    else current.add(permKey);

    setData({
      ...data,
      rolePermissions: {
        ...data.rolePermissions,
        [role]: Array.from(current),
      },
    });
  }

  async function saveRole(role) {
    setErr('');
    setOk('');
    try {
      await api('/roles', {
        method: 'PUT',
        body: {
          type: 'role',
          role,
          permissions: data.rolePermissions[role],
        },
      });
      const msg = `Saved permissions for ${ROLE_META[role]?.label || role} role.`;
      setOk(msg);
      toast.success(msg, 'Permissions Saved');
      await load();
    } catch (e) {
      setErr(e.message);
      toast.error(e.message);
    }
  }

  const selectedUser = data?.employees?.find((u) => u.id === selectedUserId) || null;

  async function updateUserOverride(permKey, mode) {
    if (!selectedUser) return;
    setErr('');
    setOk('');

    const grant = new Set(selectedUser.permissionsOverride?.grant || []);
    const revoke = new Set(selectedUser.permissionsOverride?.revoke || []);

    grant.delete(permKey);
    revoke.delete(permKey);
    if (mode === 'grant') grant.add(permKey);
    if (mode === 'revoke') revoke.add(permKey);

    try {
      const res = await api('/roles', {
        method: 'PUT',
        body: {
          type: 'user',
          userId: selectedUser.id,
          grant: Array.from(grant),
          revoke: Array.from(revoke),
        },
      });
      setData({
        ...data,
        employees: data.employees.map((u) => (u.id === selectedUser.id ? res.employee : u)),
      });
      const msg = `Updated custom permission override for ${selectedUser.name}.`;
      setOk(msg);
      toast.success(msg, 'Override Saved');
    } catch (e) {
      setErr(e.message);
      toast.error(e.message);
    }
  }

  const groupedCatalog = (data?.permissionsCatalog || []).reduce((acc, p) => {
    (acc[p.group] ||= []).push(p);
    return acc;
  }, {});

  return (
    <div className="wrap">
      <div className="page-head">
        <div>
          <h1>Roles &amp; Customizable Permissions</h1>
          <div className="note">
            Configure role permission templates (Owner, Admin, Manager, Employee) and per-user overrides.
          </div>
        </div>
        <div className="row">
          <button
            className={'tab' + (tab === 'roles' ? ' on' : '')}
            onClick={() => setTab('roles')}
          >
            <ShieldCheck size={15} />
            Role Templates
          </button>
          <button
            className={'tab' + (tab === 'users' ? ' on' : '')}
            onClick={() => setTab('users')}
          >
            <UserCheck size={15} />
            User Overrides
          </button>
        </div>
      </div>

      {err && <div className="warn">{err}</div>}
      {ok && <div className="success-box">{ok}</div>}

      {loading ? (
        <div className="card empty">Loading permission configuration...</div>
      ) : !data ? (
        <div className="card empty">
          <div style={{ marginBottom: 12 }}>Could not load permission configuration.</div>
          <button type="button" className="btn" onClick={load}>
            Retry
          </button>
        </div>
      ) : tab === 'roles' ? (
        <>
          <div className="info-box">
            <strong>Owner</strong> always retains full system permissions so company governance cannot be locked out.
            Customize <strong>Admin</strong>, <strong>Manager</strong>, and <strong>Employee</strong> capabilities below.
          </div>

          <div className="card">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Permission</th>
                    <th>Owner</th>
                    <th>Admin</th>
                    <th>Manager</th>
                    <th>Employee</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(groupedCatalog).map(([group, items]) => (
                    <Fragment key={group}>
                      <tr style={{ background: '#f8fafc' }}>
                        <td colSpan={5} style={{ fontWeight: 700, fontSize: 12, color: 'var(--pri)', textTransform: 'uppercase' }}>
                          {group}
                        </td>
                      </tr>
                      {items.map((perm) => (
                        <tr key={perm.key}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{perm.label}</div>
                            <div className="note" style={{ fontSize: 12 }}>{perm.description}</div>
                          </td>
                          <td>
                            <input type="checkbox" checked disabled title="Owner always has all permissions" />
                          </td>
                          {['admin', 'manager', 'employee'].map((r) => (
                            <td key={r}>
                              <input
                                type="checkbox"
                                checked={(data.rolePermissions[r] || []).includes(perm.key)}
                                onChange={() => toggleRolePerm(r, perm.key)}
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
              {['admin', 'manager', 'employee'].map((r) => (
                <button key={r} className="btn" onClick={() => saveRole(r)}>
                  <Save size={15} />
                  Save {ROLE_META[r].label}
                </button>
              ))}
            </div>
          </div>
        </>
      ) : (
        <div className="card">
          <div className="row" style={{ marginBottom: 16 }}>
            <label style={{ fontWeight: 600, fontSize: 13 }}>Select Employee:</label>
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              style={{ flex: 1, minWidth: 200, maxWidth: 360 }}
            >
              {(data?.employees || []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.employeeId || u.email}) — {ROLE_META[u.role]?.label || u.role}
                </option>
              ))}
            </select>
          </div>

          {!selectedUser ? (
            <div className="empty">No non-owner employees found yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Permission</th>
                    <th>Role Default ({ROLE_META[selectedUser.role]?.label})</th>
                    <th>Override Mode</th>
                    <th>Effective Access</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.permissionsCatalog || []).map((perm) => {
                    const roleHas = (data.rolePermissions[selectedUser.role] || []).includes(perm.key);
                    const isGranted = (selectedUser.permissionsOverride?.grant || []).includes(perm.key);
                    const isRevoked = (selectedUser.permissionsOverride?.revoke || []).includes(perm.key);
                    const mode = isGranted ? 'grant' : isRevoked ? 'revoke' : 'default';
                    const effective = (selectedUser.permissions || []).includes(perm.key);

                    return (
                      <tr key={perm.key}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{perm.label}</div>
                          <div className="note" style={{ fontSize: 12 }}>{perm.description}</div>
                        </td>
                        <td>{roleHas ? 'Allowed' : 'Denied'}</td>
                        <td>
                          <select
                            value={mode}
                            onChange={(e) => updateUserOverride(perm.key, e.target.value)}
                          >
                            <option value="default">Use Role Default</option>
                            <option value="grant">Force Allow (Grant)</option>
                            <option value="revoke">Force Deny (Revoke)</option>
                          </select>
                        </td>
                        <td>
                          <span
                            className="badge"
                            style={
                              effective
                                ? { color: '#15803d', background: '#f0fdf4', borderColor: '#bbf7d0' }
                                : { color: '#64748b', background: '#f1f5f9', borderColor: '#cbd5e1' }
                            }
                          >
                            {effective ? 'Granted' : 'Not Granted'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
