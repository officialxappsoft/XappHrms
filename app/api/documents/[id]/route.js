import { NextResponse } from 'next/server';
import { AuditLog, SharedDocument, Task } from '@/lib/models';
import { protect } from '@/lib/auth';
import { findSharedDocumentRecord, serializeSharedDocument } from '@/lib/documentServer';
import { extractMimeFromDataUrl } from '@/lib/documents';

export const dynamic = 'force-dynamic';

/**
 * GET /api/documents/[id]
 * Returns a single shared document with its dataUrl for viewing/previewing.
 * Accessible to all authenticated active users.
 */
export const GET = protect(async (req, { params }) => {
  const found = await findSharedDocumentRecord(params?.id);
  if (!found) {
    return NextResponse.json({ message: 'Document not found.' }, { status: 404 });
  }

  return NextResponse.json(
    serializeSharedDocument(found.record, found.source, { includeDataUrl: true })
  );
});

/**
 * PATCH /api/documents/[id]
 * Rename a shared document. Strictly restricted to Owner and Admin.
 */
export const PATCH = protect(
  async (req, { user, params }) => {
    const body = await req.json();
    const nextName = String(body?.name || '').trim().slice(0, 260);
    if (!nextName) {
      return NextResponse.json({ message: 'Document name is required.' }, { status: 400 });
    }

    const found = await findSharedDocumentRecord(params?.id);
    if (!found) {
      return NextResponse.json({ message: 'Document not found.' }, { status: 404 });
    }

    if (found.source === 'shared') {
      const updated = await SharedDocument.findByIdAndUpdate(
        params.id,
        { $set: { 'document.name': nextName } },
        { new: true }
      )
        .select('uploadedBy document.name document.mimeType document.size createdAt')
        .populate('uploadedBy', 'name')
        .lean();

      await AuditLog.create({
        actor: user._id,
        action: 'SHARED_DOCUMENT_RENAMED',
        targetType: 'SharedDocument',
        targetId: String(params.id),
        details: `Renamed shared document to "${nextName}"`,
      }).catch(() => {});

      return NextResponse.json(serializeSharedDocument(updated, 'shared'));
    }

    // Daily work task attachment
    let updatedTask;
    if (found.record.document?.dataUrl) {
      updatedTask = await Task.findByIdAndUpdate(
        params.id,
        { $set: { 'document.name': nextName } },
        { new: true }
      )
        .select('user date document.name document.mimeType document.size createdAt')
        .populate('user', 'name')
        .lean();
    } else if (found.record.image) {
      const mimeType = extractMimeFromDataUrl(found.record.image) || 'image/jpeg';
      updatedTask = await Task.findByIdAndUpdate(
        params.id,
        {
          $set: {
            document: {
              dataUrl: found.record.image,
              name: nextName,
              mimeType,
              size: 0,
            },
          },
          $unset: { image: '' },
        },
        { new: true }
      )
        .select('user date document.name document.mimeType document.size createdAt')
        .populate('user', 'name')
        .lean();
    }

    if (!updatedTask) {
      return NextResponse.json({ message: 'Document not found.' }, { status: 404 });
    }

    await AuditLog.create({
      actor: user._id,
      action: 'SHARED_DOCUMENT_RENAMED',
      targetType: 'Task',
      targetId: String(params.id),
      details: `Renamed shared document to "${nextName}"`,
    }).catch(() => {});

    return NextResponse.json(serializeSharedDocument(updatedTask, 'daily_work'));
  },
  { roles: ['owner', 'admin'] }
);

/**
 * DELETE /api/documents/[id]
 * Delete a shared document. Strictly restricted to Owner and Admin.
 * For daily work attachments, removes the document attachment while preserving the work log entry.
 */
export const DELETE = protect(
  async (req, { user, params }) => {
    const found = await findSharedDocumentRecord(params?.id);
    if (!found) {
      return NextResponse.json({ message: 'Document not found.' }, { status: 404 });
    }

    const docItem = serializeSharedDocument(found.record, found.source);

    if (found.source === 'shared') {
      await SharedDocument.deleteOne({ _id: params.id });
    } else {
      await Task.updateOne({ _id: params.id }, { $unset: { document: '', image: '' } });
    }

    await AuditLog.create({
      actor: user._id,
      action: 'SHARED_DOCUMENT_DELETED',
      targetType: found.source === 'shared' ? 'SharedDocument' : 'Task',
      targetId: String(params.id),
      details: `Removed shared document "${docItem.name}"`,
    }).catch(() => {});

    return NextResponse.json({ ok: true });
  },
  { roles: ['owner', 'admin'] }
);
