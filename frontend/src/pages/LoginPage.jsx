import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Cloud, ShieldCheck, Lock, KeyRound } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const navigate = useNavigate();
  const { loginSuccess } = useAuth();

  const [mode, setMode] = useState('login'); // login | 2fa | forgot | reset
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tempToken, setTempToken] = useState(null);
  const [twoFactorMethod, setTwoFactorMethod] = useState('email');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', { email, password });
      if (data.requires2FA) {
        setTempToken(data.tempToken);
        setTwoFactorMethod(data.method || 'email');
        setInfo(data.demoOtp ? `${data.message} (Mã Demo: ${data.demoOtp})` : data.message);
        setMode('2fa');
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

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email });
      setInfo(data.demoOtp ? `${data.message} (Mã Demo: ${data.demoOtp})` : data.message);
      setMode('reset');
    } catch (err) {
      setError(err.response?.data?.error || 'Không thể gửi mã OTP khôi phục.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/reset-password', { email, otp: otpCode, newPassword });
      setInfo(data.message);
      setOtpCode('');
      setNewPassword('');
      setMode('login');
    } catch (err) {
      setError(err.response?.data?.error || 'Đặt lại mật khẩu thất bại.');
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
          Lưu trữ & Streaming Video mã hóa AES-256-GCM
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {info && <div className="alert alert-success">{info}</div>}

        {mode === 'login' && (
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

            <div style={{ marginTop: 10, textAlign: 'right' }}>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ fontSize: 12, padding: '2px 4px', color: 'var(--primary)' }}
                onClick={() => {
                  setError('');
                  setInfo('');
                  setMode('forgot');
                }}
              >
                Quên mật khẩu?
              </button>
            </div>
          </form>
        )}

        {mode === '2fa' && (
          <form onSubmit={handleVerify2FA}>
            <div className="form-group">
              <label className="form-label">
                <ShieldCheck size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Mã OTP 6 chữ số ({twoFactorMethod === 'email' ? 'Email OTP' : 'TOTP Authenticator'})
              </label>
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
                setMode('login');
                setTempToken(null);
                setOtpCode('');
                setError('');
                setInfo('');
              }}
            >
              Quay lại đăng nhập
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgotPassword}>
            <div className="form-group">
              <label className="form-label">Nhập email để nhận mã OTP đặt lại mật khẩu</label>
              <input
                type="email"
                className="form-input"
                placeholder="alice@securecloud.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
              <KeyRound size={16} /> {loading ? 'Đang gửi OTP...' : 'Gửi mã OTP qua Email'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-full"
              style={{ marginTop: 8 }}
              onClick={() => { setMode('login'); setError(''); setInfo(''); }}
            >
              Quay lại đăng nhập
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleResetPassword}>
            <div className="form-group">
              <label className="form-label">Mã OTP 6 chữ số</label>
              <input
                type="text"
                className="form-input"
                maxLength={6}
                placeholder="123456"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Mật khẩu mới (tối thiểu 8 ký tự)</label>
              <input
                type="password"
                className="form-input"
                minLength={8}
                placeholder="••••••••"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
              {loading ? 'Đang cập nhật...' : 'Đặt lại mật khẩu'}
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
          <strong>Tài khoản Demo:</strong>
          <div>Admin: <code>admin@securecloud.local</code> / <code>Admin@123456</code></div>
          <div>User A: <code>alice@securecloud.local</code> / <code>User@123456</code></div>
          <div>User B: <code>bob@securecloud.local</code> / <code>User@123456</code></div>
        </div>
      </div>
    </div>
  );
}
