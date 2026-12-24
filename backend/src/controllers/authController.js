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
const {
  hashToken,
  encryptSecret,
  decryptSecret,
  timingSafeEqualStr,
  generateOtp6,
  generateSecureToken,
} = require('../utils/crypto');
const { revokeToken } = require('../utils/tokenBlacklist');
const { sendOtpEmail } = require('../utils/mailer');
const { createCaptchaChallenge, verifyCaptchaChallenge } = require('../utils/captcha');
const { CSRF_COOKIE_NAME } = require('../middleware/security');
const { logAudit, getClientIp } = require('../utils/audit');

const REFRESH_COOKIE_NAME = 'sc_refresh_token';
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const ACCOUNT_LOCK_DURATION_MS = 5 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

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
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function setCsrfCookie(res) {
  const csrfToken = generateSecureToken(24);
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false, // Readable by frontend JS for Double-Submit Cookie header
    secure: env.isProd,
    sameSite: 'strict',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  return csrfToken;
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
  const csrfToken = setCsrfCookie(res);
  return { accessToken, csrfToken, user: user.toSafeJSON() };
}

exports.getCsrfToken = (req, res) => {
  const csrfToken = setCsrfCookie(res);
  res.json({ csrfToken });
};

exports.getCaptchaChallenge = (req, res) => {
  const challenge = createCaptchaChallenge();
  res.json(challenge);
};

exports.verifyCaptcha = (req, res) => {
  const { token, x } = req.body || {};
  const result = verifyCaptchaChallenge(token, x, { consume: false });
  if (!result.valid) {
    return res.status(400).json({ valid: false, error: result.reason });
  }
  res.json({ valid: true });
};

