/**
 * Auth Routes - User authentication
 */

const express = require('express');
const { requireUser } = require('../middleware/auth');
const { validate } = require('../middleware/validation');
const authController = require('../controllers/authController');
const { authValidators } = require('../validators');

const router = express.Router();

// ---------- PUBLIC AUTH ----------
router.post('/register', validate(authValidators.register), authController.register);
router.post('/login', validate(authValidators.login), authController.login);
router.post('/login-otp', validate(authValidators.loginOtp), authController.loginWithOtp);
router.post('/logout', validate(authValidators.logout), authController.logout);
router.post('/refresh', validate(authValidators.refresh), authController.refreshToken);
router.post('/send-otp', validate(authValidators.sendOtp), authController.sendOtp);
router.get('/verify-email', authController.verifyEmail);
router.post('/forgot-password', validate(authValidators.forgotPassword), authController.forgotPassword);
router.post('/reset-password', validate(authValidators.resetPassword), authController.resetPassword);

// ---------- DELETE ACCOUNT (WITHOUT OTP) ----------
// ✅ Public route - User can delete account with identifier + password
// ✅ Validation added
router.delete('/delete-account', validate(authValidators.deleteAccount), authController.deleteAccount);

// ---------- AUTHENTICATED ----------
router.post('/verify-phone', requireUser, validate(authValidators.verifyOtp), authController.verifyPhone);
router.post('/verify-email-otp', requireUser, validate(authValidators.verifyOtp), authController.verifyEmailOtp);
router.post('/change-password', requireUser, validate(authValidators.changePassword), authController.changePassword);
router.post('/accept-terms', requireUser, authController.acceptTerms);

module.exports = router;