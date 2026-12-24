const express = require('express');
const approvalController = require('../controllers/approvalController');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get('/public-library', approvalController.listPublicLibrary);
router.get('/mine', approvalController.listMyRequests);
router.post('/', approvalController.createRequest);

// Admin approval management
router.get('/', requireAdmin, approvalController.listAllRequests);
router.patch('/:id/review', requireAdmin, approvalController.reviewRequest);

module.exports = router;
