const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const DEFAULT_MASTER_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const DEFAULT_JWT_ACCESS = 'securecloud_access_secret_key_change_in_prod_2026_!@#';
const DEFAULT_JWT_REFRESH = 'securecloud_refresh_secret_key_change_in_prod_2026_!@#';

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

const MASTER_KEY_HEX = process.env.MASTER_ENCRYPTION_KEY || DEFAULT_MASTER_KEY;
const jwtAccessSecret = process.env.JWT_ACCESS_SECRET || DEFAULT_JWT_ACCESS;
const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET || DEFAULT_JWT_REFRESH;

if (!/^[0-9a-fA-F]{64}$/.test(MASTER_KEY_HEX)) {
  throw new Error('MASTER_ENCRYPTION_KEY must be a 64-character hex string (32 bytes for AES-256).');
}

if (isProd) {
  if (!process.env.MASTER_ENCRYPTION_KEY || MASTER_KEY_HEX === DEFAULT_MASTER_KEY) {
    throw new Error('Production requires a unique non-default MASTER_ENCRYPTION_KEY.');
  }
  if (!process.env.JWT_ACCESS_SECRET || jwtAccessSecret === DEFAULT_JWT_ACCESS || jwtAccessSecret.length < 32) {
    throw new Error('Production requires a strong non-default JWT_ACCESS_SECRET (>= 32 chars).');
  }
  if (!process.env.JWT_REFRESH_SECRET || jwtRefreshSecret === DEFAULT_JWT_REFRESH || jwtRefreshSecret.length < 32) {
    throw new Error('Production requires a strong non-default JWT_REFRESH_SECRET (>= 32 chars).');
  }
}

const googleDrive = {
  clientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
  clientSecret: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
  refreshToken: (process.env.GOOGLE_REFRESH_TOKEN || '').trim(),
  folderId: (process.env.GOOGLE_DRIVE_FOLDER_ID || '').trim(),
  redirectUri: (process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3333/oauth2callback').trim(),
};

const hasGoogleDriveConfig = Boolean(
  googleDrive.clientId && googleDrive.clientSecret && googleDrive.refreshToken
);

const requestedDriver = (process.env.STORAGE_DRIVER || '').trim().toLowerCase();
const storageDriver =
  requestedDriver === 'gdrive' || requestedDriver === 'local'
    ? requestedDriver
    : hasGoogleDriveConfig
      ? 'gdrive'
      : 'local';

const uploadDir = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '../../storage'));
const storageLabel =
  (process.env.STORAGE_LABEL || '').trim() ||
  (storageDriver === 'gdrive'
    ? 'Google Drive API'
    : /^[zZ]:/.test(uploadDir)
      ? 'Google Drive (Ổ Z:)'
      : 'Local Vault');

const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

module.exports = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv,
  isProd,
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/securecloud_drive',
  clientUrl: process.env.CLIENT_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173',
  allowedOrigins,
  allowTryCloudflare: process.env.ALLOW_TRYCLOUDFLARE === 'true',
  seedDemoUsers: process.env.SEED_DEMO_USERS === 'true',
  jwtAccessSecret,
  jwtRefreshSecret,
  jwtAccessExpires: process.env.JWT_ACCESS_EXPIRES || '15m',
  jwtRefreshExpires: process.env.JWT_REFRESH_EXPIRES || '7d',
  masterEncryptionKey: Buffer.from(MASTER_KEY_HEX, 'hex'),
  uploadDir,
  storageDriver,
  storageLabel,
  googleDrive,
  maxFileSizeBytes: parseInt(process.env.MAX_FILE_SIZE_MB || '25', 10) * 1024 * 1024,
  defaultUserQuotaBytes: parseInt(process.env.DEFAULT_USER_QUOTA_MB || '500', 10) * 1024 * 1024,
  loginRateLimitMax: parseInt(process.env.LOGIN_RATE_LIMIT_MAX || '5', 10),
  loginRateLimitWindowMs: parseInt(process.env.LOGIN_RATE_LIMIT_WINDOW_MS || '60000', 10),
};
