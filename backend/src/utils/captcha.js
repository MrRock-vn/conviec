const crypto = require('crypto');
const { signHmac, verifyHmac } = require('./crypto');

const CANVAS_WIDTH = 300;
const CANVAS_HEIGHT = 150;
const PIECE_SIZE = 44;
const TOLERANCE_PX = 7;
const TTL_MS = 5 * 60 * 1000;

const usedNonces = new Map();

function pruneNonces() {
  const now = Date.now();
  for (const [nonce, exp] of usedNonces.entries()) {
    if (exp <= now) usedNonces.delete(nonce);
  }
}

/**
 * Generate a Jigsaw Slider Puzzle challenge signed with HMAC-SHA256.
 * targetX is embedded ONLY inside the signed token (never sent as plain JSON).
 */
function createCaptchaChallenge() {
  pruneNonces();
  const targetX = crypto.randomInt(90, CANVAS_WIDTH - PIECE_SIZE - 16);
  const targetY = crypto.randomInt(24, CANVAS_HEIGHT - PIECE_SIZE - 24);
  const hue = crypto.randomInt(190, 260);
  const exp = Date.now() + TTL_MS;
  const nonce = crypto.randomBytes(12).toString('hex');

  const payloadB64 = Buffer.from(JSON.stringify({ x: targetX, y: targetY, exp, nonce })).toString('base64url');
  const sig = signHmac(`captcha:${payloadB64}`);
  const token = `${payloadB64}.${sig}`;

  // Deterministic geometric SVG background with cutout hole at (targetX, targetY)
  const bgSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${CANVAS_WIDTH}" height="${CANVAS_HEIGHT}" viewBox="0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="hsl(${hue},70%,22%)"/>
        <stop offset="50%" stop-color="hsl(${(hue + 35) % 360},65%,38%)"/>
        <stop offset="100%" stop-color="hsl(${(hue + 75) % 360},75%,28%)"/>
      </linearGradient>
    </defs>
    <rect width="${CANVAS_WIDTH}" height="${CANVAS_HEIGHT}" fill="url(#g)"/>
    <circle cx="${(targetX + 55) % 280}" cy="35" r="34" fill="rgba(255,255,255,0.12)"/>
    <circle cx="${(targetX + 140) % 280}" cy="120" r="46" fill="rgba(56,189,248,0.16)"/>
    <polygon points="0,150 95,82 185,126 260,64 300,150" fill="rgba(15,23,42,0.28)"/>
    <rect x="${targetX}" y="${targetY}" width="${PIECE_SIZE}" height="${PIECE_SIZE}" rx="8" fill="rgba(15,23,42,0.72)" stroke="#ffffff" stroke-width="2" stroke-dasharray="4 3"/>
  </svg>`;

  const pieceSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${PIECE_SIZE}" height="${PIECE_SIZE}" viewBox="0 0 ${PIECE_SIZE} ${PIECE_SIZE}">
    <defs>
      <linearGradient id="pg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="hsl(${(hue + 20) % 360},85%,58%)"/>
        <stop offset="100%" stop-color="hsl(${(hue + 60) % 360},80%,42%)"/>
      </linearGradient>
    </defs>
    <rect x="1" y="1" width="${PIECE_SIZE - 2}" height="${PIECE_SIZE - 2}" rx="8" fill="url(#pg)" stroke="#ffffff" stroke-width="2.5"/>
    <path d="M14 22 L20 28 L31 16" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;

  return {
    token,
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
    pieceSize: PIECE_SIZE,
    targetY,
    bgImage: `data:image/svg+xml;base64,${Buffer.from(bgSvg).toString('base64')}`,
    pieceImage: `data:image/svg+xml;base64,${Buffer.from(pieceSvg).toString('base64')}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

/**
 * Verify a signed Jigsaw Captcha token & submitted X offset (±7px tolerance, single-use).
 */
function verifyCaptchaChallenge(token, submittedX, { consume = true } = {}) {
  pruneNonces();
  if (typeof token !== 'string' || !token.includes('.')) {
    return { valid: false, reason: 'Thiếu hoặc sai định dạng mã Captcha.' };
  }
  const numX = Number(submittedX);
  if (!Number.isFinite(numX)) {
    return { valid: false, reason: 'Tọa độ mảnh ghép không hợp lệ.' };
  }

  const [payloadB64, sig] = token.split('.');
  if (!verifyHmac(`captcha:${payloadB64}`, sig)) {
    return { valid: false, reason: 'Chữ ký HMAC Captcha không hợp lệ.' };
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return { valid: false, reason: 'Dữ liệu Captcha bị hỏng.' };
  }

  if (!payload.exp || Date.now() > payload.exp) {
    return { valid: false, reason: 'Captcha đã hết hạn (5 phút). Vui lòng tải lại.' };
  }

  if (usedNonces.has(payload.nonce)) {
    return { valid: false, reason: 'Mã Captcha đã được sử dụng.' };
  }

  if (Math.abs(numX - payload.x) > TOLERANCE_PX) {
    return { valid: false, reason: 'Mảnh ghép chưa khớp vị trí. Vui lòng kéo lại.' };
  }

  if (consume) {
    usedNonces.set(payload.nonce, payload.exp);
  }
  return { valid: true };
}

module.exports = {
  createCaptchaChallenge,
  verifyCaptchaChallenge,
  TOLERANCE_PX,
};
