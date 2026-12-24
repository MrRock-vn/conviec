const User = require('../models/User');
const File = require('../models/File');
const ShareLink = require('../models/ShareLink');
const AuditLog = require('../models/AuditLog');
const { logAudit } = require('../utils/audit');
const { getActiveProvider } = require('../utils/storage');
const env = require('../config/env');

const ALLOWED_RESOURCE_TYPES = new Set([
  'auth',
  'file',
  'folder',
  'share',
  'share_link',
  'user',
  'security',
  'system',
]);

exports.getStats = async (req, res, next) => {
  try {
    const [totalUsers, totalFiles, totalFolders, activeLinks, blockedEvents, storageAgg] =
      await Promise.all([
        User.countDocuments(),
        File.countDocuments({ type: 'file', isTrashed: false }),
        File.countDocuments({ type: 'folder', isTrashed: false }),
        ShareLink.countDocuments({ isActive: true }),
        AuditLog.countDocuments({ status: 'blocked' }),
        User.aggregate([
          {
            $group: {
              _id: null,
              totalUsed: { $sum: '$storageUsed' },
              totalQuota: { $sum: '$storageQuota' },
            },
          },
        ]),
      ]);

    const storage = storageAgg[0] || { totalUsed: 0, totalQuota: 0 };

    res.json({
      totalUsers,
      totalFiles,
      totalFolders,
      activeLinks,
      blockedEvents,
      totalStorageUsed: storage.totalUsed,
      totalStorageQuota: storage.totalQuota,
      storageProvider: getActiveProvider(),
      storageLabel: env.storageLabel,
    });
  } catch (err) {
    next(err);
  }
};

exports.listUsers = async (req, res, next) => {
  try {
    const users = await User.find().sort({ createdAt: -1 });
    res.json({ users: users.map((u) => u.toSafeJSON()) });
  } catch (err) {
    next(err);
  }
};

exports.updateUser = async (req, res, next) => {
  try {
    const { role, storageQuotaMB, isActive } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ error: 'Không tìm thấy người dùng.' });
    }

    if (user._id.toString() === req.user._id.toString() && isActive === false) {
      return res.status(400).json({ error: 'Không thể tự vô hiệu hóa tài khoản Admin đang đăng nhập.' });
    }

    if (role && ['user', 'admin'].includes(role)) {
      user.role = role;
    }
    if (storageQuotaMB !== undefined && Number(storageQuotaMB) >= 10) {
      user.storageQuota = Math.round(Number(storageQuotaMB) * 1024 * 1024);
    }
    if (typeof isActive === 'boolean') {
      user.isActive = isActive;
    }

    await user.save();

    await logAudit(req, {
      action: 'ADMIN_USER_UPDATE',
      resourceType: 'user',
      resourceId: user._id,
      status: 'success',
      details: `Admin cập nhật user ${user.email}: role=${user.role}, quota=${Math.round(user.storageQuota / (1024 * 1024))}MB, active=${user.isActive}`,
    });

    res.json({ user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
};

exports.getAuditLogs = async (req, res, next) => {
  try {
    const { status = '', resourceType = '', limit = '100' } = req.query;
    const query = {};
    if (status && ['success', 'failure', 'blocked'].includes(status)) {
      query.status = status;
    }
    if (typeof resourceType === 'string' && ALLOWED_RESOURCE_TYPES.has(resourceType)) {
      query.resourceType = resourceType;
    }

    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 500);
    const logs = await AuditLog.find(query).sort({ createdAt: -1 }).limit(parsedLimit);

    res.json({ logs });
  } catch (err) {
    next(err);
  }
};
