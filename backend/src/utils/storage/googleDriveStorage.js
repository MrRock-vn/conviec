const { Readable } = require('stream');
const { google } = require('googleapis');
const env = require('../../config/env');
const { assertSafeOutboundUrl } = require('../ssrfGuard');

const VAULT_FOLDER_NAME = 'SecureCloudDrive_Vault';
let cachedDriveClient = null;
let cachedFolderId = null;

function assertValidDriveFileId(fileId) {
  if (!fileId || typeof fileId !== 'string' || !/^[a-zA-Z0-9_-]{10,128}$/.test(fileId)) {
    throw new Error('Invalid Google Drive fileId');
  }
}

function getDriveClient() {
  // Enforce OWASP A10 SSRF allowlist on Google API endpoints
  assertSafeOutboundUrl('https://www.googleapis.com/drive/v3/files');
  assertSafeOutboundUrl('https://oauth2.googleapis.com/token');

  if (cachedDriveClient) {
    return cachedDriveClient;
  }

  const { clientId, clientSecret, refreshToken, redirectUri } = env.googleDrive;
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      'Google Drive storage is selected, but GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REFRESH_TOKEN are missing.'
    );
  }

  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
  oauth2Client.setCredentials({ refresh_token: refreshToken });

  cachedDriveClient = google.drive({ version: 'v3', auth: oauth2Client });
  return cachedDriveClient;
}

async function ensureVaultFolder() {
  if (env.googleDrive.folderId) {
    assertValidDriveFileId(env.googleDrive.folderId);
    return env.googleDrive.folderId;
  }
  if (cachedFolderId) {
    return cachedFolderId;
  }

  const drive = getDriveClient();
  const listRes = await drive.files.list({
    q: `name='${VAULT_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    fields: 'files(id, name)',
    spaces: 'drive',
    pageSize: 1,
  });

  if (listRes.data.files && listRes.data.files.length > 0) {
    cachedFolderId = listRes.data.files[0].id;
    return cachedFolderId;
  }

  const createRes = await drive.files.create({
    requestBody: {
      name: VAULT_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    },
    fields: 'id, name',
  });

  cachedFolderId = createRes.data.id;
  return cachedFolderId;
}

async function saveBlob(storageKey, encryptedBuffer) {
  const drive = getDriveClient();
  const folderId = await ensureVaultFolder();

  const res = await drive.files.create({
    requestBody: {
      name: storageKey,
      parents: [folderId],
    },
    media: {
      mimeType: 'application/octet-stream',
      body: Readable.from(encryptedBuffer),
    },
    fields: 'id, name',
  });

  return {
    storageProvider: 'gdrive',
    storageFileId: res.data.id,
  };
}

async function readBlob(storageKey, storageFileId) {
  assertValidDriveFileId(storageFileId);
  const drive = getDriveClient();

  const res = await drive.files.get(
    { fileId: storageFileId, alt: 'media' },
    { responseType: 'arraybuffer' }
  );

  return Buffer.from(res.data);
}

async function deleteBlob(storageKey, storageFileId) {
  if (!storageFileId) return;
  assertValidDriveFileId(storageFileId);
  const drive = getDriveClient();

  try {
    await drive.files.delete({ fileId: storageFileId });
  } catch (err) {
    const status = err?.code || err?.response?.status;
    if (status === 404) return;
    throw err;
  }
}

async function checkHealth() {
  try {
    const drive = getDriveClient();
    const folderId = await ensureVaultFolder();
    const res = await drive.files.get({ fileId: folderId, fields: 'id, name' });
    return {
      ok: true,
      provider: 'gdrive',
      folderId: res.data.id,
      folderName: res.data.name,
    };
  } catch (err) {
    return {
      ok: false,
      provider: 'gdrive',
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
