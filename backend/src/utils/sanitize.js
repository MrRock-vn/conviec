/**
 * Recursively detect MongoDB operator injection keys (starting with '$' or containing '.').
 * Returns the first offending key path or null if clean.
 */
function findNoSqlInjection(obj, currentPath = '') {
  if (!obj || typeof obj !== 'object') return null;

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      const found = findNoSqlInjection(obj[i], `${currentPath}[${i}]`);
      if (found) return found;
    }
    return null;
  }

  for (const key of Object.keys(obj)) {
    if (key.startsWith('$') || key.includes('.')) {
      return currentPath ? `${currentPath}.${key}` : key;
    }
    const found = findNoSqlInjection(obj[key], currentPath ? `${currentPath}.${key}` : key);
    if (found) return found;
  }

  return null;
}

/**
 * Strip XSS payloads (<script> tags, HTML tags, event handlers, javascript: URIs).
 */
function sanitizeString(input) {
  if (typeof input !== 'string') return input;

  return input
    // Remove script/style/iframe blocks completely
    .replace(/<\s*(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    // Remove remaining HTML tags
    .replace(/<\/?[^>]+(>|$)/g, '')
    // Remove javascript: / vbscript: / data:text/html protocols
    .replace(/(javascript|vbscript)\s*:/gi, '')
    // Remove inline event handlers like onclick=
    .replace(/on\w+\s*=\s*["']?[^"']*["']?/gi, '')
    .trim();
}

/**
 * Sanitize a file or folder name safely against XSS while preserving readable characters.
 */
function sanitizeDisplayName(name) {
  const cleaned = sanitizeString(name || '')
    .replace(/[<>:"|?*\x00-\x1f]/g, '')
    .trim();
  return cleaned || 'untitled';
}

/**
 * Recursively sanitize all string values in an object (skipping password fields).
 */
function sanitizeObjectStrings(obj, skipKeys = new Set(['password', 'currentPassword', 'newPassword'])) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) => (typeof item === 'string' ? sanitizeString(item) : sanitizeObjectStrings(item, skipKeys)));
  }

  const result = {};
  for (const [key, val] of Object.entries(obj)) {
    if (skipKeys.has(key)) {
      result[key] = val;
    } else if (typeof val === 'string') {
      result[key] = sanitizeString(val);
    } else if (val && typeof val === 'object') {
      result[key] = sanitizeObjectStrings(val, skipKeys);
    } else {
      result[key] = val;
    }
  }
  return result;
}

module.exports = {
  findNoSqlInjection,
  sanitizeString,
  sanitizeDisplayName,
  sanitizeObjectStrings,
};
