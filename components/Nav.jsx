'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  ClipboardCheck,
  CalendarOff,
  Users,
  ShieldCheck,
  FileBarChart2,
  KeyRound,
  LogOut,
  Download,
  MapPin,
  FolderOpen,
} from 'lucide-react';
import { api } from '@/lib/shared';
import { hasAnyPermission, hasPermission, ROLE_META } from '@/lib/permissions';
import { usePwaInstall } from '@/components/PwaManager';

export default function Nav({ user }) {
  const path = usePathname();
  const { canInstall, promptInstall } = usePwaInstall();
  const cls = (p) => 'tab' + (path === p ? ' on' : '');

  const roleMeta = ROLE_META[user?.role] || ROLE_META.employee;

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    window.location.assign('/login');
  }

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand">
          <img
            src="/icons/icon-192.png"
            alt="HealthxMart TeamDay"
            width={36}
            height={36}
            style={{ borderRadius: 10, boxShadow: '0 2px 6px rgba(37, 99, 235, 0.25)' }}
          />
          <div>
            <div className="brand-title">HealthxMart TeamDay</div>
            <div className="brand-sub" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span suppressHydrationWarning>
                {new Date().toLocaleDateString(undefined, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
              <span
                className="badge mobile-role-pill"
                style={{
                  color: roleMeta.color,
                  background: roleMeta.bg,
                  borderColor: roleMeta.border,
                  padding: '0 6px',
                  fontSize: 10,
                }}
              >
                {roleMeta.label}
              </span>
            </div>
          </div>
        </div>

        <nav className="nav-links" aria-label="Primary Navigation">
          {hasPermission(user, 'dashboard.view') && (
            <Link href="/dashboard" className={cls('/dashboard')}>
              <LayoutDashboard size={15} />
              Dashboard
            </Link>
          )}

          {user?.role !== 'owner' && (
            <Link href="/day" className={cls('/day')}>
              <ClipboardCheck size={15} />
              Daily Work
            </Link>
          )}

          <Link href="/attendance" className={cls('/attendance')}>
            <MapPin size={15} />
            Attendance
          </Link>

          <Link href="/leaves" className={cls('/leaves')}>
            <CalendarOff size={15} />
            Leaves
          </Link>

          <Link href="/documents" className={cls('/documents')}>
            <FolderOpen size={15} />
            Documents
          </Link>

          {hasAnyPermission(user, ['employees.view', 'employees.manage']) && (
            <Link href="/employees" className={cls('/employees')}>
              <Users size={15} />
              Employees
            </Link>
          )}

          {hasPermission(user, 'roles.manage') && (
            <Link href="/roles" className={cls('/roles')}>
              <ShieldCheck size={15} />
              Roles
            </Link>
          )}

          <Link href="/reports" className={cls('/reports')}>
            <FileBarChart2 size={15} />
            Reports
          </Link>
        </nav>

        <div className="row topbar-actions" style={{ gap: 8 }}>
          <div className="topbar-user">
            <div style={{ fontSize: 13, fontWeight: 600 }}>{user?.name}</div>
            <div className="topbar-user-meta">
              {user?.employeeId && <span>{user.employeeId}</span>}
              <span
                className="badge"
                style={{
                  color: roleMeta.color,
                  background: roleMeta.bg,
                  borderColor: roleMeta.border,
                  padding: '0 7px',
                  fontSize: 10.5,
                }}
              >
                {roleMeta.label}
              </span>
            </div>
          </div>

          {canInstall && (
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '6px 10px', fontSize: 12.5 }}
              onClick={promptInstall}
              title="Install TeamDay app"
            >
              <Download size={14} />
              Install
            </button>
          )}

          <Link href="/change-password" className="ghost" title="Change password">
            <KeyRound size={15} />
          </Link>

          <button className="ghost" onClick={logout} title="Sign out">
            <LogOut size={15} />
            <span className="logout-label">Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
}
