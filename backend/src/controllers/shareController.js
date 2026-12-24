const bcrypt = require('bcryptjs');
const File = require('../models/File');
const Share = require('../models/Share');
const ShareLink = require('../models/ShareLink');
const User = require('../models/User');
const { generateSecureToken, readAndDecryptFile, signHmac, verifyHmac } = require('../utils/crypto');
const { notifyUser } = require('../utils/wsServer');
const { logAudit } = require('../utils/audit');

function buildSignedLinkFields(link) {
  const exp = link.expiresAt ? link.expiresAt.getTime() : Date.now() + 30 * 24 * 60 * 60 * 1000;
  const sig = signHmac(`share:${link.token}:${exp}`);
  return {
    id: link._id,
    token: link.token,
    hasPassword: Boolean(link.passwordHash),
    expiresAt: link.expiresAt,
    maxDownloads: link.maxDownloads,
    downloadCount: link.downloadCount,
    isActive: link.isActive,
    createdAt: link.createdAt,
    signedExp: exp,
    signedSig: sig,
    signedQuery: `?exp=${exp}&sig=${sig}`,
  };
}

function verifyOptionalSignature(req, token) {
  const { exp, sig } = req.query || {};
  if (!sig && !exp) return { ok: true };
  if (!sig || !exp) {
    return { ok: false, status: 403, error: 'Thiếu tham số chữ ký Signed URL.' };
  }
  const expNum = Number(exp);
  if (!Number.isFinite(expNum) || expNum <= Date.now()) {
    return { ok: false, status: 410, error: 'Signed URL đã hết hạn.' };
  }
  if (!verifyHmac(`share:${token}:${expNum}`, String(sig))) {
    return { ok: false, status: 403, error: 'Chữ ký HMAC-SHA256 của Signed URL không hợp lệ.' };
  }
  return { ok: true };
}

exports.shareWithUser = async (req, res, next) => {
  try {
    const { fileId, email, permission = 'view' } = req.body;
    if (!fileId || typeof email !== 'string') {
      return res.status(400).json({ error: 'Thiếu thông tin tập tin hoặc email người nhận.' });
    }
    const permMap = { viewer: 'view', editor: 'edit', view: 'view', download: 'download', edit: 'edit' };
    const normalizedPerm = permMap[permission];
    if (!normalizedPerm) {
      return res.status(400).json({ error: 'Quyền chia sẻ phải là view, download hoặc edit.' });
    }

    const file = await File.findOne({ _id: fileId, owner: req.user._id, isTrashed: false });
    if (!file) {
      return res.status(404).json({ error: 'Không tìm thấy tập tin hoặc bạn không phải chủ sở hữu.' });
    }

    const targetUser = await User.findOne({ email: email.trim().toLowerCase(), isActive: true });
    if (!targetUser) {
      return res.status(404).json({ error: 'Không tìm thấy người dùng với email này.' });
    }
    if (targetUser._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ error: 'Bạn không thể chia sẻ tập tin cho chính mình.' });
    }

    const share = await Share.findOneAndUpdate(
      { file: file._id, sharedWith: targetUser._id },
      { owner: req.user._id, permission: normalizedPerm },
      { upsert: true, returnDocument: 'after' }
    ).populate('sharedWith', 'name email');

    if (file.visibility === 'private') {
      file.visibility = 'shared';
      await file.save();
    }

    await logAudit(req, {
      action: 'FILE_SHARE_USER',
      resourceType: 'share',
      resourceId: file._id,
      status: 'success',
      details: `Chia sẻ "${file.name}" cho ${targetUser.email} với quyền ${normalizedPerm}`,
    });

    notifyUser(targetUser._id, {
      type: 'FILE_SHARED',
      fileId: file._id,
      fileName: file.name,
      permission: normalizedPerm,
      fromEmail: req.user.email,
      message: `${req.user.name} đã chia sẻ "${file.name}" cho bạn (quyền: ${normalizedPerm}).`,
    });

    res.status(201).json({ share });
  } catch (err) {
    next(err);
  }
};

exports.listFileShares = async (req, res, next) => {
  try {
    const file = await File.findOne({ _id: req.params.fileId, owner: req.user._id });
    if (!file) {
      return res.status(404).json({ error: 'Không tìm thấy tập tin.' });
    }

    const [shares, links] = await Promise.all([
      Share.find({ file: file._id }).populate('sharedWith', 'name email'),
      ShareLink.find({ file: file._id, isActive: true }).sort({ createdAt: -1 }),
    ]);

    res.json({
      shares,
      links: links.map(buildSignedLinkFields),
    });
  } catch (err) {
    next(err);
  }
};