exports.register = async (req, res, next) => {
  try {
    const { name, email, password, captchaToken, captchaX } = req.body;

    if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Dữ liệu đăng ký không hợp lệ.' });
    }

    // Verify Jigsaw Slider Captcha (HMAC-SHA256)
    const captchaCheck = verifyCaptchaChallenge(captchaToken, captchaX, { consume: true });
    if (!captchaCheck.valid) {
      await logAudit(req, {
        userEmail: email,
        action: 'CAPTCHA_FAILED',
        resourceType: 'captcha',
        status: 'blocked',
        details: `Đăng ký bị chặn do Captcha: ${captchaCheck.reason}`,
      });
      return res.status(400).json({ error: captchaCheck.reason, code: 'CAPTCHA_INVALID' });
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
      details: `Đăng ký tài khoản mới (đã vượt qua Jigsaw Captcha): ${user.email}`,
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

    // 2FA Step: Email OTP (Brevo HTTP API) or TOTP Authenticator
    if (user.twoFactorEnabled) {
      const method = user.twoFactorMethod || (user.twoFactorSecret ? 'totp' : 'email');
      const tempToken = signTemp2FAToken(user);

      if (method === 'email') {
        const otp = generateOtp6();
        user.emailOtpHash = hashToken(otp);
        user.emailOtpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
        user.emailOtpAttempts = 0;
        await user.save();

        const mailRes = await sendOtpEmail({
          toEmail: user.email,
          toName: user.name,
          subject: '[SecureCloud Drive] Mã OTP đăng nhập 2FA',
          otp,
          purpose: 'Đăng nhập 2FA qua Email',
        });

        await logAudit(req, {
          user,
          action: 'TWO_FACTOR_OTP_SENT',
          resourceType: 'auth',
          status: 'success',
          details: `Đã gửi mã OTP 6 chữ số (provider=${mailRes.provider}).`,
        });

        return res.json({
          requires2FA: true,
          method: 'email',
          tempToken,
          demoMode: mailRes.demoMode,
          ...(mailRes.demoMode ? { demoOtp: otp } : {}),
          message: mailRes.demoMode
            ? 'Chế độ Demo (chưa gắn BREVO_API_KEY): dùng mã OTP hiển thị để hoàn tất đăng nhập.'
            : 'Đã gửi mã OTP 6 chữ số tới email của bạn (hết hạn sau 5 phút).',
        });
      }

      return res.json({
        requires2FA: true,
        method: 'totp',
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
    if (!user || !user.twoFactorEnabled) {
      return res.status(401).json({ error: 'Không thể xác thực 2FA cho tài khoản này.' });
    }

    const method = user.twoFactorMethod || (user.twoFactorSecret ? 'totp' : 'email');
    const cleanCode = code.trim();

    if (method === 'email') {
      if (!user.emailOtpHash || !user.emailOtpExpiresAt || user.emailOtpExpiresAt.getTime() < Date.now()) {
        user.emailOtpHash = null;
        user.emailOtpExpiresAt = null;
        await user.save();
        return res.status(401).json({ error: 'Mã OTP Email đã hết hạn. Vui lòng đăng nhập lại để nhận mã mới.' });
      }

      if ((user.emailOtpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
        user.emailOtpHash = null;
        user.emailOtpExpiresAt = null;
        await user.save();
        return res.status(429).json({ error: 'Bạn đã nhập sai OTP quá 5 lần. Mã đã bị hủy.' });
      }

      const providedHash = hashToken(cleanCode);
      const isValid = timingSafeEqualStr(providedHash, user.emailOtpHash);
      if (!isValid) {
        user.emailOtpAttempts = (user.emailOtpAttempts || 0) + 1;
        await user.save();
        await logAudit(req, {
          user,
          action: 'TWO_FACTOR_FAILED',
          resourceType: 'auth',
          status: 'failure',
          details: `Nhập sai mã OTP Email (lần ${user.emailOtpAttempts}/${MAX_OTP_ATTEMPTS}).`,
        });
        return res.status(401).json({
          error: `Mã OTP không chính xác (còn ${Math.max(0, MAX_OTP_ATTEMPTS - user.emailOtpAttempts)} lần thử).`,
        });
      }

      // Single-use: clear OTP immediately
      user.emailOtpHash = null;
      user.emailOtpExpiresAt = null;
      user.emailOtpAttempts = 0;
    } else {
      const secret = decryptSecret(user.twoFactorSecret);
      if (!secret || !authenticator.check(cleanCode, secret)) {
        await logAudit(req, {
          user,
          action: 'TWO_FACTOR_FAILED',
          resourceType: 'auth',
          status: 'failure',
          details: 'Nhập sai mã 2FA TOTP khi đăng nhập.',
        });
        return res.status(401).json({ error: 'Mã xác thực 2FA không chính xác.' });
      }
    }

    const session = await issueSession(req, res, user);
    await logAudit(req, {
      user,
      action: 'USER_LOGIN_2FA',
      resourceType: 'auth',
      resourceId: user._id,
      status: 'success',
      details: `Đăng nhập thành công với xác thực 2 lớp (2FA ${method.toUpperCase()}).`,
    });

    res.json(session);
  } catch (err) {
    next(err);
  }
};

exports.toggleEmail2FA = async (req, res, next) => {
  try {
    const { enabled, password } = req.body;
    if (typeof enabled !== 'boolean') {
      return res.status(400).json({ error: 'Thiếu trạng thái bật/tắt 2FA.' });
    }
    if (!enabled) {
      if (typeof password !== 'string') {
        return res.status(400).json({ error: 'Vui lòng nhập mật khẩu để tắt 2FA.' });
      }
      const ok = await bcrypt.compare(password, req.user.passwordHash);
      if (!ok) {
        return res.status(401).json({ error: 'Mật khẩu không chính xác.' });
      }
    }

    req.user.twoFactorEnabled = enabled;
    req.user.twoFactorMethod = 'email';
    if (!enabled) {
      req.user.emailOtpHash = null;
      req.user.emailOtpExpiresAt = null;
      req.user.emailOtpAttempts = 0;
    }
    await req.user.save();

    await logAudit(req, {
      user: req.user,
      action: enabled ? 'TWO_FACTOR_ENABLED' : 'TWO_FACTOR_DISABLED',
      resourceType: 'auth',
      status: 'success',
      details: enabled ? 'Kích hoạt 2FA Email OTP.' : 'Tắt 2FA Email OTP.',
    });

    res.json({
      message: enabled ? 'Đã bật xác thực 2FA qua Email OTP.' : 'Đã tắt xác thực 2FA.',
      user: req.user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
};

exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    if (typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({ error: 'Vui lòng nhập địa chỉ email.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail, isActive: true });
    if (!user) {
      // Avoid user enumeration
      return res.json({
        message: 'Nếu email tồn tại trong hệ thống, mã OTP khôi phục mật khẩu đã được gửi.',
      });
    }

    const otp = generateOtp6();
    user.resetOtpHash = hashToken(otp);
    user.resetOtpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    user.resetOtpAttempts = 0;
    await user.save();

    const mailRes = await sendOtpEmail({
      toEmail: user.email,
      toName: user.name,
      subject: '[SecureCloud Drive] Mã OTP đặt lại mật khẩu',
      otp,
      purpose: 'Khôi phục mật khẩu',
    });

    await logAudit(req, {
      user,
      action: 'PASSWORD_RESET_REQUESTED',
      resourceType: 'auth',
      status: 'success',
      details: `Yêu cầu đặt lại mật khẩu (provider=${mailRes.provider}).`,
    });

    res.json({
      message: mailRes.demoMode
        ? 'Chế độ Demo: dùng mã OTP bên dưới để đặt lại mật khẩu (hết hạn sau 10 phút).'
        : 'Mã OTP đặt lại mật khẩu đã được gửi tới email của bạn (hết hạn sau 10 phút).',
      demoMode: mailRes.demoMode,
      ...(mailRes.demoMode ? { demoOtp: otp } : {}),
    });
  } catch (err) {
    next(err);
  }
};

exports.resetPassword = async (req, res, next) => {
  try {
    const { email, otp, newPassword } = req.body;
    if (typeof email !== 'string' || typeof otp !== 'string' || typeof newPassword !== 'string') {
      return res.status(400).json({ error: 'Thiếu email, mã OTP hoặc mật khẩu mới.' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 8 ký tự.' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase(), isActive: true });
    if (!user || !user.resetOtpHash || !user.resetOtpExpiresAt || user.resetOtpExpiresAt.getTime() < Date.now()) {
      return res.status(400).json({ error: 'Mã OTP khôi phục không hợp lệ hoặc đã hết hạn.' });
    }

    if ((user.resetOtpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
      user.resetOtpHash = null;
      user.resetOtpExpiresAt = null;
      await user.save();
      return res.status(429).json({ error: 'Đã nhập sai OTP quá 5 lần. Vui lòng yêu cầu mã mới.' });
    }

    if (!timingSafeEqualStr(hashToken(otp.trim()), user.resetOtpHash)) {
      user.resetOtpAttempts = (user.resetOtpAttempts || 0) + 1;
      await user.save();
      return res.status(400).json({ error: 'Mã OTP không chính xác.' });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.resetOtpHash = null;
    user.resetOtpExpiresAt = null;
    user.resetOtpAttempts = 0;
    user.refreshTokens = [];
    await user.save();

    await logAudit(req, {
      user,
      action: 'PASSWORD_RESET_SUCCESS',
      resourceType: 'auth',
      status: 'success',
      details: 'Đặt lại mật khẩu thành công qua Email OTP.',
    });

    res.json({ message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.' });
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

    // 1. Revoke access JWT via jti blacklist (OWASP #3)
    const authHeader = req.headers.authorization || '';
    const accessToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (accessToken) {
      try {
        const payload = verifyAccessToken(accessToken);
        if (payload.jti) {
          await revokeToken(payload.jti, payload.exp);
        }
        if (!targetUser) {
          targetUser = await User.findById(payload.sub);
        }
      } catch {
        // Ignore already expired/invalid token
      }
    }

    // 2. Revoke refresh cookie token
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
        details: 'Đăng xuất, thu hồi refresh token và đưa JWT (jti) vào Blacklist.',
      });
    } else {
      await logAudit(req, {
        user: null,
        action: 'USER_LOGOUT',
        resourceType: 'auth',
        status: 'success',
        details: 'Đăng xuất, thu hồi refresh token và đưa JWT (jti) vào Blacklist.',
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

    res.json({ secret, otpauthUrl, qrCodeDataUrl });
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
    req.user.twoFactorMethod = 'totp';
    await req.user.save();

    await logAudit(req, {
      user: req.user,
      action: 'TWO_FACTOR_ENABLED',
      resourceType: 'auth',
      status: 'success',
      details: 'Người dùng đã kích hoạt xác thực 2FA TOTP.',
    });

    res.json({ message: 'Đã bật xác thực 2FA TOTP thành công.', user: req.user.toSafeJSON() });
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
    req.user.emailOtpHash = null;
    req.user.emailOtpExpiresAt = null;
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
