/**
 * Main Router - Aggregates all route modules
 */

const express = require('express');
const authRoutes = require('./authRoutes');
const userRoutes = require('./userRoutes');
const bookingRoutes = require('./bookingRoutes');
const paymentRoutes = require('./paymentRoutes');
const adminRoutes = require('./adminRoutes');
const searchRoutes = require('./searchRoutes');
const serviceRoutes = require('./serviceRoutes'); // ✅ Import service routes
const bannerRoutes = require('./bannerRoutes'); // ✅ Import banner routes
const siteContentRoutes = require('./siteContentRoutes');
const notificationRoutes = require('./notificationRoutes');

const router = express.Router();

// Health check
router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

// Auth routes
router.use('/auth', authRoutes);

// User routes
router.use('/user', userRoutes);

// In-app notifications (bell / inbox)
router.use('/notifications', notificationRoutes);

// Booking routes
router.use('/bookings', bookingRoutes);

// Payment routes
router.use('/payments', paymentRoutes);

// Admin routes
router.use('/admin', adminRoutes);

// Search routes
router.use('/search', searchRoutes);

// ✅ Service routes - Database se services fetch karega
router.use('/services', serviceRoutes);

// ✅ Banner routes - User app ke liye public banners
router.use('/banners', bannerRoutes);

// Public site content (About, Policies, FAQ, Contact, Help)
router.use('/content', siteContentRoutes);

module.exports = router;