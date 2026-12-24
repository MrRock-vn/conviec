import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Cloud, UserPlus } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import JigsawCaptcha from '../components/JigsawCaptcha';

export default function RegisterPage() {
  const navigate = useNavigate();
  const { loginSuccess } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [captcha, setCaptcha] = useState({ token: '', x: 0 });
  const [captchaKey, setCaptchaKey] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/register', {
        name,
        email,
        password,
        captchaToken: captcha.token,
        captchaX: captcha.x,
      });
      loginSuccess(data.accessToken, data.user);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Đăng ký thất bại.');
      if (err.response?.data?.code === 'CAPTCHA_INVALID') {
        setCaptchaKey((k) => k + 1);
      }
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
          <div className="auth-title">Tạo tài khoản</div>
        </div>
        <div className="auth-subtitle">Bắt đầu lưu trữ an toàn với 500 MB miễn phí</div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Họ và tên</label>
            <input
              type="text"
              className="form-input"
              placeholder="Nguyễn Văn C"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Email</label>
            <input
              type="email"
              className="form-input"
              placeholder="user@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Mật khẩu (8+ ký tự, gồm hoa, thường, số & ký tự đặc biệt)</label>
            <input
              type="password"
              className="form-input"
              placeholder="Ví dụ: Secure@2026"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <JigsawCaptcha key={captchaKey} onChange={setCaptcha} />

          <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
            <UserPlus size={16} />
            {loading ? 'Đang tạo tài khoản...' : 'Đăng ký'}
          </button>
        </form>

        <div style={{ marginTop: 20, textAlign: 'center', fontSize: 13, color: 'var(--text-muted)' }}>
          Đã có tài khoản?{' '}
          <Link to="/login" style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}>
            Đăng nhập
          </Link>
        </div>
      </div>
    </div>
  );
}
