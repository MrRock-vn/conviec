const fs = require('fs/promises');
const path = require('path');
const env = require('../../config/env');

function assertSafeStorageKey(storageKey) {
  if (!storageKey || typeof storageKey !== 'string') {
    throw new Error('Invalid storageKey');
  }
  const safeKey = path.basename(storageKey);
  if (safeKey !== storageKey || !/^[a-f0-9-]+\.enc$/i.test(safeKey)) {
    throw new Error('Invalid storageKey');
  }
  return safeKey;
}

async function ensureStorageDir() {
  await fs.mkdir(env.uploadDir, { recursive: true });
}

async function saveBlob(storageKey, encryptedBuffer) {
  const safeKey = assertSafeStorageKey(storageKey);
  await ensureStorageDir();
  const targetPath = path.join(env.uploadDir, safeKey);
  await fs.writeFile(targetPath, encryptedBuffer);
  return {
    storageProvider: 'local',
    storageFileId: null,
  };
}

async function readBlob(storageKey) {
  const safeKey = assertSafeStorageKey(storageKey);
  const filePath = path.join(env.uploadDir, safeKey);
  return fs.readFile(filePath);
}

async function deleteBlob(storageKey) {
  if (!storageKey) return;
  const safeKey = path.basename(storageKey);
  if (safeKey !== storageKey || !/^[a-f0-9-]+\.enc$/i.test(safeKey)) return;
  const filePath = path.join(env.uploadDir, safeKey);
  try {
    await fs.unlink(filePath);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

async function checkHealth() {
  try {
    await ensureStorageDir();
    return {
      ok: true,
      provider: 'local',
      label: env.storageLabel,
      directory: env.uploadDir,
    };
  } catch (err) {
    return {
      ok: false,
      provider: 'local',
      label: env.storageLabel,
      error: err.message,
    };
  }
}

module.exports = {
  saveBlob,
  readBlob,
  deleteBlob,
  checkHealth,
};
