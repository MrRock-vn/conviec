import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Cloud, Download, Lock, AlertTriangle, FileText } from 'lucide-react';
import api from '../api/client';
import { formatBytes, formatDate } from '../utils/format';

export default function PublicSharePage() {
  const { token } = useParams();
  const [info, setInfo] = useState(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  const loadInfo = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/shares/public/${token}`);
      setInfo(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Link chia sẻ không hợp lệ hoặc đã hết hạn.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInfo();
  }, [token]);

  const handleDownload = async (e) => {
    e.preventDefault();
    setError('');
    setDownloading(true);
    try {
      const res = await api.post(
        `/shares/public/${token}/download`,
        { password },
        { responseType: 'blob' }
      );
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = info.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      loadInfo();
    } catch (err) {
      // Read JSON error from blob response if needed
      if (err.response?.data instanceof Blob) {
        const text = await err.response.data.text();
        try {
          const parsed = JSON.parse(text);
          setError(parsed.error || 'Tải xuống thất bại.');
        } catch {
          setError('Tải xuống thất bại.');
        }
      } else {
        setError(err.response?.data?.error || 'Tải xuống thất bại.');
      }
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="auth-logo-icon">
            <Cloud size={24} />
          </div>
          <div className="auth-title">SecureCloud Share</div>
        </div>
        <div className="auth-subtitle">Liên kết chia sẻ tập tin được bảo vệ</div>

        {loading ? (
          <div className="empty-state" style={{ padding: 24 }}>Đang kiểm tra liên kết...</div>
        ) : !info ? (
          <div>
            <div className="alert alert-error">
              <AlertTriangle size={18} />
              {error}
            </div>
            <Link to="/login" className="btn btn-secondary btn-full" style={{ textDecoration: 'none' }}>
              Về trang đăng nhập
            </Link>
          </div>
        ) : (
          <form onSubmit={handleDownload}>
            <div
              style={{
                padding: 16,
                background: 'var(--bg)',
                borderRadius: 12,
                border: '1px solid var(--border)',
                marginBottom: 16,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700, fontSize: 16 }}>
                <FileText size={22} color="var(--primary)" />
                <span>{info.fileName}</span>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 8 }}>
                <div>Kích thước: {formatBytes(info.fileSize)}</div>
                <div>Chia sẻ bởi: {info.sharedBy}</div>
                <div>
                  Lượt tải: {info.downloadCount} / {info.maxDownloads || 'Không giới hạn'}
                </div>
                {info.expiresAt && <div>Hết hạn: {formatDate(info.expiresAt)}</div>}
              </div>
            </div>

            {error && <div className="alert alert-error">{error}</div>}

            {info.requiresPassword && (
              <div className="form-group">
                <label className="form-label">
                  <Lock size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  Mật khẩu bảo vệ liên kết
                </label>
                <input
                  type="password"
                  className="form-input"
                  placeholder="Nhập mật khẩu để giải mã và tải xuống"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            )}

            <button className="btn btn-primary btn-full" type="submit" disabled={downloading}>
              <Download size={16} />
              {downloading ? 'Đang giải mã & tải xuống...' : 'Tải tập tin xuống'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
