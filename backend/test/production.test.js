const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const fs = require('fs/promises');
const path = require('path');
const os = require('os');
const mongoose = require('mongoose');
const request = require('supertest');
const WebSocket = require('ws');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.LOGIN_RATE_LIMIT_MAX = '5';
process.env.LOGIN_RATE_LIMIT_WINDOW_MS = '60000';
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `securecloud-test-${Date.now()}`);

const app = require('../src/app');
const { attachWebSocketServer, closeWebSocketServer } = require('../src/utils/wsServer');
const seedDefaultUsers = require('../src/scripts/seedAdmin');
const File = require('../src/models/File');

let mongod;
let server;
let baseUrl;
let wsBaseUrl;

let adminToken;
let aliceToken;
let bobToken;

async function loginAs(email, password) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200, `Login failed for ${email}: ${JSON.stringify(res.body)}`);
  return res.body.accessToken;
}

function decodeCaptchaTargetX(token) {
  const [payloadB64] = token.split('.');
  return JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')).x;
}

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await seedDefaultUsers();

  server = http.createServer(app);
  attachWebSocketServer(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
  wsBaseUrl = `ws://127.0.0.1:${port}/ws`;

  adminToken = await loginAs('admin@securecloud.local', 'Admin@123456');
  aliceToken = await loginAs('alice@securecloud.local', 'User@123456');
  bobToken = await loginAs('bob@securecloud.local', 'User@123456');
});

test.after(async () => {
  closeWebSocketServer();
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
  await fs.rm(process.env.UPLOAD_DIR, { recursive: true, force: true }).catch(() => {});
});

test('1. Captcha+ (Jigsaw Slider HMAC-SHA256) blocks bad/tampered/replayed and allows valid registration', async () => {
  const ch = await request(app).get('/api/auth/captcha/challenge');
  assert.equal(ch.status, 200);
  assert.ok(ch.body.token && ch.body.bgImage && ch.body.pieceImage);

  const realX = decodeCaptchaTargetX(ch.body.token);

  // Wrong X (>7px off) -> 400
  const badX = await request(app).post('/api/auth/register').send({
    name: 'Charlie',
    email: 'charlie@securecloud.local',
    password: 'User@123456',
    captchaToken: ch.body.token,
    captchaX: realX + 30,
  });
  assert.equal(badX.status, 400);

  // Tampered HMAC signature -> 400
  const tampered = await request(app).post('/api/auth/register').send({
    name: 'Charlie',
    email: 'charlie@securecloud.local',
    password: 'User@123456',
    captchaToken: `${ch.body.token.split('.')[0]}.deadbeef`,
    captchaX: realX,
  });
  assert.equal(tampered.status, 400);

  // Valid within ±7px -> 201
  const ok = await request(app).post('/api/auth/register').send({
    name: 'Charlie',
    email: 'charlie@securecloud.local',
    password: 'User@123456',
    captchaToken: ch.body.token,
    captchaX: realX + 3,
  });
  assert.equal(ok.status, 201);
  assert.ok(ok.body.accessToken);

  // Replay same captcha token -> 400
  const replay = await request(app).post('/api/auth/register').send({
    name: 'Dave',
    email: 'dave@securecloud.local',
    password: 'User@123456',
    captchaToken: ch.body.token,
    captchaX: realX,
  });
  assert.equal(replay.status, 400);
});