exports.listSharedWithMe = async (req, res, next) => {
  try {
    const shares = await Share.find({ sharedWith: req.user._id })
      .populate({
        path: 'file',
        match: { isTrashed: false },
      })
      .populate('owner', 'name email')
      .sort({ updatedAt: -1 });

    const permMap = { viewer: 'view', editor: 'edit', view: 'view', download: 'download', edit: 'edit' };
    const items = shares
      .filter((s) => s.file)
      .map((s) => ({
        id: s.file._id,
        name: s.file.name,
        type: s.file.type,
        mimeType: s.file.mimeType,
        extension: s.file.extension,
        size: s.file.size,
        encrypted: s.file.type === 'file' ? Boolean(s.file.encryption?.iv) : false,
        tags: s.file.tags || [],
        version: s.file.version || 1,
        createdAt: s.file.createdAt,
        updatedAt: s.file.updatedAt,
        access: permMap[s.permission] || 'view',
        sharedBy: s.owner ? { name: s.owner.name, email: s.owner.email } : null,
      }));

    res.json({ files: items });
  } catch (err) {
    next(err);
  }
};

exports.revokeShare = async (req, res, next) => {
  try {
    const share = await Share.findOneAndDelete({ _id: req.params.shareId, owner: req.user._id });
    if (!share) {
      return res.status(404).json({ error: 'Không tìm thấy quyền chia sẻ.' });
    }

    await logAudit(req, {
      action: 'FILE_SHARE_REVOKE',
      resourceType: 'share',
      resourceId: share.file,
      status: 'success',
      details: `Thu hồi quyền chia sẻ ${share._id}`,
    });

    res.json({ message: 'Đã thu hồi quyền chia sẻ.' });
  } catch (err) {
    next(err);
  }
};

exports.createShareLink = async (req, res, next) => {
  try {
    const { fileId, password = '', expiresInHours = null, expiresAt = null, maxDownloads = null } = req.body;

    const file = await File.findOne({ _id: fileId, owner: req.user._id, type: 'file', isTrashed: false });
    if (!file) {
      return res.status(404).json({ error: 'Không tìm thấy tập tin để tạo link chia sẻ.' });
    }

    let computedExpiry = null;
    if (expiresAt) {
      computedExpiry = new Date(expiresAt);
    } else if (expiresInHours !== null && expiresInHours !== '' && Number(expiresInHours) > 0) {
      computedExpiry = new Date(Date.now() + Number(expiresInHours) * 60 * 60 * 1000);
    }

    const parsedMaxDownloads =
      maxDownloads !== null && maxDownloads !== '' && Number(maxDownloads) > 0
        ? parseInt(maxDownloads, 10)
        : null;

    const passwordHash =
      typeof password === 'string' && password.trim().length > 0
        ? await bcrypt.hash(password.trim(), 10)
        : null;

    const token = generateSecureToken(24);
    const link = await ShareLink.create({
      file: file._id,
      createdBy: req.user._id,
      token,
      passwordHash,
      expiresAt: computedExpiry,
      maxDownloads: parsedMaxDownloads,
    });

    await logAudit(req, {
      action: 'SHARE_LINK_CREATE',
      resourceType: 'share_link',
      resourceId: link._id,
      status: 'success',
      details: `Tạo Signed URL chia sẻ công khai cho "${file.name}" (password=${Boolean(passwordHash)}, maxDownloads=${parsedMaxDownloads || 'unlimited'})`,
    });

    res.status(201).json({ link: buildSignedLinkFields(link) });
  } catch (err) {
    next(err);
  }
};

exports.revokeShareLink = async (req, res, next) => {
  try {
    const link = await ShareLink.findOneAndUpdate(
      { _id: req.params.linkId, createdBy: req.user._id },
      { isActive: false },
      { returnDocument: 'after' }
    );
    if (!link) {
      return res.status(404).json({ error: 'Không tìm thấy link chia sẻ.' });
    }

    await logAudit(req, {
      action: 'SHARE_LINK_REVOKE',
      resourceType: 'share_link',
      resourceId: link._id,
      status: 'success',
      details: `Thu hồi link chia sẻ ${link.token.slice(0, 8)}...`,
    });

    res.json({ message: 'Đã thu hồi link chia sẻ công khai.' });
  } catch (err) {
    next(err);
  }
};

function validateShareLinkState(link) {
  if (!link || !link.isActive || !link.file || link.file.isTrashed) {
    return { ok: false, status: 404, error: 'Link chia sẻ không tồn tại hoặc đã bị thu hồi.' };
  }
  if (link.expiresAt && new Date(link.expiresAt).getTime() <= Date.now()) {
    return { ok: false, status: 410, error: 'Link chia sẻ đã hết hạn sử dụng.' };
  }
  if (link.maxDownloads !== null && link.downloadCount >= link.maxDownloads) {
    return { ok: false, status: 410, error: 'Link chia sẻ đã đạt giới hạn số lượt tải tối đa.' };
  }
  return { ok: true };
}

