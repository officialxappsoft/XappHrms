import { NextResponse } from 'next/server';
import { AssignedTask, Task } from '@/lib/models';
import { protect } from '@/lib/auth';
import { hasAnyPermission } from '@/lib/permissions';
import { daysAgo, getMonthRange, today } from '@/lib/shared';

export const dynamic = 'force-dynamic';

// GET /api/tasks?date=YYYY-MM-DD OR ?days=7 OR ?month=YYYY-MM OR ?from=YYYY-MM-DD
export const GET = protect(async (req, { user }) => {
  const url = new URL(req.url);
  const date = url.searchParams.get('date');
  const daysParam = url.searchParams.get('days');
  const fromParam = url.searchParams.get('from');
  const monthParam = url.searchParams.get('month');
  const targetUserId = url.searchParams.get('userId');

  let queryUserId = user._id;
  if (targetUserId && String(targetUserId) !== String(user._id)) {
    if (!hasAnyPermission(user, ['reports.view_daily', 'tasks.view_all', 'dashboard.view'])) {
      return NextResponse.json({ message: 'Forbidden: cannot view another employee work log.' }, { status: 403 });
    }
    queryUserId = targetUserId;
  }

  const query = { user: queryUserId };

  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    query.date = date;
  } else if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
    const { start, end } = getMonthRange(monthParam);
    query.date = { $gte: start, $lte: end };
  } else if (daysParam) {
    const numDays = Math.max(1, parseInt(daysParam, 10) || 7);
    query.date = { $gte: daysAgo(numDays - 1) };
  } else if (fromParam && /^\d{4}-\d{2}-\d{2}$/.test(fromParam)) {
    query.date = { $gte: fromParam };
  }

  const tasks = await Task.find(query)
    .populate('assignedTask', 'title priority status deadline')
    .sort({ date: -1, createdAt: -1 })
    .lean();

  return NextResponse.json(tasks);
});

const MAX_DOCUMENT_DATA_URL_LENGTH = 7_500_000;
const DATA_URL_RE = /^data:([a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+)?(?:;[a-z0-9_.+-]+=[^;,]+)*;base64,[A-Za-z0-9+/=]+$/i;

function extractMimeFromDataUrl(dataUrl) {
  const match = /^data:([^;,]+)?/i.exec(dataUrl || '');
  return (match?.[1] || '').trim().toLowerCase();
}

function estimateBase64Bytes(dataUrl) {
  const idx = dataUrl.indexOf('base64,');
  if (idx === -1) return 0;
  const b64 = dataUrl.slice(idx + 7);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

// POST /api/tasks -> create new daily work entry for current user
export const POST = protect(async (req, { user }) => {
  if (user.role === 'owner') {
    return NextResponse.json(
      { message: 'Owners do not submit employee daily work logs.' },
      { status: 403 }
    );
  }
  const body = await req.json();
  const title = String(body.title || '').trim();
  const date = body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : today();
  const workMode = body.workMode === 'wfh' ? 'wfh' : 'office';
  const status = ['planned', 'in_progress', 'done'].includes(body.status) ? body.status : 'planned';
  const hours = Math.min(24, Math.max(0, Number(body.hours) || 0));
  const legacyImage = typeof body.image === 'string' ? body.image.trim() : '';
  const rawDoc = body.document && typeof body.document === 'object' ? body.document : null;

  if (!title) {
    return NextResponse.json({ message: 'Work summary / title is required.' }, { status: 400 });
  }

  let documentData = undefined;
  let image = '';

  if (rawDoc && typeof rawDoc.dataUrl === 'string' && rawDoc.dataUrl.trim()) {
    const dataUrl = rawDoc.dataUrl.trim();
    if (!DATA_URL_RE.test(dataUrl)) {
      return NextResponse.json(
        { message: 'Invalid document format. Please select a valid file.' },
        { status: 400 }
      );
    }
    if (dataUrl.length > MAX_DOCUMENT_DATA_URL_LENGTH) {
      return NextResponse.json(
        { message: 'Uploaded document is too large (max 5 MB). Please choose a smaller file.' },
        { status: 400 }
      );
    }
    const inferredMime = extractMimeFromDataUrl(dataUrl);
    const mimeType = String(rawDoc.mimeType || inferredMime || 'application/octet-stream')
      .trim()
      .slice(0, 160);
    const name = String(rawDoc.name || 'Uploaded Document').trim().slice(0, 260) || 'Uploaded Document';
    const size = Math.max(0, Number(rawDoc.size) || estimateBase64Bytes(dataUrl));
    documentData = { dataUrl, name, mimeType, size };
  } else if (legacyImage) {
    if (!DATA_URL_RE.test(legacyImage)) {
      return NextResponse.json(
        { message: 'Invalid image format. Please select a valid file.' },
        { status: 400 }
      );
    }
    if (legacyImage.length > MAX_DOCUMENT_DATA_URL_LENGTH) {
      return NextResponse.json(
        { message: 'Uploaded file is too large. Please choose a smaller file.' },
        { status: 400 }
      );
    }
    image = legacyImage;
  }

  let assignedTaskId = null;
  if (body.assignedTask) {
    const linked = await AssignedTask.findById(body.assignedTask).lean();
    if (!linked) {
      return NextResponse.json({ message: 'Linked assigned task not found.' }, { status: 404 });
    }
    if (
      String(linked.assignedTo) !== String(user._id) &&
      !hasAnyPermission(user, ['tasks.manage_all', 'tasks.assign'])
    ) {
      return NextResponse.json({ message: 'Cannot link a task assigned to another employee.' }, { status: 403 });
    }
    assignedTaskId = linked._id;
  }

  const taskPayload = {
    user: user._id,
    date,
    title,
    category: body.category || 'Other',
    workMode,
    notes: String(body.notes || '').trim(),
    blockers: String(body.blockers || '').trim(),
    hours,
    status,
    image,
    assignedTask: assignedTaskId,
  };
  if (documentData) {
    taskPayload.document = documentData;
  }

  const task = await Task.create(taskPayload);

  if (documentData && !task.document?.dataUrl) {
    await Task.collection.updateOne({ _id: task._id }, { $set: { document: documentData } });
  } else if (image && !task.image) {
    await Task.collection.updateOne({ _id: task._id }, { $set: { image } });
  }

  const populated = await Task.findById(task._id)
    .populate('assignedTask', 'title priority status deadline')
    .lean();

  if (documentData && populated && !populated.document?.dataUrl) {
    populated.document = documentData;
  } else if (image && populated && !populated.image) {
    populated.image = image;
  }

  return NextResponse.json(populated, { status: 201 });
});
