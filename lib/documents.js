export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const MAX_DOCUMENT_DATA_URL_LENGTH = 7_200_000;

const EXT_MIME_MAP = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  odt: 'application/vnd.oasis.opendocument.text',
  rtf: 'application/rtf',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  log: 'text/plain',
  md: 'text/markdown',
  json: 'application/json',
  xml: 'application/xml',
  zip: 'application/zip',
  rar: 'application/vnd.rar',
  '7z': 'application/x-7z-compressed',
};

export function getFileExtension(name = '') {
  const parts = String(name).toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() : '';
}

export function inferMimeFromName(name = '') {
  const ext = getFileExtension(name);
  return EXT_MIME_MAP[ext] || '';
}

export function extractMimeFromDataUrl(dataUrl = '') {
  const m = /^data:([^;,]+)?/i.exec(String(dataUrl));
  return (m?.[1] || '').trim().toLowerCase();
}

export function normalizeTaskDocument(task) {
  if (!task) return null;
  if (task.document && typeof task.document === 'object' && task.document.dataUrl) {
    const dataUrl = task.document.dataUrl;
    const name = task.document.name || 'Uploaded Document';
    const mimeType =
      task.document.mimeType || extractMimeFromDataUrl(dataUrl) || inferMimeFromName(name) || 'application/octet-stream';
    const size = Number(task.document.size) || 0;
    return { dataUrl, name, mimeType, size };
  }
  if (typeof task.image === 'string' && task.image) {
    const mimeType = extractMimeFromDataUrl(task.image) || 'image/jpeg';
    return {
      dataUrl: task.image,
      name: 'Uploaded Picture',
      mimeType,
      size: 0,
    };
  }
  return null;
}

export function getDocumentMeta(doc) {
  if (!doc) {
    return {
      kind: 'file',
      label: 'File',
      color: '#475569',
      bg: '#f1f5f9',
      border: '#cbd5e1',
      isImage: false,
      isPdf: false,
      isTextPreviewable: false,
    };
  }

  const mime = String(doc.mimeType || extractMimeFromDataUrl(doc.dataUrl) || '').toLowerCase();
  const ext = getFileExtension(doc.name);

  const isImage =
    mime.startsWith('image/') ||
    ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg', 'heic', 'avif'].includes(ext);
  if (isImage) {
    return {
      kind: 'image',
      label: ext ? ext.toUpperCase() : 'Image',
      color: '#0369a1',
      bg: '#f0f9ff',
      border: '#bae6fd',
      isImage: true,
      isPdf: false,
      isTextPreviewable: false,
    };
  }

  const isPdf = mime === 'application/pdf' || ext === 'pdf';
  if (isPdf) {
    return {
      kind: 'pdf',
      label: 'PDF',
      color: '#b91c1c',
      bg: '#fef2f2',
      border: '#fecaca',
      isImage: false,
      isPdf: true,
      isTextPreviewable: false,
    };
  }

  const isSpreadsheet =
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    mime === 'text/csv' ||
    ['xlsx', 'xls', 'csv', 'ods'].includes(ext);
  if (isSpreadsheet) {
    return {
      kind: 'spreadsheet',
      label: ext === 'csv' || mime === 'text/csv' ? 'CSV' : 'Excel',
      color: '#15803d',
      bg: '#f0fdf4',
      border: '#bbf7d0',
      isImage: false,
      isPdf: false,
      isTextPreviewable: ext === 'csv' || mime === 'text/csv',
    };
  }

  const isWord =
    mime.includes('wordprocessingml') ||
    mime === 'application/msword' ||
    mime === 'application/rtf' ||
    ['doc', 'docx', 'odt', 'rtf'].includes(ext);
  if (isWord) {
    return {
      kind: 'word',
      label: 'Word',
      color: '#1d4ed8',
      bg: '#eff6ff',
      border: '#bfdbfe',
      isImage: false,
      isPdf: false,
      isTextPreviewable: false,
    };
  }

  const isPresentation =
    mime.includes('presentation') ||
    mime.includes('powerpoint') ||
    ['ppt', 'pptx'].includes(ext);
  if (isPresentation) {
    return {
      kind: 'presentation',
      label: 'PPT',
      color: '#c2410c',
      bg: '#fff7ed',
      border: '#fed7aa',
      isImage: false,
      isPdf: false,
      isTextPreviewable: false,
    };
  }

  const isArchive =
    mime.includes('zip') ||
    mime.includes('rar') ||
    mime.includes('7z') ||
    mime.includes('compressed') ||
    ['zip', 'rar', '7z', 'tar', 'gz'].includes(ext);
  if (isArchive) {
    return {
      kind: 'archive',
      label: ext ? ext.toUpperCase() : 'Archive',
      color: '#7c3aed',
      bg: '#f5f3ff',
      border: '#ddd6fe',
      isImage: false,
      isPdf: false,
      isTextPreviewable: false,
    };
  }

  const isTextPreviewable =
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    ['txt', 'md', 'json', 'log', 'xml', 'yml', 'yaml'].includes(ext);
  if (isTextPreviewable) {
    return {
      kind: 'text',
      label: ext ? ext.toUpperCase() : 'Text',
      color: '#334155',
      bg: '#f8fafc',
      border: '#cbd5e1',
      isImage: false,
      isPdf: false,
      isTextPreviewable: true,
    };
  }

  return {
    kind: 'file',
    label: ext ? ext.toUpperCase() : 'Document',
    color: '#475569',
    bg: '#f1f5f9',
    border: '#cbd5e1',
    isImage: false,
    isPdf: false,
    isTextPreviewable: false,
  };
}

