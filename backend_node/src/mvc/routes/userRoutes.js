/**
 * User Routes - Profile management
 */

const express = require('express');
const { requireUser } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const userController = require('../controllers/userController');

const router = express.Router();

// All routes require authentication
router.use(requireUser);

// ============================================
// ✅ PROFILE APIs
// ============================================

// Get profile
router.get('/me', userController.getProfile);

// Update profile
router.put('/me/profile', userController.updateProfile);

// ✅ Upload profile photo - field name 'photo'
router.post(
  '/me/photo',
  upload.single('photo'),
  userController.uploadPhoto
);

// Delete profile photo
router.delete('/me/photo', userController.deletePhoto);

// Accept terms
router.post('/me/accept-terms', userController.acceptTerms);

// ============================================
// ✅ PHONE & EMAIL APIs
// ============================================

// Change phone
router.post('/me/change-phone', userController.changePhone);

// Verify phone change
router.post('/me/verify-change-phone', userController.verifyChangePhone);

// Change email
router.post('/me/change-email', userController.changeEmail);

// Verify email change
router.post('/me/verify-change-email', userController.verifyChangeEmail);

// ============================================
// ✅ KOPARTNER UPGRADE
// ============================================

// Upgrade to KoPartner
router.post('/me/kopartner-upgrade', userController.upgradeToKoPartner);

// ============================================
// ✅ DOCUMENTS APIs
// ============================================

// Get documents
router.get('/me/documents', userController.getDocuments);

// Upload document - field name 'document'
router.post(
  '/me/documents',
  upload.single('document'),
  userController.uploadDocument
);

// Get specific document
router.get('/me/documents/:document_id', userController.getDocument);

// Update document - field name 'document'
router.put(
  '/me/documents/:document_id',
  upload.single('document'),
  userController.updateDocument
);

// Delete document
router.delete('/me/documents/:document_id', userController.deleteDocument);

// ============================================
// ✅ ✅ ✅ DEVICE INFO APIs (NEW)
// ============================================

/**
 * Update device info only
 * POST /api/v1/user/device-info
 */
router.post('/device-info', userController.updateDeviceInfo);

/**
 * Update FCM token only
 * POST /api/v1/user/fcm-token
 */
router.post('/fcm-token', userController.updateFcmToken);

/**
 * Clear FCM token (on logout)
 * DELETE /api/v1/user/fcm-token
 */
router.delete('/fcm-token', userController.clearFcmToken);

/**
 * Update country info only
 * POST /api/v1/user/country-info
 */
router.post('/country-info', userController.updateCountryInfo);

/**
 * Update battery info only
 * POST /api/v1/user/battery-info
 */
router.post('/battery-info', userController.updateBatteryInfo);

// ============================================
// ✅ PUBLIC PROFILE
// ============================================

// Get public user profile
router.get('/:user_id', userController.getPublicProfile);

module.exports = router;