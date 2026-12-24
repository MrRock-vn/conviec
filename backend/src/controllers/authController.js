const bcrypt = require('bcryptjs');
const { authenticator } = require('otplib');
const QRCode = require('qrcode');
const User = require('../models/User');
const env = require('../config/env');
const {
  signAccessToken,
  signRefreshToken,
  signTemp2FAToken,
  verifyAccessToken,
  verifyRefreshToken,
  verifyTemp2FAToken,
} = require('../utils/jwt');
const { hashToken, encryptSecret, decryptSecret } = require('../utils/crypto');
const { logAudit, getClientIp } = require('../utils/audit');

const REFRESH_COOKIE_NAME = 'sc_refresh_token';
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const ACCOUNT_LOCK_DURATION_MS = 5 * 60 * 1000;

function isStrongPassword(password) {
  if (typeof password !== 'string') return false;
  if (password.length < 8 || password.length > 72) return false;
  return (
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'strict',
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'strict',
    path: '/api/auth',
  });
}

async function issueSession(req, res, user) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  // Keep up to 5 active sessions per user
  const tokenHash = hashToken(refreshToken);
  user.refreshTokens = [
    ...user.refreshTokens.slice(-4),
    {
      tokenHash,
      userAgent: (req.headers['user-agent'] || '').slice(0, 200),
      ipAddress: getClientIp(req),
    },
  ];
  await user.save();

  setRefreshCookie(res, refreshToken);
  return { accessToken, user: user.toSafeJSON() };
}

exports.register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Dữ liệu đăng ký không hợp lệ.' });
    }

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Họ tên phải có ít nhất 2 ký tự.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Địa chỉ email không hợp lệ.' });
    }
    if (!isStrongPassword(password)) {
      return res.status(400).json({
        error: 'Mật khẩu phải dài 8–72 ký tự và có đủ chữ hoa, chữ thường, chữ số và ký tự đặc biệt.',
      });
    }

    const existing = await User.findOne({ email: cleanEmail });
    if (existing) {
      return res.status(409).json({ error: 'Email này đã được đăng ký.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name: cleanName,
      email: cleanEmail,
      passwordHash,
      role: 'user',
    });

    const session = await issueSession(req, res, user);
    await logAudit(req, {
      user,
      action: 'USER_REGISTER',
      resourceType: 'auth',
      resourceId: user._id,
      status: 'success',
      details: `Đăng ký tài khoản mới: ${user.email}`,
    });

    res.status(201).json(session);
  } catch (err) {
    next(err);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email và mật khẩu phải là chuỗi ký tự hợp lệ.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      await logAudit(req, {
        userEmail: cleanEmail,
        action: 'USER_LOGIN_FAILED',
        resourceType: 'auth',
        status: 'failure',
        details: 'Email không tồn tại.',
      });
      return res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
    }

    if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
      await logAudit(req, {
        user,
        action: 'ACCOUNT_LOCKED',
        resourceType: 'security',
        status: 'blocked',
        details: 'Tài khoản đang bị tạm khóa do nhập sai mật khẩu quá nhiều lần.',
      });
      return res.status(429).json({
        error: 'Tài khoản tạm thời bị khóa trong 5 phút do đăng nhập sai nhiều lần.',
      });
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      if (user.failedLoginAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
        user.lockUntil = new Date(Date.now() + ACCOUNT_LOCK_DURATION_MS);
        user.failedLoginAttempts = 0;
      }
      await user.save();

      await logAudit(req, {
        user,
        action: 'USER_LOGIN_FAILED',
        resourceType: 'auth',
        status: 'failure',
        details: user.lockUntil ? 'Sai mật khẩu (tài khoản bị tạm khóa 5 phút).' : 'Sai mật khẩu.',
      });
      return res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
    }

    if (!user.isActive) {
      await logAudit(req, {
        user,
        action: 'USER_LOGIN_BLOCKED',
        resourceType: 'auth',
        status: 'blocked',
        details: 'Tài khoản đã bị khóa bởi quản trị viên.',
      });
      return res.status(403).json({ error: 'Tài khoản của bạn đã bị vô hiệu hóa.' });
    }

    if (user.failedLoginAttempts > 0 || user.lockUntil) {
      user.failedLoginAttempts = 0;
      user.lockUntil = null;
    }

    // If 2FA is enabled, return temporary token for TOTP verification
    if (user.twoFactorEnabled) {
      const tempToken = signTemp2FAToken(user);
      return res.json({
        requires2FA: true,
        tempToken,
        message: 'Vui lòng nhập mã xác thực 2FA (6 chữ số) từ ứng dụng Authenticator.',
      });
    }

    const session = await issueSession(req, res, user);
    await logAudit(req, {
      user,
      action: 'USER_LOGIN',
      resourceType: 'auth',
      resourceId: user._id,
      status: 'success',
      details: 'Đăng nhập thành công.',
    });

    res.json(session);
  } catch (err) {
    next(err);
  }
};

