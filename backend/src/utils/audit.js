const AuditLog = require('../models/AuditLog');

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

async function logAudit(req, { user = null, userEmail = null, action, resourceType = 'system', resourceId = null, status = 'success', details = '' }) {
  try {
    await AuditLog.create({
      user: user?._id || user?.id || (typeof user === 'string' ? user : null) || req.user?._id || null,
      userEmail: userEmail || user?.email || req.user?.email || 'anonymous',
      action,
      resourceType,
      resourceId: resourceId ? String(resourceId) : null,
      status,
      details,
      ipAddress: getClientIp(req),
      userAgent: (req.headers['user-agent'] || '').slice(0, 250),
    });
  } catch (err) {
    console.error('[AuditLog] Failed to write audit log:', err.message);
  }
}

module.exports = { logAudit, getClientIp };
