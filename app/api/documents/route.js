import { NextResponse } from 'next/server';
import { AuditLog, SharedDocument, Task } from '@/lib/models';
import { protect } from '@/lib/auth';
import {
  canManageSharedDocuments,
  serializeSharedDocument,
  validateDocumentPayload,
} from '@/lib/documentServer';

export const dynamic = 'force-dynamic';

/**
 * GET /api/documents
 * Returns the exact same list of all shared/uploaded documents (both dedicated SharedDocuments
 * and documents attached to Daily Work tasks) to all authenticated active users.
 */
export const GET = protect(async (req, { user }) => {
  const [sharedDocs, taskDocs, legacyTaskImages] = await Promise.all([
    SharedDocument.find()
      .select('uploadedBy document.name document.mimeType document.size createdAt')
      .populate('uploadedBy', 'name')
      .sort({ createdAt: -1 })
      .lean(),
    Task.find({ 'document.dataUrl': { $exists: true, $ne: '' } })
      .select('user date document.name document.mimeType document.size createdAt')
      .populate('user', 'name')
      .sort({ createdAt: -1 })
      .lean(),
    Task.find({
      $and: [
        { $or: [{ 'document.dataUrl': { $exists: false } }, { 'document.dataUrl': '' }] },
        { image: { $exists: true, $ne: '' } },
      ],
    })
      .select('user date createdAt')
      .populate('user', 'name')
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const items = [
    ...sharedDocs.map((d) => serializeSharedDocument(d, 'shared')),
    ...taskDocs.map((t) => serializeSharedDocument(t, 'daily_work')),
    ...legacyTaskImages.map((t) => serializeSharedDocument(t, 'daily_work_image')),
  ].sort((a, b) => new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime());

  return NextResponse.json({
    documents: items,
    canManage: canManageSharedDocuments(user),
  });
});

/**
 * POST /api/documents
 * Upload/share a new document directly into Shared Documents.
 * Strictly restricted to Owner and Admin.
 */
export const POST = protect(
  async (req, { user }) => {
    const body = await req.json();
    const rawDoc = body?.document && typeof body.document === 'object' ? body.document : body;
    const customName = typeof body?.name === 'string' ? body.name.trim() : '';

    const validation = validateDocumentPayload(rawDoc, customName);
    if (!validation.ok) {
      return NextResponse.json({ message: validation.message }, { status: validation.status });
    }

    const created = await SharedDocument.create({
      uploadedBy: user._id,
      document: validation.document,
    });

    await AuditLog.create({
      actor: user._id,
      action: 'SHARED_DOCUMENT_UPLOADED',
      targetType: 'SharedDocument',
      targetId: String(created._id),
      details: `Shared document "${validation.document.name}"`,
    }).catch(() => {});

    const populated = await SharedDocument.findById(created._id)
      .select('uploadedBy document.name document.mimeType document.size createdAt')
      .populate('uploadedBy', 'name')
      .lean();

    return NextResponse.json(serializeSharedDocument(populated, 'shared'), { status: 201 });
  },
  { roles: ['owner', 'admin'] }
);