exports.verify2FA = async (req, res, next) => {
  try {
    const { tempToken, code } = req.body;
    if (typeof tempToken !== 'string' || typeof code !== 'string') {
      return res.status(400).json({ error: 'Thiếu token tạm hoặc mã OTP.' });
    }

    let payload;
    try {
      payload = verifyTemp2FAToken(tempToken);
    } catch {
      return res.status(401).json({ error: 'Phiên xác thực 2FA đã hết hạn. Vui lòng đăng nhập lại.' });
    }

    const user = await User.findById(payload.sub);
    if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) {
      return res.status(401).json({ error: 'Không thể xác thực 2FA cho tài khoản này.' });
    }

    const secret = decryptSecret(user.twoFactorSecret);
    const isValid = authenticator.check(code.trim(), secret);
    if (!isValid) {
      await logAudit(req, {
        user,
        action: 'TWO_FACTOR_FAILED',
        resourceType: 'auth',
        status: 'failure',
        details: 'Nhập sai mã 2FA TOTP khi đăng nhập.',
      });
      return res.status(401).json({ error: 'Mã xác thực 2FA không chính xác.' });
    }

    const session = await issueSession(req, res, user);
    await logAudit(req, {
      user,
      action: 'USER_LOGIN_2FA',
      resourceType: 'auth',
      resourceId: user._id,
      status: 'success',
      details: 'Đăng nhập thành công với xác thực 2 lớp (2FA TOTP).',
    });

    res.json(session);
  } catch (err) {
    next(err);
  }
};

exports.refresh = async (req, res, next) => {
  try {
    const token = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!token) {
      return res.status(401).json({ error: 'Không tìm thấy refresh token.' });
    }

    let payload;
    try {
      payload = verifyRefreshToken(token);
    } catch {
      await logAudit(req, {
        action: 'REFRESH_TOKEN_INVALID',
        resourceType: 'security',
        status: 'blocked',
        details: 'Refresh token không hợp lệ hoặc đã hết hạn.',
      });
      clearRefreshCookie(res);
      return res.status(401).json({ error: 'Refresh token không hợp lệ hoặc đã hết hạn.' });
    }

    const user = await User.findById(payload.sub);
    if (!user || !user.isActive) {
      clearRefreshCookie(res);
      return res.status(401).json({ error: 'Tài khoản không hợp lệ.' });
    }

    const tokenHash = hashToken(token);
    const exists = user.refreshTokens.some((t) => t.tokenHash === tokenHash);
    if (!exists) {
      // Refresh Token Reuse Detection: revoke all active sessions for this user
      user.refreshTokens = [];
      await user.save();
      await logAudit(req, {
        user,
        action: 'REFRESH_TOKEN_REUSE_DETECTED',
        resourceType: 'security',
        status: 'blocked',
        details: 'Phát hiện sử dụng lại refresh token đã thu hồi -> hủy toàn bộ phiên đăng nhập.',
      });
      clearRefreshCookie(res);
      return res.status(401).json({ error: 'Refresh token đã bị thu hồi.' });
    }

    // Refresh token rotation
    user.refreshTokens = user.refreshTokens.filter((t) => t.tokenHash !== tokenHash);
    const session = await issueSession(req, res, user);
    res.json(session);
  } catch (err) {
    next(err);
  }
};

