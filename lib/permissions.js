export const ROLES = ['owner', 'admin', 'manager', 'employee'];

export const ROLE_META = {
  owner: {
    label: 'Owner',
    description: 'Full unrestricted system ownership, role configuration, and company controls',
    color: '#1d4ed8',
    bg: '#eff6ff',
    border: '#bfdbfe',
  },
  admin: {
    label: 'Admin',
    description: 'Company administration, employee management, task assignment, leaves, and reports',
    color: '#7c3aed',
    bg: '#f5f3ff',
    border: '#ddd6fe',
  },
  manager: {
    label: 'Manager',
    description: 'Team oversight, task assignment, leave approvals, and daily/monthly reporting',
    color: '#0369a1',
    bg: '#f0f9ff',
    border: '#bae6fd',
  },
  employee: {
    label: 'Employee',
    description: 'Daily work reports, assigned task updates, and personal leave requests',
    color: '#047857',
    bg: '#ecfdf5',
    border: '#a7f3d0',
  },
};

export const PERMISSIONS = [
  {
    key: 'dashboard.view',
    label: 'View Company Dashboard',
    description: 'Access company-wide KPIs, daily reports, attendance, and performance analytics.',
    group: 'Dashboard & Reports',
  },
  {
    key: 'reports.view_daily',
    label: 'View Team Daily Reports',
    description: 'Inspect daily work logs and work modes submitted by employees.',
    group: 'Dashboard & Reports',
  },
  {
    key: 'reports.export',
    label: 'Export Monthly Reports',
    description: 'Generate and download company-wide and employee-wise monthly PDF, Excel, and CSV reports.',
    group: 'Dashboard & Reports',
  },
  {
    key: 'employees.view',
    label: 'View Employee Directory',
    description: 'View employee profiles, roles, departments, and account status.',
    group: 'Employees & Roles',
  },
  {
    key: 'employees.manage',
    label: 'Manage Employees',
    description: 'Create employee accounts, issue login credentials, edit details, reset passwords, and disable accounts.',
    group: 'Employees & Roles',
  },
  {
    key: 'roles.manage',
    label: 'Manage Roles & Permissions',
    description: 'Customize role permission templates and per-employee permission overrides.',
    group: 'Employees & Roles',
  },
  {
    key: 'tasks.view_all',
    label: 'View All Assigned Tasks',
    description: 'View tasks assigned across all employees and monitor deadlines and progress.',
    group: 'Task Assignment',
  },
  {
    key: 'tasks.assign',
    label: 'Assign Tasks',
    description: 'Create and assign tasks to employees with deadlines and priority levels.',
    group: 'Task Assignment',
  },
  {
    key: 'tasks.manage_all',
    label: 'Manage All Tasks',
    description: 'Edit, reassign, or delete any assigned task across the organization.',
    group: 'Task Assignment',
  },
  {
    key: 'leaves.apply',
    label: 'Apply for Leave',
    description: 'Submit personal leave applications and view personal leave history.',
    group: 'Leave Management',
  },
  {
    key: 'leaves.view_all',
    label: 'View All Leave Requests',
    description: 'View leave applications and history for all employees.',
    group: 'Leave Management',
  },
  {
    key: 'leaves.approve',
    label: 'Approve / Reject Leaves',
    description: 'Approve or reject employee leave requests with review notes.',
    group: 'Leave Management',
  },
  {
    key: 'attendance.view_all',
    label: 'View Team Attendance Sessions',
    description: 'View employee GPS Punch In / Punch Out sessions, coordinates, working hours, and break totals.',
    group: 'Attendance & Geofencing',
  },
  {
    key: 'attendance.manage_settings',
    label: 'Configure Office GPS & Geofence',
    description: 'Update office latitude/longitude, geofence radius, and maximum accepted GPS accuracy.',
    group: 'Attendance & Geofencing',
  },
];

export const ALL_PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);

export const DEFAULT_ROLE_PERMISSIONS = {
  owner: [...ALL_PERMISSION_KEYS],
  admin: ALL_PERMISSION_KEYS.filter((k) => k !== 'roles.manage'),
  manager: [
    'dashboard.view',
    'reports.view_daily',
    'reports.export',
    'employees.view',
    'tasks.view_all',
    'tasks.assign',
    'leaves.apply',
    'leaves.view_all',
    'leaves.approve',
  ],
  employee: ['leaves.apply'],
};

export function resolvePermissions(user, roleConfigMap = {}) {
  if (!user) return [];
  const role = user.role || 'employee';
  if (role === 'owner') return [...ALL_PERMISSION_KEYS];

  const base = Array.isArray(roleConfigMap[role])
    ? roleConfigMap[role]
    : DEFAULT_ROLE_PERMISSIONS[role] || DEFAULT_ROLE_PERMISSIONS.employee;

  const set = new Set(base.filter((k) => ALL_PERMISSION_KEYS.includes(k)));
  const grant = user.permissionsOverride?.grant || [];
  const revoke = user.permissionsOverride?.revoke || [];

  for (const k of grant) {
    if (ALL_PERMISSION_KEYS.includes(k)) set.add(k);
  }
  for (const k of revoke) {
    set.delete(k);
  }
  return Array.from(set);
}

export function hasPermission(user, perm) {
  if (!user) return false;
  if (user.role === 'owner') return true;
  return Array.isArray(user.permissions) && user.permissions.includes(perm);
}

export function hasAnyPermission(user, perms = []) {
  return perms.some((p) => hasPermission(user, p));
}
