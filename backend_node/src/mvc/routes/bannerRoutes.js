/**
 * Banner Routes - For User App (Public)
 * GET /api/v1/banners
 */

const express = require('express');
const router = express.Router();
const bannerController = require('../controllers/bannerController');

// ============================================
// PUBLIC BANNER ROUTES (No auth required)
// ============================================

// Get active banners for user app (Home page)
router.get('/', bannerController.getActiveBanners);

// Get all banners (with optional filter)
router.get('/all', bannerController.getAllBanners);

// Get single banner by ID
router.get('/:id', bannerController.getBannerById);

// Track banner view
router.post('/:id/view', bannerController.trackView);

// Track banner click
router.post('/:id/click', bannerController.trackClick);

module.exports = router;