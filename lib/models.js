import mongoose from 'mongoose';
import { ROLES } from './permissions.js';

export const CATEGORIES = ['Development', 'Meeting', 'Design', 'Support', 'Admin', 'Other'];
export const STATUSES = ['planned', 'in_progress', 'done'];
export const WORK_MODES = ['office', 'wfh'];
export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
export const ASSIGNED_TASK_STATUSES = ['todo', 'in_progress', 'review', 'completed', 'blocked'];
export const LEAVE_TYPES = ['Annual', 'Sick', 'Casual', 'Unpaid', 'Other'];
export const LEAVE_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'];
export const ATTENDANCE_SESSION_STATUSES = ['open', 'closed'];

export const DEFAULT_OFFICE_COORDS = {
  officeName: 'HealthxMart Office',
  latitude: 20.288659,
  longitude: 85.843598,
  geofenceRadiusMeters: 100,
  maxAccuracyMeters: 50,
};

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    employeeId: { type: String, unique: true, sparse: true, uppercase: true, trim: true },
    password: { type: String, required: true },
    role: { type: String, enum: ROLES, default: 'employee', index: true },
    department: { type: String, trim: true, default: '', maxlength: 80 },
    designation: { type: String, trim: true, default: '', maxlength: 80 },
    phone: { type: String, trim: true, default: '', maxlength: 30 },
    joinDate: { type: String, default: '' },
    isActive: { type: Boolean, default: true, index: true },
    mustChangePassword: { type: Boolean, default: false },
    passwordChangedAt: { type: Date, default: null },
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date, default: null },
    manager: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    leaveBalance: {
      annual: { type: Number, default: 12, min: 0 },
      sick: { type: Number, default: 6, min: 0 },
      casual: { type: Number, default: 6, min: 0 },
    },
    permissionsOverride: {
      grant: [{ type: String }],
      revoke: [{ type: String }],
    },
  },
  { timestamps: true }
);

const roleConfigSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['admin', 'manager', 'employee'], required: true, unique: true },
    permissions: [{ type: String }],
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

const taskSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/, index: true },
    title: { type: String, required: true, trim: true, maxlength: 5000 },
    category: { type: String, enum: CATEGORIES, default: 'Other' },
    workMode: { type: String, enum: WORK_MODES, default: 'office' },
    notes: { type: String, trim: true, default: '', maxlength: 1500 },
    blockers: { type: String, trim: true, default: '', maxlength: 500 },
    hours: { type: Number, min: 0, max: 24, default: 0 },
    status: { type: String, enum: STATUSES, default: 'planned' },
    image: { type: String, default: '', maxlength: 8000000 },
    document: {
      dataUrl: { type: String, default: '', maxlength: 8000000 },
      name: { type: String, trim: true, default: '', maxlength: 260 },
      mimeType: { type: String, trim: true, default: '', maxlength: 160 },
      size: { type: Number, min: 0, default: 0 },
    },
    assignedTask: { type: mongoose.Schema.Types.ObjectId, ref: 'AssignedTask', default: null },
  },
  { timestamps: true }
);

const assignedTaskUpdateSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, default: '' },
    message: { type: String, trim: true, maxlength: 1000, default: '' },
    status: { type: String, enum: ASSIGNED_TASK_STATUSES },
    progress: { type: Number, min: 0, max: 100 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const assignedTaskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, default: '', maxlength: 2500 },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    category: { type: String, enum: CATEGORIES, default: 'Development' },
    priority: { type: String, enum: TASK_PRIORITIES, default: 'medium', index: true },
    status: { type: String, enum: ASSIGNED_TASK_STATUSES, default: 'todo', index: true },
    deadline: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/, index: true },
    progress: { type: Number, min: 0, max: 100, default: 0 },
    estimatedHours: { type: Number, min: 0, max: 500, default: 0 },
    completedAt: { type: Date, default: null },
    updates: [assignedTaskUpdateSchema],
  },
  { timestamps: true }
);

const leaveRequestSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    leaveType: { type: String, enum: LEAVE_TYPES, default: 'Casual' },
    startDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/, index: true },
    endDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    totalDays: { type: Number, required: true, min: 0.5 },
    isHalfDay: { type: Boolean, default: false },
    reason: { type: String, required: true, trim: true, maxlength: 1000 },
    status: { type: String, enum: LEAVE_STATUSES, default: 'pending', index: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, trim: true, default: '', maxlength: 500 },
  },
  { timestamps: true }
);

const auditLogSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    action: { type: String, required: true, trim: true, maxlength: 100 },
    targetType: { type: String, trim: true, default: '' },
    targetId: { type: String, trim: true, default: '' },
    details: { type: String, trim: true, default: '', maxlength: 1000 },
  },
  { timestamps: true }
);

const punchPointSchema = new mongoose.Schema(
  {
    timestamp: { type: Date, required: true },
    latitude: { type: Number, required: true, min: -90, max: 90 },
    longitude: { type: Number, required: true, min: -180, max: 180 },
    accuracy: { type: Number, required: true, min: 0 },
    distanceMeters: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const attendanceSessionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/, index: true },
    status: { type: String, enum: ATTENDANCE_SESSION_STATUSES, default: 'open', index: true },
    punchIn: { type: punchPointSchema, required: true },
    punchOut: { type: punchPointSchema, default: null },
    durationMs: { type: Number, min: 0, default: 0 },
  },
  { timestamps: true }
);

attendanceSessionSchema.index({ user: 1, date: 1, 'punchIn.timestamp': 1 });
attendanceSessionSchema.index(
  { user: 1, date: 1 },
  { unique: true, partialFilterExpression: { status: 'open' } }
);

const attendanceSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'default', unique: true },
    officeName: { type: String, trim: true, default: DEFAULT_OFFICE_COORDS.officeName, maxlength: 120 },
    latitude: { type: Number, required: true, min: -90, max: 90, default: DEFAULT_OFFICE_COORDS.latitude },
    longitude: { type: Number, required: true, min: -180, max: 180, default: DEFAULT_OFFICE_COORDS.longitude },
    geofenceRadiusMeters: {
      type: Number,
      required: true,
      min: 10,
      max: 50000,
      default: DEFAULT_OFFICE_COORDS.geofenceRadiusMeters,
    },
    maxAccuracyMeters: {
      type: Number,
      required: true,
      min: 5,
      max: 5000,
      default: DEFAULT_OFFICE_COORDS.maxAccuracyMeters,
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

const sharedDocumentSchema = new mongoose.Schema(
  {
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    document: {
      dataUrl: { type: String, required: true, maxlength: 8000000 },
      name: { type: String, trim: true, required: true, maxlength: 260 },
      mimeType: { type: String, trim: true, default: '', maxlength: 160 },
      size: { type: Number, min: 0, default: 0 },
    },
  },
  { timestamps: true }
);

sharedDocumentSchema.index({ createdAt: -1 });

if (
  mongoose.models.Task &&
  (!mongoose.models.Task.schema.path('image') ||
    !mongoose.models.Task.schema.path('document.dataUrl') ||
    mongoose.models.Task.schema.path('title')?.options?.maxlength !== 5000)
) {
  mongoose.deleteModel('Task');
}

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export const RoleConfig = mongoose.models.RoleConfig || mongoose.model('RoleConfig', roleConfigSchema);
export const Task = mongoose.models.Task || mongoose.model('Task', taskSchema);
export const AssignedTask = mongoose.models.AssignedTask || mongoose.model('AssignedTask', assignedTaskSchema);
export const LeaveRequest = mongoose.models.LeaveRequest || mongoose.model('LeaveRequest', leaveRequestSchema);
export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);
export const AttendanceSession =
  mongoose.models.AttendanceSession || mongoose.model('AttendanceSession', attendanceSessionSchema);
export const AttendanceSettings =
  mongoose.models.AttendanceSettings || mongoose.model('AttendanceSettings', attendanceSettingsSchema);
export const SharedDocument =
  mongoose.models.SharedDocument || mongoose.model('SharedDocument', sharedDocumentSchema);
