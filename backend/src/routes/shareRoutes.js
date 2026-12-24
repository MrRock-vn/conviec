const express = require('express');
const shareController = require('../controllers/shareController');
const { authenticate } = require('../middleware/auth');
const { sharePasswordLimiter } = require('../middleware/security');

const router = express.Router();

// Public share link endpoints (no auth required)
router.get('/public/:token', shareController.getPublicLinkInfo);
router.post('/public/:token/download', sharePasswordLimiter, shareController.downloadPublicLink);

// Authenticated sharing endpoints
router.use(authenticate);

router.get('/shared-with-me', shareController.listSharedWithMe);
router.get('/file/:fileId', shareController.listFileShares);
router.post('/user', shareController.shareWithUser);
router.delete('/user/:shareId', shareController.revokeShare);
router.post('/link', shareController.createShareLink);
router.delete('/link/:linkId', shareController.revokeShareLink);

module.exports = router;
