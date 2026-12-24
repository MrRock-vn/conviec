const express = require('express');
const aiController = require('../controllers/aiController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.post('/analyze/:fileId', aiController.analyzeFile);
router.post('/search', aiController.smartSearch);

module.exports = router;
