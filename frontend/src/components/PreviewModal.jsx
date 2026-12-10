import React, { useEffect, useState } from 'react';
import { X, Download, ShieldCheck } from 'lucide-react';
import api from '../api/client';

export default function PreviewModal({ file, onClose, onDownload }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [textContent, setTextContent] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let createdUrl = null;

    async function loadPreview() {
      try {
        setLoading(true);
        const res = await api.get(`/files/${file.id}/preview`, { responseType: 'blob' });
        if (!active) return;

        if (file.mimeType.startsWith('text/')) {
          const text = await res.data.text();
          setTextContent(text);
        } else {
          createdUrl = URL.createObjectURL(res.data);
          setBlobUrl(createdUrl);
        }
      } catch (err) {
        if (active) {
          setError(err.response?.data?.error || 'Không thể giải mã và xem trước tập tin này.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadPreview();
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [file]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="modal-title">{file.name}</span>
            {file.encrypted && (
              <span className="badge badge-green">
                <ShieldCheck size={12} /> AES-256-GCM
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary" onClick={() => onDownload(file)}>
              <Download size={16} /> Tải xuống
            </button>
            <button className="btn btn-ghost" onClick={onClose}>
              <X size={20} />
            </button>
          </div>
        </div>

        {loading && <div className="empty-state">Đang giải mã AES-256-GCM và tải bản xem trước...</div>}
        {error && <div className="alert alert-error">{error}</div>}

        {!loading && !error && file.mimeType.startsWith('image/') && blobUrl && (
          <div style={{ textAlign: 'center', background: '#0f172a', borderRadius: 12, padding: 16 }}>
            <img
              src={blobUrl}
              alt={file.name}
              style={{ maxWidth: '100%', maxHeight: '65vh', borderRadius: 8, objectFit: 'contain' }}
            />
          </div>
        )}

        {!loading && !error && file.mimeType === 'application/pdf' && blobUrl && (
          <iframe
            src={blobUrl}
            title={file.name}
            style={{ width: '100%', height: '68vh', border: '1px solid var(--border)', borderRadius: 8 }}
          />
        )}

        {!loading && !error && textContent !== null && (
          <pre
            style={{
              background: '#0f172a',
              color: '#e2e8f0',
              padding: 16,
              borderRadius: 10,
              maxHeight: '65vh',
              overflow: 'auto',
              fontSize: 13,
            }}
          >
            {textContent}
          </pre>
        )}
      </div>
    </div>
  );
}