test('2. File Permissions+ (view/download/edit), IDOR, Signed URL HMAC, History+, Versioning & Trash', async () => {
  // Alice uploads v1
  const up1 = await request(app)
    .post('/api/files/upload')
    .set('Authorization', `Bearer ${aliceToken}`)
    .attach('file', Buffer.from('Secret report v1 content'), 'report.txt');
  assert.equal(up1.status, 201);
  const fileId = up1.body.file.id;

  // OWASP #7: Verify on-disk file is AES-256-GCM ciphertext (not plaintext)
  const dbFile = await File.findById(fileId);
  const diskBytes = await fs.readFile(path.join(process.env.UPLOAD_DIR, dbFile.storageKey));
  assert.equal(diskBytes.toString('utf8').includes('Secret report v1 content'), false);

  // OWASP #4 IDOR: Bob cannot view, download, or rename Alice's private file
  assert.equal((await request(app).get(`/api/files/${fileId}`).set('Authorization', `Bearer ${bobToken}`)).status, 403);
  assert.equal((await request(app).get(`/api/files/${fileId}/download`).set('Authorization', `Bearer ${bobToken}`)).status, 403);

  // Share with Bob as 'view' -> preview OK, download 403, rename 403
  const shView = await request(app)
    .post('/api/shares/user')
    .set('Authorization', `Bearer ${aliceToken}`)
    .send({ fileId, email: 'bob@securecloud.local', permission: 'view' });
  assert.equal(shView.status, 201);

  assert.equal((await request(app).get(`/api/files/${fileId}/preview`).set('Authorization', `Bearer ${bobToken}`)).status, 200);
  assert.equal((await request(app).get(`/api/files/${fileId}/download`).set('Authorization', `Bearer ${bobToken}`)).status, 403);
  assert.equal((await request(app).patch(`/api/files/${fileId}/rename`).set('Authorization', `Bearer ${bobToken}`).send({ name: 'hacked.txt' })).status, 403);

  // Upgrade Bob to 'download' -> download OK, rename still 403
  await request(app)
    .post('/api/shares/user')
    .set('Authorization', `Bearer ${aliceToken}`)
    .send({ fileId, email: 'bob@securecloud.local', permission: 'download' });
  const dlRes = await request(app).get(`/api/files/${fileId}/download`).set('Authorization', `Bearer ${bobToken}`);
  assert.equal(dlRes.status, 200);
  assert.equal((await request(app).patch(`/api/files/${fileId}/rename`).set('Authorization', `Bearer ${bobToken}`).send({ name: 'hacked.txt' })).status, 403);

  // Upgrade Bob to 'edit' -> rename OK, delete still 403
  await request(app)
    .post('/api/shares/user')
    .set('Authorization', `Bearer ${aliceToken}`)
    .send({ fileId, email: 'bob@securecloud.local', permission: 'edit' });
  assert.equal((await request(app).patch(`/api/files/${fileId}/rename`).set('Authorization', `Bearer ${bobToken}`).send({ name: 'report.txt' })).status, 200);
  assert.equal((await request(app).delete(`/api/files/${fileId}`).set('Authorization', `Bearer ${bobToken}`)).status, 403);

  // Signed URL HMAC-SHA256 public link
  const linkRes = await request(app)
    .post('/api/shares/link')
    .set('Authorization', `Bearer ${aliceToken}`)
    .send({ fileId, password: 'secret', expiresInHours: 1, maxDownloads: 1 });
  assert.equal(linkRes.status, 201);
  const { token, signedExp, signedSig } = linkRes.body.link;

  // Tampered sig -> 403
  const badSig = await request(app).get(`/api/shares/public/${token}?exp=${signedExp}&sig=0000bad`);
  assert.equal(badSig.status, 403);
  // Valid sig -> 200
  const goodSig = await request(app).get(`/api/shares/public/${token}?exp=${signedExp}&sig=${signedSig}`);
  assert.equal(goodSig.status, 200);

  // Versioning: Alice uploads report.txt again -> v2, then restores v1
  const up2 = await request(app)
    .post('/api/files/upload')
    .set('Authorization', `Bearer ${aliceToken}`)
    .attach('file', Buffer.from('Secret report v2 updated content'), 'report.txt');
  assert.equal(up2.status, 201);
  assert.equal(up2.body.file.version, 2);

  const vers = await request(app).get(`/api/files/${fileId}/versions`).set('Authorization', `Bearer ${aliceToken}`);
  assert.equal(vers.status, 200);
  assert.equal(vers.body.versions.length, 1);

  const restoreVer = await request(app).post(`/api/files/${fileId}/versions/1/restore`).set('Authorization', `Bearer ${aliceToken}`);
  assert.equal(restoreVer.status, 200);
  assert.equal(restoreVer.body.file.version, 3);

  // Trash & Restore
  assert.equal((await request(app).post(`/api/files/${fileId}/trash`).set('Authorization', `Bearer ${aliceToken}`)).status, 200);
  assert.equal((await request(app).post(`/api/files/${fileId}/restore`).set('Authorization', `Bearer ${aliceToken}`)).status, 200);

  // Activity log
  const act = await request(app).get('/api/files/activity').set('Authorization', `Bearer ${aliceToken}`);
  assert.equal(act.status, 200);
  assert.ok(act.body.logs.length > 0);
});

