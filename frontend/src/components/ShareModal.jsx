import React, { useEffect, useState } from 'react';
import { X, UserPlus, Link2, Trash2, Copy, Check, Lock } from 'lucide-react';
import api from '../api/client';
import { formatDate } from '../utils/format';

export default function ShareModal({ file, onClose }) {
  const [tab, setTab] = useState('users');
  const [shares, setShares] = useState([]);
  const [links, setLinks] = useState([]);
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState('view');
  const [approvalReason, setApprovalReason] = useState('');

  const [password, setPassword] = useState('');
  const [expiresInHours, setExpiresInHours] = useState('24');
  const [maxDownloads, setMaxDownloads] = useState('5');

  const [copiedId, setCopiedId] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadShares = async () => {
    try {
      const { data } = await api.get(`/shares/file/${file.id}`);
      setShares(data.shares || []);
      setLinks(data.links || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Không thể tải danh sách chia sẻ.');
    }
  };

  useEffect(() => {
    loadShares();
  }, [file.id]);

  const handleShareUser = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.post('/shares/user', { fileId: file.id, email, permission });
      setEmail('');
      setMessage('Đã chia sẻ tập tin thành công.');
      loadShares();
    } catch (err) {
      setError(err.response?.data?.error || 'Lỗi khi chia sẻ với người dùng.');
    }
  };

  const handleRevokeShare = async (shareId) => {
    try {
      await api.delete(`/shares/user/${shareId}`);
      loadShares();
    } catch (err) {
      setError(err.response?.data?.error || 'Không thể thu hồi quyền.');
    }
  };

  const handleCreateLink = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.post('/shares/link', {
        fileId: file.id,
        password: password || '',
        expiresInHours: expiresInHours ? Number(expiresInHours) : null,
        maxDownloads: maxDownloads ? Number(maxDownloads) : null,
      });
      setPassword('');
      setMessage('Đã tạo link chia sẻ công khai an toàn.');
      loadShares();
    } catch (err) {
      setError(err.response?.data?.error || 'Lỗi khi tạo link chia sẻ.');
    }
  };

  const handleRevokeLink = async (linkId) => {
    try {
      await api.delete(`/shares/link/${linkId}`);
      loadShares();
    } catch (err) {
      setError(err.response?.data?.error || 'Không thể thu hồi link.');
    }
  };

  const copyLink = (link) => {
    const url = `${window.location.origin}/share/${link.token}${link.signedQuery || ''}`;
    navigator.clipboard.writeText(url);
    setCopiedId(link.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleRequestPublic = async () => {
    setError('');
    setMessage('');
    try {
      await api.post('/approvals', {
        type: 'public_file',
        fileId: file.id,
        reason: approvalReason || 'Đề nghị công khai lên Thư viện chung',
      });
      setApprovalReason('');
      setMessage('Đã gửi yêu cầu công khai lên Quản trị viên xét duyệt.');
    } catch (err) {
      setError(err.response?.data?.error || 'Không thể gửi yêu cầu duyệt.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">Chia sẻ "{file.name}"</span>
          <button className="btn btn-ghost" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="tabs">
          <button
            className={`tab-btn ${tab === 'users' ? 'active' : ''}`}
            onClick={() => setTab('users')}
          >
            <UserPlus size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Người dùng nội bộ
          </button>
          {file.type === 'file' && (
            <button
              className={`tab-btn ${tab === 'links' ? 'active' : ''}`}
              onClick={() => setTab('links')}
            >
              <Link2 size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Link công khai
            </button>
          )}
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {message && <div className="alert alert-success">{message}</div>}

        {tab === 'users' && (
          <div>
            {file.type === 'file' && (
              <div style={{ marginBottom: 14, padding: 10, borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)', display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Lý do công khai lên Thư viện chung..."
                  value={approvalReason}
                  onChange={(e) => setApprovalReason(e.target.value)}
                />
                <button type="button" className="btn btn-secondary" style={{ whiteSpace: 'nowrap', fontSize: 12 }} onClick={handleRequestPublic}>
                  Xin duyệt công khai
                </button>
              </div>
            )}
            <form onSubmit={handleShareUser} style={{ display: 'flex', gap: 8, marginBottom: 18 }}>
              <input
                type="email"
                className="form-input"
                placeholder="Nhập email người nhận (vd: bob@securecloud.local)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <select
                className="form-input"
                style={{ width: 150 }}
                value={permission}
                onChange={(e) => setPermission(e.target.value)}
              >
                <option value="view">View (Chỉ xem)</option>
                <option value="download">Download (Tải)</option>
                <option value="edit">Edit (Chỉnh sửa)</option>
              </select>
              <button className="btn btn-primary" type="submit">
                Chia sẻ
              </button>
            </form>

            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, color: 'var(--text-muted)' }}>
              Danh sách người có quyền truy cập ({shares.length})
            </div>
            {shares.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '12px 0' }}>
                Chưa chia sẻ cho người dùng nào.
              </div>
            ) : (
              shares.map((s) => (
                <div
                  key={s._id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    marginBottom: 8,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{s.sharedWith?.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{s.sharedWith?.email}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className={`badge ${s.permission === 'editor' ? 'badge-blue' : 'badge-amber'}`}>
                      {s.permission === 'editor' ? 'Editor' : 'Viewer'}
                    </span>
                    <button className="btn btn-ghost" onClick={() => handleRevokeShare(s._id)} title="Thu hồi">
                      <Trash2 size={15} color="var(--danger)" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'links' && (
          <div>
            <form onSubmit={handleCreateLink} style={{ marginBottom: 18 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
                <div>
                  <label className="form-label">Thời hạn (giờ, để trống = không giới hạn)</label>
                  <input
                    type="number"
                    min="1"
                    className="form-input"
                    value={expiresInHours}
                    onChange={(e) => setExpiresInHours(e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label">Giới hạn lượt tải</label>
                  <input
                    type="number"
                    min="1"
                    className="form-input"
                    value={maxDownloads}
                    onChange={(e) => setMaxDownloads(e.target.value)}
                  />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Mật khẩu bảo vệ (tùy chọn)</label>
                <input
                  type="password"
                  className="form-input"
                  placeholder="Để trống nếu không yêu cầu mật khẩu"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <button className="btn btn-primary btn-full" type="submit">
                <Link2 size={16} /> Tạo link chia sẻ mới
              </button>
            </form>

            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, color: 'var(--text-muted)' }}>
              Link đang hoạt động ({links.length})
            </div>
            {links.map((l) => (
              <div
                key={l.id}
                style={{
                  padding: '10px 12px',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  marginBottom: 8,
                  fontSize: 13,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <code style={{ fontSize: 12, color: 'var(--primary)', wordBreak: 'break-all' }}>
                    {window.location.origin}/share/{l.token}
                  </code>
                  <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                    <button className="btn btn-secondary" style={{ padding: '5px 10px' }} onClick={() => copyLink(l)}>
                      {copiedId === l.id ? <Check size={14} color="var(--success)" /> : <Copy size={14} />}
                    </button>
                    <button className="btn btn-ghost" onClick={() => handleRevokeLink(l.id)}>
                      <Trash2 size={15} color="var(--danger)" />
                    </button>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 10, marginTop: 6, color: 'var(--text-muted)', fontSize: 12, flexWrap: 'wrap' }}>
                  {l.hasPassword && (
                    <span className="badge badge-green">
                      <Lock size={11} /> Có mật khẩu
                    </span>
                  )}
                  <span>Lượt tải: {l.downloadCount}/{l.maxDownloads || '∞'}</span>
                  <span>Hết hạn: {l.expiresAt ? formatDate(l.expiresAt) : 'Không'}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
