import React, { useState } from 'react';
import { X, ShieldCheck, ShieldOff, Mail } from 'lucide-react';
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

  const handleEnableEmail2FA = async () => {
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/2fa/email/toggle', { enabled: true });
      setUser(data.user);
      setMessage(data.message);
    } catch (err) {
      setError(err.response?.data?.error || 'Không thể bật 2FA qua Email.');
    } finally {
      setLoading(false);
    }
  };

  const handleSetupTOTP = async () => {
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/2fa/setup');
      setQrData(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Không thể khởi tạo 2FA TOTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleEnableTOTP = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/2fa/enable', { code });
      setUser(data.user);
      setMessage(data.message);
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
          <span className="modal-title">Bảo mật 2 lớp (2FA Email OTP / TOTP)</span>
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
              Tài khoản đang được bảo vệ bởi 2FA ({user.twoFactorMethod === 'totp' ? 'Authenticator TOTP' : 'Email OTP 6 chữ số qua Brevo API'}).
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
            <p style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 14 }}>
              Chọn phương thức xác thực 2 lớp: gửi mã OTP 6 chữ số qua Email (Brevo HTTPS API) hoặc dùng ứng dụng Authenticator (TOTP).
            </p>

            {!qrData ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button className="btn btn-primary btn-full" onClick={handleEnableEmail2FA} disabled={loading}>
                  <Mail size={16} /> Bật 2FA bằng Email OTP (Khuyên dùng)
                </button>
                <button className="btn btn-secondary btn-full" onClick={handleSetupTOTP} disabled={loading}>
                  <ShieldCheck size={16} /> Hoặc bật 2FA bằng mã QR (Authenticator)
                </button>
              </div>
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
                <form onSubmit={handleEnableTOTP}>
                  <div className="form-group">
                    <label className="form-label">Nhập mã 6 chữ số từ ứng dụng Authenticator</label>
                    <input
                      type="text"
                      className="form-input"
                      maxLength={6}
                      placeholder="123456"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      required
                    />
                  </div>
                  <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
                    Kích hoạt 2FA TOTP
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