test('3. CDN+ Video Streaming (HTTP 206 Partial Content), ETag/304, Magic Bytes & Path Traversal', async () => {
  // Fake .jpg with Windows PE (MZ) magic bytes -> 400
  const fakeExe = await request(app)
    .post('/api/files/upload')
    .set('Authorization', `Bearer ${aliceToken}`)
    .attach('file', Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]), 'malware.jpg');
  assert.equal(fakeExe.status, 400);

  // Path traversal filename -> 400
  const trav = await request(app)
    .post('/api/files/upload')
    .set('Authorization', `Bearer ${aliceToken}`)
    .field('fileName', '../../etc/passwd')
    .attach('file', Buffer.from('hello'), 'safe.txt');
  assert.equal(trav.status, 400);

  // Valid MP4 magic bytes (....ftypisom)
  const mp4Buf = Buffer.concat([
    Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]),
    Buffer.alloc(2048, 0xab),
  ]);
  const upVideo = await request(app)
    .post('/api/files/upload')
    .set('Authorization', `Bearer ${aliceToken}`)
    .attach('file', mp4Buf, 'demo-video.mp4');
  assert.equal(upVideo.status, 201);
  const videoId = upVideo.body.file.id;

  // Range Request -> 206 Partial Content
  const rangeRes = await request(app)
    .get(`/api/files/${videoId}/stream`)
    .set('Authorization', `Bearer ${aliceToken}`)
    .set('Range', 'bytes=0-127');
  assert.equal(rangeRes.status, 206);
  assert.equal(rangeRes.headers['accept-ranges'], 'bytes');
  assert.equal(rangeRes.headers['content-range'], `bytes 0-127/${mp4Buf.length}`);
  assert.equal(rangeRes.headers['cache-control'], 'public, max-age=31536000, immutable');
  assert.ok(rangeRes.headers.etag);

  // ETag 304 Not Modified
  const notMod = await request(app)
    .get(`/api/files/${videoId}/stream`)
    .set('Authorization', `Bearer ${aliceToken}`)
    .set('If-None-Match', rangeRes.headers.etag);
  assert.equal(notMod.status, 304);
});

test('4. 2FA+ (Email OTP via Brevo fallback, SHA-256, timingSafeEqual, single-use) & Forgot Password', async () => {
  // Enable Email 2FA for Bob
  const toggle = await request(app)
    .post('/api/auth/2fa/email/toggle')
    .set('Authorization', `Bearer ${bobToken}`)
    .send({ enabled: true });
  assert.equal(toggle.status, 200);

  // Login now returns requires2FA: true (no accessToken yet)
  const step1 = await request(app).post('/api/auth/login').send({
    email: 'bob@securecloud.local',
    password: 'User@123456',
  });
  assert.equal(step1.status, 200);
  assert.equal(step1.body.requires2FA, true);
  assert.equal(step1.body.method, 'email');
  assert.equal(step1.body.accessToken, undefined);
  assert.ok(step1.body.demoOtp);

  // Wrong OTP -> 401
  const wrong = await request(app).post('/api/auth/verify-2fa').send({
    tempToken: step1.body.tempToken,
    code: '000000',
  });
  assert.equal(wrong.status, 401);

  // Correct OTP -> 200 + JWT
  const ok2fa = await request(app).post('/api/auth/verify-2fa').send({
    tempToken: step1.body.tempToken,
    code: step1.body.demoOtp,
  });
  assert.equal(ok2fa.status, 200);
  assert.ok(ok2fa.body.accessToken);
  bobToken = ok2fa.body.accessToken;

  // Replay same OTP -> 401 (single-use)
  const replay = await request(app).post('/api/auth/verify-2fa').send({
    tempToken: step1.body.tempToken,
    code: step1.body.demoOtp,
  });
  assert.equal(replay.status, 401);

  // Disable 2FA back for clean subsequent tests
  await request(app)
    .post('/api/auth/2fa/disable')
    .set('Authorization', `Bearer ${bobToken}`)
    .send({ password: 'User@123456' });

  // Forgot & Reset Password flow
  const forgot = await request(app).post('/api/auth/forgot-password').send({ email: 'bob@securecloud.local' });
  assert.equal(forgot.status, 200);
  assert.ok(forgot.body.demoOtp);

  const reset = await request(app).post('/api/auth/reset-password').send({
    email: 'bob@securecloud.local',
    otp: forgot.body.demoOtp,
    newPassword: 'User@123456',
  });
  assert.equal(reset.status, 200);
});

