require('dotenv').config();
const path = require('path');

const MASTER_KEY_HEX =
  process.env.MASTER_ENCRYPTION_KEY ||
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

if (!/^[0-9a-fA-F]{64}$/.test(MASTER_KEY_HEX)) {
  throw new Error('MASTER_ENCRYPTION_KEY must be a 64-character hex string (32 bytes for AES-256).');
}

module.exports = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/securecloud_drive',
  clientUrl: process.env.CLIENT_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173',
  jwtAccessSecret:
    process.env.JWT_ACCESS_SECRET || 'securecloud_access_secret_key_change_in_prod_2026_!@#',
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET || 'securecloud_refresh_secret_key_change_in_prod_2026_!@#',
  jwtAccessExpires: process.env.JWT_ACCESS_EXPIRES || '15m',
  jwtRefreshExpires: process.env.JWT_REFRESH_EXPIRES || '7d',
  masterEncryptionKey: Buffer.from(MASTER_KEY_HEX, 'hex'),
  hmacSecret:
    process.env.HMAC_SECRET ||
    process.env.JWT_ACCESS_SECRET ||
    'securecloud_hmac_secret_key_change_in_prod_2026_!@#',
  uploadDir: path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '../../storage')),
  maxFileSizeBytes: parseInt(process.env.MAX_FILE_SIZE_MB || '50', 10) * 1024 * 1024,
  defaultUserQuotaBytes: parseInt(process.env.DEFAULT_USER_QUOTA_MB || '500', 10) * 1024 * 1024,
  loginRateLimitMax: parseInt(process.env.LOGIN_RATE_LIMIT_MAX || '5', 10),
  loginRateLimitWindowMs: parseInt(process.env.LOGIN_RATE_LIMIT_WINDOW_MS || '60000', 10),
  // Brevo Email HTTP API (port 443, Render Free safe)
  brevoApiKey: process.env.BREVO_API_KEY || '',
  brevoSenderEmail: process.env.BREVO_SENDER_EMAIL || 'noreply@securecloud.local',
  brevoSenderName: process.env.BREVO_SENDER_NAME || 'SecureCloud Drive',
  // Google Gemini AI API
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  // Optional CDN Storage (Cloudinary or Cloudflare R2 / S3)
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || '',
  r2Endpoint: process.env.R2_ENDPOINT || '',
  r2Bucket: process.env.R2_BUCKET || '',
  r2AccessKeyId: process.env.R2_ACCESS_KEY_ID || '',
  r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
  r2PublicUrl: process.env.R2_PUBLIC_URL || '',
};
