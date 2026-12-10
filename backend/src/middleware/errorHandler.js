const multer = require('multer');
const env = require('../config/env');

function errorHandler(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: `Tập tin vượt quá dung lượng tối đa cho phép (${Math.round(env.maxFileSizeBytes / (1024 * 1024))} MB).`,
      });
    }
    return res.status(400).json({ error: `Lỗi tải lên tập tin: ${err.message}` });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({ error: 'Định dạng ID không hợp lệ.' });
  }

  if (err.message && err.message.includes('not allowed by CORS')) {
    return res.status(403).json({ error: err.message });
  }

  console.error('[ErrorHandler]', err);
  res.status(err.status || 500).json({
    error: env.isProd ? 'Đã xảy ra lỗi hệ thống nội bộ.' : err.message || 'Internal Server Error',
  });
}

module.exports = errorHandler;
