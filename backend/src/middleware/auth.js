const User = require('../models/User');
const { verifyAccessToken } = require('../utils/jwt');
const { isTokenRevoked } = require('../utils/tokenBlacklist');
const { logAudit } = require('../utils/audit');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    let token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    // Allow ?token= ONLY for HTML5 <video>/<audio> streaming endpoints
    if (!token && req.method === 'GET' && req.path.endsWith('/stream') && typeof req.query.token === 'string') {
      token = req.query.token.trim();
    }

    if (!token) {
      return res.status(401).json({ error: 'Thiếu token xác thực (Authorization Bearer).' });
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch (err) {
      await logAudit(req, {
        action: 'JWT_VERIFICATION_FAILED',
        resourceType: 'security',
        status: 'blocked',
        details: `Token không hợp lệ hoặc bị giả mạo: ${err.message}`,
      });
      return res.status(401).json({ error: 'Token không hợp lệ hoặc đã hết hạn.' });
    }

    if (payload.jti && (await isTokenRevoked(payload.jti))) {
      await logAudit(req, {
        action: 'JWT_BLACKLISTED',
        resourceType: 'security',
        status: 'blocked',
        details: `Từ chối JWT đã bị thu hồi (jti=${payload.jti}) sau khi logout.`,
      });
      return res.status(401).json({ error: 'Phiên đăng nhập đã kết thúc (Token đã bị thu hồi).' });
    }

    const user = await User.findById(payload.sub);
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Tài khoản không tồn tại hoặc đã bị vô hiệu hóa.' });
    }

    req.user = user;
    req.tokenPayload = payload;
    next();
  } catch (err) {
    next(err);
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    logAudit(req, {
      action: 'ADMIN_ACCESS_DENIED',
      resourceType: 'security',
      status: 'blocked',
      details: `User ${req.user?.email || 'unknown'} attempted admin route ${req.originalUrl}`,
    });
    return res.status(403).json({ error: 'Bạn không có quyền quản trị (Admin) để thực hiện thao tác này.' });
  }
  next();
}

module.exports = {
  authenticate,
  requireAdmin,
};
