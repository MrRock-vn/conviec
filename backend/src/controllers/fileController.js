const mongoose = require('mongoose');
const File = require('../models/File');
const Share = require('../models/Share');
const ShareLink = require('../models/ShareLink');
const User = require('../models/User');
const { encryptAndSaveFile, readAndDecryptFile, deleteEncryptedFile } = require('../utils/crypto');
const { validateUploadedFile, containsPathTraversal } = require('../utils/magicBytes');
const { sanitizeDisplayName } = require('../utils/sanitize');
const { logAudit } = require('../utils/audit');
const env = require('../config/env');

/**
 * Resolve user's access level on a file: 'owner' | 'editor' | 'viewer' | null
 */
async function resolveAccess(file, userId) {
  if (file.owner.toString() === userId.toString()) {
    return 'owner';
  }
  const share = await Share.findOne({ file: file._id, sharedWith: userId });
  if (share) {
    return share.permission; // 'viewer' or 'editor'
  }
  return null;
}

function serializeFile(file, access = 'owner') {
  return {
    id: file._id,
    name: file.name,
    type: file.type,
    mimeType: file.mimeType,
    extension: file.extension,
    size: file.size,
    owner: file.owner,
    parentFolder: file.parentFolder,
    encrypted: file.type === 'file' ? Boolean(file.encryption?.iv) : false,
    algorithm: file.encryption?.algorithm || null,
    storageProvider: file.storageProvider || 'local',
    storageLabel: file.storageProvider === 'gdrive' ? 'Google Drive API' : env.storageLabel,
    sha256: file.sha256,
    isTrashed: file.isTrashed,
    trashedAt: file.trashedAt,
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
    access,
  };
}

exports.listFiles = async (req, res, next) => {
  try {
    const { parentId = null, trashed = 'false', search = '' } = req.query;
    if (parentId && !mongoose.isValidObjectId(parentId)) {
      return res.status(400).json({ error: 'ID thư mục không hợp lệ.' });
    }
    const isTrashed = trashed === 'true';

    const query = {
      owner: req.user._id,
      isTrashed,
    };

    if (search && typeof search === 'string' && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.name = { $regex: escaped, $options: 'i' };
    } else if (!isTrashed) {
      query.parentFolder = parentId || null;
    }

    const files = await File.find(query).sort({ type: -1, updatedAt: -1 });

    // Build breadcrumb if inside a folder
    const breadcrumbs = [];
    if (parentId && !isTrashed) {
      let currentId = parentId;
      let depth = 0;
      while (currentId && depth < 10) {
        const folder = await File.findOne({ _id: currentId, owner: req.user._id, type: 'folder' });
        if (!folder) break;
        breadcrumbs.unshift({ id: folder._id, name: folder.name });
        currentId = folder.parentFolder;
        depth++;
      }
    }

    res.json({
      files: files.map((f) => serializeFile(f, 'owner')),
      breadcrumbs,
    });
  } catch (err) {
    next(err);
  }
};

exports.createFolder = async (req, res, next) => {
  try {
    const { name, parentFolder = null } = req.body;
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Tên thư mục không được để trống.' });
    }

    if (containsPathTraversal(name)) {
      await logAudit(req, {
        action: 'PATH_TRAVERSAL_BLOCKED',
        resourceType: 'security',
        status: 'blocked',
        details: `Chặn tên thư mục chứa path traversal: "${name}"`,
      });
      return res.status(400).json({ error: 'Tên thư mục chứa ký tự đường dẫn không hợp lệ.' });
    }

    if (parentFolder) {
      if (!mongoose.isValidObjectId(parentFolder)) {
        return res.status(400).json({ error: 'ID thư mục cha không hợp lệ.' });
      }
      const parent = await File.findOne({ _id: parentFolder, owner: req.user._id, type: 'folder', isTrashed: false });
      if (!parent) {
        return res.status(404).json({ error: 'Thư mục cha không tồn tại.' });
      }
    }

    const safeName = sanitizeDisplayName(name);
    const folder = await File.create({
      name: safeName,
      type: 'folder',
      owner: req.user._id,
      parentFolder: parentFolder || null,
    });

    await logAudit(req, {
      action: 'FOLDER_CREATE',
      resourceType: 'folder',
      resourceId: folder._id,
      status: 'success',
      details: `Tạo thư mục "${safeName}"`,
    });

    res.status(201).json({ file: serializeFile(folder, 'owner') });
  } catch (err) {
    next(err);
  }
};

