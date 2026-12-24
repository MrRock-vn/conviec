const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const env = require('../config/env');

const ALGORITHM = 'aes-256-gcm';

/**
 * Ensure the encrypted storage directory exists.
 */
async function ensureStorageDir() {
  await fs.mkdir(env.uploadDir, { recursive: true });
}

/**
 * Envelope Encryption (AES-256-GCM):
 * 1. Generate a unique 32-byte Data Encryption Key (DEK) per file.
 * 2. Encrypt file content with DEK + random 12-byte IV -> ciphertext + authTag.
 * 3. Encrypt (wrap) DEK with MASTER_ENCRYPTION_KEY (KEK) + random 12-byte IV.
 * 4. Save only ciphertext on disk under a random UUID filename (storageKey).
 */
async function encryptAndSaveFile(plainBuffer) {
  await ensureStorageDir();

  const sha256 = crypto.createHash('sha256').update(plainBuffer).digest('hex');

  // 1. Generate per-file DEK
  const dek = crypto.randomBytes(32);

  // 2. Encrypt file data with DEK
  const fileIv = crypto.randomBytes(12);
  const fileCipher = crypto.createCipheriv(ALGORITHM, dek, fileIv);
  const encryptedContent = Buffer.concat([fileCipher.update(plainBuffer), fileCipher.final()]);
  const fileAuthTag = fileCipher.getAuthTag();

  // 3. Wrap DEK with Master Key (KEK)
  const dekIv = crypto.randomBytes(12);
  const dekCipher = crypto.createCipheriv(ALGORITHM, env.masterEncryptionKey, dekIv);
  const encryptedDek = Buffer.concat([dekCipher.update(dek), dekCipher.final()]);
  const dekAuthTag = dekCipher.getAuthTag();

  // 4. Write encrypted blob to random UUID filename
  const storageKey = `${crypto.randomUUID()}.enc`;
  const targetPath = path.join(env.uploadDir, storageKey);
  await fs.writeFile(targetPath, encryptedContent);

  return {
    storageKey,
    sha256,
    encryption: {
      algorithm: ALGORITHM,
      iv: fileIv.toString('hex'),
      authTag: fileAuthTag.toString('hex'),
      encryptedDek: encryptedDek.toString('hex'),
      dekIv: dekIv.toString('hex'),
      dekAuthTag: dekAuthTag.toString('hex'),
    },
  };
}

/**
 * Decrypt an encrypted file from disk using its Envelope Encryption metadata.
 * Throws if ciphertext or authTag has been tampered with (GCM integrity check).
 */
async function readAndDecryptFile(storageKey, encryption) {
  // Defensive path traversal guard: storageKey must be a basename only
  const safeKey = path.basename(storageKey);
  if (safeKey !== storageKey || !/^[a-f0-9-]+\.enc$/i.test(safeKey)) {
    throw new Error('Invalid storageKey');
  }

  const filePath = path.join(env.uploadDir, safeKey);
  const encryptedContent = await fs.readFile(filePath);

  // 1. Unwrap DEK using Master Key
  const dekDecipher = crypto.createDecipheriv(
    ALGORITHM,
    env.masterEncryptionKey,
    Buffer.from(encryption.dekIv, 'hex')
  );
  dekDecipher.setAuthTag(Buffer.from(encryption.dekAuthTag, 'hex'));
  const dek = Buffer.concat([
    dekDecipher.update(Buffer.from(encryption.encryptedDek, 'hex')),
    dekDecipher.final(),
  ]);

  // 2. Decrypt file content using DEK
  const fileDecipher = crypto.createDecipheriv(
    ALGORITHM,
    dek,
    Buffer.from(encryption.iv, 'hex')
  );
  fileDecipher.setAuthTag(Buffer.from(encryption.authTag, 'hex'));
  const plainBuffer = Buffer.concat([
    fileDecipher.update(encryptedContent),
    fileDecipher.final(),
  ]);

  return plainBuffer;
}

/**
 * Delete encrypted file blob from disk.
 */
async function deleteEncryptedFile(storageKey) {
  if (!storageKey) return;
  const safeKey = path.basename(storageKey);
  if (safeKey !== storageKey) return;
  const filePath = path.join(env.uploadDir, safeKey);
  try {
    await fs.unlink(filePath);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signHmac(data) {
  return crypto.createHmac('sha256', env.hmacSecret).update(String(data)).digest('hex');
}

function verifyHmac(data, signature) {
  if (typeof signature !== 'string' || !signature) return false;
  const expected = signHmac(data);
  return timingSafeEqualStr(expected, signature);
}

function generateOtp6() {
  return String(crypto.randomInt(100000, 1000000));
}

function generateSecureToken(bytes = 24) {
  return crypto.randomBytes(bytes).toString('base64url');
}

module.exports = {
  encryptAndSaveFile,
  readAndDecryptFile,
  deleteEncryptedFile,
  hashToken,
  timingSafeEqualStr,
  signHmac,
  verifyHmac,
  generateOtp6,
  generateSecureToken,
};
