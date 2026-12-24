const fs = require('fs');
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const {
  helmetMiddleware,
  corsMiddleware,
  generalLimiter,
  noSqlInjectionGuard,
  xssSanitizeMiddleware,
} = require('./middleware/security');
const { getActiveProvider } = require('./utils/storage');
const env = require('./config/env');
const errorHandler = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const fileRoutes = require('./routes/fileRoutes');
const shareRoutes = require('./routes/shareRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();
app.disable('x-powered-by');

// Trust Nginx reverse proxy for accurate IP rate-limiting & audit logs
app.set('trust proxy', 1);

// 1. Security Headers & CORS
app.use(helmetMiddleware);
app.use(corsMiddleware);

// 2. Body & Cookie Parsers
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// 3. Global Rate Limit, NoSQL Injection Block, and XSS Sanitization
app.use('/api', generalLimiter);
app.use('/api', noSqlInjectionGuard);
app.use('/api', xssSanitizeMiddleware);

// 4. Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'SecureCloud Drive API',
    encryption: 'AES-256-GCM (Envelope Encryption)',
    storageProvider: getActiveProvider(),
    storageLabel: env.storageLabel,
    timestamp: new Date().toISOString(),
  });
});

// 5. API Routes
app.use('/api/auth', authRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/shares', shareRoutes);
app.use('/api/admin', adminRoutes);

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
