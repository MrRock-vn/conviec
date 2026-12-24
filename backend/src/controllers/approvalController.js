const ApprovalRequest = require('../models/ApprovalRequest');
const File = require('../models/File');
const User = require('../models/User');
const { serializeFile } = require('./fileController');
const { notifyUser } = require('../utils/wsServer');
const { logAudit } = require('../utils/audit');

exports.createRequest = async (req, res, next) => {
  try {
    const { type, fileId = null, requestedQuotaMB = null, reason = '' } = req.body;
    if (!['public_file', 'quota_upgrade'].includes(type)) {
      return res.status(400).json({ error: 'Loại yêu cầu phải là public_file hoặc quota_upgrade.' });
    }

    let file = null;
    if (type === 'public_file') {
      if (!fileId) {
        return res.status(400).json({ error: 'Vui lòng chọn tập tin/video muốn công khai.' });
      }
      file = await File.findOne({ _id: fileId, owner: req.user._id, type: 'file', isTrashed: false });
      if (!file) {
        return res.status(404).json({ error: 'Không tìm thấy tập tin hoặc bạn không phải chủ sở hữu.' });
      }
      file.approvalStatus = 'pending';
      await file.save();
    } else {
      const mb = Number(requestedQuotaMB);
      if (!Number.isFinite(mb) || mb < 100 || mb > 10000) {
        return res.status(400).json({ error: 'Hạn mức yêu cầu phải từ 100 MB đến 10,000 MB.' });
      }
    }

    const request = await ApprovalRequest.create({
      user: req.user._id,
      type,
      file: file ? file._id : null,
      requestedQuotaMB: type === 'quota_upgrade' ? Number(requestedQuotaMB) : null,
      reason: typeof reason === 'string' ? reason.trim().slice(0, 500) : '',
    });

    await logAudit(req, {
      action: 'APPROVAL_REQUEST_CREATED',
      resourceType: 'approval',
      resourceId: request._id,
      status: 'success',
      details:
        type === 'public_file'
          ? `Yêu cầu công khai "${file.name}" lên thư viện chung.`
          : `Yêu cầu nâng hạn mức dung lượng lên ${requestedQuotaMB} MB.`,
    });

    res.status(201).json({ request });
  } catch (err) {
    next(err);
  }
};

exports.listMyRequests = async (req, res, next) => {
  try {
    const requests = await ApprovalRequest.find({ user: req.user._id })
      .populate('file', 'name mimeType size visibility approvalStatus')
      .populate('reviewedBy', 'name email')
      .sort({ createdAt: -1 });
    res.json({ requests });
  } catch (err) {
    next(err);
  }
};

exports.listPublicLibrary = async (req, res, next) => {
  try {
    const files = await File.find({
      type: 'file',
      visibility: 'public',
      approvalStatus: 'approved',
      isTrashed: false,
    })
      .populate('owner', 'name email')
      .sort({ updatedAt: -1 });

    res.json({
      files: files.map((f) => ({
        ...serializeFile(f, 'public'),
        ownerInfo: f.owner ? { name: f.owner.name, email: f.owner.email } : null,
      })),
    });
  } catch (err) {
    next(err);
  }
};

exports.listAllRequests = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status && ['pending', 'approved', 'rejected'].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const requests = await ApprovalRequest.find(filter)
      .populate('user', 'name email storageUsed storageQuota')
      .populate('file', 'name mimeType size visibility approvalStatus')
      .populate('reviewedBy', 'name email')
      .sort({ createdAt: -1 });

    res.json({ requests });
  } catch (err) {
    next(err);
  }
};

exports.reviewRequest = async (req, res, next) => {
  try {
    const { decision, reviewNote = '' } = req.body;
    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ error: 'Quyết định duyệt phải là approved hoặc rejected.' });
    }

    const request = await ApprovalRequest.findById(req.params.id).populate('file');
    if (!request) {
      return res.status(404).json({ error: 'Không tìm thấy yêu cầu xét duyệt.' });
    }
    if (request.status !== 'pending') {
      return res.status(400).json({ error: 'Yêu cầu này đã được xử lý trước đó.' });
    }

    request.status = decision;
    request.reviewedBy = req.user._id;
    request.reviewNote = typeof reviewNote === 'string' ? reviewNote.trim().slice(0, 500) : '';
    request.reviewedAt = new Date();
    await request.save();

    if (request.type === 'public_file' && request.file) {
      const file = await File.findById(request.file._id);
      if (file) {
        file.approvalStatus = decision;
        if (decision === 'approved') {
          file.visibility = 'public';
        }
        await file.save();
      }
    } else if (request.type === 'quota_upgrade' && decision === 'approved' && request.requestedQuotaMB) {
      await User.updateOne(
        { _id: request.user },
        { storageQuota: request.requestedQuotaMB * 1024 * 1024 }
      );
    }

    const summaryText =
      decision === 'approved'
        ? `Yêu cầu (${request.type}) của bạn đã được Quản trị viên PHÊ DUYỆT.`
        : `Yêu cầu (${request.type}) của bạn bị TỪ CHỐI${request.reviewNote ? `: ${request.reviewNote}` : '.'}`;

    await logAudit(req, {
      action: decision === 'approved' ? 'APPROVAL_APPROVED' : 'APPROVAL_REJECTED',
      resourceType: 'approval',
      resourceId: request._id,
      status: 'success',
      details: `${summaryText} (Admin: ${req.user.email})`,
    });

    notifyUser(request.user, {
      type: 'APPROVAL_REVIEWED',
      requestId: request._id,
      decision,
      reviewNote: request.reviewNote,
      message: summaryText,
    });

    res.json({ request, message: summaryText });
  } catch (err) {
    next(err);
  }
};
