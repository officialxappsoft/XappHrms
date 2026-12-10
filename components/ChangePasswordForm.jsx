'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/shared';
import { hasPermission } from '@/lib/permissions';
import { toast } from '@/lib/toast';

export default function ChangePasswordForm({ user }) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setOk('');

    if (newPassword.length < 8) {
      setErr('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErr('New password and confirmation do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await api('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      setOk('Password updated successfully! Redirecting...');
      toast.success('Password updated successfully!', 'Security Updated');
      const nextUser = res.user;
      setTimeout(() => {
        if (hasPermission(nextUser, 'dashboard.view')) window.location.assign('/dashboard');
        else window.location.assign('/day');
      }, 600);
    } catch (ex) {
      setErr(ex.message);
      toast.error(ex.message);
      setLoading(false);
    }
  }

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    window.location.assign('/login');
  }

  return (
    <div className="wrap" style={{ maxWidth: 480, paddingTop: 32 }}>
      <form className="card" onSubmit={submit} style={{ padding: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <KeyRound size={20} color="#2563eb" />
          <h2 style={{ margin: 0 }}>
            {user?.mustChangePassword ? 'Set Your Personal Password' : 'Change Password'}
          </h2>
        </div>

        {user?.mustChangePassword && (
          <div className="info-box">
            <strong>First-login security requirement:</strong> Please replace your temporary password with a strong
            personal password (minimum 8 characters) before accessing HealthxMart TeamDay.
          </div>
        )}

        {err && <div className="warn">{err}</div>}
        {ok && <div className="success-box">{ok}</div>}

        <div style={{ marginBottom: 12 }}>
          <label className="field-label">
            {user?.mustChangePassword ? 'Temporary Password' : 'Current Password'}
          </label>
          <input
            type="password"
            className="full"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
        </div>

        <div style={{ marginBottom: 12 }}>
          <label className="field-label">New Password (min 8 characters)</label>
          <input
            type="password"
            className="full"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            minLength={8}
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label className="field-label">Confirm New Password</label>
          <input
            type="password"
            className="full"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            minLength={8}
          />
        </div>

        <div className="row" style={{ justifyContent: 'space-between' }}>
          <button className="btn" type="submit" disabled={loading}>
            <ShieldCheck size={16} />
            {loading ? 'Updating...' : 'Update Password'}
          </button>

          {user?.mustChangePassword ? (
            <button type="button" className="btn-secondary" onClick={logout}>
              Sign Out
            </button>
          ) : (
            <button type="button" className="btn-secondary" onClick={() => router.back()}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