test('5. Approval+ & WebSocket+ realtime notifications & AI+ Least Privilege', async () => {
  // Unauthenticated WS rejected (4001)
  const closeCode = await new Promise((resolve) => {
    const ws = new WebSocket(wsBaseUrl);
    ws.on('close', (code) => resolve(code));
  });
  assert.equal(closeCode, 4001);

  // Alice uploads a file and opens authenticated WS
  const up = await request(app)
    .post('/api/files/upload')
    .set('Authorization', `Bearer ${aliceToken}`)
    .attach('file', Buffer.from('AI architecture notes for cloud storage'), 'ai-notes.txt');
  assert.equal(up.status, 201);
  const fileId = up.body.file.id;

  // AI Least Privilege: Bob CANNOT analyze Alice's private file -> 403
  const aiIdor = await request(app)
    .post(`/api/ai/analyze/${fileId}`)
    .set('Authorization', `Bearer ${bobToken}`);
  assert.equal(aiIdor.status, 403);

  // Alice CAN analyze her own file & smart-search
  const aiOk = await request(app)
    .post(`/api/ai/analyze/${fileId}`)
    .set('Authorization', `Bearer ${aliceToken}`);
  assert.equal(aiOk.status, 200);
  assert.ok(Array.isArray(aiOk.body.analysis.tags) && aiOk.body.analysis.tags.length > 0);

  const aiSearch = await request(app)
    .post('/api/ai/search')
    .set('Authorization', `Bearer ${aliceToken}`)
    .send({ query: 'ai-notes' });
  assert.equal(aiSearch.status, 200);
  assert.ok(aiSearch.body.matches.some((m) => m.id === fileId));

  // Connect Alice WS & wait for APPROVAL_REVIEWED event
  const ws = new WebSocket(`${wsBaseUrl}?token=${encodeURIComponent(aliceToken)}`);
  const receivedEvents = [];
  await new Promise((resolve, reject) => {
    ws.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      receivedEvents.push(msg);
      if (msg.type === 'CONNECTED') resolve();
    });
    ws.on('error', reject);
  });

  // Alice requests public_file approval
  const reqApproval = await request(app)
    .post('/api/approvals')
    .set('Authorization', `Bearer ${aliceToken}`)
    .send({ type: 'public_file', fileId, reason: 'Tài liệu học tập công khai' });
  assert.equal(reqApproval.status, 201);

  const waitPush = new Promise((resolve) => {
    ws.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      if (msg.type === 'APPROVAL_REVIEWED') resolve(msg);
    });
  });

  // Admin approves
  const approveRes = await request(app)
    .patch(`/api/approvals/${reqApproval.body.request._id}/review`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ decision: 'approved', reviewNote: 'Đạt tiêu chuẩn' });
  assert.equal(approveRes.status, 200);

  const pushed = await waitPush;
  assert.equal(pushed.decision, 'approved');
  ws.close();

  // Approved file now appears in Public Library
  const pubLib = await request(app)
    .get('/api/approvals/public-library')
    .set('Authorization', `Bearer ${bobToken}`);
  assert.equal(pubLib.status, 200);
  assert.ok(pubLib.body.files.some((f) => f.id === fileId));
});

