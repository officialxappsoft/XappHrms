'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock, Home, Building2, Plus, Trash2, AlertTriangle, ImagePlus, X } from 'lucide-react';
import {
  api,
  today,
  STATUS,
  CAT_COLOR,
  ASSIGNED_STATUS_META,
  TASK_PRIORITY_META,
  formatTime,
  formatDateHeading,
} from '@/lib/shared';

export default function MyDay() {
  const [tasks, setTasks] = useState([]);
  const [assignedTasks, setAssignedTasks] = useState([]);
  const [daysRange, setDaysRange] = useState(7);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [imageProcessing, setImageProcessing] = useState(false);
  const [previewImage, setPreviewImage] = useState('');
  const fileInputRef = useRef(null);

  const [form, setForm] = useState({
    date: today(),
    title: '',
    hours: '',
    status: '',
    image: '',
  });

  async function loadAll(days) {
    setLoading(true);
    setErr('');
    try {
      const [dailyData, assignedData] = await Promise.all([
        api(`/tasks?days=${days}`),
        api('/assigned-tasks?mine=true'),
      ]);
      setTasks(dailyData);
      setAssignedTasks(assignedData);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll(daysRange);
  }, [daysRange]);

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read selected picture.'));
      reader.readAsDataURL(file);
    });
  }

  async function prepareImageUpload(file) {
    const rawDataUrl = await readFileAsDataUrl(file);
    const isStandardType = /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(rawDataUrl);
    if (file.type === 'image/gif' && rawDataUrl.length <= 2_500_000) {
      return rawDataUrl;
    }

    return new Promise((resolve) => {
      const img = new window.Image();
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (isStandardType && width <= maxDim && height <= maxDim && rawDataUrl.length <= 450_000) {
          resolve(rawDataUrl);
          return;
        }
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        if (!isStandardType) {
          resolve(compressed);
        } else {
          resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
        }
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    });
  }

  async function handleImagePick(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) {
      setErr('Please select a valid image file from your gallery.');
      e.target.value = '';
      return;
    }
    setErr('');
    setImageProcessing(true);
    try {
      const dataUrl = await prepareImageUpload(file);
      if (dataUrl.length > 3_800_000) {
        setErr('Selected picture is too large. Please pick a smaller image.');
        e.target.value = '';
        return;
      }
      setForm((prev) => ({ ...prev, image: dataUrl }));
    } catch (ex) {
      setErr(ex.message || 'Could not load selected picture.');
    } finally {
      setImageProcessing(false);
    }
  }

  function clearSelectedImage() {
    setForm((prev) => ({ ...prev, image: '' }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function add(e) {
    e.preventDefault();
    if (!form.title.trim()) return;
    setErr('');
    setOk('');
    try {
      const newTask = await api('/tasks', {
        method: 'POST',
        body: {
          title: form.title.trim(),
          hours: form.hours ? Number(form.hours) : 0,
          status: form.status,
          image: form.image || '',
          date: form.date || today(),
        },
      });
      setTasks([newTask, ...tasks]);
      setForm({ ...form, title: '', hours: '', status: '', image: '' });
      if (fileInputRef.current) fileInputRef.current.value = '';
      setOk('Daily work report entry submitted.');
    } catch (ex) {
      setErr(ex.message);
    }
  }

  async function setStatus(id, status) {
    try {
      const updated = await api(`/tasks/${id}`, {
        method: 'PATCH',
        body: { status },
      });
      setTasks(tasks.map((x) => (x._id === id ? updated : x)));
    } catch (ex) {
      setErr(ex.message);
    }
  }

  async function quickUpdateAssignedStatus(taskId, status) {
    try {
      const updated = await api(`/assigned-tasks/${taskId}`, {
        method: 'PATCH',
        body: {
          status,
          progress: status === 'completed' ? 100 : status === 'review' ? 85 : status === 'in_progress' ? 50 : undefined,
        },
      });
      setAssignedTasks(assignedTasks.map((t) => (t._id === taskId ? updated : t)));
    } catch (ex) {
      setErr(ex.message);
    }
  }

  async function remove(id) {
    if (!confirm('Delete this daily work log entry?')) return;
    try {
      await api(`/tasks/${id}`, { method: 'DELETE' });
      setTasks(tasks.filter((x) => x._id !== id));
    } catch (ex) {
      setErr(ex.message);
    }
  }

  const groupedTasks = useMemo(() => {
    const map = {};
    tasks.forEach((t) => {
      const dateKey = t.date || today();
      if (!map[dateKey]) map[dateKey] = [];
      map[dateKey].push(t);
    });
    return Object.entries(map).sort(([a], [b]) => b.localeCompare(a));
  }, [tasks]);

  const stats = useMemo(() => {
    const total = tasks.length;
    const done = tasks.filter((t) => t.status === 'done').length;
    const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
    const planned = tasks.filter((t) => t.status === 'planned').length;
    const hours = Math.round(tasks.reduce((s, t) => s + (Number(t.hours) || 0), 0) * 10) / 10;
    return { total, done, inProgress, planned, hours };
  }, [tasks]);

  const openAssigned = useMemo(
    () => assignedTasks.filter((t) => t.status !== 'completed'),
    [assignedTasks]
  );

  return (
    <div className="wrap">
      <div className="page-head">
        <div>
          <h1>Daily Work Reports</h1>
          <div className="note">Submit daily work updates, track hours &amp; work mode, and review previous reports.</div>
        </div>
        <div className="row">
          <button
            type="button"
            className={'tab' + (daysRange === 7 ? ' on' : '')}
            onClick={() => setDaysRange(7)}
          >
            Last 7 Days
          </button>
          <button
            type="button"
            className={'tab' + (daysRange === 30 ? ' on' : '')}
            onClick={() => setDaysRange(30)}
          >
            Last 30 Days
          </button>
          <button
            type="button"
            className={'tab' + (daysRange === 90 ? ' on' : '')}
            onClick={() => setDaysRange(90)}
          >
            Last 90 Days
          </button>
        </div>
      </div>

      {err && <div className="warn">{err}</div>}
      {ok && <div className="success-box">{ok}</div>}

      {/* Quick KPIs */}
      <div className="grid kpis">
        <div className="card kpi">
          <b>{stats.total}</b>
          <span>Work Logs ({daysRange}d)</span>
        </div>
        <div className="card kpi">
          <b style={{ color: '#16a34a' }}>{stats.done}</b>
          <span>Completed Entries</span>
        </div>
        <div className="card kpi">
          <b style={{ color: '#2563eb' }}>{stats.hours}h</b>
          <span>Hours Logged</span>
        </div>
        <div className="card kpi">
          <b style={{ color: '#d97706' }}>{openAssigned.length}</b>
          <span>Open Assigned Tasks</span>
        </div>
      </div>

      {/* Submit Daily Work Form */}
      <form className="card" onSubmit={add}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
          <h2 style={{ margin: 0 }}>Submit Daily Work</h2>
          <div className="row">
            <label style={{ fontSize: 12.5, color: 'var(--mut)', fontWeight: 600 }}>Date:</label>
            <input
              type="date"
              value={form.date}
              max={today()}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              style={{ padding: '6px 10px', fontSize: 13 }}
            />
          </div>
        </div>

        <div style={{ marginBottom: 12 }}>
          <textarea
            className="full"
            rows={6}
            placeholder="Describe what you worked on or delivered..."
            maxLength={5000}
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            style={{ minHeight: 150, resize: 'vertical' }}
            required
          />
        </div>

        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="row">
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              title="Remark"
              required
            >
              <option value="" disabled hidden>
                Remark
              </option>
              <option value="in_progress">In Progress</option>
              <option value="planned">Planned</option>
              <option value="done">Done</option>
            </select>

            <input
              type="number"
              min="0"
              max="24"
              step="0.5"
              placeholder="Hrs"
              value={form.hours}
              onChange={(e) => setForm({ ...form, hours: e.target.value })}
              style={{ width: 82 }}
              title="Hours spent"
            />

            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '8px 12px',
                border: '1px solid var(--bd-strong)',
                borderRadius: 8,
                background: form.image ? 'var(--pri-soft)' : '#ffffff',
                borderColor: form.image ? 'var(--pri)' : 'var(--bd-strong)',
                color: form.image ? 'var(--pri)' : 'var(--tx-soft)',
                cursor: 'pointer',
                fontSize: 13.5,
                fontWeight: 500,
              }}
              title="Upload picture from gallery"
            >
              <ImagePlus size={15} />
              <span>{imageProcessing ? 'Processing...' : form.image ? 'Change Picture' : 'Upload Picture'}</span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImagePick}
                style={{ display: 'none' }}
              />
            </label>
          </div>

          <button className="btn" type="submit" disabled={imageProcessing}>
            <Plus size={16} />
            Submit Daily Work Entry
          </button>
        </div>

        {form.image && (
          <div style={{ marginTop: 10, display: 'inline-flex', alignItems: 'flex-start', gap: 8 }}>
            <img
              src={form.image}
              alt="Selected preview"
              onClick={() => setPreviewImage(form.image)}
              style={{
                width: 92,
                height: 72,
                objectFit: 'cover',
                borderRadius: 8,
                border: '1px solid var(--bd)',
                cursor: 'pointer',
              }}
              title="Click to preview"
            />
            <button
              type="button"
              className="ghost"
              onClick={clearSelectedImage}
              title="Remove picture"
              style={{ padding: 4, color: '#dc2626' }}
            >
              <X size={15} />
            </button>
          </div>
        )}
      </form>

      {/* My Open Assigned Tasks Quick Strip */}
      {openAssigned.length > 0 && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}>My Assigned Tasks ({openAssigned.length} active)</h2>
            <Link href="/tasks" style={{ color: 'var(--pri)', fontSize: 13, fontWeight: 600 }}>
              Manage all tasks ↗
            </Link>
          </div>
          {openAssigned.slice(0, 5).map((at) => {
            const pMeta = TASK_PRIORITY_META[at.priority] || TASK_PRIORITY_META.medium;
            const sMeta = ASSIGNED_STATUS_META[at.status] || ASSIGNED_STATUS_META.todo;
            const isOverdue = at.status !== 'completed' && at.deadline < today();
            return (
              <div className="task" key={at._id}>
                <span className="badge" style={{ color: pMeta.color, background: pMeta.bg, borderColor: pMeta.border }}>
                  {pMeta.label}
                </span>
                <div className="tt">
                  <div style={{ fontWeight: 600 }}>{at.title}</div>
                  <div className="note" style={{ fontSize: 12 }}>
                    Deadline: <strong style={{ color: isOverdue ? '#dc2626' : 'inherit' }}>{at.deadline}</strong>
                    {isOverdue && ' (Overdue)'} · Progress: {at.progress || 0}%
                  </div>
                </div>
                <span className="badge" style={{ color: sMeta.color, background: sMeta.bg, borderColor: sMeta.border }}>
                  {sMeta.label}
                </span>
                <select
                  value={at.status}
                  onChange={(e) => quickUpdateAssignedStatus(at._id, e.target.value)}
                  style={{ fontSize: 12.5, padding: '5px 8px' }}
                >
                  {Object.entries(ASSIGNED_STATUS_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      )}

      {/* Previous Daily Work Reports */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>
            Previous Work Reports{' '}
            <span className="note" style={{ fontWeight: 400 }}>
              · Last {daysRange} days ({stats.total} entries)
            </span>
          </h2>
          <div className="row" style={{ gap: 6 }}>
            <span className="pill" style={{ background: '#16a34a' }}>{stats.done} Done</span>
            <span className="pill" style={{ background: '#d97706' }}>{stats.inProgress} In Progress</span>
            <span className="pill" style={{ background: '#64748b' }}>{stats.planned} Planned</span>
          </div>
        </div>

        {loading && <div className="empty">Loading work reports...</div>}
        {!loading && !tasks.length && (
          <div className="empty">No daily work reports recorded in this period yet.</div>
        )}

        {!loading &&
          groupedTasks.map(([dateKey, dayTasks]) => (
            <div key={dateKey} style={{ marginBottom: 14 }}>
              <div className="date-badge">
                <span>{formatDateHeading(dateKey)}</span>
                <span style={{ fontWeight: 500, fontSize: 11.5 }}>
                  ({dayTasks.length} {dayTasks.length === 1 ? 'entry' : 'entries'})
                </span>
              </div>

              {dayTasks.map((t) => (
                <div className="task" key={t._id}>
                  <span className="pill" style={{ background: CAT_COLOR[t.category] || '#64748b' }}>
                    {t.category}
                  </span>

                  <span className={t.workMode === 'wfh' ? 'tag-wfh' : 'tag-office'}>
                    {t.workMode === 'wfh' ? <Home size={12} /> : <Building2 size={12} />}
                    {t.workMode === 'wfh' ? 'WFH' : 'Office'}
                  </span>

                  <div className="tt">
                    <div style={{ fontWeight: 600, fontSize: 14, whiteSpace: 'pre-wrap' }}>{t.title}</div>
                    {t.image && (
                      <div style={{ marginTop: 6 }}>
                        <img
                          src={t.image}
                          alt="Uploaded work picture"
                          onClick={() => setPreviewImage(t.image)}
                          style={{
                            maxWidth: 160,
                            maxHeight: 110,
                            borderRadius: 8,
                            border: '1px solid var(--bd)',
                            objectFit: 'cover',
                            cursor: 'pointer',
                            display: 'block',
                          }}
                          title="Click to enlarge"
                        />
                      </div>
                    )}
                    {t.assignedTask && (
                      <div style={{ fontSize: 12, color: '#2563eb', marginTop: 2 }}>
                        Linked Task: {t.assignedTask.title}
                      </div>
                    )}
                    {t.notes && (
                      <div style={{ color: 'var(--tx-soft)', fontSize: 12.5, marginTop: 2 }}>
                        {t.notes}
                      </div>
                    )}
                    {t.blockers && (
                      <div style={{ color: '#b91c1c', fontSize: 12.5, marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <AlertTriangle size={12} /> Blocker: {t.blockers}
                      </div>
                    )}
                    <div className="note" style={{ fontSize: 11.5, marginTop: 3, display: 'flex', gap: 10, alignItems: 'center' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        <Clock size={11} /> {formatTime(t.createdAt) || t.date}
                      </span>
                      {Number(t.hours) > 0 && <span>{t.hours} hrs</span>}
                    </div>
                  </div>

                  <select
                    value={t.status}
                    onChange={(e) => setStatus(t._id, e.target.value)}
                    style={{ fontSize: 12.5, padding: '5px 8px' }}
                  >
                    {Object.entries(STATUS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>

                  <button
                    className="ghost"
                    onClick={() => remove(t._id)}
                    title="Delete entry"
                    style={{ color: '#dc2626' }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          ))}
      </div>

      {previewImage && (
        <div
          className="modal-overlay"
          style={{ zIndex: 1100 }}
          onClick={() => setPreviewImage('')}
        >
          <div
            className="modal-box"
            style={{ maxWidth: 860, width: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3>Uploaded Picture</h3>
              <button className="modal-close" onClick={() => setPreviewImage('')}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ textAlign: 'center', padding: 14 }}>
              <img
                src={previewImage}
                alt="Uploaded work picture"
                style={{ maxWidth: '100%', maxHeight: '75vh', borderRadius: 8 }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
