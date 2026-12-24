const crypto = require('crypto');
const env = require('../config/env');
const {
  saveEncryptedBlob,
  readEncryptedBlob,
  deleteEncryptedBlob,
} = require('./storage');

const ALGORITHM = 'aes-256-gcm';

/**
 * Encrypt a short sensitive string (e.g., 2FA TOTP secret) with the Master Key (AES-256-GCM).
 */
function encryptSecret(plaintext) {
  if (!plaintext || typeof plaintext !== 'string') return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, env.masterEncryptionKey, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${authTag.toString('hex')}:${ciphertext.toString('hex')}`;
}

/**
 * Decrypt a sensitive string encrypted with encryptSecret().
 * Preserves backward compatibility with legacy unencrypted secrets.
 */
function decryptSecret(serialized) {
  if (!serialized || typeof serialized !== 'string') return null;
  if (!serialized.startsWith('v1:')) {
    return serialized;
  }
  const parts = serialized.split(':');
  if (parts.length !== 4) {
    throw new Error('Invalid encrypted secret format');
  }
  const [, ivHex, authTagHex, cipherHex] = parts;
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    env.masterEncryptionKey,
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, 'hex')),
    decipher.final(),
  ]);
  return plain.toString('utf8');
}

/**
 * Envelope Encryption (AES-256-GCM):
 * 1. Generate a unique 32-byte Data Encryption Key (DEK) per file.
 * 2. Encrypt file content with DEK + random 12-byte IV -> ciphertext + authTag.
 * 3. Encrypt (wrap) DEK with MASTER_ENCRYPTION_KEY (KEK) + random 12-byte IV.
 * 4. Persist only ciphertext to configured storage driver (Google Drive or local disk) under a random UUID filename.
 */
async function encryptAndSaveFile(plainBuffer) {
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

  // 4. Write encrypted blob to storage backend (Google Drive or local)
  const storageKey = `${crypto.randomUUID()}.enc`;
  const storageResult = await saveEncryptedBlob(storageKey, encryptedContent);

  return {
    storageKey,
    storageProvider: storageResult.storageProvider,
    storageFileId: storageResult.storageFileId,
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
 * Decrypt an encrypted file from storage using its Envelope Encryption metadata.
 * Throws FILE_INTEGRITY_VIOLATION if ciphertext, authTag, or SHA-256 has been tampered with.
 */
async function readAndDecryptFile(fileOrStorageKey, legacyEncryption = null) {
  const descriptor =
    typeof fileOrStorageKey === 'string'
      ? {
          storageKey: fileOrStorageKey,
          storageProvider: 'local',
          storageFileId: null,
          encryption: legacyEncryption,
          sha256: null,
        }
      : fileOrStorageKey;

  const { storageKey, storageProvider, storageFileId, encryption, sha256 } = descriptor;
  const encryptedContent = await readEncryptedBlob({
    storageKey,
    storageProvider,
    storageFileId,
  });

  try {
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

    // 3. Verify SHA-256 integrity if stored (OWASP A08)
    if (sha256) {
      const actualHash = crypto.createHash('sha256').update(plainBuffer).digest('hex');
      const expectedBuf = Buffer.from(sha256, 'hex');
      const actualBuf = Buffer.from(actualHash, 'hex');
      if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
        const mismatchErr = new Error('SHA-256 integrity check failed');
        mismatchErr.code = 'FILE_INTEGRITY_VIOLATION';
        throw mismatchErr;
      }
    }

    return plainBuffer;
  } catch (err) {
    if (!err.code) {
      err.code = 'FILE_INTEGRITY_VIOLATION';
    }
    throw err;
  }
}

/**
 * Delete encrypted file blob from configured storage backend.
 */
async function deleteEncryptedFile(fileOrStorageKey) {
  if (!fileOrStorageKey) return;
  const descriptor =
    typeof fileOrStorageKey === 'string'
      ? { storageKey: fileOrStorageKey, storageProvider: 'local', storageFileId: null }
      : fileOrStorageKey;
  await deleteEncryptedBlob(descriptor);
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
  encryptSecret,
  decryptSecret,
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