test('6. OWASP 10 Security Controls (#1 to #10)', async () => {
  // #1 Injection (NoSQL & SQL)
  const nosql = await request(app)
    .post('/api/auth/login')
    .send({ email: { $ne: null }, password: { $ne: null } });
  assert.equal(nosql.status, 400);

  const sqli = await request(app)
    .get("/api/files?search=' OR '1'='1")
    .set('Authorization', `Bearer ${aliceToken}`);
  assert.equal(sqli.status, 400);

  // #2 XSS sanitization + CSP ws:/wss:
  const folderRes = await request(app)
    .post('/api/files/folders')
    .set('Authorization', `Bearer ${aliceToken}`)
    .send({ name: '<script>alert(1)</script>Docs' });
  assert.equal(folderRes.status, 201);
  assert.equal(folderRes.body.file.name.includes('<script>'), false);
  assert.ok(folderRes.headers['content-security-policy'].includes('ws:'));

  // #3 JWT Blacklist (jti) on logout + Brute-force rate limit (429)
  const tempToken = await loginAs('alice@securecloud.local', 'User@123456');
  const outRes = await request(app)
    .post('/api/auth/logout')
    .set('Authorization', `Bearer ${tempToken}`);
  assert.equal(outRes.status, 200);

  const afterLogout = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${tempToken}`);
  assert.equal(afterLogout.status, 401);

  // #5 CSRF Double-Submit Cookie + Origin Whitelist
  const csrfRes = await request(app).get('/api/auth/csrf-token');
  const csrfCookie = csrfRes.headers['set-cookie'][0].split(';')[0];
  const noCsrfHeader = await request(app)
    .post('/api/files/folders')
    .set('Authorization', `Bearer ${aliceToken}`)
    .set('Cookie', csrfCookie)
    .send({ name: 'ShouldFailCsrf' });
  assert.equal(noCsrfHeader.status, 403);

  const badOrigin = await request(app)
    .post('/api/files/folders')
    .set('Authorization', `Bearer ${aliceToken}`)
    .set('Origin', 'https://evil-attacker.com')
    .send({ name: 'ShouldFailOrigin' });
  assert.equal(badOrigin.status, 403);

  // #6 Security Headers & Hidden X-Powered-By
  const health = await request(app).get('/api/health');
  assert.equal(health.headers['x-powered-by'], undefined);
  assert.equal(health.headers['x-content-type-options'], 'nosniff');
  assert.equal(health.headers['x-frame-options'], 'SAMEORIGIN');
  assert.ok(health.headers['permissions-policy']);

  // #8 Block sensitive URLs (/.env, /package.json)
  assert.equal((await request(app).get('/.env')).status, 403);
  assert.equal((await request(app).get('/package.json')).status, 403);

  // #9 HSTS + Cache-Control: no-store on sensitive auth routes
  const meRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${aliceToken}`);
  assert.ok(meRes.headers['strict-transport-security']);
  assert.ok(meRes.headers['cache-control'].includes('no-store'));

  // #10 Anti-Open Redirect
  assert.equal((await request(app).get('/api/health?redirect=https://evil.com')).status, 400);
  assert.equal((await request(app).get('/api/health?next=//evil.com')).status, 400);

  // #3 Brute-force login rate limit -> 429 (run last to not affect earlier logins)
  let got429 = false;
  for (let i = 0; i < 8; i++) {
    const r = await request(app)
      .post('/api/auth/login')
      .send({ email: 'bruteforce@securecloud.local', password: 'WrongPassword123' });
    if (r.status === 429) {
      got429 = true;
      break;
    }
  }
  assert.equal(got429, true, 'Expected 429 Too Many Requests after brute-force attempts');
});
