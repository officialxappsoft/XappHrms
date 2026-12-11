import mongoose from 'mongoose';
import { SharedDocument, Task } from './models.js';
import { extractMimeFromDataUrl, inferMimeFromName } from './documents.js';

export const MAX_SHARED_DOCUMENT_DATA_URL_LENGTH = 7_500_000;
const DATA_URL_RE =
  /^data:([a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+)?(?:;[a-z0-9_.+-]+=[^;,]+)*;base64,[A-Za-z0-9+/=]+$/i;

export function canManageSharedDocuments(user) {
  return Boolean(user && (user.role === 'owner' || user.role === 'admin'));
}

export function estimateBase64Bytes(dataUrl = '') {
  const idx = String(dataUrl).indexOf('base64,');
  if (idx === -1) return 0;
  const b64 = String(dataUrl).slice(idx + 7);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

/** Validate an uploaded document payload from JSON body. */
export function validateDocumentPayload(rawDoc, fallbackName = '') {
  if (!rawDoc || typeof rawDoc !== 'object' || typeof rawDoc.dataUrl !== 'string' || !rawDoc.dataUrl.trim()) {
    return { ok: false, status: 400, message: 'Please select a document file to upload.' };
  }

  const dataUrl = rawDoc.dataUrl.trim();
  if (!DATA_URL_RE.test(dataUrl)) {
    return { ok: false, status: 400, message: 'Invalid document format. Please select a valid file.' };
  }

  if (dataUrl.length > MAX_SHARED_DOCUMENT_DATA_URL_LENGTH) {
    return {
      ok: false,
      status: 400,
      message: 'Uploaded document is too large (max 5 MB). Please choose a smaller file.',
    };
  }

  const name =
    String(fallbackName || rawDoc.name || 'Uploaded Document')
      .trim()
      .slice(0, 260) || 'Uploaded Document';
  const inferredMime = extractMimeFromDataUrl(dataUrl) || inferMimeFromName(name);
  const mimeType = String(rawDoc.mimeType || inferredMime || 'application/octet-stream')
    .trim()
    .slice(0, 160);
  const size = Math.max(0, Number(rawDoc.size) || estimateBase64Bytes(dataUrl));

  return {
    ok: true,
    document: { dataUrl, name, mimeType, size },
  };
}

function resolveUploadTimestamp(record) {
  if (record?.createdAt) {
    const d = new Date(record.createdAt);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  if (record?.date && /^\d{4}-\d{2}-\d{2}$/.test(record.date)) {
    return `${record.date}T00:00:00.000Z`;
  }
  return new Date(0).toISOString();
}

/** Normalize either a SharedDocument or a Task document record into the shared document shape. */
export function serializeSharedDocument(record, source, { includeDataUrl = false } = {}) {
  const uploader = source === 'shared' ? record?.uploadedBy : record?.user;
  const uploaderName = uploader?.name || 'Unknown Employee';
  const uploaderId = uploader?._id ? String(uploader._id) : uploader ? String(uploader) : '';

  const hasDocObj = Boolean(record?.document && (record.document.dataUrl || record.document.name));
  const rawDoc = hasDocObj ? record.document : null;

  let name = rawDoc?.name || '';
  let mimeType = rawDoc?.mimeType || '';
  let size = Number(rawDoc?.size) || 0;
  const dataUrl = rawDoc?.dataUrl || (typeof record?.image === 'string' ? record.image : '');

  if (!rawDoc && (source === 'daily_work_image' || record?.image)) {
    name = 'Uploaded Picture';
    mimeType = extractMimeFromDataUrl(record?.image || '') || 'image/jpeg';
  } else {
    name = name || 'Uploaded Document';
    mimeType = mimeType || extractMimeFromDataUrl(dataUrl) || inferMimeFromName(name) || 'application/octet-stream';
  }

  const uploadDate = resolveUploadTimestamp(record);

  const item = {
    id: String(record._id),
    source: source === 'shared' ? 'shared' : 'daily_work',
    name,
    mimeType,
    size,
    uploadedBy: {
      id: uploaderId,
      name: uploaderName,
    },
    uploadedByName: uploaderName,
    uploadDate,
    date: record?.date || uploadDate.slice(0, 10),
  };

  if (includeDataUrl) {
    item.dataUrl = dataUrl;
  }

  return item;
}

/** Look up a document across SharedDocument and Task attachments by ObjectId. */
export async function findSharedDocumentRecord(id) {
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return null;
  }

  const shared = await SharedDocument.findById(id).populate('uploadedBy', 'name').lean();
  if (shared && shared.document?.dataUrl) {
    return { source: 'shared', record: shared };
  }

  const task = await Task.findOne({
    _id: id,
    $or: [
      { 'document.dataUrl': { $exists: true, $ne: '' } },
      { image: { $exists: true, $ne: '' } },
    ],
  })
    .select('user date document image createdAt')
    .populate('user', 'name')
    .lean();

  if (task) {
    return { source: 'daily_work', record: task };
  }

  return null;
}

/** Decode a base64 data URL into a Buffer and MIME type for HTTP file download. */
export function decodeDataUrlToBuffer(dataUrl, fallbackMime = 'application/octet-stream') {
  const str = String(dataUrl || '');
  const commaIdx = str.indexOf(',');
  if (commaIdx === -1) return null;

  const header = str.slice(0, commaIdx);
  const b64 = str.slice(commaIdx + 1);
  if (!/;base64$/i.test(header)) return null;

  const mimeMatch = /^data:([^;,]+)/i.exec(header);
  const mimeType = (mimeMatch?.[1] || fallbackMime || 'application/octet-stream').trim();

  try {
    const buffer = Buffer.from(b64, 'base64');
    return { buffer, mimeType };
  } catch {
    return null;
  }
}

export function sanitizeDownloadFilename(name = 'document') {
  const cleaned = String(name || 'document')
    .replace(/[\r\n\x00-\x1f\x7f"\\]/g, '_')
    .trim();
  return cleaned || 'document';
}
