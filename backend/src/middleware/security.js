const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const env = require('../config/env');
const { findNoSqlInjection, sanitizeObjectStrings } = require('../utils/sanitize');
const { timingSafeEqualStr } = require('../utils/crypto');
const { logAudit } = require('../utils/audit');

const CSRF_COOKIE_NAME = 'sc_csrf_token';

function getAllowedOrigins() {
  const allowed = new Set(
    [
      env.clientUrl,
      ...env.allowedOrigins,
      process.env.RENDER_EXTERNAL_URL,
      'http://localhost:5000',
      'http://localhost',
      'https://localhost',
    ].filter(Boolean)
  );
  if (!env.isProd) {
    allowed.add('http://localhost:5173');
  }
  return Array.from(allowed);
}

const TRYCLOUDFLARE_ORIGIN_REGEX = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)?\.(trycloudflare\.com|lhr\.life)$/;

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (getAllowedOrigins().includes(origin)) return true;
  if (env.allowTryCloudflare && TRYCLOUDFLARE_ORIGIN_REGEX.test(origin)) return true;
  return false;
}

/**
 * Helmet security headers (CSP with ws:/wss: & blob:, HSTS, X-Frame-Options, nosniff, Referrer-Policy)
 */
const helmetMiddleware = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      mediaSrc: ["'self'", 'blob:', 'https:'],
      connectSrc: ["'self'", 'ws:', 'wss:'],
      frameSrc: ["'self'", 'blob:'],
      objectSrc: ["'none'"],
      frameAncestors: ["'self'"],
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  },
  frameguard: { action: 'sameorigin' },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});

function extraSecurityHeaders(req, res, next) {
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  next();
}

/**
 * Strict CORS configuration allowing credentials (httpOnly refresh cookie & CSRF cookie)
 */
const corsMiddleware = cors({
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} not allowed by CORS`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Share-Password', 'X-CSRF-Token', 'Range'],
  exposedHeaders: ['Content-Disposition', 'Content-Range', 'Accept-Ranges', 'ETag'],
});

/**
 * General API rate limiter (DDoS / abuse protection)
 */
const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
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
  skipSuccessfulRequests: true,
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

const SQL_INJECTION_PATTERNS = [
  /(\bUNION\b\s+\bSELECT\b)/i,
  /(['"]\s*\bOR\b\s+['"]?\d+['"]?\s*=\s*['"]?\d+)/i,
  /(;\s*\b(DROP|DELETE|ALTER|TRUNCATE|INSERT|UPDATE)\b\s+)/i,
  /(--\s*$|\/\*[\s\S]*?\*\/)/,
];

function findSqlInjection(value, depth = 0) {
  if (depth > 8 || value == null) return null;
  if (typeof value === 'string') {
    for (const pattern of SQL_INJECTION_PATTERNS) {
      if (pattern.test(value)) return value.slice(0, 60);
    }
    return null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = findSqlInjection(item, depth + 1);
      if (hit) return hit;
    }
  } else if (typeof value === 'object') {
    for (const val of Object.values(value)) {
      const hit = findSqlInjection(val, depth + 1);
      if (hit) return hit;
    }
  }
  return null;
}

/**
 * OWASP #1: NoSQL & SQL Injection Guard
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

    const sqlHit = findSqlInjection(src.data);
    if (sqlHit) {
      await logAudit(req, {
        action: 'SQL_INJECTION_BLOCKED',
        resourceType: 'security',
        status: 'blocked',
        details: `Phát hiện payload SQL Injection trong ${src.name}: "${sqlHit}"`,
      });
      return res.status(400).json({
        error: 'Yêu cầu chứa chuỗi truy vấn SQL nguy hiểm (SQL Injection đã bị chặn).',
      });
    }
  }
  next();
}

/**
 * OWASP #2: XSS Sanitization Middleware for JSON request bodies
 */
function xssSanitizeMiddleware(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObjectStrings(req.body);
  }
  next();
}

const postMulterSanitize = [noSqlInjectionGuard, xssSanitizeMiddleware];

/**
 * OWASP #5: CSRF Double-Submit Cookie + Origin Whitelist Protection
 * Applies to state-changing methods when cookies are present or Origin header is cross-site.
 */
async function csrfProtection(req, res, next) {
  const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
  if (safeMethods.includes(req.method)) return next();

  const origin = req.headers.origin;
  if (origin) {
    const hostOrigin = `${req.protocol}://${req.get('host')}`;
    if (!isAllowedOrigin(origin) && origin !== hostOrigin) {
      await logAudit(req, {
        action: 'CSRF_ORIGIN_BLOCKED',
        resourceType: 'security',
        status: 'blocked',
        details: `Chặn yêu cầu từ Origin không hợp lệ: ${origin}`,
      });
      return res.status(403).json({ error: 'Yêu cầu bị từ chối do Origin không hợp lệ (CSRF Protection).' });
    }
  }

  // Enforce Double-Submit Cookie whenever the browser/client carries a CSRF cookie or refresh cookie
  const csrfCookie = req.cookies?.[CSRF_COOKIE_NAME];
  const hasRefreshCookie = Boolean(req.cookies?.sc_refresh_token);
  if (csrfCookie || hasRefreshCookie) {
    // Allow public share link download without CSRF token
    if (req.path.startsWith('/shares/public/')) return next();

    const csrfHeader = req.headers['x-csrf-token'];
    if (!csrfCookie || typeof csrfHeader !== 'string' || !timingSafeEqualStr(csrfCookie, csrfHeader)) {
      await logAudit(req, {
        action: 'CSRF_TOKEN_MISMATCH',
        resourceType: 'security',
        status: 'blocked',
        details: `CSRF Double-Submit token thiếu hoặc không khớp trên ${req.method} ${req.originalUrl}`,
      });
      return res.status(403).json({ error: 'CSRF token không hợp lệ hoặc bị thiếu (403 Forbidden).' });
    }
  }

  next();
}

