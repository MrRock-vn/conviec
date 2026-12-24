/**
 * SecureCloud Drive - Automated OWASP Top 10:2021 Security Test Suite (10/10)
 *
 * Covers all 10 OWASP Top 10:2021 categories:
 * - A01: Broken Access Control (IDOR 403, Path Traversal 400, Trashed File Access 404)
 * - A02: Cryptographic Failures (AES-256-GCM metadata + HSTS security header)
 * - A03: Injection (NoSQLi 400, XSS filename sanitized, invalid parentFolder 400)
 * - A04: Insecure Design (Weak password 400, ShareLink maxDownloads=1 atomic 410)
 * - A05: Security Misconfiguration (Helmet CSP/nosniff/XFO, no X-Powered-By, CORS 403)
 * - A06: Vulnerable & Outdated Components (npm audit 0 Critical / 0 High)
 * - A07: Identification & Authentication Failures (Tampered JWT 401, Brute-force 429)
 * - A08: Software & Data Integrity Failures (Magic Bytes MZ->JPG 400, SHA-256 integrity)
 * - A09: Security Logging & Monitoring Failures (AuditLog completeness, Logout logged, Anti-IP Spoofing)
 * - A10: Server-Side Request Forgery (ssrfGuard blocks metadata/localhost/internal & allows Google API)
 *
 * Usage:
 *   node scripts/security-test.js
 *   $env:API_BASE="https://localhost/api"; node scripts/security-test.js
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'; // allow self-signed localhost cert in demo

const crypto = require('crypto');
const path = require('path');
const { execSync } = require('child_process');
const { assertSafeOutboundUrl } = require('../backend/src/utils/ssrfGuard');

const API_BASE = process.env.API_BASE || 'http://localhost:5000/api';
const ROOT_DIR = path.resolve(__dirname, '..');

const results = [];

function record(owasp, name, expected, actual, passed, note = '') {
  results.push({
    OWASP: owasp,
    Test: name,
    Expected: expected,
    Actual: actual,
    Result: passed ? 'PASS' : 'FAIL',
    Note: note,
  });
}

async function reqJson(urlPath, options = {}) {
  const res = await fetch(`${API_BASE}${urlPath}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status, headers: res.headers, body };
}

async function login(email, password) {
  const { status, body } = await reqJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  if (status !== 200 || !body?.accessToken) {
    throw new Error(`Login failed for ${email}: HTTP ${status} ${JSON.stringify(body)}`);
  }
  return body.accessToken;
}

async function uploadBuffer(token, fileName, buffer, mimeType = 'text/plain', extraFields = {}) {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimeType }), fileName);
  for (const [k, v] of Object.entries(extraFields)) {
    form.append(k, v);
  }
  const res = await fetch(`${API_BASE}/files/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status, body };
}

function runNpmAudit(cwd) {
  try {
    const cmd = cwd.endsWith('backend') ? 'npm audit --omit=dev --json' : 'npm audit --json';
    const out = execSync(cmd, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return JSON.parse(out);
  } catch (err) {
    if (err.stdout) {
      return JSON.parse(err.stdout);
    }
    throw err;
  }
}

async function run() {
  console.log(`\n====================================================================`);
  console.log(` SecureCloud Drive - OWASP Top 10:2021 Security Test Suite (10/10)`);
  console.log(` Target API: ${API_BASE}`);
  console.log(`====================================================================\n`);

  const aliceToken = await login('alice@securecloud.local', 'User@123456');
  const bobToken = await login('bob@securecloud.local', 'User@123456');
  const adminToken = await login('admin@securecloud.local', 'Admin@123456');

  const bobPlain = Buffer.from('Top secret confidential report of Bob');
  const bobExpectedSha = crypto.createHash('sha256').update(bobPlain).digest('hex');
  const bobUpload = await uploadBuffer(bobToken, 'bob-secret-document.txt', bobPlain, 'text/plain');
  if (bobUpload.status !== 201) {
    throw new Error(`Setup upload failed: ${JSON.stringify(bobUpload)}`);
  }
  const bobFileId = bobUpload.body.file.id;

  const aliceUpload = await uploadBuffer(
    aliceToken,
    'alice-note.txt',
    Buffer.from('Hello OWASP test'),
    'text/plain'
  );
  if (aliceUpload.status !== 201) {
    throw new Error(`Alice setup upload failed: ${JSON.stringify(aliceUpload)}`);
  }
  const aliceFileId = aliceUpload.body.file.id;

  // =========================================================================
  // A01: Broken Access Control (IDOR, Path Traversal, Trashed file access)
  // =========================================================================
  {
    const idorRes = await fetch(`${API_BASE}/files/${bobFileId}/download`, {
      headers: {
        Authorization: `Bearer ${aliceToken}`,
        'X-Forwarded-For': '1.2.3.4', // Also tests anti-IP spoofing for A09
      },
    });
    record(
      'A01:2021',
      'IDOR File Download',
      '403 Forbidden',
      `${idorRes.status}`,
      idorRes.status === 403,
      'Alice blocked from Bob file'
    );

    const traversalRes = await uploadBuffer(
      aliceToken,
      'safe.txt',
      Buffer.from('traversal test'),
      'text/plain',
      { fileName: '../../etc/passwd' }
    );
    record(
      'A01:2021',
      'Path Traversal Upload',
      '400 Rejected',
      `${traversalRes.status} (${traversalRes.body?.code || ''})`,
      traversalRes.status === 400,
      traversalRes.body?.error || ''
    );

    const trashUpload = await uploadBuffer(
      aliceToken,
      'to-be-trashed.txt',
      Buffer.from('trashed content'),
      'text/plain'
    );
    const trashId = trashUpload.body.file.id;
    await reqJson(`/files/${trashId}/trash`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${aliceToken}` },
    });
    const trashedDownload = await fetch(`${API_BASE}/files/${trashId}/download`, {
      headers: { Authorization: `Bearer ${aliceToken}` },
    });
    await reqJson(`/files/${trashId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${aliceToken}` },
    });
    record(
      'A01:2021',
      'Trashed File Download Block',
      '404 Not Found',
      `${trashedDownload.status}`,
      trashedDownload.status === 404,
      'Trashed files cannot be downloaded directly'
    );
  }

  // =========================================================================
  // A02: Cryptographic Failures (AES-256-GCM + HSTS)
  // =========================================================================
  {
    const metaRes = await reqJson(`/files/${bobFileId}`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    const f = metaRes.body?.file;
    const cryptoOk =
      metaRes.status === 200 &&
      f?.encrypted === true &&
      f?.algorithm === 'aes-256-gcm' &&
      f?.sha256 === bobExpectedSha;

    const healthRes = await reqJson('/health');
    const hsts = healthRes.headers.get('strict-transport-security');
    record(
      'A02:2021',
      'AES-256-GCM & HSTS',
      'GCM + SHA-256 + HSTS',
      `alg=${f?.algorithm}, hsts=${Boolean(hsts)}`,
      cryptoOk && Boolean(hsts),
      `storageProvider=${f?.storageProvider}`
    );
  }

  // =========================================================================
  // A03: Injection (NoSQLi, XSS, Multipart ParentFolder Validation)
  // =========================================================================
  {
    const nosqlRes = await reqJson('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: { $ne: null }, password: { $ne: null } }),
    });
    record(
      'A03:2021',
      'NoSQL Injection ($ne)',
      '400 Blocked',
      `${nosqlRes.status}`,
      nosqlRes.status === 400,
      nosqlRes.body?.error || ''
    );

    const renameRes = await reqJson(`/files/${aliceFileId}/rename`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${aliceToken}` },
      body: JSON.stringify({ name: '<script>alert("xss")</script>report.txt' }),
    });
    const storedName = renameRes.body?.file?.name || '';
    const sanitized =
      renameRes.status === 200 && !storedName.includes('<script>') && !storedName.includes('<');
    record(
      'A03:2021',
      'XSS Filename Sanitization',
      'Sanitized (no <script>)',
      `stored="${storedName}"`,
      sanitized,
      'HTML/script tags stripped'
    );

    const badParentRes = await uploadBuffer(
      aliceToken,
      'valid.txt',
      Buffer.from('bad parent check'),
      'text/plain',
      { parentFolder: 'invalid_object_id_payload' }
    );
    record(
      'A03:2021',
      'Multipart Input Validation',
      '400 Rejected',
      `${badParentRes.status}`,
      badParentRes.status === 400,
      badParentRes.body?.error || ''
    );
  }

  // =========================================================================
  // A04: Insecure Design (Weak password policy, Atomic ShareLink limit)
  // =========================================================================
  {
    const weakReg = await reqJson('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Weak User',
        email: `weak_${Date.now()}@example.com`,
        password: 'password123',
      }),
    });
    record(
      'A04:2021',
      'Strong Password Policy',
      '400 Rejected',
      `${weakReg.status}`,
      weakReg.status === 400,
      weakReg.body?.error || ''
    );

    const linkRes = await reqJson('/shares/link', {
      method: 'POST',
      headers: { Authorization: `Bearer ${bobToken}` },
      body: JSON.stringify({ fileId: bobFileId, maxDownloads: 1 }),
    });
    const linkToken = linkRes.body.link.token;

    const first = await fetch(`${API_BASE}/shares/public/${linkToken}/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const second = await fetch(`${API_BASE}/shares/public/${linkToken}/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    record(
      'A04:2021',
      'Atomic ShareLink Limit',
      '1st=200, 2nd=410',
      `1st=${first.status}, 2nd=${second.status}`,
      first.status === 200 && second.status === 410,
      'Atomic downloadCount prevents race condition'
    );
  }

  // =========================================================================
  // A05: Security Misconfiguration (Headers + Strict CORS)
  // =========================================================================
  {
    const healthRes = await reqJson('/health');
    const nosniff = (healthRes.headers.get('x-content-type-options') || '')
      .toLowerCase()
      .includes('nosniff');
    const csp = Boolean(healthRes.headers.get('content-security-policy'));
    const xfo = Boolean(healthRes.headers.get('x-frame-options'));
    const noPoweredBy = !healthRes.headers.get('x-powered-by');

    const corsRes = await reqJson('/health', {
      headers: { Origin: 'https://evil.example' },
    });

    record(
      'A05:2021',
      'Headers & Strict CORS',
      'Headers OK + CORS 403',
      `hdr=${nosniff && csp && xfo && noPoweredBy}, cors=${corsRes.status}`,
      nosniff && csp && xfo && noPoweredBy && corsRes.status === 403,
      'CSP, nosniff, XFO, hidden X-Powered-By, evil origin blocked'
    );
  }

  // =========================================================================
  // A06: Vulnerable & Outdated Components (npm audit)
  // =========================================================================
  {
    const backendAudit = runNpmAudit(path.join(ROOT_DIR, 'backend'));
    const frontendAudit = runNpmAudit(path.join(ROOT_DIR, 'frontend'));
    const bVulns = backendAudit?.metadata?.vulnerabilities || {};
    const fVulns = frontendAudit?.metadata?.vulnerabilities || {};
    const bCritHigh = (bVulns.critical || 0) + (bVulns.high || 0);
    const fCritHigh = (fVulns.critical || 0) + (fVulns.high || 0);
    record(
      'A06:2021',
      'Dependency Audit (npm audit)',
      '0 Critical / 0 High',
      `backend=${bCritHigh}, frontend=${fCritHigh}`,
      bCritHigh === 0 && fCritHigh === 0,
      'All production & frontend packages free of Critical/High CVEs'
    );
  }

  // =========================================================================
  // A07: Identification & Auth Failures (Tampered JWT - part 1)
  // =========================================================================
  {
    const parts = aliceToken.split('.');
    const payloadObj = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    payloadObj.role = 'admin';
    const forgedPayload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
    const tamperedToken = `${parts[0]}.${forgedPayload}.${parts[2]}`;

    const res = await reqJson('/admin/stats', {
      headers: { Authorization: `Bearer ${tamperedToken}` },
    });
    record(
      'A07:2021',
      'Tampered JWT Rejection',
      '401 Unauthorized',
      `${res.status}`,
      res.status === 401,
      res.body?.error || ''
    );
  }

  // =========================================================================
  // A08: Software & Data Integrity Failures (Magic Bytes & SHA-256)
  // =========================================================================
  {
    const fakeExeAsJpg = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
    const magicRes = await uploadBuffer(aliceToken, 'malware-photo.jpg', fakeExeAsJpg, 'image/jpeg');
    record(
      'A08:2021',
      'Magic Bytes Verification',
      '400 Rejected',
      `${magicRes.status} (${magicRes.body?.code || ''})`,
      magicRes.status === 400,
      magicRes.body?.error || ''
    );

    const dlRes = await fetch(`${API_BASE}/files/${bobFileId}/download`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    const dlBuf = Buffer.from(await dlRes.arrayBuffer());
    const dlSha = crypto.createHash('sha256').update(dlBuf).digest('hex');
    record(
      'A08:2021',
      'Decrypted SHA-256 Integrity',
      '200 + SHA-256 match',
      `status=${dlRes.status}, match=${dlSha === bobExpectedSha}`,
      dlRes.status === 200 && dlSha === bobExpectedSha,
      'Ciphertext decrypted and SHA-256 verified'
    );
  }

  // =========================================================================
  // A09: Security Logging & Monitoring (AuditLog, Logout, Anti-IP Spoofing)
  // =========================================================================
  {
    const logoutRes = await reqJson('/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${aliceToken}` },
    });

    const logsRes = await reqJson('/admin/audit-logs?limit=50', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const logs = logsRes.body?.logs || [];
    const actions = new Set(logs.map((l) => l.action));
    const hasCoreEvents =
      actions.has('IDOR_ACCESS_BLOCKED') &&
      actions.has('NOSQL_INJECTION_BLOCKED') &&
      actions.has('MALICIOUS_UPLOAD_BLOCKED') &&
      actions.has('USER_LOGOUT');

    const latestIdor = logs.find((l) => l.action === 'IDOR_ACCESS_BLOCKED');
    const antiSpoofOk = latestIdor && latestIdor.ipAddress !== '1.2.3.4';

    record(
      'A09:2021',
      'AuditLog & Anti-IP Spoof',
      'All events + IP != 1.2.3.4',
      `logout=${logoutRes.status}, events=${hasCoreEvents}, ip=${latestIdor?.ipAddress}`,
      logoutRes.status === 200 && logsRes.status === 200 && hasCoreEvents && antiSpoofOk,
      'Security events & logout logged without X-Forwarded-For spoofing'
    );
  }

  // =========================================================================
  // A10: Server-Side Request Forgery (SSRF Guard)
  // =========================================================================
  {
    const blockedUrls = [
      'http://169.254.169.254/latest/meta-data/',
      'http://127.0.0.1:27017/',
      'http://mongo:27017/',
      'https://evil.example/steal',
    ];
    let allBlocked = true;
    for (const u of blockedUrls) {
      try {
        assertSafeOutboundUrl(u);
        allBlocked = false;
      } catch {
        // expected
      }
    }
    let googleAllowed = false;
    try {
      assertSafeOutboundUrl('https://www.googleapis.com/drive/v3/files');
      googleAllowed = true;
    } catch {
      googleAllowed = false;
    }

    record(
      'A10:2021',
      'SSRF Outbound Guard',
      'Blocks internal/evil, allows Google',
      `blocked=${allBlocked}, google=${googleAllowed}`,
      allBlocked && googleAllowed,
      'Metadata/loopback/internal hosts blocked; Google API allowlisted'
    );
  }

  // =========================================================================
  // A07 (Part 2 - Run LAST): Brute-force Login -> 429 Too Many Requests
  // =========================================================================
  {
    let got429 = false;
    let lastStatus = 0;
    for (let i = 1; i <= 8; i++) {
      const res = await reqJson('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: 'bruteforce-probe@securecloud.local',
          password: `WrongPass${i}!`,
        }),
      });
      lastStatus = res.status;
      if (res.status === 429) {
        got429 = true;
        break;
      }
    }
    record(
      'A07:2021',
      'Brute-Force Rate Limiter',
      '429 Too Many Requests',
      `${lastStatus}`,
      got429,
      'Login rate limiter triggered'
    );
  }

  // Cleanup test files created by Bob/Alice
  await reqJson(`/files/${bobFileId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${bobToken}` },
  }).catch(() => {});
  await reqJson(`/files/${aliceFileId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${aliceToken}` },
  }).catch(() => {});

  console.table(results);

  const failed = results.filter((r) => r.Result !== 'PASS');
  const coveredOwasp = new Set(results.filter((r) => r.Result === 'PASS').map((r) => r.OWASP));
  if (failed.length > 0) {
    console.error(`\n[!] ${failed.length} test(s) failed.`);
    process.exit(1);
  }
  console.log(
    `\n[OK] All ${results.length}/${results.length} tests PASSED across ${coveredOwasp.size}/10 OWASP Top 10:2021 categories!\n`
  );
}

run().catch((err) => {
  console.error('[Test Runner Error]', err);
  process.exit(1);
});
