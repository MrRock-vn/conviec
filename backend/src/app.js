const fs = require('fs');
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const {
  helmetMiddleware,
  extraSecurityHeaders,
  corsMiddleware,
  generalLimiter,
  noSqlInjectionGuard,
  xssSanitizeMiddleware,
  csrfProtection,
  blockSensitivePaths,
  enforceHttpsInProd,
  noStoreSensitiveCache,
  antiOpenRedirect,
} = require('./middleware/security');
const { getActiveProvider } = require('./utils/storage');
const env = require('./config/env');
const errorHandler = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const fileRoutes = require('./routes/fileRoutes');
const shareRoutes = require('./routes/shareRoutes');
const adminRoutes = require('./routes/adminRoutes');
const approvalRoutes = require('./routes/approvalRoutes');
const aiRoutes = require('./routes/aiRoutes');

const app = express();

// OWASP #6: Hide Express fingerprint & trust Render/Nginx reverse proxy
app.disable('x-powered-by');
app.set('trust proxy', 1);

// OWASP #9 & #8: Enforce HTTPS in production & block sensitive paths (/.env, /package.json, etc.)
app.use(enforceHttpsInProd);
app.use(blockSensitivePaths);

// 1. Security Headers (Helmet CSP/HSTS/X-Frame-Options/nosniff) & CORS
app.use(helmetMiddleware);
app.use(extraSecurityHeaders);
app.use(corsMiddleware);

// 2. Body & Cookie Parsers
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// 3. Global Rate Limit, OWASP #1 Injection, #2 XSS, #10 Open Redirect, #5 CSRF
app.use('/api', generalLimiter);
app.use('/api', noSqlInjectionGuard);
app.use('/api', xssSanitizeMiddleware);
app.use('/api', antiOpenRedirect);
app.use('/api', csrfProtection);

// 4. Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'SecureCloud Drive API',
    encryption: 'AES-256-GCM (Envelope Encryption)',
    storageProvider: getActiveProvider(),
    storageLabel: env.storageLabel,
    features: ['permissions', 'history', 'range-stream', 'email-2fa', 'jigsaw-captcha', 'approval', 'websocket', 'gemini-ai', 'owasp-10'],
    timestamp: new Date().toISOString(),
  });
});

// 5. API Routes (with Cache-Control: no-store on sensitive auth/admin/approval routes)
app.use('/api/auth', noStoreSensitiveCache, authRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/shares', shareRoutes);
app.use('/api/admin', noStoreSensitiveCache, adminRoutes);
app.use('/api/approvals', noStoreSensitiveCache, approvalRoutes);
app.use('/api/ai', noStoreSensitiveCache, aiRoutes);

// 6. API 404 & Optional SPA Static Hosting (Render single-service deploy)
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint không tồn tại.' });
});

const frontendDistDir = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDistDir)) {
  app.use(express.static(frontendDistDir));
  app.get('*', (req, res) => {
    res.sendFile(path.join(frontendDistDir, 'index.html'));
  });
} else {
  app.use((req, res) => {
    res.status(404).json({ error: 'API endpoint không tồn tại.' });
  });
}

app.use(errorHandler);

module.exports = app;