/**
 * OWASP #8: Block Sensitive Files & System URLs
 */
const SENSITIVE_PATH_PATTERNS = [
  /^\/\.env(\.|$)/i,
  /^\/\.git(\/|$)/i,
  /^\/package(-lock)?\.json$/i,
  /^\/docker-compose\.ya?ml$/i,
  /^\/render\.ya?ml$/i,
  /^\/backend(\/|$)/i,
  /^\/etc\/passwd/i,
  /\.\.[\\/]/,
];

function blockSensitivePaths(req, res, next) {
  let decodedPath = req.path;
  try {
    decodedPath = decodeURIComponent(req.path);
  } catch {
    return res.status(400).json({ error: 'Đường dẫn không hợp lệ.' });
  }

  if (SENSITIVE_PATH_PATTERNS.some((re) => re.test(decodedPath))) {
    logAudit(req, {
      action: 'SENSITIVE_URL_BLOCKED',
      resourceType: 'security',
      status: 'blocked',
      details: `Chặn truy cập đường dẫn nhạy cảm: ${decodedPath}`,
    });
    return res.status(403).json({ error: 'Truy cập tài nguyên hệ thống bị cấm (403 Forbidden).' });
  }
  next();
}

/**
 * OWASP #9: Enforce HTTPS in production (behind Render/Nginx proxy) + no-store for sensitive routes
 */
function enforceHttpsInProd(req, res, next) {
  if (env.isProd && req.headers['x-forwarded-proto'] === 'http') {
    return res.redirect(301, `https://${req.get('host')}${req.originalUrl}`);
  }
  next();
}

function noStoreSensitiveCache(req, res, next) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
}

/**
 * OWASP #10: Anti-Open Redirect validation
 */
function isSafeRedirectUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return true;
  // Must be a relative path starting with a single '/' (never '//evil.com', 'http://', 'javascript:')
  if (!trimmed.startsWith('/')) return false;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return false;
  if (/[\r\n]/.test(trimmed)) return false;
  return true;
}

async function antiOpenRedirect(req, res, next) {
  const keys = ['redirect', 'next', 'returnUrl', 'return_to', 'redirect_uri'];
  for (const key of keys) {
    const val = req.query?.[key] ?? req.body?.[key];
    if (val !== undefined && val !== null && val !== '' && !isSafeRedirectUrl(String(val))) {
      await logAudit(req, {
        action: 'OPEN_REDIRECT_BLOCKED',
        resourceType: 'security',
        status: 'blocked',
        details: `Chặn Open Redirect qua tham số "${key}": ${String(val).slice(0, 100)}`,
      });
      return res.status(400).json({ error: 'URL chuyển hướng không an toàn (Open Redirect bị chặn).' });
    }
  }
  next();
}

module.exports = {
  CSRF_COOKIE_NAME,
  helmetMiddleware,
  extraSecurityHeaders,
  corsMiddleware,
  generalLimiter,
  registerLimiter,
  sharePasswordLimiter,
  loginLimiter,
  noSqlInjectionGuard,
  xssSanitizeMiddleware,
  postMulterSanitize,
  csrfProtection,
  blockSensitivePaths,
  enforceHttpsInProd,
  noStoreSensitiveCache,
  isSafeRedirectUrl,
  antiOpenRedirect,
};
