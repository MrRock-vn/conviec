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
  File as FileIcon,
  Download,
  Eye,
  Share2,
  Pencil,
  RotateCcw,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatBytes, formatDate, isPreviewable } from '../utils/format';
import UploadModal from '../components/UploadModal';
import ShareModal from '../components/ShareModal';
import PreviewModal from '../components/PreviewModal';
import TwoFactorModal from '../components/TwoFactorModal';

export default function DrivePage() {
  const { user, logout, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [section, setSection] = useState('my-drive'); // my-drive | shared | trash
  const [currentFolder, setCurrentFolder] = useState(null);
  const [breadcrumbs, setBreadcrumbs] = useState([]);
  const [files, setFiles] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [showUpload, setShowUpload] = useState(false);
  const [show2FA, setShow2FA] = useState(false);
  const [shareFile, setShareFile] = useState(null);
  const [previewFile, setPreviewFile] = useState(null);

  const loadFiles = async () => {
    setLoading(true);
    setError('');
    try {
      if (section === 'shared') {
        const { data } = await api.get('/shares/shared-with-me');
        setFiles(data.files || []);
        setBreadcrumbs([]);
      } else {
        const params = {
          trashed: section === 'trash' ? 'true' : 'false',
        };
        if (section === 'my-drive' && currentFolder) {
          params.parentId = currentFolder;
        }
        if (search.trim()) {
          params.search = search.trim();
        }
        const { data } = await api.get('/files', { params });
        setFiles(data.files || []);
        setBreadcrumbs(data.breadcrumbs || []);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Không thể tải danh sách tập tin.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFiles();
  }, [section, currentFolder, search]);

  const handleCreateFolder = async () => {
    const name = window.prompt('Nhập tên thư mục mới:');
    if (!name || !name.trim()) return;
    try {
      await api.post('/files/folders', { name: name.trim(), parentFolder: currentFolder });
      loadFiles();
    } catch (err) {
      alert(err.response?.data?.error || 'Không thể tạo thư mục.');
    }
  };

  const handleRename = async (file) => {
    const name = window.prompt('Nhập tên mới:', file.name);
    if (!name || !name.trim() || name.trim() === file.name) return;
    try {
      await api.patch(`/files/${file.id}/rename`, { name: name.trim() });
      loadFiles();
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
      loadFiles();
    } catch (err) {
      alert(err.response?.data?.error || 'Không thể chuyển vào thùng rác.');
    }
  };

  const handleRestore = async (file) => {
    try {
      await api.post(`/files/${file.id}/restore`);
      loadFiles();
    } catch (err) {
      alert(err.response?.data?.error || 'Không thể khôi phục.');
    }
  };

  const handlePermanentDelete = async (file) => {
    if (!window.confirm(`Xóa vĩnh viễn "${file.name}"? Hành động này không thể hoàn tác.`)) return;
    try {
      await api.delete(`/files/${file.id}`);
      loadFiles();
      refreshUser();
    } catch (err) {
      alert(err.response?.data?.error || 'Không thể xóa vĩnh viễn.');
    }
  };

  const handleEmptyTrash = async () => {
    if (!window.confirm('Dọn sạch toàn bộ thùng rác?')) return;
    try {
      await api.delete('/files/trash/empty');
      loadFiles();
      refreshUser();
    } catch (err) {
      alert(err.response?.data?.error || 'Không thể dọn thùng rác.');
    }
  };

  const renderIcon = (file) => {
    if (file.type === 'folder') return <Folder size={20} color="#f59e0b" fill="#fef3c7" />;
    if (file.mimeType?.startsWith('image/')) return <Image size={20} color="#10b981" />;
    if (file.mimeType === 'application/pdf') return <FileText size={20} color="#ef4444" />;
    return <FileIcon size={20} color="#3b82f6" />;
  };

  const quotaPct = user?.storageQuota
    ? Math.min(100, Math.round((user.storageUsed / user.storageQuota) * 100))
    : 0;

  return (
    <div className="app-shell">
      {/* Sidebar */}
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
          <Plus size={18} /> Tải tập tin lên
        </button>

        <nav>
          <button
            className={`nav-item ${section === 'my-drive' ? 'active' : ''}`}
            onClick={() => {
              setSection('my-drive');
              setCurrentFolder(null);
            }}
          >
            <HardDrive size={18} /> Drive của tôi
          </button>
          <button
            className={`nav-item ${section === 'shared' ? 'active' : ''}`}
            onClick={() => {
              setSection('shared');
              setCurrentFolder(null);
            }}
          >
            <Users size={18} /> Được chia sẻ với tôi
          </button>
          <button
            className={`nav-item ${section === 'trash' ? 'active' : ''}`}
            onClick={() => {
              setSection('trash');
              setCurrentFolder(null);
            }}
          >
            <Trash2 size={18} /> Thùng rác
          </button>
          {user?.role === 'admin' && (
            <button className="nav-item" onClick={() => navigate('/admin')}>
              <Shield size={18} color="var(--primary)" /> Quản trị & Audit Log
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
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {formatBytes(user?.storageUsed)} / {formatBytes(user?.storageQuota)}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-area">
        <header className="topbar">
          <div className="search-box">
            <Search size={17} className="search-icon" />
            <input
              type="text"
              placeholder="Tìm kiếm tập tin trong Drive..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              className="btn btn-secondary"
              style={{ fontSize: 13, padding: '7px 12px' }}
              onClick={() => setShow2FA(true)}
            >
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

        <main className="content-card">
          <div className="toolbar">
            <div className="breadcrumbs">
              {section === 'my-drive' && (
                <>
                  <button className="breadcrumb-btn" onClick={() => setCurrentFolder(null)}>
                    Drive của tôi
                  </button>
                  {breadcrumbs.map((b) => (
                    <React.Fragment key={b.id}>
                      <ChevronRight size={18} color="var(--text-muted)" />
                      <button className="breadcrumb-btn" onClick={() => setCurrentFolder(b.id)}>
                        {b.name}
                      </button>
                    </React.Fragment>
                  ))}
                </>
              )}
              {section === 'shared' && <span>Được chia sẻ với tôi</span>}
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
          ) : files.length === 0 ? (
            <div className="empty-state">
              <Cloud size={44} style={{ opacity: 0.3, marginBottom: 10 }} />
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Chưa có tập tin nào</div>
              <div style={{ fontSize: 13 }}>
                {section === 'my-drive'
                  ? 'Nhấn "Tải lên" để lưu trữ tập tin được mã hóa AES-256-GCM.'
                  : section === 'shared'
                  ? 'Các tập tin người khác chia sẻ cho bạn sẽ hiển thị tại đây.'
                  : 'Thùng rác đang trống.'}
              </div>
            </div>
          ) : (
            <table className="file-table">
              <thead>
                <tr>
                  <th>Tên</th>
                  <th>Bảo mật</th>
                  <th>{section === 'shared' ? 'Người chia sẻ / Quyền' : 'Kích thước'}</th>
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
                          if (file.type === 'folder' && section === 'my-drive') {
                            setCurrentFolder(file.id);
                          } else if (file.type === 'file' && isPreviewable(file.mimeType)) {
                            setPreviewFile(file);
                          }
                        }}
                      >
                        {renderIcon(file)}
                        <span>{file.name}</span>
                      </div>
                    </td>
                    <td>
                      {file.type === 'file' ? (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <span className="badge badge-green">
                            <ShieldCheck size={11} /> AES-256-GCM
                          </span>
                          <span className="badge badge-blue">
                            {file.storageLabel || (file.storageProvider === 'gdrive' ? 'Google Drive' : 'Local Vault')}
                          </span>
                        </div>
                      ) : (
                        <span className="badge badge-blue">Thư mục</span>
                      )}
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 13 }}>
                      {section === 'shared' ? (
                        <div>
                          <div>{file.sharedBy?.email}</div>
                          <span className={`badge ${file.access === 'editor' ? 'badge-blue' : 'badge-amber'}`}>
                            {file.access === 'editor' ? 'Editor' : 'Viewer'}
                          </span>
                        </div>
                      ) : file.type === 'folder' ? (
                        '—'
                      ) : (
                        formatBytes(file.size)
                      )}
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 13 }}>{formatDate(file.updatedAt)}</td>
                    <td>
                      <div className="actions-cell">
                        {section !== 'trash' ? (
                          <>
                            {file.type === 'file' && isPreviewable(file.mimeType) && (
                              <button className="btn btn-ghost" title="Xem trước" onClick={() => setPreviewFile(file)}>
                                <Eye size={16} />
                              </button>
                            )}
                            {file.type === 'file' && (
                              <button className="btn btn-ghost" title="Tải xuống" onClick={() => handleDownload(file)}>
                                <Download size={16} />
                              </button>
                            )}
                            {file.access === 'owner' && (
                              <button className="btn btn-ghost" title="Chia sẻ" onClick={() => setShareFile(file)}>
                                <Share2 size={16} />
                              </button>
                            )}
                            {(file.access === 'owner' || file.access === 'editor') && (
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
                            <button
                              className="btn btn-ghost"
                              title="Xóa vĩnh viễn"
                              onClick={() => handlePermanentDelete(file)}
                            >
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
        <UploadModal
          parentFolder={currentFolder}
          onClose={() => setShowUpload(false)}
          onUploaded={() => {
            loadFiles();
            refreshUser();
          }}
        />
      )}

      {shareFile && <ShareModal file={shareFile} onClose={() => setShareFile(null)} />}

      {previewFile && (
        <PreviewModal file={previewFile} onClose={() => setPreviewFile(null)} onDownload={handleDownload} />
      )}

      {show2FA && <TwoFactorModal onClose={() => setShow2FA(false)} />}
    </div>
  );
}
