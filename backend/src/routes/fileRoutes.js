const express = require('express');
const fileController = require('../controllers/fileController');
const { authenticate } = require('../middleware/auth');
const { postMulterSanitize } = require('../middleware/security');
const upload = require('../middleware/upload');

const router = express.Router();

router.use(authenticate);

router.get('/', fileController.listFiles);
router.get('/activity', fileController.getMyActivity);
router.post('/folders', fileController.createFolder);
router.post('/upload', upload.single('file'), ...postMulterSanitize, fileController.uploadFile);
router.delete('/trash/empty', fileController.emptyTrash);

router.get('/:id', fileController.getFileMetadata);
router.get('/:id/download', fileController.downloadFile);
router.get('/:id/preview', fileController.previewFile);
router.get('/:id/stream', fileController.streamFile);
router.get('/:id/versions', fileController.listVersions);
router.post('/:id/versions/:versionNumber/restore', fileController.restoreVersion);
router.patch('/:id/visibility', fileController.updateVisibility);
router.patch('/:id/rename', fileController.renameFile);
router.post('/:id/trash', fileController.trashFile);
router.post('/:id/restore', fileController.restoreFile);
router.delete('/:id', fileController.permanentDeleteFile);

module.exports = router;
