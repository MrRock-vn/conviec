import React, { useState } from 'react';
import { X, UploadCloud, ShieldCheck } from 'lucide-react';
import api from '../api/client';

export default function UploadModal({ parentFolder, onClose, onUploaded }) {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;
    setError('');
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      if (parentFolder) {
        formData.append('parentFolder', parentFolder);
      }
      await api.post('/files/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      onUploaded();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Tải lên thất bại.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">Tải tập tin lên SecureCloud</span>
          <button className="btn btn-ghost" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="alert alert-success" style={{ fontSize: 12 }}>
          <ShieldCheck size={16} />
          Tập tin sẽ được kiểm tra Magic Bytes, làm sạch tên file (XSS) và mã hóa AES-256-GCM trước khi lưu.
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleUpload}>
          <label
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              border: '2px dashed var(--border)',
              borderRadius: 12,
              padding: '32px 16px',
              cursor: 'pointer',
              marginBottom: 16,
              background: 'var(--bg)',
            }}
          >
            <UploadCloud size={36} color="var(--primary)" />
            <div style={{ fontWeight: 600, marginTop: 8 }}>
              {file ? file.name : 'Chọn tập tin từ máy tính'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
              Hỗ trợ: JPG, PNG, GIF, WEBP, PDF, DOCX, XLSX, PPTX, ZIP, TXT, CSV, JSON (tối đa 25MB)
            </div>
            <input
              type="file"
              style={{ display: 'none' }}
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Hủy
            </button>
            <button type="submit" className="btn btn-primary" disabled={!file || uploading}>
              {uploading ? 'Đang mã hóa & tải lên...' : 'Tải lên'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
