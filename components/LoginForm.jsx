'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Lock, ShieldAlert, ShieldCheck, Smartphone, Users } from 'lucide-react';
import { api } from '@/lib/shared';
import { hasPermission } from '@/lib/permissions';
import { usePwaInstall } from '@/components/PwaManager';

export default function LoginForm() {
  const router = useRouter();
  const { canInstall, isStandalone, promptInstall } = usePwaInstall();

  const [mode, setMode] = useState('employee'); // 'employee' | 'admin'
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const isAdminMode = mode === 'admin';

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setLoading(true);
    try {
      const res = await api('/auth/login', {
        method: 'POST',
        body: { identifier, password },
      });
      const user = res.user;
      if (user?.mustChangePassword) {
        router.push('/change-password');
      } else if (hasPermission(user, 'dashboard.view')) {
        router.push('/dashboard');
      } else {
        router.push('/day');
      }
      router.refresh();
    } catch (ex) {
      setErr(ex.message);
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px 16px',
        background: 'linear-gradient(180deg, #f8fafc 0%, #eff6ff 100%)',
      }}
    >
      <div style={{ width: '100%', maxWidth: 430 }}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <img
            src="/icons/icon-192.png"
            alt="Xappsoft TeamDay"
            width={56}
            height={56}
            style={{
              borderRadius: 14,
              margin: '0 auto 10px',
              display: 'block',
              boxShadow: '0 8px 20px rgba(37, 99, 235, 0.22)',
            }}
          />
          <h1 style={{ fontSize: 23, margin: 0 }}>Xappsoft TeamDay</h1>
          <p className="note" style={{ margin: '4px 0 0' }}>
            Internal Company Management Portal
          </p>
        </div>

        <form className="card" onSubmit={submit} style={{ padding: 24, marginBottom: 12 }}>
          <div className="login-mode-tabs" role="tablist" aria-label="Sign in portal">
            <button
              type="button"
              role="tab"
              aria-selected={!isAdminMode}
              className={`login-mode-tab ${!isAdminMode ? 'active' : ''}`}
              onClick={() => {
                setMode('employee');
                setErr('');
              }}
            >
              <Users size={15} />
              Employee
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isAdminMode}
              className={`login-mode-tab ${isAdminMode ? 'active' : ''}`}
              onClick={() => {
                setMode('admin');
                setErr('');
              }}
            >
              <ShieldCheck size={15} />
              Owner / Admin
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <Lock size={17} color="#2563eb" />
            <h2 style={{ margin: 0 }}>
              {isAdminMode ? 'Owner / Admin Sign In' : 'Employee Sign In'}
            </h2>
          </div>

          {err && <div className="warn">{err}</div>}

          <div style={{ marginBottom: 12 }}>
            <label className="field-label" htmlFor="login-identifier">
              {isAdminMode ? 'Owner / Admin ID or Email' : 'Login ID or Work Email'}
            </label>
            <input
              id="login-identifier"
              className="full"
              placeholder={
                isAdminMode
                  ? 'e.g. XAP-000 or owner@example.com'
                  : 'e.g. XAP-001 or name@xappsoft.com'
              }
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoComplete="username"
              required
            />
          </div>

          <div style={{ marginBottom: 16 }}>
            <label className="field-label" htmlFor="login-password">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              className="full"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <button className="btn full" type="submit" disabled={loading}>
            {loading
              ? 'Signing in...'
              : isAdminMode
                ? 'Sign In to Owner / Admin Panel'
                : 'Sign In'}
          </button>

          <div
            className="info-box"
            style={{
              marginTop: 16,
              marginBottom: 0,
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
              fontSize: 12.5,
            }}
          >
            <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              {isAdminMode ? (
                <>
                  Use your Owner account (ID <code>XAP-000</code> or configured{' '}
                  <code>OWNER_EMAIL</code>) or an Admin account to access the Dashboard and create
                  or manage employees under the <strong>Employees</strong> tab.
                </>
              ) : (
                <>
                  Internal access only. Login credentials are created by Xappsoft Owner or Admin.
                  If you received a temporary password, you will be asked to change it on your
                  first login.
                </>
              )}
            </span>
          </div>
        </form>

        {!isStandalone && (
          <div className="card" style={{ padding: '12px 16px', marginBottom: 0 }}>
            <div className="row" style={{ justifyContent: 'space-between', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <Smartphone size={18} color="#2563eb" style={{ flexShrink: 0 }} />
                <div style={{ fontSize: 12.5, lineHeight: 1.35 }}>
                  <div style={{ fontWeight: 600, color: 'var(--tx)' }}>Save as Phone / Web App</div>
                  <div className="note" style={{ fontSize: 12 }}>
                    {canInstall
                      ? 'Install with home screen icon directly from Chrome.'
                      : 'In Chrome, open menu (⋮) → Install app / Add to Home screen.'}
                  </div>
                </div>
              </div>
              {canInstall && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '7px 12px', fontSize: 12.5, flexShrink: 0 }}
                  onClick={promptInstall}
                >
                  <Download size={14} />
                  Install
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
