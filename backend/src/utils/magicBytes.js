const path = require('path');

/**
 * Allowed file extensions whitelist with their canonical MIME types
 * and expected leading magic-byte signatures.
 */
const ALLOWED_TYPES = {
  '.jpg': {
    mime: 'image/jpeg',
    signatures: [[0xff, 0xd8, 0xff]],
  },
  '.jpeg': {
    mime: 'image/jpeg',
    signatures: [[0xff, 0xd8, 0xff]],
  },
  '.png': {
    mime: 'image/png',
    signatures: [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  },
  '.gif': {
    mime: 'image/gif',
    signatures: [
      [0x47, 0x49, 0x46, 0x38, 0x37, 0x61], // GIF87a
      [0x47, 0x49, 0x46, 0x38, 0x39, 0x61], // GIF89a
    ],
  },
  '.webp': {
    mime: 'image/webp',
    signatures: [[0x52, 0x49, 0x46, 0x46]], // RIFF....WEBP
    extraCheck: (buf) => buf.length >= 12 && buf.subarray(8, 12).toString('ascii') === 'WEBP',
  },
  '.pdf': {
    mime: 'application/pdf',
    signatures: [[0x25, 0x50, 0x44, 0x46, 0x2d]], // %PDF-
  },
  '.zip': {
    mime: 'application/zip',
    signatures: [
      [0x50, 0x4b, 0x03, 0x04],
      [0x50, 0x4b, 0x05, 0x06],
    ],
  },
  '.docx': {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    signatures: [[0x50, 0x4b, 0x03, 0x04]],
  },
  '.xlsx': {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    signatures: [[0x50, 0x4b, 0x03, 0x04]],
  },
  '.pptx': {
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    signatures: [[0x50, 0x4b, 0x03, 0x04]],
  },
  '.txt': {
    mime: 'text/plain',
    isText: true,
  },
  '.csv': {
    mime: 'text/csv',
    isText: true,
  },
  '.md': {
    mime: 'text/markdown',
    isText: true,
  },
  '.json': {
    mime: 'application/json',
    isText: true,
  },
  '.mp4': {
    mime: 'video/mp4',
    signatures: [],
    extraCheck: (buf) => buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp',
  },
  '.mov': {
    mime: 'video/quicktime',
    signatures: [],
    extraCheck: (buf) =>
      buf.length >= 8 && ['ftyp', 'moov', 'wide', 'mdat'].includes(buf.subarray(4, 8).toString('ascii')),
  },
  '.webm': {
    mime: 'video/webm',
    signatures: [[0x1a, 0x45, 0xdf, 0xa3]],
  },
  '.mp3': {
    mime: 'audio/mpeg',
    signatures: [
      [0x49, 0x44, 0x33], // ID3
      [0xff, 0xfb],
      [0xff, 0xf3],
      [0xff, 0xf2],
    ],
  },
};

/**
 * Dangerous executable/script magic-byte signatures that are ALWAYS rejected,
 * even if renamed to an allowed extension (e.g., malware.exe -> photo.jpg).
 */
const DANGEROUS_SIGNATURES = [
  { name: 'Windows PE/EXE (MZ)', bytes: [0x4d, 0x5a] },
  { name: 'Linux ELF binary', bytes: [0x7f, 0x45, 0x4c, 0x46] },
  { name: 'Mach-O binary', bytes: [0xcf, 0xfa, 0xed, 0xfe] },
  { name: 'Mach-O binary (BE)', bytes: [0xfe, 0xed, 0xfa, 0xcf] },
  { name: 'Java Class', bytes: [0xca, 0xfe, 0xba, 0xbe] },
  { name: 'Shell script (#!)', bytes: [0x23, 0x21] },
];

function matchesSignature(buffer, signature) {
  if (!buffer || buffer.length < signature.length) return false;
  for (let i = 0; i < signature.length; i++) {
    if (buffer[i] !== signature[i]) return false;
  }
  return true;
}

function containsPathTraversal(filename) {
  if (!filename || typeof filename !== 'string') return true;
  if (filename.includes('\0')) return true;
  if (filename.includes('..')) return true;
  if (filename.includes('/') || filename.includes('\\')) return true;
  if (/^[a-zA-Z]:/.test(filename)) return true; // Windows drive prefix
  return false;
}

function isLikelyPlainText(buffer) {
  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  for (let i = 0; i < sample.length; i++) {
    const byte = sample[i];
    // Reject null bytes and suspicious non-whitespace control chars
    if (byte === 0x00 || (byte < 0x09) || (byte > 0x0d && byte < 0x20 && byte !== 0x1b)) {
      return false;
    }
  }
  return true;
}

/**
 * Validate uploaded file against:
 * 1. Path traversal patterns in original filename
 * 2. Extension whitelist
 * 3. Dangerous binary signatures (EXE/ELF/Mach-O/Shell)
 * 4. Magic bytes matching the declared extension
 */
function validateUploadedFile(originalName, buffer) {
  if (containsPathTraversal(originalName)) {
    return {
      valid: false,
      code: 'PATH_TRAVERSAL',
      reason: 'Tên tập tin chứa ký tự đường dẫn không hợp lệ (Path Traversal bị chặn).',
    };
  }

  const ext = path.extname(originalName).toLowerCase();
  const rule = ALLOWED_TYPES[ext];
  if (!rule) {
    return {
      valid: false,
      code: 'DISALLOWED_EXTENSION',
      reason: `Định dạng tập tin "${ext || 'không có đuôi'}" không nằm trong danh sách cho phép.`,
    };
  }

  if (!buffer || buffer.length === 0) {
    return {
      valid: false,
      code: 'EMPTY_FILE',
      reason: 'Tập tin rỗng không được phép tải lên.',
    };
  }

  // Check dangerous executable headers first
  for (const danger of DANGEROUS_SIGNATURES) {
    if (matchesSignature(buffer, danger.bytes)) {
      return {
        valid: false,
        code: 'MALICIOUS_MAGIC_BYTES',
        reason: `Phát hiện chữ ký nhị phân nguy hiểm (${danger.name}) giả mạo định dạng ${ext}.`,
      };
    }
  }

  if (rule.isText) {
    if (!isLikelyPlainText(buffer)) {
      return {
        valid: false,
        code: 'INVALID_TEXT_CONTENT',
        reason: `Nội dung tập tin không khớp với định dạng văn bản ${ext}.`,
      };
    }
    return { valid: true, extension: ext, mimeType: rule.mime };
  }

  const matched = rule.signatures.length === 0 ? true : rule.signatures.some((sig) => matchesSignature(buffer, sig));
  const extraOk = rule.extraCheck ? rule.extraCheck(buffer) : true;
  if (!matched || !extraOk) {
    return {
      valid: false,
      code: 'MAGIC_BYTES_MISMATCH',
      reason: `Chữ ký nhị phân (Magic Bytes) không khớp với định dạng ${ext}. Tập tin bị từ chối.`,
    };
  }

  return { valid: true, extension: ext, mimeType: rule.mime };
}

module.exports = {
  ALLOWED_TYPES,
  containsPathTraversal,
  validateUploadedFile,
};
