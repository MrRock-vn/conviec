const User = require('../models/User');
const { verifyAccessToken } = require('../utils/jwt');
const { logAudit } = require('../utils/audit');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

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

    const user = await User.findById(payload.sub);
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Tài khoản không tồn tại hoặc đã bị vô hiệu hóa.' });
    }

    req.user = user;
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
