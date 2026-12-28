const express = require('express');
const router = express.Router();
const serviceController = require('../controllers/serviceController');
const { requireUser } = require('../middleware/auth');

// ============================================
// ✅ PUBLIC ROUTES (No auth required)
// ============================================

/**
 * ✅ NEW: Get services for home page only
 * GET /api/v1/services/home
 * MUST BE BEFORE /:key
 */
router.get('/home', serviceController.getHomeServices);

// ============================================
// ✅ AUTH REQUIRED ROUTES
// ============================================

// Get all services (requireUser optional - public or authenticated)
router.get('/', requireUser, serviceController.getServices);

// Get service by key - MUST BE LAST
router.get('/:key', requireUser, serviceController.getServiceByKey);

module.exports = router;