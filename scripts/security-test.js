/**
 * SecureCloud Drive - Automated Security Test Suite (Bảng B4.2)
 *
 * Tests all 8 security controls:
 * 1. NoSQL Injection ({"$ne": null} in login)         -> 400 Blocked
 * 2. XSS (filename "<script>alert(1)</script>")       -> Sanitized
 * 3. IDOR (User A accesses User B's file by ID)       -> 403 Forbidden
 * 4. Malicious Upload (.exe MZ header renamed .jpg)   -> 400 Rejected (Magic Bytes)
 * 5. Path Traversal (filename "../../etc/passwd")     -> 400 Rejected
 * 6. Brute-force (rapid failed logins)                -> 429 Too Many Requests
 * 7. Expired / Over-limit Public Share Link           -> 410 Gone (Rejected)
 * 8. Tampered JWT Payload                             -> 401 Unauthorized
 *
 * Usage:
 *   node scripts/security-test.js
 *   API_BASE=https://localhost/api node scripts/security-test.js
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'; // allow self-signed localhost cert in demo

const API_BASE = process.env.API_BASE || 'http://localhost:5000/api';

const results = [];

function record(name, expected, actual, passed, note = '') {
  results.push({
    Test: name,
    Expected: expected,
    Actual: actual,
    Result: passed ? 'PASS' : 'FAIL',
    Note: note,
  });
}

async function reqJson(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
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
  return { status: res.status, body };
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

async function run() {
  console.log(`\n==========================================================`);
  console.log(` SecureCloud Drive - Security Test Suite (Table B4.2)`);
  console.log(` Target API: ${API_BASE}`);
  console.log(`==========================================================\n`);

  // Authenticate Alice (User A) and Bob (User B) first (before brute-force test triggers IP rate limit)
  const aliceToken = await login('alice@securecloud.local', 'User@123456');
  const bobToken = await login('bob@securecloud.local', 'User@123456');

  // Upload a legitimate text file as Bob for IDOR and ShareLink tests
  const bobUpload = await uploadBuffer(
    bobToken,
    'bob-secret-document.txt',
    Buffer.from('Top secret confidential report of Bob'),
    'text/plain'
  );
  if (bobUpload.status !== 201) {
    throw new Error(`Setup upload failed: ${JSON.stringify(bobUpload)}`);
  }
  const bobFileId = bobUpload.body.file.id;

  // TEST 1: NoSQL Injection
  {
    const res = await reqJson('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: { $ne: null }, password: { $ne: null } }),
    });
    record(
      '1. NoSQL Injection',
      '400 Blocked',
      `${res.status}`,
      res.status === 400,
      res.body?.error || ''
    );
  }

  // TEST 2: XSS in filename (rename)
  {
    const xssUpload = await uploadBuffer(
      aliceToken,
      'normal-note.txt',
      Buffer.from('Hello XSS test'),
      'text/plain'
    );
    const fileId = xssUpload.body.file.id;
    const renameRes = await reqJson(`/files/${fileId}/rename`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${aliceToken}` },
      body: JSON.stringify({ name: '<script>alert("xss")</script>report.txt' }),
    });
    const storedName = renameRes.body?.file?.name || '';
    const sanitized = renameRes.status === 200 && !storedName.includes('<script>') && !storedName.includes('<');
    record(
      '2. XSS Filename',
      'Sanitized (no <script>)',
      `stored="${storedName}"`,
      sanitized,
      'HTML/script tags stripped'
    );
  }

  // TEST 3: IDOR (Alice accesses Bob's file by ID)
  {
    const res = await fetch(`${API_BASE}/files/${bobFileId}/download`, {
      headers: { Authorization: `Bearer ${aliceToken}` },
    });
    record(
      '3. IDOR Access',
      '403 Forbidden',
      `${res.status}`,
      res.status === 403,
      'Alice blocked from Bob file'
    );
  }

  // TEST 4: Malicious Upload (.exe MZ header renamed to .jpg)
  {
    const fakeExeAsJpg = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]); // MZ PE header
    const res = await uploadBuffer(aliceToken, 'malware-photo.jpg', fakeExeAsJpg, 'image/jpeg');
    record(
      '4. Malicious Upload',
      '400 Rejected (Magic Bytes)',
      `${res.status} (${res.body?.code || ''})`,
      res.status === 400,
      res.body?.error || ''
    );
  }

  // TEST 5: Path Traversal (../../etc/passwd)
  {
    const res = await uploadBuffer(
      aliceToken,
      'safe.txt',
      Buffer.from('traversal test'),
      'text/plain',
      { fileName: '../../etc/passwd' }
    );
    record(
      '5. Path Traversal',
      '400 Rejected',
      `${res.status} (${res.body?.code || ''})`,
      res.status === 400,
      res.body?.error || ''
    );
  }

  // TEST 7 (run before Brute-force): Expired / Over-limit Public Share Link
  {
    // Create a link with maxDownloads = 1
    const linkRes = await reqJson('/shares/link', {
      method: 'POST',
      headers: { Authorization: `Bearer ${bobToken}` },
      body: JSON.stringify({ fileId: bobFileId, maxDownloads: 1 }),
    });
    const token = linkRes.body.link.token;

    // 1st download succeeds
    const first = await fetch(`${API_BASE}/shares/public/${token}/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    // 2nd download exceeds maxDownloads -> 410 Gone
    const second = await fetch(`${API_BASE}/shares/public/${token}/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const secondBody = await second.json().catch(() => ({}));
    record(
      '7. Share Link Limit',
      '410 Rejected on 2nd download',
      `1st=${first.status}, 2nd=${second.status}`,
      first.status === 200 && second.status === 410,
      secondBody.error || ''
    );
  }

  // TEST 8: Tampered JWT Payload -> 401
  {
    const parts = aliceToken.split('.');
    const payloadObj = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    payloadObj.role = 'admin'; // Attempt privilege escalation by modifying payload
    const forgedPayload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
    const tamperedToken = `${parts[0]}.${forgedPayload}.${parts[2]}`;

    const res = await reqJson('/admin/stats', {
      headers: { Authorization: `Bearer ${tamperedToken}` },
    });
    record(
      '8. Tampered JWT',
      '401 Unauthorized',
      `${res.status}`,
      res.status === 401,
      res.body?.error || ''
    );
  }

  // TEST 6: Brute-force Login -> 429 Too Many Requests (run last so rate limit doesn't affect other tests)
  {
    let got429 = false;
    let lastStatus = 0;
    for (let i = 1; i <= 8; i++) {
      const res = await reqJson('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'alice@securecloud.local', password: `WrongPass${i}` }),
      });
      lastStatus = res.status;
      if (res.status === 429) {
        got429 = true;
        break;
      }
    }
    record(
      '6. Brute-force Login',
      '429 Too Many Requests',
      `${lastStatus}`,
      got429,
      'Rate limiter triggered'
    );
  }

  console.table(results);

  const failed = results.filter((r) => r.Result !== 'PASS');
  if (failed.length > 0) {
    console.error(`\n[!] ${failed.length} test(s) failed.`);
    process.exit(1);
  }
  console.log(`\n[OK] All ${results.length}/${results.length} security tests PASSED!\n`);
}

run().catch((err) => {
  console.error('[Test Runner Error]', err);
  process.exit(1);
});
