'use client';
import { Download, File, FileArchive, FileSpreadsheet, FileText } from 'lucide-react';
import { downloadDocument, formatFileSize, getDocumentMeta } from '@/lib/documents';

function AttachmentIcon({ kind, size = 15, color }) {
  if (kind === 'spreadsheet') return <FileSpreadsheet size={size} color={color} />;
  if (kind === 'archive') return <FileArchive size={size} color={color} />;
  if (kind === 'pdf' || kind === 'word' || kind === 'text' || kind === 'presentation') {
    return <FileText size={size} color={color} />;
  }
  return <File size={size} color={color} />;
}

export default function DocumentAttachment({
  doc,
  onPreview,
  compact = false,
  maxImageWidth = 160,
  maxImageHeight = 110,
}) {
  if (!doc?.dataUrl) return null;
  const meta = getDocumentMeta(doc);
  const sizeLabel = formatFileSize(doc.size);

  if (meta.isImage) {
    return (
      <img
        src={doc.dataUrl}
        alt={doc.name || 'Uploaded picture'}
        onClick={(e) => {
          e.stopPropagation();
          onPreview?.(doc);
        }}
        style={{
          width: compact ? 48 : undefined,
          height: compact ? 36 : undefined,
          maxWidth: compact ? 48 : maxImageWidth,
          maxHeight: compact ? 36 : maxImageHeight,
          borderRadius: compact ? 6 : 8,
          border: '1px solid var(--bd)',
          objectFit: 'cover',
          cursor: 'pointer',
          display: 'block',
          background: '#f8fafc',
        }}
        title={doc.name ? `${doc.name} — Click to view` : 'Click to view'}
      />
    );
  }

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onPreview?.(doc);
      }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: compact ? 5 : 8,
        padding: compact ? '4px 7px' : '6px 10px',
        borderRadius: 8,
        border: `1px solid ${meta.border}`,
        background: meta.bg,
        color: '#0f172a',
        cursor: 'pointer',
        maxWidth: compact ? 155 : 320,
      }}
      title={`${doc.name || 'Document'}${sizeLabel ? ` (${sizeLabel})` : ''} — Click to view / download`}
    >
      <AttachmentIcon kind={meta.kind} size={compact ? 13 : 16} color={meta.color} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div
          style={{
            fontSize: compact ? 11.5 : 12.5,
            fontWeight: 600,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            color: meta.color,
          }}
        >
          {doc.name || `${meta.label} Document`}
        </div>
        {!compact && (
          <div style={{ fontSize: 11, color: '#475569' }}>
            {meta.label}
            {sizeLabel ? ` · ${sizeLabel}` : ''}
          </div>
        )}
      </div>
      {!compact && (
        <button
          type="button"
          className="ghost"
          onClick={(e) => {
            e.stopPropagation();
            downloadDocument(doc);
          }}
          title="Download document"
          style={{ padding: 3, color: meta.color, flexShrink: 0 }}
        >
          <Download size={14} />
        </button>
      )}
    </div>
  );
}
