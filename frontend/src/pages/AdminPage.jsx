import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, ArrowLeft, Users, Activity, RefreshCw, ShieldAlert, ClipboardCheck, Check, X } from 'lucide-react';
import api from '../api/client';
import { formatBytes, formatDate } from '../utils/format';

export default function AdminPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('users');
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [logStatusFilter, setLogStatusFilter] = useState('');
  const [error, setError] = useState('');

  const loadAll = async () => {
    setError('');
    try {
      const [statsRes, usersRes, logsRes, approvalsRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/users'),
        api.get('/admin/audit-logs', { params: { status: logStatusFilter, limit: 150 } }),
        api.get('/approvals'),
      ]);
      setStats(statsRes.data);
      setUsers(usersRes.data.users || []);
      setLogs(logsRes.data.logs || []);
      setApprovals(approvalsRes.data.requests || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Không thể tải dữ liệu quản trị.');
    }
  };

  const handleReviewApproval = async (reqItem, decision) => {
    const reviewNote =
      decision === 'rejected'
        ? window.prompt('Nhập lý do từ chối:', 'Nội dung chưa phù hợp quy định') || ''
        : window.prompt('Ghi chú phê duyệt (tùy chọn):', 'Đã duyệt') || '';
    try {
      await api.patch(`/approvals/${reqItem._id}/review`, { decision, reviewNote });
      loadAll();
    } catch (err) {
      alert(err.response?.data?.error || 'Không thể xử lý xét duyệt.');
    }
  };

  useEffect(() => {
    loadAll();
  }, [logStatusFilter]);

  const handleToggleActive = async (u) => {
    try {
      await api.patch(`/admin/users/${u.id}`, { isActive: !u.isActive });
      loadAll();
    } catch (err) {
      alert(err.response?.data?.error || 'Không thể cập nhật trạng thái.');
    }
  };

  const handleChangeQuota = async (u) => {
    const currentMB = Math.round(u.storageQuota / (1024 * 1024));
    const val = window.prompt(`Nhập hạn mức dung lượng mới (MB) cho ${u.email}:`, String(currentMB));
    if (!val || isNaN(Number(val))) return;
    try {
      await api.patch(`/admin/users/${u.id}`, { storageQuotaMB: Number(val) });
      loadAll();
    } catch (err) {
      alert(err.response?.data?.error || 'Không thể cập nhật hạn mức.');
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', padding: 24 }}>
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button className="btn btn-secondary" onClick={() => navigate('/')}>
              <ArrowLeft size={16} /> Về Drive
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Shield size={24} color="var(--primary)" />
              <h1 style={{ fontSize: 22, fontWeight: 700 }}>Trang Quản trị & Nhật ký Bảo mật (Admin)</h1>
            </div>
          </div>
          <button className="btn btn-secondary" onClick={loadAll}>
            <RefreshCw size={16} /> Làm mới
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {stats && (
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-label">Tổng người dùng</div>
              <div className="stat-value">{stats.totalUsers}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Tổng tập tin (Mã hóa)</div>
              <div className="stat-value">{stats.totalFiles}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                {stats.storageLabel || (stats.storageProvider === 'gdrive' ? 'Google Drive' : 'Local Vault')} • AES-256-GCM
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Dung lượng đã dùng</div>
              <div className="stat-value">{formatBytes(stats.totalStorageUsed)}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Link công khai hoạt động</div>
              <div className="stat-value">{stats.activeLinks}</div>
            </div>
            <div className="stat-card" style={{ borderColor: '#fecaca', background: '#fef2f2' }}>
              <div className="stat-label" style={{ color: 'var(--danger)' }}>
                <ShieldAlert size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Sự kiện tấn công bị chặn
              </div>
              <div className="stat-value" style={{ color: 'var(--danger)' }}>{stats.blockedEvents}</div>
            </div>
          </div>
        )}

        <div className="content-card" style={{ margin: 0 }}>
          <div className="tabs">
            <button className={`tab-btn ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}>
              <Users size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Quản lý người dùng ({users.length})
            </button>
            <button className={`tab-btn ${tab === 'approvals' ? 'active' : ''}`} onClick={() => setTab('approvals')}>
              <ClipboardCheck size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Xét duyệt ({approvals.filter((a) => a.status === 'pending').length} chờ)
            </button>
            <button className={`tab-btn ${tab === 'logs' ? 'active' : ''}`} onClick={() => setTab('logs')}>
              <Activity size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Audit Log ({logs.length})
            </button>
          </div>

          {tab === 'users' && (
            <table className="file-table">
              <thead>
                <tr>
                  <th>Người dùng</th>
                  <th>Vai trò</th>
                  <th>2FA</th>
                  <th>Dung lượng</th>
                  <th>Trạng thái</th>
                  <th style={{ textAlign: 'right' }}>Quản lý</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{u.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{u.email}</div>
                    </td>
                    <td>
                      <span className={`badge ${u.role === 'admin' ? 'badge-blue' : 'badge-amber'}`}>
                        {u.role.toUpperCase()}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${u.twoFactorEnabled ? 'badge-green' : 'badge-red'}`}>
                        {u.twoFactorEnabled ? 'Đã bật' : 'Tắt'}
                      </span>
                    </td>
                    <td style={{ fontSize: 13 }}>
                      {formatBytes(u.storageUsed)} / {formatBytes(u.storageQuota)}
                    </td>
                    <td>
                      <span className={`badge ${u.isActive ? 'badge-green' : 'badge-red'}`}>
                        {u.isActive ? 'Hoạt động' : 'Đã khóa'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        className="btn btn-secondary"
                        style={{ padding: '5px 10px', fontSize: 12, marginRight: 6 }}
                        onClick={() => handleChangeQuota(u)}
                      >
                        Đổi Quota
                      </button>
                      <button
                        className="btn btn-secondary"
                        style={{ padding: '5px 10px', fontSize: 12 }}
                        onClick={() => handleToggleActive(u)}
                      >
                        {u.isActive ? 'Khóa' : 'Mở khóa'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'approvals' && (
            <table className="file-table">
              <thead>
                <tr>
                  <th>Người gửi</th>
                  <th>Loại</th>
                  <th>Nội dung & Lý do</th>
                  <th>Trạng thái</th>
                  <th style={{ textAlign: 'right' }}>Xét duyệt</th>
                </tr>
              </thead>
              <tbody>
                {approvals.map((r) => (
                  <tr key={r._id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{r.user?.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{r.user?.email}</div>
                    </td>
                    <td>
                      <span className="badge badge-blue">
                        {r.type === 'public_file' ? 'Công khai file' : 'Tăng Quota'}
                      </span>
                    </td>
                    <td style={{ fontSize: 13 }}>
                      <div><strong>{r.type === 'public_file' ? r.file?.name : `${r.requestedQuotaMB} MB`}</strong></div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{r.reason || '—'}</div>
                    </td>
                    <td>
                      <span className={`badge ${r.status === 'approved' ? 'badge-green' : r.status === 'rejected' ? 'badge-red' : 'badge-amber'}`}>
                        {r.status}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {r.status === 'pending' ? (
                        <>
                          <button className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 12, marginRight: 6 }} onClick={() => handleReviewApproval(r, 'approved')}>
                            <Check size={13} /> Duyệt
                          </button>
                          <button className="btn btn-danger" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => handleReviewApproval(r, 'rejected')}>
                            <X size={13} /> Từ chối
                          </button>
                        </>
                      ) : (
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{r.reviewNote || 'Đã xử lý'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'logs' && (
            <div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                {['', 'success', 'failure', 'blocked'].map((st) => (
                  <button
                    key={st || 'all'}
                    className={`btn ${logStatusFilter === st ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ padding: '6px 12px', fontSize: 12 }}
                    onClick={() => setLogStatusFilter(st)}
                  >
                    {st === '' ? 'Tất cả' : st.toUpperCase()}
                  </button>
                ))}
              </div>

              <table className="file-table">
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Người dùng</th>
                    <th>Hành động</th>
                    <th>Trạng thái</th>
                    <th>IP</th>
                    <th>Chi tiết</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log._id}>
                      <td style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{formatDate(log.createdAt)}</td>
                      <td style={{ fontSize: 12 }}>{log.userEmail}</td>
                      <td>
                        <code style={{ fontSize: 12 }}>{log.action}</code>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            log.status === 'success'
                              ? 'badge-green'
                              : log.status === 'blocked'
                              ? 'badge-red'
                              : 'badge-amber'
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{log.ipAddress}</td>
                      <td style={{ fontSize: 12 }}>{log.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
