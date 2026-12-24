import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Cloud,
  HardDrive,
  Users,
  Trash2,
  Shield,
  Plus,
  FolderPlus,
  Search,
  LogOut,
  Folder,
  FileText,
  Image,
  Video,
  File as FileIcon,
  Download,
  Eye,
  Share2,
  Pencil,
  RotateCcw,
  ShieldCheck,
  ChevronRight,
  Globe,
  Activity,
  ClipboardCheck,
  Sparkles,
  Bell,
} from 'lucide-react';
import api, { getAccessToken } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatBytes, formatDate, isPreviewable } from '../utils/format';
import UploadModal from '../components/UploadModal';
import ShareModal from '../components/ShareModal';
import PreviewModal from '../components/PreviewModal';
import TwoFactorModal from '../components/TwoFactorModal';

export default function DrivePage() {
  const { user, logout, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [section, setSection] = useState('my-drive'); // my-drive | shared | public | activity | approvals | trash
  const [currentFolder, setCurrentFolder] = useState(null);
  const [breadcrumbs, setBreadcrumbs] = useState([]);
  const [files, setFiles] = useState([]);
  const [activityLogs, setActivityLogs] = useState([]);
  const [myApprovals, setMyApprovals] = useState([]);
  const [search, setSearch] = useState('');
  const [aiAnswer, setAiAnswer] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [toast, setToast] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [showUpload, setShowUpload] = useState(false);
  const [show2FA, setShow2FA] = useState(false);
  const [shareFile, setShareFile] = useState(null);
  const [previewFile, setPreviewFile] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      if (section === 'shared') {
        const { data } = await api.get('/shares/shared-with-me');
        setFiles(data.files || []);
        setBreadcrumbs([]);
      } else if (section === 'public') {
        const { data } = await api.get('/approvals/public-library');
        setFiles(data.files || []);
        setBreadcrumbs([]);
      } else if (section === 'activity') {
        const { data } = await api.get('/files/activity');
        setActivityLogs(data.logs || []);
      } else if (section === 'approvals') {
        const { data } = await api.get('/approvals/mine');
        setMyApprovals(data.requests || []);
      } else {
        const params = { trashed: section === 'trash' ? 'true' : 'false' };
        if (section === 'my-drive' && currentFolder) params.parentId = currentFolder;
        if (search.trim()) params.search = search.trim();
        const { data } = await api.get('/files', { params });
        setFiles(data.files || []);
        setBreadcrumbs(data.breadcrumbs || []);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Không thể tải dữ liệu.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [section, currentFolder, search]);

  // Real-time WebSocket (/ws) with JWT auth
  useEffect(() => {
    const token = getAccessToken();
    if (!token) return undefined;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`);

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type && msg.type !== 'CONNECTED' && msg.message) {
          setToast(msg.message);
          setTimeout(() => setToast(''), 6000);
          loadData();
          refreshUser();
        }
      } catch {
        // Ignore non-JSON frames
      }
    };

    return () => ws.close();
  }, []);

  const handleAiSearch = async () => {
    const q = search.trim() || 'Tổng quan Drive của tôi';
    setAiLoading(true);
    setAiAnswer(null);
    setError('');
    try {
      const { data } = await api.post('/ai/search', { query: q });
      setAiAnswer(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Lỗi tìm kiếm thông minh AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleRequestQuota = async () => {
    const val = window.prompt('Nhập hạn mức dung lượng bạn muốn nâng lên (MB, vd: 1000):', '1000');
    if (!val || isNaN(Number(val))) return;
    const reason = window.prompt('Lý do đề nghị tăng dung lượng:', 'Lưu trữ video bài giảng & tài liệu dự án') || '';
    try {
      await api.post('/approvals', { type: 'quota_upgrade', requestedQuotaMB: Number(val), reason });
      setToast('Đã gửi yêu cầu tăng dung lượng tới Quản trị viên.');
      setTimeout(() => setToast(''), 4000);
      if (section === 'approvals') loadData();
    } catch (err) {
      alert(err.response?.data?.error || 'Không thể gửi yêu cầu.');
    }
  };

  const handleCreateFolder = async () => {
    const name = window.prompt('Nhập tên thư mục mới:');
    if (!name || !name.trim()) return;
    try {
      await api.post('/files/folders', { name: name.trim(), parentFolder: currentFolder });
      loadData();
    } catch (err) {
      alert(err.response?.data?.error || 'Không thể tạo thư mục.');
    }
  };

  const handleRename = async (file) => {
    const name = window.prompt('Nhập tên mới:', file.name);
    if (!name || !name.trim() || name.trim() === file.name) return;
    try {
      await api.patch(`/files/${file.id}/rename`, { name: name.trim() });
      loadData();
    } catch (err) {
      alert(err.response?.data?.error || 'Không thể đổi tên.');
    }
  };

  const handleDownload = async (file) => {
    try {
      const res = await api.get(`/files/${file.id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.response?.data?.error || 'Không thể tải xuống tập tin.');
    }
  };

  const handleTrash = async (file) => {
    try {
      await api.post(`/files/${file.id}/trash`);
      loadData();
    } catch (err) {
      alert(err.response?.data?.error || 'Không thể chuyển vào thùng rác.');
    }
  };

  const handleRestore = async (file) => {
    try {
      await api.post(`/files/${file.id}/restore`);
      loadData();
    } catch (err) {
      alert(err.response?.data?.error || 'Không thể khôi phục.');
    }
  };

  const handlePermanentDelete = async (file) => {
    if (!window.confirm(`Xóa vĩnh viễn "${file.name}"? Hành động này không thể hoàn tác.`)) return;
    try {
      await api.delete(`/files/${file.id}`);
      loadData();
      refreshUser();
    } catch (err) {
      alert(err.response?.data?.error || 'Không thể xóa vĩnh viễn.');
    }
  };

  const handleEmptyTrash = async () => {
    if (!window.confirm('Dọn sạch toàn bộ thùng rác?')) return;
    try {
      await api.delete('/files/trash/empty');
      loadData();
      refreshUser();
    } catch (err) {
      alert(err.response?.data?.error || 'Không thể dọn thùng rác.');
    }
  };

  const renderIcon = (file) => {
    if (file.type === 'folder') return <Folder size={20} color="#f59e0b" fill="#fef3c7" />;
    if (file.mimeType?.startsWith('video/')) return <Video size={20} color="#8b5cf6" />;
    if (file.mimeType?.startsWith('image/')) return <Image size={20} color="#10b981" />;
    if (file.mimeType === 'application/pdf') return <FileText size={20} color="#ef4444" />;
    return <FileIcon size={20} color="#3b82f6" />;
  };

  const quotaPct = user?.storageQuota
    ? Math.min(100, Math.round((user.storageUsed / user.storageQuota) * 100))
    : 0;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="auth-logo-icon" style={{ width: 34, height: 34, borderRadius: 10 }}>
            <Cloud size={20} />
          </div>
          <span>SecureCloud</span>
        </div>

        <button
          className="sidebar-new-btn"
          onClick={() => {
            setSection('my-drive');
            setShowUpload(true);
          }}
        >
          <Plus size={18} /> Tải file / video lên
        </button>

        <nav>
          <button className={`nav-item ${section === 'my-drive' ? 'active' : ''}`} onClick={() => { setSection('my-drive'); setCurrentFolder(null); }}>
            <HardDrive size={18} /> Drive của tôi
          </button>
          <button className={`nav-item ${section === 'shared' ? 'active' : ''}`} onClick={() => { setSection('shared'); setCurrentFolder(null); }}>
            <Users size={18} /> Được chia sẻ với tôi
          </button>
          <button className={`nav-item ${section === 'public' ? 'active' : ''}`} onClick={() => { setSection('public'); setCurrentFolder(null); }}>
            <Globe size={18} /> Thư viện chung
          </button>
          <button className={`nav-item ${section === 'activity' ? 'active' : ''}`} onClick={() => setSection('activity')}>
            <Activity size={18} /> Lịch sử hoạt động
          </button>
          <button className={`nav-item ${section === 'approvals' ? 'active' : ''}`} onClick={() => setSection('approvals')}>
            <ClipboardCheck size={18} /> Yêu cầu xét duyệt
          </button>
          <button className={`nav-item ${section === 'trash' ? 'active' : ''}`} onClick={() => { setSection('trash'); setCurrentFolder(null); }}>
            <Trash2 size={18} /> Thùng rác
          </button>
          {user?.role === 'admin' && (
            <button className="nav-item" onClick={() => navigate('/admin')}>
              <Shield size={18} color="var(--primary)" /> Quản trị & Duyệt
            </button>
          )}
        </nav>

        <div className="storage-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600 }}>
            <span>Bộ nhớ đã dùng</span>
            <span>{quotaPct}%</span>
          </div>
          <div className="storage-bar">
            <div className="storage-bar-fill" style={{ width: `${quotaPct}%` }} />
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
            {formatBytes(user?.storageUsed)} / {formatBytes(user?.storageQuota)}
          </div>
          <button className="btn btn-secondary btn-full" style={{ fontSize: 12, padding: '5px 8px' }} onClick={handleRequestQuota}>
            Xin tăng dung lượng
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div style={{ display: 'flex', gap: 8, flex: 1, maxWidth: 520 }}>
            <div className="search-box" style={{ flex: 1 }}>
              <Search size={17} className="search-icon" />
              <input
                type="text"
                placeholder="Tìm tập tin/video hoặc hỏi Trợ lý AI..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAiSearch()}
              />
            </div>
            <button className="btn btn-secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }} onClick={handleAiSearch} disabled={aiLoading}>
              <Sparkles size={15} color="var(--primary)" /> {aiLoading ? 'AI...' : 'Hỏi AI'}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button className="btn btn-secondary" style={{ fontSize: 13, padding: '7px 12px' }} onClick={() => setShow2FA(true)}>
              <ShieldCheck size={16} color={user?.twoFactorEnabled ? 'var(--success)' : 'var(--text-muted)'} />
              2FA: {user?.twoFactorEnabled ? 'Đã bật' : 'Chưa bật'}
            </button>
            <div style={{ textAlign: 'right', fontSize: 13 }}>
              <div style={{ fontWeight: 600 }}>{user?.name}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{user?.email}</div>
            </div>
            <button className="btn btn-ghost" onClick={logout} title="Đăng xuất">
              <LogOut size={18} />
            </button>
          </div>
        </header>

        {toast && (
          <div className="alert alert-success" style={{ margin: '12px 24px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Bell size={16} /> <strong>Thông báo thời gian thực:</strong> {toast}
          </div>
        )}

        {aiAnswer && (
          <div style={{ margin: '12px 24px 0', padding: 14, borderRadius: 12, background: '#eff6ff', border: '1px solid #bfdbfe', fontSize: 13 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <strong style={{ color: '#1d4ed8' }}>
                <Sparkles size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Trợ lý AI ({aiAnswer.provider}) — Chỉ đọc file bạn có quyền
              </strong>
              <button className="btn btn-ghost" style={{ padding: '0 6px', fontSize: 12 }} onClick={() => setAiAnswer(null)}>Đóng</button>
            </div>
            <div>{aiAnswer.answer}</div>
          </div>
        )}

        <main className="content-card">
          <div className="toolbar">
            <div className="breadcrumbs">
              {section === 'my-drive' && (
                <>
                  <button className="breadcrumb-btn" onClick={() => setCurrentFolder(null)}>Drive của tôi</button>
                  {breadcrumbs.map((b) => (
                    <React.Fragment key={b.id}>
                      <ChevronRight size={18} color="var(--text-muted)" />
                      <button className="breadcrumb-btn" onClick={() => setCurrentFolder(b.id)}>{b.name}</button>
                    </React.Fragment>
                  ))}
                </>
              )}
              {section === 'shared' && <span>Được chia sẻ với tôi</span>}
              {section === 'public' && <span>Thư viện công khai (Đã được Admin duyệt)</span>}
              {section === 'activity' && <span>Lịch sử hoạt động (Audit Log cá nhân)</span>}
              {section === 'approvals' && <span>Yêu cầu xét duyệt của tôi</span>}
              {section === 'trash' && <span>Thùng rác</span>}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {section === 'my-drive' && (
                <>
                  <button className="btn btn-secondary" onClick={handleCreateFolder}>
                    <FolderPlus size={16} /> Thư mục mới
                  </button>
                  <button className="btn btn-primary" onClick={() => setShowUpload(true)}>
                    <Plus size={16} /> Tải lên
                  </button>
                </>
              )}
              {section === 'trash' && files.length > 0 && (
                <button className="btn btn-danger" onClick={handleEmptyTrash}>
                  <Trash2 size={16} /> Dọn sạch thùng rác
                </button>
              )}
            </div>
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          {loading ? (
            <div className="empty-state">Đang tải dữ liệu...</div>
          ) : section === 'activity' ? (
            <table className="file-table">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Hành động</th>
                  <th>Trạng thái</th>
                  <th>IP</th>
                  <th>Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {activityLogs.map((log) => (
                  <tr key={log._id}>
                    <td style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{formatDate(log.createdAt)}</td>
                    <td><code style={{ fontSize: 12 }}>{log.action}</code></td>
                    <td><span className={`badge ${log.status === 'success' ? 'badge-green' : log.status === 'blocked' ? 'badge-red' : 'badge-amber'}`}>{log.status}</span></td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{log.ipAddress}</td>
                    <td style={{ fontSize: 12 }}>{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : section === 'approvals' ? (
            <table className="file-table">
              <thead>
                <tr>
                  <th>Ngày gửi</th>
                  <th>Loại yêu cầu</th>
                  <th>Nội dung</th>
                  <th>Trạng thái</th>
                  <th>Ghi chú Admin</th>
                </tr>
              </thead>
              <tbody>
                {myApprovals.map((r) => (
                  <tr key={r._id}>
                    <td style={{ fontSize: 12 }}>{formatDate(r.createdAt)}</td>
                    <td><span className="badge badge-blue">{r.type === 'public_file' ? 'Công khai file' : 'Tăng Quota'}</span></td>
                    <td style={{ fontSize: 13 }}>{r.type === 'public_file' ? r.file?.name : `${r.requestedQuotaMB} MB`} — {r.reason}</td>
                    <td><span className={`badge ${r.status === 'approved' ? 'badge-green' : r.status === 'rejected' ? 'badge-red' : 'badge-amber'}`}>{r.status}</span></td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{r.reviewNote || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : files.length === 0 ? (
            <div className="empty-state">
              <Cloud size={44} style={{ opacity: 0.3, marginBottom: 10 }} />
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Chưa có tập tin nào</div>
            </div>
          ) : (
            <table className="file-table">
              <thead>
                <tr>
                  <th>Tên</th>
                  <th>Bảo mật / Quyền</th>
                  <th>{section === 'shared' ? 'Người chia sẻ' : 'Kích thước'}</th>
                  <th>Cập nhật</th>
                  <th style={{ textAlign: 'right' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {files.map((file) => (
                  <tr key={file.id}>
                    <td>
                      <div
                        className="file-name-cell"
                        onClick={() => {
                          if (file.type === 'folder' && section === 'my-drive') setCurrentFolder(file.id);
                          else if (file.type === 'file' && isPreviewable(file.mimeType)) setPreviewFile(file);
                        }}
                      >
                        {renderIcon(file)}
                        <div>
                          <div>{file.name}</div>
                          {file.tags?.length > 0 && (
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {file.tags.map((t) => `#${t}`).join(' ')}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      {file.type === 'file' ? (
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          <span className="badge badge-green">
                            <ShieldCheck size={11} /> AES-256-GCM
                          </span>
                          <span className="badge badge-blue">
                            {file.storageLabel || (file.storageProvider === 'gdrive' ? 'Google Drive' : 'Local Vault')}
                          </span>
                          {file.version > 1 && <span className="badge badge-blue">v{file.version}</span>}
                          {section === 'shared' && <span className="badge badge-amber">{file.access}</span>}
                        </div>
                      ) : (
                        <span className="badge badge-blue">Thư mục</span>
                      )}
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 13 }}>
                      {section === 'shared' ? file.sharedBy?.email : file.type === 'folder' ? '—' : formatBytes(file.size)}
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 13 }}>{formatDate(file.updatedAt)}</td>
                    <td>
                      <div className="actions-cell">
                        {section !== 'trash' ? (
                          <>
                            {file.type === 'file' && isPreviewable(file.mimeType) && (
                              <button className="btn btn-ghost" title="Xem / Phát video" onClick={() => setPreviewFile(file)}>
                                <Eye size={16} />
                              </button>
                            )}
                            {file.type === 'file' && ['owner', 'edit', 'download', 'public'].includes(file.access) && (
                              <button className="btn btn-ghost" title="Tải xuống" onClick={() => handleDownload(file)}>
                                <Download size={16} />
                              </button>
                            )}
                            {file.access === 'owner' && (
                              <button className="btn btn-ghost" title="Chia sẻ & Duyệt công khai" onClick={() => setShareFile(file)}>
                                <Share2 size={16} />
                              </button>
                            )}
                            {(file.access === 'owner' || file.access === 'edit') && (
                              <button className="btn btn-ghost" title="Đổi tên" onClick={() => handleRename(file)}>
                                <Pencil size={16} />
                              </button>
                            )}
                            {file.access === 'owner' && (
                              <button className="btn btn-ghost" title="Xóa vào thùng rác" onClick={() => handleTrash(file)}>
                                <Trash2 size={16} color="var(--danger)" />
                              </button>
                            )}
                          </>
                        ) : (
                          <>
                            <button className="btn btn-ghost" title="Khôi phục" onClick={() => handleRestore(file)}>
                              <RotateCcw size={16} color="var(--primary)" />
                            </button>
                            <button className="btn btn-ghost" title="Xóa vĩnh viễn" onClick={() => handlePermanentDelete(file)}>
                              <Trash2 size={16} color="var(--danger)" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </main>
      </div>

      {showUpload && (
        <UploadModal parentFolder={currentFolder} onClose={() => setShowUpload(false)} onUploaded={() => { loadData(); refreshUser(); }} />
      )}
      {shareFile && <ShareModal file={shareFile} onClose={() => setShareFile(null)} />}
      {previewFile && (
        <PreviewModal file={previewFile} onClose={() => setPreviewFile(null)} onDownload={handleDownload} onUpdated={loadData} />
      )}
      {show2FA && <TwoFactorModal onClose={() => setShow2FA(false)} />}
    </div>
  );
}