exports.uploadFile = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Vui lòng chọn tập tin để tải lên.' });
    }

    // Allow client or test script to pass raw filename (multer strips directory paths in some versions,
    // so we check both req.file.originalname and optional req.body.fileName)
    const rawOriginalName = req.body?.fileName || Buffer.from(req.file.originalname, 'latin1').toString('utf8');

    // 1. Validate Path Traversal, Extension Whitelist, and Magic Bytes
    const validation = validateUploadedFile(rawOriginalName, req.file.buffer);
    if (!validation.valid) {
      await logAudit(req, {
        action: validation.code === 'PATH_TRAVERSAL' ? 'PATH_TRAVERSAL_BLOCKED' : 'MALICIOUS_UPLOAD_BLOCKED',
        resourceType: 'security',
        status: 'blocked',
        details: `[${validation.code}] File "${rawOriginalName}": ${validation.reason}`,
      });
      return res.status(400).json({ error: validation.reason, code: validation.code });
    }

    // 2. Validate parentFolder if provided
    const parentFolder = req.body.parentFolder || null;
    if (parentFolder) {
      if (!mongoose.isValidObjectId(parentFolder)) {
        return res.status(400).json({ error: 'ID thư mục đích không hợp lệ.' });
      }
      const parent = await File.findOne({ _id: parentFolder, owner: req.user._id, type: 'folder', isTrashed: false });
      if (!parent) {
        return res.status(404).json({ error: 'Thư mục đích không tồn tại.' });
      }
    }

    // 3. Atomically reserve user storage quota (OWASP A04 race-condition protection)
    const quotaUpdated = await User.findOneAndUpdate(
      {
        _id: req.user._id,
        $expr: { $lte: [{ $add: ['$storageUsed', req.file.size] }, '$storageQuota'] },
      },
      { $inc: { storageUsed: req.file.size } },
      { returnDocument: 'after' }
    );
    if (!quotaUpdated) {
      return res.status(413).json({
        error: 'Dung lượng lưu trữ của bạn đã vượt quá hạn mức cho phép.',
      });
    }

    // 4. Sanitize display filename against XSS
    const safeName = sanitizeDisplayName(rawOriginalName);

    // 5. Encrypt file with AES-256-GCM Envelope Encryption and persist to storage backend (Google Drive or local)
    let encryptedMeta = null;
    let fileDoc = null;
    try {
      encryptedMeta = await encryptAndSaveFile(req.file.buffer);
      fileDoc = await File.create({
        name: safeName,
        type: 'file',
        mimeType: validation.mimeType,
        extension: validation.extension,
        size: req.file.size,
        owner: req.user._id,
        parentFolder,
        storageKey: encryptedMeta.storageKey,
        storageProvider: encryptedMeta.storageProvider,
        storageFileId: encryptedMeta.storageFileId,
        encryption: encryptedMeta.encryption,
        sha256: encryptedMeta.sha256,
      });
    } catch (uploadErr) {
      await User.updateOne({ _id: req.user._id }, { $inc: { storageUsed: -req.file.size } }).catch(() => {});
      if (encryptedMeta) {
        await deleteEncryptedFile(encryptedMeta).catch(() => {});
      }
      throw uploadErr;
    }

    await logAudit(req, {
      action: 'FILE_UPLOAD',
      resourceType: 'file',
      resourceId: fileDoc._id,
      status: 'success',
      details: `Tải lên & mã hóa AES-256-GCM (${encryptedMeta.storageProvider}) tập tin "${safeName}" (${req.file.size} bytes)`,
    });

    res.status(201).json({
      file: serializeFile(fileDoc, 'owner'),
      storageUsed: quotaUpdated.storageUsed,
    });
  } catch (err) {
    next(err);
  }
};

exports.getFileMetadata = async (req, res, next) => {
  try {
    const file = await File.findById(req.params.id);
    if (!file) {
      return res.status(404).json({ error: 'Không tìm thấy tập tin.' });
    }

    const access = await resolveAccess(file, req.user._id);
    if (!access) {
      await logAudit(req, {
        action: 'IDOR_ACCESS_BLOCKED',
        resourceType: 'security',
        resourceId: file._id,
        status: 'blocked',
        details: `User ${req.user.email} cố gắng truy cập trái phép metadata tập tin ${file._id}`,
      });
      return res.status(403).json({ error: 'Bạn không có quyền truy cập tập tin này (403 Forbidden).' });
    }

    if (file.isTrashed) {
      return res.status(404).json({ error: 'Tập tin đã nằm trong thùng rác.' });
    }

    res.json({ file: serializeFile(file, access) });
  } catch (err) {
    next(err);
  }
};