export function formatFileSize(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round((n / 1024) * 10) / 10} KB`;
  return `${Math.round((n / (1024 * 1024)) * 100) / 100} MB`;
}

export function dataUrlToBlob(dataUrl, fallbackMime = 'application/octet-stream') {
  try {
    const commaIdx = String(dataUrl).indexOf(',');
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(0, commaIdx);
    const b64 = dataUrl.slice(commaIdx + 1);
    const mimeMatch = /^data:([^;,]+)/i.exec(header);
    const mimeType = mimeMatch?.[1] || fallbackMime;
    const binary = atob(b64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  } catch {
    return null;
  }
}

export function downloadDocument(doc) {
  if (!doc?.dataUrl) return;
  const blob = dataUrlToBlob(doc.dataUrl, doc.mimeType || 'application/octet-stream');
  const url = blob ? URL.createObjectURL(blob) : doc.dataUrl;
  const a = document.createElement('a');
  a.href = url;
  a.download = doc.name || 'document';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  if (blob) {
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
}

export function decodeTextPreview(dataUrl, maxChars = 60000) {
  try {
    const commaIdx = String(dataUrl).indexOf(',');
    if (commaIdx === -1) return '';
    const b64 = dataUrl.slice(commaIdx + 1);
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    return text.length > maxChars ? `${text.slice(0, maxChars)}\n\n... (truncated for preview)` : text;
  } catch {
    return '';
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function compressRasterImage(rawDataUrl, fileType) {
  const isStandardType = /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(rawDataUrl);
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const maxDim = 1280;
      let { width, height } = img;
      if (isStandardType && width <= maxDim && height <= maxDim && rawDataUrl.length <= 450_000) {
        resolve({ dataUrl: rawDataUrl, mimeType: fileType });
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
        resolve({ dataUrl: rawDataUrl, mimeType: fileType });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const compressed = canvas.toDataURL('image/jpeg', 0.82);
      if (!isStandardType || compressed.length < rawDataUrl.length) {
        resolve({ dataUrl: compressed, mimeType: 'image/jpeg' });
      } else {
        resolve({ dataUrl: rawDataUrl, mimeType: fileType });
      }
    };
    img.onerror = () => resolve({ dataUrl: rawDataUrl, mimeType: fileType });
    img.src = rawDataUrl;
  });
}

export async function prepareDocumentUpload(file) {
  const name = file.name || 'Uploaded Document';
  const rawMime = (file.type || inferMimeFromName(name) || extractMimeFromDataUrl('') || '').toLowerCase();
  const isRasterImage =
    rawMime.startsWith('image/') && rawMime !== 'image/gif' && rawMime !== 'image/svg+xml';

  if (!isRasterImage && file.size > MAX_DOCUMENT_BYTES) {
    throw new Error('Selected document is too large (max 5 MB). Please choose a smaller file.');
  }

  let dataUrl = await readFileAsDataUrl(file);
  let mimeType = rawMime || extractMimeFromDataUrl(dataUrl) || 'application/octet-stream';

  if (isRasterImage) {
    const result = await compressRasterImage(dataUrl, mimeType);
    dataUrl = result.dataUrl;
    mimeType = result.mimeType || mimeType;
  }

  if (dataUrl.length > MAX_DOCUMENT_DATA_URL_LENGTH) {
    throw new Error('Selected file is too large (max 5 MB). Please pick a smaller file.');
  }

  return {
    dataUrl,
    name,
    mimeType,
    size: file.size || 0,
  };
}
