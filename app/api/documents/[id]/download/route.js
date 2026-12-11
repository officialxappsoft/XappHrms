import { NextResponse } from 'next/server';
import { protect } from '@/lib/auth';
import {
  decodeDataUrlToBuffer,
  findSharedDocumentRecord,
  sanitizeDownloadFilename,
  serializeSharedDocument,
} from '@/lib/documentServer';

export const dynamic = 'force-dynamic';

/**
 * GET /api/documents/[id]/download
 * Streams the shared document binary with Content-Disposition: attachment.
 * Accessible to all authenticated active users.
 */
export const GET = protect(async (req, { params }) => {
  const found = await findSharedDocumentRecord(params?.id);
  if (!found) {
    return NextResponse.json({ message: 'Document not found.' }, { status: 404 });
  }

  const item = serializeSharedDocument(found.record, found.source, { includeDataUrl: true });
  const decoded = decodeDataUrlToBuffer(item.dataUrl, item.mimeType);
  if (!decoded) {
    return NextResponse.json({ message: 'Document content is unavailable.' }, { status: 422 });
  }

  const filename = sanitizeDownloadFilename(item.name);
  const asciiFallback = filename.replace(/[^\x20-\x7e]/g, '_') || 'document';
  const encodedFilename = encodeURIComponent(filename);

  return new NextResponse(decoded.buffer, {
    status: 200,
    headers: {
      'Content-Type': item.mimeType || decoded.mimeType || 'application/octet-stream',
      'Content-Length': String(decoded.buffer.length),
      'Content-Disposition': `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodedFilename}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
});
