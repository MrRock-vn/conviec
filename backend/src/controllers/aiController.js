const File = require('../models/File');
const Share = require('../models/Share');
const { resolveAccess, serializeFile } = require('./fileController');
const { readAndDecryptFile } = require('../utils/crypto');
const { analyzeFileWithAI, smartSearchWithAI } = require('../utils/gemini');
const { logAudit } = require('../utils/audit');

exports.analyzeFile = async (req, res, next) => {
  try {
    const file = await File.findById(req.params.fileId);
    if (!file || file.type !== 'file' || file.isTrashed) {
      return res.status(404).json({ error: 'Không tìm thấy tập tin.' });
    }

    // Strict Least Privilege check — AI NEVER reads files the current user cannot access
    const access = await resolveAccess(file, req.user._id);
    if (!access) {
      await logAudit(req, {
        action: 'AI_IDOR_BLOCKED',
        resourceType: 'security',
        resourceId: file._id,
        status: 'blocked',
        details: `Chặn yêu cầu AI phân tích tập tin ${file._id} không thuộc quyền của ${req.user.email}`,
      });
      return res.status(403).json({ error: 'Bạn không có quyền truy cập tập tin này để phân tích AI.' });
    }

    let textExcerpt = '';
    if (file.mimeType?.startsWith('text/') || file.mimeType === 'application/json') {
      try {
        const plain = await readAndDecryptFile(file.storageKey, file.encryption);
        textExcerpt = plain.toString('utf8').slice(0, 1200);
      } catch {
        textExcerpt = '';
      }
    }

    const analysis = await analyzeFileWithAI(file, textExcerpt);

    if (access === 'owner' || access === 'edit') {
      file.tags = analysis.tags;
      file.description = analysis.description;
      file.aiSummary = analysis.summary;
      await file.save();
    }

    await logAudit(req, {
      action: 'AI_FILE_ANALYZE',
      resourceType: 'ai',
      resourceId: file._id,
      status: 'success',
      details: `Trợ lý AI phân tích "${file.name}" (provider=${analysis.provider})`,
    });

    res.json({
      analysis,
      file: serializeFile(file, access),
    });
  } catch (err) {
    next(err);
  }
};

exports.smartSearch = async (req, res, next) => {
  try {
    const { query } = req.body;
    if (typeof query !== 'string' || !query.trim()) {
      return res.status(400).json({ error: 'Vui lòng nhập nội dung cần tìm kiếm thông minh.' });
    }

    // Least Privilege: fetch ONLY files owned by user OR shared with user OR approved public library
    const [ownedFiles, sharedRecords, publicFiles] = await Promise.all([
      File.find({ owner: req.user._id, type: 'file', isTrashed: false }).limit(100),
      Share.find({ sharedWith: req.user._id }).populate({
        path: 'file',
        match: { type: 'file', isTrashed: false },
      }),
      File.find({ type: 'file', visibility: 'public', approvalStatus: 'approved', isTrashed: false }).limit(50),
    ]);

    const seen = new Set();
    const accessible = [];
    for (const f of ownedFiles) {
      seen.add(f._id.toString());
      accessible.push(serializeFile(f, 'owner'));
    }
    for (const s of sharedRecords) {
      if (s.file && !seen.has(s.file._id.toString())) {
        seen.add(s.file._id.toString());
        accessible.push(serializeFile(s.file, s.permission));
      }
    }
    for (const f of publicFiles) {
      if (!seen.has(f._id.toString())) {
        seen.add(f._id.toString());
        accessible.push(serializeFile(f, 'public'));
      }
    }

    const result = await smartSearchWithAI(query.trim(), accessible);

    await logAudit(req, {
      action: 'AI_SMART_SEARCH',
      resourceType: 'ai',
      status: 'success',
      details: `Tìm kiếm AI "${query.trim().slice(0, 60)}" trên ${accessible.length} file hợp lệ -> ${result.matches.length} kết quả.`,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
};