async function streamDecryptedFile(req, res, next, disposition = 'attachment') {
  try {
    const file = await File.findById(req.params.id);
    if (!file || file.type !== 'file') {
      return res.status(404).json({ error: 'Không tìm thấy tập tin.' });
    }

    const access = await resolveAccess(file, req.user._id);
    if (!access) {
      await logAudit(req, {
        action: 'IDOR_ACCESS_BLOCKED',
        resourceType: 'security',
        resourceId: file._id,
        status: 'blocked',
        details: `User ${req.user.email} cố gắng tải/xem trái phép tập tin ${file._id} của người dùng khác.`,
      });
      return res.status(403).json({ error: 'Bạn không có quyền truy cập tập tin này (403 Forbidden).' });
    }

    if (file.isTrashed) {
      return res.status(404).json({ error: 'Tập tin đã nằm trong thùng rác.' });
    }

    let plainBuffer;
    try {
      plainBuffer = await readAndDecryptFile(file);
    } catch (decryptErr) {
      if (decryptErr.code === 'FILE_INTEGRITY_VIOLATION') {
        await logAudit(req, {
          action: 'FILE_INTEGRITY_VIOLATION',
          resourceType: 'security',
          resourceId: file._id,
          status: 'blocked',
          details: `Phát hiện dữ liệu mã hóa bị sửa đổi hoặc hỏng toàn vẹn khi giải mã "${file.name}".`,
        });
      }
      throw decryptErr;
    }

    await logAudit(req, {
      action: disposition === 'inline' ? 'FILE_PREVIEW' : 'FILE_DOWNLOAD',
      resourceType: 'file',
      resourceId: file._id,
      status: 'success',
      details: `${disposition === 'inline' ? 'Xem trước' : 'Tải xuống'} tập tin "${file.name}"`,
    });

    const encodedName = encodeURIComponent(file.name);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Length', plainBuffer.length);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename*=UTF-8''${encodedName}`
    );
    res.send(plainBuffer);
  } catch (err) {
    next(err);
  }
}

exports.downloadFile = (req, res, next) => streamDecryptedFile(req, res, next, 'attachment');
exports.previewFile = (req, res, next) => streamDecryptedFile(req, res, next, 'inline');

exports.renameFile = async (req, res, next) => {
  try {
    const { name } = req.body;
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Tên mới không được để trống.' });
    }

    if (containsPathTraversal(name)) {
      await logAudit(req, {
        action: 'PATH_TRAVERSAL_BLOCKED',
        resourceType: 'security',
        resourceId: req.params.id,
        status: 'blocked',
        details: `Chặn đổi tên chứa path traversal: "${name}"`,
      });
      return res.status(400).json({ error: 'Tên tập tin chứa ký tự đường dẫn không hợp lệ.' });
    }

    const file = await File.findById(req.params.id);
    if (!file) {
      return res.status(404).json({ error: 'Không tìm thấy tập tin hoặc thư mục.' });
    }

    const access = await resolveAccess(file, req.user._id);
    if (!access || (access !== 'owner' && access !== 'editor')) {
      await logAudit(req, {
        action: 'IDOR_RENAME_BLOCKED',
        resourceType: 'security',
        resourceId: file._id,
        status: 'blocked',
        details: `User ${req.user.email} không có quyền đổi tên tập tin ${file._id}`,
      });
      return res.status(403).json({ error: 'Bạn không có quyền chỉnh sửa tập tin này.' });
    }

    if (file.isTrashed) {
      return res.status(404).json({ error: 'Không thể đổi tên tập tin đang ở trong thùng rác.' });
    }

    const oldName = file.name;
    const safeName = sanitizeDisplayName(name);
    file.name = safeName;
    await file.save();

    await logAudit(req, {
      action: 'FILE_RENAME',
      resourceType: file.type,
      resourceId: file._id,
      status: 'success',
      details: `Đổi tên "${oldName}" -> "${safeName}"`,
    });

    res.json({ file: serializeFile(file, access) });
  } catch (err) {
    next(err);
  }
};

