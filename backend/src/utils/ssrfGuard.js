const net = require('net');
const { URL } = require('url');

const ALLOWED_OUTBOUND_HOSTS = new Set([
  'www.googleapis.com',
  'oauth2.googleapis.com',
]);

const FORBIDDEN_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'mongo',
  'api',
  'web',
  'nginx',
  'metadata',
  'metadata.google.internal',
]);

function isPrivateIpv4(ip) {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateIpv6(ip) {
  const normalized = ip.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // fc00::/7 ULA
  if (normalized.startsWith('fe80:') || normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
    return true; // fe80::/10 link-local
  }
  if (normalized.startsWith('::ffff:')) {
    const mappedV4 = normalized.slice(7);
    if (net.isIPv4(mappedV4)) {
      return isPrivateIpv4(mappedV4);
    }
    return true;
  }
  return false;
}

function isPrivateOrForbiddenHost(hostname) {
  if (!hostname || typeof hostname !== 'string') return true;
  const clean = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean) return true;

  if (FORBIDDEN_HOSTNAMES.has(clean)) return true;
  if (clean.endsWith('.local') || clean.endsWith('.internal') || clean.endsWith('.localhost')) {
    return true;
  }

  const ipType = net.isIP(clean);
  if (ipType === 4) return isPrivateIpv4(clean);
  if (ipType === 6) return isPrivateIpv6(clean);

  return false;
}

/**
 * Validate outbound URLs against SSRF (OWASP A10:2021).
 * Requires HTTPS, blocks internal/loopback/metadata IPs & hosts, and enforces host allowlist.
 */
function assertSafeOutboundUrl(rawUrl, allowedHosts = ALLOWED_OUTBOUND_HOSTS) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new Error('SSRF_BLOCKED: URL trống không hợp lệ.');
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`SSRF_BLOCKED: URL không hợp lệ (${rawUrl}).`);
  }

  if (parsed.protocol !== 'https:') {
    throw new Error(`SSRF_BLOCKED: Chỉ cho phép giao thức HTTPS (nhận được ${parsed.protocol}).`);
  }

  if (parsed.username || parsed.password) {
    throw new Error('SSRF_BLOCKED: Không cho phép nhúng thông tin xác thực trong URL.');
  }

  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrForbiddenHost(host)) {
    throw new Error(`SSRF_BLOCKED: Bị từ chối do trỏ vào địa chỉ nội bộ/bị cấm (${host}).`);
  }

  if (allowedHosts && !allowedHosts.has(host)) {
    throw new Error(`SSRF_BLOCKED: Host "${host}" không nằm trong danh sách cho phép.`);
  }

  return parsed;
}

module.exports = {
  ALLOWED_OUTBOUND_HOSTS,
  isPrivateOrForbiddenHost,
  assertSafeOutboundUrl,
};
