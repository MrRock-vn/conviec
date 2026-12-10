import React, { useState } from 'react';
import { X, ShieldCheck, ShieldOff } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function TwoFactorModal({ onClose }) {
  const { user, setUser } = useAuth();
  const [qrData, setQrData] = useState(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSetup = async () => {
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/2fa/setup');
      setQrData(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Không thể khởi tạo 2FA.');
    } finally {
      setLoading(false);
    }
  };

  const handleEnable = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/2fa/enable', { code });
      setUser(data.user);
      setMessage('Đã kích hoạt xác thực 2FA TOTP thành công!');
      setQrData(null);
      setCode('');
    } catch (err) {
      setError(err.response?.data?.error || 'Mã OTP không đúng.');
    } finally {
      setLoading(false);
    }
  };

  const handleDisable = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/2fa/disable', { password });
      setUser(data.user);
      setMessage('Đã tắt xác thực 2FA.');
      setPassword('');
    } catch (err) {
      setError(err.response?.data?.error || 'Không thể tắt 2FA.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">Bảo mật 2 lớp (2FA TOTP)</span>
          <button className="btn btn-ghost" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {message && <div className="alert alert-success">{message}</div>}

        {user?.twoFactorEnabled ? (
          <div>
            <div className="alert alert-success">
              <ShieldCheck size={18} />
              Tài khoản của bạn đang được bảo vệ bởi xác thực 2FA (Google Authenticator / Authy).
            </div>
            <form onSubmit={handleDisable}>
              <div className="form-group">
                <label className="form-label">Nhập mật khẩu hiện tại để tắt 2FA</label>
                <input
                  type="password"
                  className="form-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <button className="btn btn-danger btn-full" type="submit" disabled={loading}>
                <ShieldOff size={16} /> Tắt xác thực 2FA
              </button>
            </form>
          </div>
        ) : (
          <div>
            <p style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 16 }}>
              Bật xác thực 2 yếu tố (RFC 6238 TOTP) để bảo vệ tài khoản ngay cả khi bị lộ mật khẩu.
            </p>

            {!qrData ? (
              <button className="btn btn-primary btn-full" onClick={handleSetup} disabled={loading}>
                <ShieldCheck size={16} /> Tạo mã QR kích hoạt 2FA
              </button>
            ) : (
              <div>
                <div style={{ textAlign: 'center', marginBottom: 14 }}>
                  <img
                    src={qrData.qrCodeDataUrl}
                    alt="2FA QR Code"
                    style={{ width: 200, height: 200, border: '1px solid var(--border)', borderRadius: 12 }}
                  />
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
                    Secret thủ công: <code>{qrData.secret}</code>
                  </div>
                </div>
                <form onSubmit={handleEnable}>
                  <div className="form-group">
                    <label className="form-label">Nhập mã 6 chữ số từ ứng dụng Authenticator</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="123456"
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      required
                    />
                  </div>
                  <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
                    Xác nhận & Bật 2FA
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
