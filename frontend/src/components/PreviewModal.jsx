import React, { useEffect, useState } from 'react';
import { X, Download, ShieldCheck, Sparkles, History, RotateCcw } from 'lucide-react';
import api, { getAccessToken } from '../api/client';
import { formatBytes, formatDate } from '../utils/format';

export default function PreviewModal({ file, onClose, onDownload, onUpdated }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [textContent, setTextContent] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const [aiResult, setAiResult] = useState(
    file.aiSummary || (file.tags && file.tags.length > 0)
      ? { tags: file.tags || [], description: file.description || '', summary: file.aiSummary || '' }
      : null
  );
  const [aiLoading, setAiLoading] = useState(false);

  const [versions, setVersions] = useState([]);
  const [showVersions, setShowVersions] = useState(false);

  const isVideo = file.mimeType?.startsWith('video/');
  const isAudio = file.mimeType?.startsWith('audio/');
  const streamUrl = `/api/files/${file.id}/stream?token=${encodeURIComponent(getAccessToken() || '')}`;

  useEffect(() => {
    let active = true;
    let createdUrl = null;

    if (isVideo || isAudio) {
      setLoading(false);
      return undefined;
    }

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

  const handleAnalyzeAI = async () => {
    setAiLoading(true);
    try {
      const { data } = await api.post(`/ai/analyze/${file.id}`);
      setAiResult(data.analysis);
      onUpdated?.();
    } catch (err) {
      setError(err.response?.data?.error || 'Không thể phân tích AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleLoadVersions = async () => {
    if (showVersions) {
      setShowVersions(false);
      return;
    }
    try {
      const { data } = await api.get(`/files/${file.id}/versions`);
      setVersions(data.versions || []);
      setShowVersions(true);
    } catch (err) {
      setError(err.response?.data?.error || 'Không thể tải lịch sử phiên bản.');
    }
  };

  const handleRestoreVersion = async (verNum) => {
    try {
      await api.post(`/files/${file.id}/versions/${verNum}/restore`);
      onUpdated?.();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Không thể khôi phục phiên bản.');
    }
  };

  const canDownloadFile = ['owner', 'edit', 'download', 'public'].includes(file.access);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="modal-title">{file.name}</span>
            {file.encrypted && (
              <span className="badge badge-green">
                <ShieldCheck size={12} /> AES-256-GCM
              </span>
            )}
            <span className="badge badge-blue">v{file.version || 1}</span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-secondary" style={{ fontSize: 12 }} onClick={handleAnalyzeAI} disabled={aiLoading}>
              <Sparkles size={14} /> {aiLoading ? 'AI đang phân tích...' : 'Phân tích AI'}
            </button>
            <button className="btn btn-secondary" style={{ fontSize: 12 }} onClick={handleLoadVersions}>
              <History size={14} /> Phiên bản
            </button>
            {canDownloadFile && (
              <button className="btn btn-secondary" style={{ fontSize: 12 }} onClick={() => onDownload(file)}>
                <Download size={14} /> Tải xuống
              </button>
            )}
            <button className="btn btn-ghost" onClick={onClose}>
              <X size={20} />
            </button>
          </div>
        </div>

        {aiResult && (
          <div style={{ marginBottom: 12, padding: 12, borderRadius: 10, background: '#eff6ff', border: '1px solid #bfdbfe', fontSize: 13 }}>
            <div style={{ fontWeight: 600, color: '#1d4ed8', marginBottom: 4 }}>
              <Sparkles size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Gợi ý từ Trợ lý AI {aiResult.provider ? `(${aiResult.provider})` : ''}
            </div>
            {aiResult.summary && <div style={{ marginBottom: 6 }}>{aiResult.summary}</div>}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(aiResult.tags || []).map((t) => (
                <span key={t} className="badge badge-blue">#{t}</span>
              ))}
            </div>
          </div>
        )}

        {showVersions && (
          <div style={{ marginBottom: 12, padding: 12, borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)', fontSize: 13 }}>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>Lịch sử phiên bản (hiện tại: v{file.version || 1})</div>
            {versions.length === 0 ? (
              <div style={{ color: 'var(--text-muted)' }}>Chưa có phiên bản cũ. Tải đè file cùng tên để tạo phiên bản mới.</div>
            ) : (
              versions.map((v) => (
                <div key={v.versionNumber} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0' }}>
                  <span>v{v.versionNumber} — {formatBytes(v.size)} ({formatDate(v.uploadedAt)})</span>
                  {file.access === 'owner' && (
                    <button className="btn btn-secondary" style={{ padding: '3px 8px', fontSize: 12 }} onClick={() => handleRestoreVersion(v.versionNumber)}>
                      <RotateCcw size={12} /> Khôi phục
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {loading && <div className="empty-state">Đang giải mã AES-256-GCM và tải bản xem trước...</div>}
        {error && <div className="alert alert-error">{error}</div>}

        {!loading && !error && isVideo && (
          <div style={{ background: '#0f172a', borderRadius: 12, padding: 12, textAlign: 'center' }}>
            <video
              controls
              preload="metadata"
              src={streamUrl}
              style={{ width: '100%', maxHeight: '62vh', borderRadius: 8 }}
            />
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 6 }}>
              Phát trực tiếp qua HTTP Range Request (206 Partial Content) — tua mượt tức thì
            </div>
          </div>
        )}

        {!loading && !error && isAudio && (
          <div style={{ padding: 20, textAlign: 'center', background: 'var(--bg)', borderRadius: 12 }}>
            <audio controls src={streamUrl} style={{ width: '100%' }} />
          </div>
        )}

        {!loading && !error && file.mimeType.startsWith('image/') && blobUrl && (
          <div style={{ textAlign: 'center', background: '#0f172a', borderRadius: 12, padding: 16 }}>
            <img
              src={blobUrl}
              alt={file.name}
              style={{ maxWidth: '100%', maxHeight: '62vh', borderRadius: 8, objectFit: 'contain' }}
            />
          </div>
        )}

        {!loading && !error && file.mimeType === 'application/pdf' && blobUrl && (
          <iframe
            src={blobUrl}
            title={file.name}
            style={{ width: '100%', height: '65vh', border: '1px solid var(--border)', borderRadius: 8 }}
          />
        )}

        {!loading && !error && textContent !== null && (
          <pre
            style={{
              background: '#0f172a',
              color: '#e2e8f0',
              padding: 16,
              borderRadius: 10,
              maxHeight: '62vh',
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