exports.logout = async (req, res, next) => {
  try {
    let targetUser = req.user || null;
    const token = req.cookies?.[REFRESH_COOKIE_NAME];

    if (token) {
      const tokenHash = hashToken(token);
      if (!targetUser) {
        targetUser = await User.findOne({ 'refreshTokens.tokenHash': tokenHash });
      }
      await User.updateOne(
        { 'refreshTokens.tokenHash': tokenHash },
        { $pull: { refreshTokens: { tokenHash } } }
      );
    }

    if (!targetUser) {
      const authHeader = req.headers.authorization || '';
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
      if (bearer) {
        try {
          const payload = verifyAccessToken(bearer);
          targetUser = await User.findById(payload.sub);
        } catch {
          // ignore expired/invalid bearer during logout
        }
      }
    }

    clearRefreshCookie(res);

    if (targetUser) {
      await logAudit(req, {
        user: targetUser,
        action: 'USER_LOGOUT',
        resourceType: 'auth',
        resourceId: targetUser._id,
        status: 'success',
        details: 'Đăng xuất và thu hồi refresh token.',
      });
    }

    res.json({ message: 'Đăng xuất thành công.' });
  } catch (err) {
    next(err);
  }
};

exports.me = async (req, res) => {
  res.json({ user: req.user.toSafeJSON() });
};

exports.setup2FA = async (req, res, next) => {
  try {
    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(req.user.email, 'SecureCloud Drive', secret);
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);

    req.user.twoFactorTempSecret = encryptSecret(secret);
    await req.user.save();

    res.json({
      secret,
      otpauthUrl,
      qrCodeDataUrl,
    });
  } catch (err) {
    next(err);
  }
};

exports.enable2FA = async (req, res, next) => {
  try {
    const { code } = req.body;
    if (typeof code !== 'string' || !req.user.twoFactorTempSecret) {
      return res.status(400).json({ error: 'Vui lòng tạo mã QR 2FA trước khi kích hoạt.' });
    }

    const tempSecret = decryptSecret(req.user.twoFactorTempSecret);
    const isValid = authenticator.check(code.trim(), tempSecret);
    if (!isValid) {
      await logAudit(req, {
        user: req.user,
        action: 'TWO_FACTOR_ENABLE_FAILED',
        resourceType: 'auth',
        status: 'failure',
        details: 'Nhập sai mã OTP khi kích hoạt 2FA.',
      });
      return res.status(400).json({ error: 'Mã OTP 6 chữ số không chính xác.' });
    }

    req.user.twoFactorSecret = encryptSecret(tempSecret);
    req.user.twoFactorTempSecret = null;
    req.user.twoFactorEnabled = true;
    await req.user.save();

    await logAudit(req, {
      user: req.user,
      action: 'TWO_FACTOR_ENABLED',
      resourceType: 'auth',
      status: 'success',
      details: 'Người dùng đã kích hoạt xác thực 2FA TOTP.',
    });

    res.json({ message: 'Đã bật xác thực 2FA thành công.', user: req.user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
};

exports.disable2FA = async (req, res, next) => {
  try {
    const { password } = req.body;
    if (typeof password !== 'string') {
      return res.status(400).json({ error: 'Vui lòng nhập mật khẩu để tắt 2FA.' });
    }

    const ok = await bcrypt.compare(password, req.user.passwordHash);
    if (!ok) {
      await logAudit(req, {
        user: req.user,
        action: 'TWO_FACTOR_DISABLE_FAILED',
        resourceType: 'auth',
        status: 'failure',
        details: 'Nhập sai mật khẩu khi tắt 2FA.',
      });
      return res.status(401).json({ error: 'Mật khẩu không chính xác.' });
    }

    req.user.twoFactorEnabled = false;
    req.user.twoFactorSecret = null;
    req.user.twoFactorTempSecret = null;
    await req.user.save();

    await logAudit(req, {
      user: req.user,
      action: 'TWO_FACTOR_DISABLED',
      resourceType: 'auth',
      status: 'success',
      details: 'Người dùng đã tắt xác thực 2FA.',
    });

    res.json({ message: 'Đã tắt xác thực 2FA.', user: req.user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
};
