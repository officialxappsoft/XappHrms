'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Edit3,
  Eye,
  File,
  FileArchive,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Paperclip,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api, formatDateTime } from '@/lib/shared';
import { formatFileSize, getDocumentMeta, prepareDocumentUpload } from '@/lib/documents';
import { toast } from '@/lib/toast';
import DocumentAttachment from '@/components/DocumentAttachment';
import DocumentPreviewModal from '@/components/DocumentPreviewModal';

function DocKindIcon({ kind, size = 15, color }) {
  if (kind === 'image') return <ImageIcon size={size} color={color} />;
  if (kind === 'spreadsheet') return <FileSpreadsheet size={size} color={color} />;
  if (kind === 'archive') return <FileArchive size={size} color={color} />;
  if (kind === 'pdf' || kind === 'word' || kind === 'text' || kind === 'presentation') {
    return <FileText size={size} color={color} />;
  }
  return <File size={size} color={color} />;
}

export default function SharedDocuments({ currentUser }) {
  const canManage = currentUser?.role === 'owner' || currentUser?.role === 'admin';

  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  const [previewDoc, setPreviewDoc] = useState(null);
  const [loadingDocId, setLoadingDocId] = useState('');

  // Upload modal (Owner/Admin only)
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [docProcessing, setDocProcessing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadName, setUploadName] = useState('');
  const [uploadDoc, setUploadDoc] = useState(null);
  const fileInputRef = useRef(null);

  // Rename modal (Owner/Admin only)
  const [renamingDoc, setRenamingDoc] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [savingRename, setSavingRename] = useState(false);

  async function loadDocuments() {
    setLoading(true);
    setErr('');
    try {
      const data = await api('/documents');
      setDocuments(Array.isArray(data?.documents) ? data.documents : []);
    } catch (e) {
      setErr(e.message || 'Failed to load shared documents.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDocuments();
  }, []);

  async function handleViewDocument(doc) {
    if (!doc?.id || loadingDocId) return;
    setErr('');
    setLoadingDocId(doc.id);
    try {
      const fullDoc = await api(`/documents/${doc.id}`);
      setPreviewDoc(fullDoc);
    } catch (e) {
      const msg = e.message || 'Could not load document preview.';
      setErr(msg);
      toast.error(msg, 'Preview Failed');
    } finally {
      setLoadingDocId('');
    }
  }

  function handleDownloadDocument(doc) {
    if (!doc?.id) return;
    toast.info(`Downloading "${doc.name}"...`, 'Download Started');
    window.location.href = `/api/documents/${doc.id}/download`;
  }

  async function handleFilePick(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    setDocProcessing(true);
    try {
      const prepared = await prepareDocumentUpload(file);
      setUploadDoc(prepared);
      if (!uploadName.trim()) {
        setUploadName(prepared.name);
      } else {
        setUploadName(prepared.name);
      }
      toast.info(`Selected "${prepared.name}"`, 'Document Ready');
    } catch (ex) {
      const msg = ex.message || 'Could not process selected file.';
      setErr(msg);
      toast.error(msg, 'File Error');
      e.target.value = '';
    } finally {
      setDocProcessing(false);
    }
  }

  function closeUploadModal() {
    setShowUploadModal(false);
    setUploadDoc(null);
    setUploadName('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleUploadSubmit(e) {
    e.preventDefault();
    if (!canManage || !uploadDoc || uploading) return;
    setErr('');
    setUploading(true);
    try {
      const created = await api('/documents', {
        method: 'POST',
        body: {
          name: uploadName.trim() || uploadDoc.name,
          document: {
            ...uploadDoc,
            name: uploadName.trim() || uploadDoc.name,
          },
        },
      });
      setDocuments((prev) => [created, ...prev]);
      closeUploadModal();
      toast.success(`Shared "${created.name}" with all employees.`, 'Document Shared');
    } catch (ex) {
      const msg = ex.message || 'Failed to share document.';
      setErr(msg);
      toast.error(msg, 'Upload Failed');
    } finally {
      setUploading(false);
    }
  }

  function openRenameModal(doc) {
    setRenamingDoc(doc);
    setRenameValue(doc.name || '');
  }

  async function handleRenameSubmit(e) {
    e.preventDefault();
    if (!canManage || !renamingDoc || !renameValue.trim() || savingRename) return;
    setSavingRename(true);
    setErr('');
    try {
      const updated = await api(`/documents/${renamingDoc.id}`, {
        method: 'PATCH',
        body: { name: renameValue.trim() },
      });
      setDocuments((prev) => prev.map((d) => (d.id === renamingDoc.id ? updated : d)));
      setRenamingDoc(null);
      setRenameValue('');
      toast.success('Document name updated.');
    } catch (ex) {
      const msg = ex.message || 'Could not rename document.';
      setErr(msg);
      toast.error(msg);
    } finally {
      setSavingRename(false);
    }
  }

  async function handleDeleteDocument(doc) {
    if (!canManage || !doc?.id) return;
    if (!confirm(`Remove "${doc.name}" from Shared Documents?`)) return;
    setErr('');
    try {
      await api(`/documents/${doc.id}`, { method: 'DELETE' });
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
      toast.info(`Removed "${doc.name}".`);
    } catch (ex) {
      const msg = ex.message || 'Could not delete document.';
      setErr(msg);
      toast.error(msg);
    }
  }

  const enrichedDocs = useMemo(() => {
    return documents.map((doc) => ({
      ...doc,
      meta: getDocumentMeta(doc),
    }));
  }, [documents]);

  const filteredDocs = useMemo(() => {
    const q = search.toLowerCase().trim();
    return enrichedDocs.filter((doc) => {
      if (typeFilter !== 'all') {
        if (typeFilter === 'other') {
          if (['image', 'pdf', 'spreadsheet', 'word'].includes(doc.meta.kind)) return false;
        } else if (doc.meta.kind !== typeFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        doc.name.toLowerCase().includes(q) ||
        (doc.uploadedByName || '').toLowerCase().includes(q) ||
        (doc.meta.label || '').toLowerCase().includes(q)
      );
    });
  }, [enrichedDocs, search, typeFilter]);

  const stats = useMemo(() => {
    const total = enrichedDocs.length;
    const images = enrichedDocs.filter((d) => d.meta.kind === 'image').length;
    const files = total - images;
    const contributors = new Set(
      enrichedDocs.map((d) => d.uploadedBy?.id || d.uploadedByName).filter(Boolean)
    ).size;
    return { total, images, files, contributors };
  }, [enrichedDocs]);

  return (
    <div className="wrap">
      <div className="page-head">
        <div>
          <h1>Shared Documents</h1>
          <div className="note">
            View and download all shared company and team documents.
          </div>
        </div>
        <div className="row">
          <button
            type="button"
            className="btn-secondary"
            onClick={loadDocuments}
            disabled={loading}
            title="Refresh documents list"
          >
            <RefreshCw size={15} />
            Refresh
          </button>
          {canManage && (
            <button
              type="button"
              className="btn"
              onClick={() => setShowUploadModal(true)}
            >
              <Upload size={15} />
              Share Document
            </button>
          )}
        </div>
      </div>

      {err && <div className="warn">{err}</div>}

      {/* Quick KPIs */}
      <div className="grid kpis">
        <div className="card kpi">
          <b>{stats.total}</b>
          <span>Total Shared Documents</span>
        </div>
        <div className="card kpi">
          <b style={{ color: '#2563eb' }}>{stats.files}</b>
          <span>Documents &amp; Files</span>
        </div>
        <div className="card kpi">
          <b style={{ color: '#0369a1' }}>{stats.images}</b>
          <span>Images &amp; Pictures</span>
        </div>
        <div className="card kpi">
          <b style={{ color: '#16a34a' }}>{stats.contributors}</b>
          <span>Contributors</span>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="card">
        <div className="row" style={{ gap: 10 }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
            <Search
              size={15}
              color="var(--mut)"
              style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              className="full"
              placeholder="Search by document name or uploaded by..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: 34 }}
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by document type"
          >
            <option value="all">All Types</option>
            <option value="pdf">PDF</option>
            <option value="image">Images</option>
            <option value="spreadsheet">Spreadsheets</option>
            <option value="word">Word Documents</option>
            <option value="other">Other Files</option>
          </select>
        </div>
      </div>

      {/* Shared Documents List */}
      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <FolderOpen size={18} color="var(--pri)" />
            All Shared Documents ({filteredDocs.length})
          </h2>
          {!canManage && (
            <span className="note" style={{ fontSize: 12.5 }}>
              View &amp; download access enabled for all employees
            </span>
          )}
        </div>

        {loading ? (
          <div className="empty">Loading shared documents...</div>
        ) : !filteredDocs.length ? (
          <div className="empty">
            {documents.length
              ? 'No documents match your search or filter.'
              : 'No shared documents have been uploaded yet.'}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Document Name</th>
                  <th>Uploaded By</th>
                  <th>Upload Date</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredDocs.map((doc) => {
                  const sizeLabel = formatFileSize(doc.size);
                  const isPreviewLoading = loadingDocId === doc.id;
                  return (
                    <tr key={doc.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 200 }}>
                          <span
                            className="badge"
                            style={{
                              color: doc.meta.color,
                              background: doc.meta.bg,
                              borderColor: doc.meta.border,
                              padding: '3px 8px',
                              flexShrink: 0,
                            }}
                          >
                            <DocKindIcon kind={doc.meta.kind} size={13} color={doc.meta.color} />
                            {doc.meta.label}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <button
                              type="button"
                              onClick={() => handleViewDocument(doc)}
                              style={{
                                background: 'none',
                                border: 0,
                                padding: 0,
                                margin: 0,
                                fontWeight: 600,
                                color: 'var(--tx)',
                                cursor: 'pointer',
                                textAlign: 'left',
                                wordBreak: 'break-word',
                              }}
                              title="Click to view document"
                            >
                              {doc.name}
                            </button>
                            {sizeLabel && (
                              <div className="note" style={{ fontSize: 11.5 }}>
                                {sizeLabel}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <span style={{ fontWeight: 500 }}>{doc.uploadedByName}</span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap', color: 'var(--tx-soft)' }}>
                        {formatDateTime(doc.uploadDate) || doc.date || '—'}
                      </td>
                      <td>
                        <div className="row" style={{ justifyContent: 'flex-end', gap: 6, flexWrap: 'nowrap' }}>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: '5px 10px', fontSize: 12.5 }}
                            onClick={() => handleViewDocument(doc)}
                            disabled={isPreviewLoading}
                            title="View document"
                          >
                            <Eye size={14} />
                            {isPreviewLoading ? 'Loading...' : 'View'}
                          </button>
                          <button
                            type="button"
                            className="btn"
                            style={{ padding: '5px 10px', fontSize: 12.5 }}
                            onClick={() => handleDownloadDocument(doc)}
                            title="Download document"
                          >
                            <Download size={14} />
                            Download
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                className="ghost"
                                onClick={() => openRenameModal(doc)}
                                title="Rename document"
                                aria-label={`Rename ${doc.name}`}
                              >
                                <Edit3 size={14} />
                              </button>
                              <button
                                type="button"
                                className="ghost"
                                onClick={() => handleDeleteDocument(doc)}
                                title="Delete document"
                                aria-label={`Delete ${doc.name}`}
                                style={{ color: '#dc2626' }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Upload / Share Document Modal (Owner / Admin only) */}
      {canManage && showUploadModal && (
        <div className="modal-overlay" onClick={closeUploadModal}>
          <div className="modal-box" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Share New Document</h3>
              <button type="button" className="modal-close" onClick={closeUploadModal} aria-label="Close modal">
                ✕
              </button>
            </div>
            <form onSubmit={handleUploadSubmit} className="modal-body">
              <div style={{ marginBottom: 14 }}>
                <label className="field-label">Select File (max 5 MB)</label>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '9px 14px',
                    border: '1px solid var(--bd-strong)',
                    borderRadius: 8,
                    background: uploadDoc ? 'var(--pri-soft)' : '#ffffff',
                    borderColor: uploadDoc ? 'var(--pri)' : 'var(--bd-strong)',
                    color: uploadDoc ? 'var(--pri)' : 'var(--tx-soft)',
                    cursor: 'pointer',
                    fontSize: 13.5,
                    fontWeight: 500,
                  }}
                >
                  <Paperclip size={15} />
                  <span>{docProcessing ? 'Processing...' : uploadDoc ? 'Change File' : 'Choose Document'}</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    onChange={handleFilePick}
                    style={{ display: 'none' }}
                  />
                </label>
              </div>

              {uploadDoc && (
                <div style={{ marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <DocumentAttachment
                    doc={uploadDoc}
                    onPreview={setPreviewDoc}
                    maxImageWidth={110}
                    maxImageHeight={80}
                  />
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => {
                      setUploadDoc(null);
                      setUploadName('');
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    title="Clear file"
                    style={{ color: '#dc2626', padding: 4 }}
                  >
                    <X size={15} />
                  </button>
                </div>
              )}

              <div style={{ marginBottom: 16 }}>
                <label className="field-label">Document Name</label>
                <input
                  className="full"
                  placeholder="Enter document title or file name..."
                  maxLength={260}
                  value={uploadName}
                  onChange={(e) => setUploadName(e.target.value)}
                  required={Boolean(uploadDoc)}
                />
              </div>

              <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn-secondary" onClick={closeUploadModal}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn"
                  disabled={!uploadDoc || docProcessing || uploading}
                >
                  <Upload size={15} />
                  {uploading ? 'Sharing...' : 'Share Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rename Modal (Owner / Admin only) */}
      {canManage && renamingDoc && (
        <div className="modal-overlay" onClick={() => setRenamingDoc(null)}>
          <div className="modal-box" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Rename Document</h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => setRenamingDoc(null)}
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleRenameSubmit} className="modal-body">
              <div style={{ marginBottom: 16 }}>
                <label className="field-label">Document Name</label>
                <input
                  className="full"
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  maxLength={260}
                  required
                  autoFocus
                />
              </div>
              <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn-secondary" onClick={() => setRenamingDoc(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn" disabled={!renameValue.trim() || savingRename}>
                  {savingRename ? 'Saving...' : 'Save Name'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}
