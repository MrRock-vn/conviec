const express = require('express');
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { loginLimiter, registerLimiter } = require('../middleware/security');

const router = express.Router();

router.get('/csrf-token', authController.getCsrfToken);
router.get('/captcha/challenge', authController.getCaptchaChallenge);
router.post('/captcha/verify', authController.verifyCaptcha);

router.post('/register', registerLimiter, authController.register);
router.post('/login', loginLimiter, authController.login);
router.post('/verify-2fa', loginLimiter, authController.verify2FA);
router.post('/forgot-password', loginLimiter, authController.forgotPassword);
router.post('/reset-password', loginLimiter, authController.resetPassword);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);

router.get('/me', authenticate, authController.me);
router.post('/2fa/email/toggle', authenticate, authController.toggleEmail2FA);
router.post('/2fa/setup', authenticate, authController.setup2FA);
router.post('/2fa/enable', authenticate, authController.enable2FA);
router.post('/2fa/disable', authenticate, authController.disable2FA);

module.exports = router;
