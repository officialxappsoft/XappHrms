export const CATEGORIES = ['Development', 'Meeting', 'Design', 'Support', 'Admin', 'Other'];
export const STATUS = { planned: 'Planned', in_progress: 'In Progress', done: 'Done' };
export const STATUS_COLOR = { planned: '#64748b', in_progress: '#d97706', done: '#16a34a' };

export const CAT_COLOR = {
  Development: '#2563eb',
  Meeting: '#d97706',
  Design: '#9333ea',
  Support: '#0891b2',
  Admin: '#4f46e5',
  Other: '#64748b',
};

export const WORK_MODE = {
  office: 'Office',
  wfh: 'Work From Home',
};

export const WORK_MODE_LABEL = {
  office: 'In Office',
  wfh: 'Work from Home (WFH)',
};

export const TASK_PRIORITY_META = {
  low: { label: 'Low', color: '#475569', bg: '#f1f5f9', border: '#cbd5e1' },
  medium: { label: 'Medium', color: '#1d4ed8', bg: '#eff6ff', border: '#bfdbfe' },
  high: { label: 'High', color: '#c2410c', bg: '#fff7ed', border: '#fed7aa' },
  urgent: { label: 'Urgent', color: '#b91c1c', bg: '#fef2f2', border: '#fecaca' },
};

export const ASSIGNED_STATUS_META = {
  todo: { label: 'To Do', color: '#475569', bg: '#f1f5f9', border: '#cbd5e1' },
  in_progress: { label: 'In Progress', color: '#b45309', bg: '#fffbeb', border: '#fde68a' },
  review: { label: 'In Review', color: '#6d28d9', bg: '#f5f3ff', border: '#ddd6fe' },
  completed: { label: 'Completed', color: '#15803d', bg: '#f0fdf4', border: '#bbf7d0' },
  blocked: { label: 'Blocked', color: '#b91c1c', bg: '#fef2f2', border: '#fecaca' },
};

export const LEAVE_TYPES = ['Annual', 'Sick', 'Casual', 'Unpaid', 'Other'];

export const LEAVE_STATUS_META = {
  pending: { label: 'Pending', color: '#b45309', bg: '#fffbeb', border: '#fde68a' },
  approved: { label: 'Approved', color: '#15803d', bg: '#f0fdf4', border: '#bbf7d0' },
  rejected: { label: 'Rejected', color: '#b91c1c', bg: '#fef2f2', border: '#fecaca' },
  cancelled: { label: 'Cancelled', color: '#475569', bg: '#f1f5f9', border: '#cbd5e1' },
};

const fmt = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return fmt(d);
};

export const today = () => daysAgo(0);

export const currentMonth = () => today().slice(0, 7);

export function getMonthRange(monthStr) {
  const [y, m] = (monthStr || currentMonth()).split('-').map(Number);
  const start = `${y}-${String(m).padStart(2, '0')}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const end = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { start, end, daysInMonth: lastDay };
}

export function calcLeaveDays(startDate, endDate, isHalfDay = false) {
  if (!startDate || !endDate) return 0;
  const s = new Date(startDate + 'T00:00:00');
  const e = new Date(endDate + 'T00:00:00');
  if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) return 0;
  if (isHalfDay && startDate === endDate) return 0.5;
  const diff = Math.round((e - s) / 86400000) + 1;
  return isHalfDay ? Math.max(0.5, diff - 0.5) : diff;
}

export function formatTime(isoOrDate) {
  if (!isoOrDate) return '';
  const d = new Date(isoOrDate);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDateTime(isoOrDate) {
  if (!isoOrDate) return '';
  const d = new Date(isoOrDate);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateHeading(dateStr) {
  if (!dateStr) return '';
  if (dateStr === today()) return 'Today';
  if (dateStr === daysAgo(1)) return 'Yesterday';
  const [y, m, d] = dateStr.split('-');
  const dateObj = new Date(Number(y), Number(m) - 1, Number(d));
  if (isNaN(dateObj.getTime())) return dateStr;
  return dateObj.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export async function api(path, { method = 'GET', body } = {}) {
  const upperMethod = String(method || 'GET').toUpperCase();
  const maxAttempts = upperMethod === 'GET' ? 3 : 1;
  const headers = body !== undefined ? { 'Content-Type': 'application/json' } : undefined;
  const payload = body !== undefined ? JSON.stringify(body) : undefined;

  let lastErr;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetch('/api' + path, {
        method: upperMethod,
        headers,
        credentials: 'same-origin',
        cache: 'no-store',
        body: payload,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) return data;

      if (
        res.status === 401 &&
        typeof window !== 'undefined' &&
        path !== '/auth/login' &&
        window.location.pathname !== '/login'
      ) {
        window.location.assign('/login');
      }

      const err = new Error(data.message || 'Something went wrong');
      err.code = data.code;
      err.status = res.status;

      const isRetryableStatus = res.status === 502 || res.status === 503 || res.status === 504;
      if (isRetryableStatus && attempt + 1 < maxAttempts) {
        lastErr = err;
        await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
        continue;
      }
      throw err;
    } catch (err) {
      const isRetryableErr =
        err instanceof TypeError || err?.status === 502 || err?.status === 503 || err?.status === 504;
      if (isRetryableErr && attempt + 1 < maxAttempts) {
        lastErr = err;
        await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }

  throw lastErr || new Error('Something went wrong');
}
