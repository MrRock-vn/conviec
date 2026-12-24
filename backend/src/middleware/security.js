const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const env = require('../config/env');
const { findNoSqlInjection, sanitizeObjectStrings } = require('../utils/sanitize');
const { logAudit } = require('../utils/audit');

/**
 * Helmet security headers (CSP, X-Content-Type-Options: nosniff, X-Frame-Options, HSTS)
 */
const helmetMiddleware = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      frameSrc: ["'self'", 'blob:'],
      objectSrc: ["'none'"],
      frameAncestors: ["'self'"],
    },
  },
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});

const TRYCLOUDFLARE_ORIGIN_REGEX = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)?\.(trycloudflare\.com|lhr\.life)$/;

/**
 * Strict CORS configuration allowing credentials (httpOnly refresh cookie)
 */
const corsMiddleware = cors({
  origin: (origin, callback) => {
    const allowed = new Set(
      [env.clientUrl, ...env.allowedOrigins].filter(Boolean)
    );
    if (!env.isProd) {
      allowed.add('http://localhost:5173');
      allowed.add('http://localhost');
      allowed.add('https://localhost');
    }

    if (
      !origin ||
      allowed.has(origin) ||
      (env.allowTryCloudflare && TRYCLOUDFLARE_ORIGIN_REGEX.test(origin))
    ) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} not allowed by CORS`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Share-Password'],
  exposedHeaders: ['Content-Disposition'],
});

/**
 * General API rate limiter (DDoS / abuse protection)
 */
const generalLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Quá nhiều yêu cầu từ IP này. Vui lòng thử lại sau 1 phút.' },
});

/**
 * Registration rate limiter (Anti-spam / mass account creation)
 */
const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Quá nhiều yêu cầu đăng ký từ IP này. Vui lòng thử lại sau ít phút.' },
});

/**
 * Public share password rate limiter (Brute-force protection on share link passwords)
 */
const sharePasswordLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: async (req, res) => {
    await logAudit(req, {
      action: 'SHARE_LINK_RATE_LIMITED',
      resourceType: 'security',
      status: 'blocked',
      details: `IP vượt ngưỡng thử mật khẩu link chia sẻ (${req.params?.token?.slice(0, 8) || 'unknown'}).`,
    });
    res.status(429).json({
      error: 'Quá nhiều lần thử tải hoặc nhập sai mật khẩu link chia sẻ (429 Too Many Requests).',
    });
  },
});

/**
 * Strict login rate limiter (Brute-force protection -> returns 429)
 */
const loginLimiter = rateLimit({
  windowMs: env.loginRateLimitWindowMs,
  max: env.loginRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  handler: async (req, res) => {
    await logAudit(req, {
      userEmail: typeof req.body?.email === 'string' ? req.body.email : 'unknown',
      action: 'LOGIN_RATE_LIMITED',
      resourceType: 'security',
      status: 'blocked',
      details: `IP bị chặn brute-force (429 Too Many Requests) sau khi vượt ngưỡng ${env.loginRateLimitMax} lần/phút.`,
    });
    res.status(429).json({
      error: 'Quá nhiều lần đăng nhập thất bại. Vui lòng thử lại sau ít phút (429 Too Many Requests).',
    });
  },
});

/**
 * NoSQL Injection Guard:
 * Rejects any request containing MongoDB operators ($ne, $gt, $regex, ...) or dot notation in keys.
 * Returns HTTP 400 and writes an AuditLog entry.
 */
async function noSqlInjectionGuard(req, res, next) {
  const sources = [
    { name: 'body', data: req.body },
    { name: 'query', data: req.query },
    { name: 'params', data: req.params },
  ];

  for (const src of sources) {
    const offendingKey = findNoSqlInjection(src.data);
    if (offendingKey) {
      await logAudit(req, {
        action: 'NOSQL_INJECTION_BLOCKED',
        resourceType: 'security',
        status: 'blocked',
        details: `Phát hiện payload NoSQL Injection trong ${src.name} tại khóa "${offendingKey}"`,
      });
      return res.status(400).json({
        error: 'Yêu cầu chứa toán tử truy vấn không hợp lệ (NoSQL Injection đã bị chặn).',
      });
    }
  }
  next();
}

/**
 * XSS Sanitization Middleware for JSON request bodies
 */
function xssSanitizeMiddleware(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObjectStrings(req.body);
  }
  next();
}

const postMulterSanitize = [noSqlInjectionGuard, xssSanitizeMiddleware];

module.exports = {
  helmetMiddleware,
  corsMiddleware,
  generalLimiter,
  registerLimiter,
  sharePasswordLimiter,
  loginLimiter,
  noSqlInjectionGuard,
  xssSanitizeMiddleware,
  postMulterSanitize,
};