exports.trashFile = async (req, res, next) => {
  try {
    const file = await File.findById(req.params.id);
    if (!file) {
      return res.status(404).json({ error: 'Không tìm thấy tập tin.' });
    }

    if (file.owner.toString() !== req.user._id.toString()) {
      await logAudit(req, {
        action: 'IDOR_DELETE_BLOCKED',
        resourceType: 'security',
        resourceId: file._id,
        status: 'blocked',
        details: `User ${req.user.email} cố gắng xóa tập tin ${file._id} không thuộc sở hữu.`,
      });
      return res.status(403).json({ error: 'Chỉ chủ sở hữu mới có quyền xóa tập tin này.' });
    }

    file.isTrashed = true;
    file.trashedAt = new Date();
    await file.save();

    await logAudit(req, {
      action: 'FILE_TRASH',
      resourceType: file.type,
      resourceId: file._id,
      status: 'success',
      details: `Chuyển "${file.name}" vào thùng rác.`,
    });

    res.json({ message: 'Đã chuyển vào thùng rác.', file: serializeFile(file, 'owner') });
  } catch (err) {
    next(err);
  }
};

exports.restoreFile = async (req, res, next) => {
  try {
    const file = await File.findOne({ _id: req.params.id, owner: req.user._id, isTrashed: true });
    if (!file) {
      return res.status(404).json({ error: 'Không tìm thấy tập tin trong thùng rác.' });
    }

    file.isTrashed = false;
    file.trashedAt = null;
    await file.save();

    await logAudit(req, {
      action: 'FILE_RESTORE',
      resourceType: file.type,
      resourceId: file._id,
      status: 'success',
      details: `Khôi phục "${file.name}" từ thùng rác.`,
    });

    res.json({ message: 'Đã khôi phục tập tin.', file: serializeFile(file, 'owner') });
  } catch (err) {
    next(err);
  }
};

async function permanentlyRemoveNode(file, ownerId) {
  let reclaimedBytes = 0;

  if (file.type === 'folder') {
    const children = await File.find({ parentFolder: file._id, owner: ownerId });
    for (const child of children) {
      reclaimedBytes += await permanentlyRemoveNode(child, ownerId);
    }
  } else {
    if (file.storageKey) {
      await deleteEncryptedFile(file);
    }
    reclaimedBytes += file.size || 0;
  }

  await Share.deleteMany({ file: file._id });
  await ShareLink.deleteMany({ file: file._id });
  await File.deleteOne({ _id: file._id });

  return reclaimedBytes;
}

exports.permanentDeleteFile = async (req, res, next) => {
  try {
    const file = await File.findById(req.params.id);
    if (!file) {
      return res.status(404).json({ error: 'Không tìm thấy tập tin.' });
    }

    if (file.owner.toString() !== req.user._id.toString()) {
      await logAudit(req, {
        action: 'IDOR_DELETE_BLOCKED',
        resourceType: 'security',
        resourceId: file._id,
        status: 'blocked',
        details: `User ${req.user.email} cố gắng xóa vĩnh viễn tập tin ${file._id} không thuộc sở hữu.`,
      });
      return res.status(403).json({ error: 'Bạn không có quyền xóa vĩnh viễn tập tin này.' });
    }

    const reclaimed = await permanentlyRemoveNode(file, req.user._id);
    if (reclaimed > 0) {
      const updatedUser = await User.findById(req.user._id);
      updatedUser.storageUsed = Math.max(0, updatedUser.storageUsed - reclaimed);
      await updatedUser.save();
    }

    await logAudit(req, {
      action: 'FILE_PERMANENT_DELETE',
      resourceType: file.type,
      resourceId: file._id,
      status: 'success',
      details: `Xóa vĩnh viễn "${file.name}" (giải phóng ${reclaimed} bytes).`,
    });

    res.json({ message: 'Đã xóa vĩnh viễn tập tin.', reclaimedBytes: reclaimed });
  } catch (err) {
    next(err);
  }
};

exports.emptyTrash = async (req, res, next) => {
  try {
    const trashedFiles = await File.find({ owner: req.user._id, isTrashed: true });
    let totalReclaimed = 0;

    for (const file of trashedFiles) {
      totalReclaimed += await permanentlyRemoveNode(file, req.user._id);
    }

    if (totalReclaimed > 0) {
      const updatedUser = await User.findById(req.user._id);
      updatedUser.storageUsed = Math.max(0, updatedUser.storageUsed - totalReclaimed);
      await updatedUser.save();
    }

    await logAudit(req, {
      action: 'TRASH_EMPTY',
      resourceType: 'file',
      status: 'success',
      details: `Dọn sạch thùng rác (${trashedFiles.length} mục, giải phóng ${totalReclaimed} bytes).`,
    });

    res.json({ message: 'Đã dọn sạch thùng rác.', reclaimedBytes: totalReclaimed });
  } catch (err) {
    next(err);
  }
};
