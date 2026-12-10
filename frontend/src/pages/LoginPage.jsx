import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Cloud, ShieldCheck, Lock } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const navigate = useNavigate();
  const { loginSuccess } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tempToken, setTempToken] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', { email, password });
      if (data.requires2FA) {
        setTempToken(data.tempToken);
      } else {
        loginSuccess(data.accessToken, data.user);
        navigate('/');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Đăng nhập thất bại.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2FA = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/verify-2fa', { tempToken, code: otpCode });
      loginSuccess(data.accessToken, data.user);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Mã 2FA không hợp lệ.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="auth-logo-icon">
            <Cloud size={24} />
          </div>
          <div>
            <div className="auth-title">SecureCloud Drive</div>
          </div>
        </div>
        <div className="auth-subtitle">
          Nền tảng lưu trữ & chia sẻ tập tin mã hóa AES-256-GCM
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {!tempToken ? (
          <form onSubmit={handleLogin}>
            <div className="form-group">
              <label className="form-label">Email</label>
              <input
                type="email"
                className="form-input"
                placeholder="alice@securecloud.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Mật khẩu</label>
              <input
                type="password"
                className="form-input"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
              <Lock size={16} />
              {loading ? 'Đang xác thực...' : 'Đăng nhập'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify2FA}>
            <div className="alert alert-success">
              <ShieldCheck size={18} />
              Nhập mã xác thực 6 chữ số từ ứng dụng Authenticator của bạn.
            </div>
            <div className="form-group">
              <label className="form-label">Mã OTP (2FA TOTP)</label>
              <input
                type="text"
                className="form-input"
                placeholder="123456"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                required
                autoFocus
              />
            </div>
            <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
              {loading ? 'Đang kiểm tra...' : 'Xác nhận 2FA'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-full"
              style={{ marginTop: 8 }}
              onClick={() => {
                setTempToken(null);
                setOtpCode('');
                setError('');
              }}
            >
              Quay lại đăng nhập
            </button>
          </form>
        )}

        <div style={{ marginTop: 20, textAlign: 'center', fontSize: 13, color: 'var(--text-muted)' }}>
          Chưa có tài khoản?{' '}
          <Link to="/register" style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}>
            Đăng ký ngay
          </Link>
        </div>

        <div
          style={{
            marginTop: 18,
            padding: 12,
            background: 'var(--bg)',
            borderRadius: 10,
            fontSize: 12,
            color: 'var(--text-muted)',
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: 4, color: 'var(--text)' }}>Tài khoản Demo:</div>
          <div>Admin: <code>admin@securecloud.local</code> / <code>Admin@123456</code></div>
          <div>User A: <code>alice@securecloud.local</code> / <code>User@123456</code></div>
          <div>User B: <code>bob@securecloud.local</code> / <code>User@123456</code></div>
        </div>
      </div>
    </div>
  );
}