exports.getPublicLinkInfo = async (req, res, next) => {
  try {
    const sigCheck = verifyOptionalSignature(req, req.params.token);
    if (!sigCheck.ok) {
      return res.status(sigCheck.status).json({ error: sigCheck.error });
    }

    const link = await ShareLink.findOne({ token: req.params.token })
      .populate('file', 'name size mimeType extension isTrashed createdAt')
      .populate('createdBy', 'name');

    const check = validateShareLinkState(link);
    if (!check.ok) {
      return res.status(check.status).json({ error: check.error });
    }

    res.json({
      fileName: link.file.name,
      fileSize: link.file.size,
      mimeType: link.file.mimeType,
      sharedBy: link.createdBy?.name || 'Người dùng SecureCloud',
      requiresPassword: Boolean(link.passwordHash),
      expiresAt: link.expiresAt,
      maxDownloads: link.maxDownloads,
      downloadCount: link.downloadCount,
    });
  } catch (err) {
    next(err);
  }
};

exports.downloadPublicLink = async (req, res, next) => {
  try {
    const sigCheck = verifyOptionalSignature(req, req.params.token);
    if (!sigCheck.ok) {
      return res.status(sigCheck.status).json({ error: sigCheck.error });
    }

    const link = await ShareLink.findOne({ token: req.params.token }).populate('file');

    const check = validateShareLinkState(link);
    if (!check.ok) {
      await logAudit(req, {
        action: 'SHARE_LINK_REJECTED',
        resourceType: 'share_link',
        resourceId: link?._id || null,
        status: 'blocked',
        details: check.error,
      });
      return res.status(check.status).json({ error: check.error });
    }

    if (link.passwordHash) {
      const providedPassword = req.body?.password || req.headers['x-share-password'] || '';
      if (typeof providedPassword !== 'string' || !providedPassword) {
        return res.status(401).json({ error: 'Link này yêu cầu mật khẩu để tải xuống.' });
      }
      const match = await bcrypt.compare(providedPassword, link.passwordHash);
      if (!match) {
        await logAudit(req, {
          action: 'SHARE_LINK_WRONG_PASSWORD',
          resourceType: 'share_link',
          resourceId: link._id,
          status: 'failure',
          details: 'Nhập sai mật khẩu khi truy cập link chia sẻ công khai.',
        });
        return res.status(401).json({ error: 'Mật khẩu link chia sẻ không chính xác.' });
      }
    }

    let plainBuffer;
    try {
      plainBuffer = await readAndDecryptFile(link.file);
    } catch (decryptErr) {
      if (decryptErr.code === 'FILE_INTEGRITY_VIOLATION') {
        await logAudit(req, {
          action: 'FILE_INTEGRITY_VIOLATION',
          resourceType: 'security',
          resourceId: link.file._id,
          status: 'blocked',
          details: `Phát hiện hỏng toàn vẹn khi giải mã link công khai "${link.file.name}".`,
        });
      }
      throw decryptErr;
    }

    // Atomically reserve a download slot (prevents race condition on maxDownloads)
    const updatedLink = await ShareLink.findOneAndUpdate(
      {
        _id: link._id,
        isActive: true,
        $or: [
          { maxDownloads: null },
          { $expr: { $lt: ['$downloadCount', '$maxDownloads'] } },
        ],
      },
      { $inc: { downloadCount: 1 } },
      { returnDocument: 'after' }
    );

    if (!updatedLink) {
      await logAudit(req, {
        action: 'SHARE_LINK_REJECTED',
        resourceType: 'share_link',
        resourceId: link._id,
        status: 'blocked',
        details: 'Link chia sẻ đã đạt giới hạn số lượt tải tối đa.',
      });
      return res.status(410).json({ error: 'Link chia sẻ đã đạt giới hạn số lượt tải tối đa.' });
    }

    await logAudit(req, {
      action: 'SHARE_LINK_DOWNLOAD',
      resourceType: 'share_link',
      resourceId: link._id,
      status: 'success',
      details: `Tải xuống tập tin "${link.file.name}" qua link công khai (${updatedLink.downloadCount}/${updatedLink.maxDownloads || '∞'})`,
    });

    const encodedName = encodeURIComponent(link.file.name);
    res.setHeader('Content-Type', link.file.mimeType);
    res.setHeader('Content-Length', plainBuffer.length);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodedName}`);
    res.send(plainBuffer);
  } catch (err) {
    next(err);
  }
};
