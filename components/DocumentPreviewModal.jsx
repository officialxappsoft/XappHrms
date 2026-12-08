'use client';
import { useEffect, useMemo } from 'react';
import { Download, ExternalLink, File, FileArchive, FileSpreadsheet, FileText, Image as ImageIcon } from 'lucide-react';
import {
  dataUrlToBlob,
  decodeTextPreview,
  downloadDocument,
  formatFileSize,
  getDocumentMeta,
} from '@/lib/documents';

function DocIcon({ kind, size = 28, color }) {
  if (kind === 'image') return <ImageIcon size={size} color={color} />;
  if (kind === 'spreadsheet') return <FileSpreadsheet size={size} color={color} />;
  if (kind === 'archive') return <FileArchive size={size} color={color} />;
  if (kind === 'pdf' || kind === 'word' || kind === 'text' || kind === 'presentation') {
    return <FileText size={size} color={color} />;
  }
  return <File size={size} color={color} />;
}

export default function DocumentPreviewModal({ doc, onClose }) {
  const meta = useMemo(() => getDocumentMeta(doc), [doc]);

  const blobUrl = useMemo(() => {
    if (!doc?.dataUrl || (!meta.isPdf && !meta.isImage)) return '';
    const blob = dataUrlToBlob(doc.dataUrl, doc.mimeType || 'application/octet-stream');
    return blob ? URL.createObjectURL(blob) : '';
  }, [doc, meta.isPdf, meta.isImage]);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  const textPreview = useMemo(() => {
    if (!doc?.dataUrl || !meta.isTextPreviewable) return '';
    return decodeTextPreview(doc.dataUrl);
  }, [doc, meta.isTextPreviewable]);

  if (!doc) return null;

  const sizeLabel = formatFileSize(doc.size);

  function openInNewTab() {
    if (!doc?.dataUrl) return;
    const blob = dataUrlToBlob(doc.dataUrl, doc.mimeType || 'application/octet-stream');
    if (!blob) {
      downloadDocument(doc);
      return;
    }
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  return (
    <div
      className="modal-overlay"
      style={{ zIndex: 1100 }}
      onClick={onClose}
    >
      <div
        className="modal-box"
        style={{ maxWidth: meta.isPdf ? 920 : 860, width: '100%' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header" style={{ gap: 12 }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span
                className="badge"
                style={{
                  color: meta.color,
                  background: meta.bg,
                  borderColor: meta.border,
                  fontSize: 11,
                }}
              >
                {meta.label}
              </span>
              <h3
                style={{
                  margin: 0,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={doc.name || 'Uploaded Document'}
              >
                {doc.name || 'Uploaded Document'}
              </h3>
              {sizeLabel && (
                <span className="note" style={{ fontSize: 12 }}>
                  ({sizeLabel})
                </span>
              )}
            </div>
          </div>

          <div className="row" style={{ gap: 6, flexShrink: 0 }}>
            {(meta.isImage || meta.isPdf || meta.isTextPreviewable) && (
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '6px 10px', fontSize: 12.5 }}
                onClick={openInNewTab}
                title="Open in new tab"
              >
                <ExternalLink size={14} />
                Open
              </button>
            )}
            <button
              type="button"
              className="btn"
              style={{ padding: '6px 12px', fontSize: 12.5 }}
              onClick={() => downloadDocument(doc)}
            >
              <Download size={14} />
              Download
            </button>
            <button type="button" className="modal-close" onClick={onClose} aria-label="Close preview">
              ✕
            </button>
          </div>
        </div>

        <div className="modal-body" style={{ padding: 16 }}>
          {meta.isImage && (
            <div style={{ textAlign: 'center' }}>
              <img
                src={doc.dataUrl}
                alt={doc.name || 'Uploaded picture'}
                style={{ maxWidth: '100%', maxHeight: '72vh', borderRadius: 8 }}
              />
            </div>
          )}

          {meta.isPdf && (
            <div>
              {blobUrl ? (
                <iframe
                  src={blobUrl}
                  title={doc.name || 'PDF Preview'}
                  style={{
                    width: '100%',
                    height: '70vh',
                    border: '1px solid var(--bd)',
                    borderRadius: 8,
                    background: '#f8fafc',
                  }}
                />
              ) : (
                <div className="empty">PDF preview unavailable. Use Download to open this file.</div>
              )}
            </div>
          )}

          {meta.isTextPreviewable && (
            <pre
              style={{
                margin: 0,
                padding: 14,
                background: '#f8fafc',
                border: '1px solid var(--bd)',
                borderRadius: 8,
                maxHeight: '68vh',
                overflow: 'auto',
                fontSize: 12.5,
                lineHeight: 1.5,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
              }}
            >
              {textPreview || 'Empty file.'}
            </pre>
          )}

          {!meta.isImage && !meta.isPdf && !meta.isTextPreviewable && (
            <div
              style={{
                textAlign: 'center',
                padding: '32px 20px',
                border: '1px dashed var(--bd-strong)',
                borderRadius: 12,
                background: '#f8fafc',
              }}
            >
              <div
                style={{
                  width: 60,
                  height: 60,
                  margin: '0 auto 12px',
                  borderRadius: 14,
                  background: meta.bg,
                  border: `1px solid ${meta.border}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <DocIcon kind={meta.kind} size={30} color={meta.color} />
              </div>
              <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4, wordBreak: 'break-word' }}>
                {doc.name || 'Uploaded Document'}
              </div>
              <div className="note" style={{ fontSize: 13, marginBottom: 16 }}>
                {meta.label} file{sizeLabel ? ` · ${sizeLabel}` : ''} · Click below to download and open in your app.
              </div>
              <button type="button" className="btn" onClick={() => downloadDocument(doc)}>
                <Download size={15} />
                Download {meta.label} File
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
