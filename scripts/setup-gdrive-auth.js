/**
 * SecureCloud Drive - One-Time Google Drive OAuth2 Setup Script
 *
 * Connects your personal Google Drive (@gmail.com) via OAuth2 Refresh Token
 * with minimal scope (drive.file) and automatically creates/saves the
 * SecureCloudDrive_Vault folder ID into the root .env file.
 *
 * Usage:
 *   node scripts/setup-gdrive-auth.js
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const readline = require('readline');
const { URL } = require('url');
const { google } = require(path.resolve(__dirname, '../backend/node_modules/googleapis'));

const REDIRECT_PORT = 3333;
const REDIRECT_URI = `http://localhost:${REDIRECT_PORT}/oauth2callback`;
const ENV_PATH = path.resolve(__dirname, '../.env');
const ENV_EXAMPLE_PATH = path.resolve(__dirname, '../.env.example');
const VAULT_FOLDER_NAME = 'SecureCloudDrive_Vault';

function ask(rl, question) {
  return new Promise((resolve) => {
    rl.question(question, (answer) => resolve(answer.trim()));
  });
}

function upsertEnvFile(updates) {
  let content = '';
  if (fs.existsSync(ENV_PATH)) {
    content = fs.readFileSync(ENV_PATH, 'utf8');
  } else if (fs.existsSync(ENV_EXAMPLE_PATH)) {
    content = fs.readFileSync(ENV_EXAMPLE_PATH, 'utf8');
  }

  const lines = content.split(/\r?\n/);
  const remaining = new Map(Object.entries(updates));

  const nextLines = lines.map((line) => {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=/);
    if (match && remaining.has(match[1])) {
      const key = match[1];
      const val = remaining.get(key);
      remaining.delete(key);
      return `${key}=${val}`;
    }
    return line;
  });

  for (const [key, val] of remaining.entries()) {
    nextLines.push(`${key}=${val}`);
  }

  fs.writeFileSync(ENV_PATH, nextLines.join('\n').replace(/\n+$/, '\n'), 'utf8');
}

async function ensureVaultFolder(drive) {
  const listRes = await drive.files.list({
    q: `name='${VAULT_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    fields: 'files(id, name)',
    spaces: 'drive',
    pageSize: 1,
  });

  if (listRes.data.files && listRes.data.files.length > 0) {
    return listRes.data.files[0];
  }

  const createRes = await drive.files.create({
    requestBody: {
      name: VAULT_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    },
    fields: 'id, name',
  });
  return createRes.data;
}

async function main() {
  console.log('\n==============================================================');
  console.log(' SecureCloud Drive - Kết nối Google Drive cá nhân (OAuth2)');
  console.log('==============================================================');
  console.log('Hướng dẫn nhanh trên Google Cloud Console:');
  console.log('1. Tạo Project -> Bật "Google Drive API"');
  console.log('2. OAuth consent screen -> External -> Publish App (hoặc thêm Test user là Gmail của bạn)');
  console.log('3. Credentials -> Create OAuth client ID -> Web application');
  console.log(`4. Authorized redirect URIs thêm: ${REDIRECT_URI}\n`);

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  try {
    const clientId =
      process.env.GOOGLE_CLIENT_ID ||
      (await ask(rl, 'Nhập GOOGLE_CLIENT_ID: '));
    const clientSecret =
      process.env.GOOGLE_CLIENT_SECRET ||
      (await ask(rl, 'Nhập GOOGLE_CLIENT_SECRET: '));

    if (!clientId || !clientSecret) {
      throw new Error('GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET không được để trống.');
    }

    const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, REDIRECT_URI);
    const authUrl = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: ['https://www.googleapis.com/auth/drive.file'],
    });

    console.log('\n[1/3] Mở đường dẫn sau trên trình duyệt và đăng nhập Gmail của bạn:\n');
    console.log(authUrl);
    console.log(`\n[2/3] Đang chờ Google chuyển hướng về ${REDIRECT_URI} ...\n`);

    const code = await new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        const reqUrl = new URL(req.url, `http://localhost:${REDIRECT_PORT}`);
        if (reqUrl.pathname !== '/oauth2callback') {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const errParam = reqUrl.searchParams.get('error');
        const authCode = reqUrl.searchParams.get('code');

        if (errParam || !authCode) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<h2>Ủy quyền thất bại hoặc bị hủy.</h2><p>Bạn có thể đóng tab này.</p>');
          server.close();
          reject(new Error(errParam || 'Không nhận được authorization code.'));
          return;
        }

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          '<h2>Kết nối Google Drive thành công!</h2><p>Bạn có thể đóng tab này và quay lại terminal.</p>'
        );
        server.close();
        resolve(authCode);
      });

      server.on('error', reject);
      server.listen(REDIRECT_PORT, '127.0.0.1');
    });

    const { tokens } = await oauth2Client.getToken(code);
    if (!tokens.refresh_token) {
      throw new Error(
        'Google không trả về refresh_token. Hãy vào https://myaccount.google.com/permissions gỡ quyền ứng dụng rồi chạy lại script.'
      );
    }

    oauth2Client.setCredentials(tokens);
    const drive = google.drive({ version: 'v3', auth: oauth2Client });
    const folder = await ensureVaultFolder(drive);

    upsertEnvFile({
      STORAGE_DRIVER: 'gdrive',
      GOOGLE_CLIENT_ID: clientId,
      GOOGLE_CLIENT_SECRET: clientSecret,
      GOOGLE_REFRESH_TOKEN: tokens.refresh_token,
      GOOGLE_DRIVE_FOLDER_ID: folder.id,
    });

    console.log('[3/3] Thành công!');
    console.log(`- Thư mục mã hóa trên Google Drive: ${folder.name} (ID: ${folder.id})`);
    console.log(`- Đã tự động cập nhật STORAGE_DRIVER=gdrive và thông số OAuth2 vào ${ENV_PATH}`);
    console.log('\nBước tiếp theo: Chạy .\\scripts\\start-demo-tunnel.ps1 để khởi chạy Docker & lấy link HTTPS demo!\n');
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error('\n[Lỗi kết nối Google Drive]', err.message);
  process.exit(1);
});
