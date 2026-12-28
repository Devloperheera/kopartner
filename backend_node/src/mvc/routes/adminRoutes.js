/**
 * Admin Routes
 */

const express = require('express');
const { requireAdmin, can } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const adminController = require('../controllers/adminController');
const chatController = require('../controllers/chatController');
const adminServicePurchaseController = require('../controllers/adminServicePurchaseController');
const adminReviewController = require('../controllers/adminReviewController');
const authController = require('../controllers/authController');
const adminPlanController = require('../controllers/adminPlanController');
const adminMembershipPlanController = require('../controllers/adminMembershipPlanController');
const adminBannerController = require('../controllers/adminBannerController');
const adminPushNotificationController = require('../controllers/adminPushNotificationController');
const adminDbBackupController = require('../controllers/adminDbBackupController');
const { adminSiteContentController } = require('../controllers/siteContentController');
const adminAccessController = require('../controllers/adminAccessController');
const rebookDiscountController = require('../controllers/rebookDiscountController');

const router = express.Router();

// ---------- PUBLIC AUTH (no token required) ----------
router.post('/login', authController.adminLogin);
router.post('/login-verify-otp', authController.adminVerifyLoginOtp);
router.post('/send-login-otp', adminController.sendLoginOtp);
router.post('/forgot-password', adminController.forgotPassword);
router.post('/verify-otp', adminController.verifyOtp);
router.post('/reset-password', adminController.resetPassword);

// All routes below require admin authentication
router.use(requireAdmin);

// Every route below needs a can(...) check, except the admin's own account (/me).
// Tests fail when a new route is added without one.

// ---------- MY ACCOUNT ----------
router.get('/me', adminAccessController.me);
router.post('/me/password', adminAccessController.changeOwnPassword);

// ---------- ADMIN USERS, ROLES & PERMISSIONS ----------
router.get('/permissions', can('roles.view'), adminAccessController.permissionCatalog);
router.get('/roles', can('roles.view', 'admin_users.view'), adminAccessController.listRoles);
router.post('/roles', can('roles.create'), adminAccessController.createRole);
router.put('/roles/:id', can('roles.edit'), adminAccessController.updateRole);
router.delete('/roles/:id', can('roles.delete'), adminAccessController.deleteRole);
router.get('/admin-users', can('admin_users.view'), adminAccessController.listAdmins);
router.post('/admin-users', can('admin_users.create'), adminAccessController.createAdmin);
router.patch('/admin-users/:id', can('admin_users.edit'), adminAccessController.updateAdmin);
router.post('/admin-users/:id/resend-credentials', can('admin_users.edit'), adminAccessController.resendCredentials);
router.delete('/admin-users/:id', can('admin_users.delete'), adminAccessController.deleteAdmin);

// ---------- DASHBOARD ----------
router.get('/stats', can('dashboard.users', 'dashboard.bookings', 'dashboard.revenue', 'dashboard.memberships'), adminController.getStats);
router.get('/stats/logins', can('dashboard.logins'), adminController.getLoginStats);
router.get('/stats/logins/total', can('dashboard.logins'), adminController.getLoginTotals);

// ---------- USER MANAGEMENT ----------
router.get('/users', can('users.view'), adminController.getUsers);
router.patch('/users/:user_id', can('users.edit'), adminController.updateUser);
router.patch('/users/:user_id/status', can('users.status'), adminController.updateUserStatus);
router.delete('/users/:user_id', can('users.delete'), adminController.deleteUser);
router.post('/users/:user_id/restore', can('users.delete'), adminController.restoreUser);
router.get('/users/:user_id/full', can('users.view'), adminController.getFullUser);
router.patch('/users/:user_id/update-stats', can('transactions.edit'), adminController.updateUserStats);

// ---------- KOPARTNER MANAGEMENT ----------
router.post('/kopartners/:user_id/activate', can('users.activate'), adminController.activateKoPartner);
router.post('/kopartners/:user_id/deactivate', can('users.activate'), adminController.deactivateKoPartner);
router.post('/kopartners/bulk-activate', can('users.activate'), adminController.bulkActivateKoPartners);
router.post('/kopartners/:user_id/membership', can('users.membership'), adminController.manageMembership);

// ---------- BOOKING MANAGEMENT ----------
router.get('/bookings', can('bookings.view'), adminController.getBookings);

// ✅ ADMIN COMPLETE BOOKING (NEW)
router.post(
  '/bookings/:booking_id/complete',
  can('bookings.complete'),
  adminController.completeBookingByAdmin
);

router.post('/bookings/:booking_id/payout', can('bookings.payout'), adminController.markPayout);
router.patch('/bookings/:booking_id/review', can('reviews.edit'), adminController.modifyReview);
router.post('/bookings/:booking_id/cancel', can('bookings.cancel'), adminController.cancelBooking);

router.get('/bookings/:booking_id/chat', can('bookings.chat'), chatController.getAdminBookingChat);
router.delete('/bookings/:booking_id/chat', can('bookings.chat_delete'), chatController.deleteAdminBookingChat);
router.delete('/bookings/:booking_id/chat/messages/:message_id', can('bookings.chat_delete'), chatController.deleteAdminChatMessage);

// ---------- PAYMENT MANAGEMENT ----------
router.get('/transactions', can('transactions.view'), adminController.getTransactions);
router.post('/payments/:transaction_id/reconcile', can('transactions.reconcile'), adminController.reconcilePayment);
router.post('/payments/reconcile-all', can('transactions.reconcile'), adminController.reconcileAllPayments);
router.patch('/transactions/:transaction_id/update-amount', can('transactions.edit'), adminController.updateTransactionAmount);
router.post('/users/:user_id/credits', can('users.credits'), adminController.addCredit);
router.delete('/transactions/:transaction_id', can('transactions.delete', 'users.credits'), adminController.deleteCredit);

// ============================================
// ✅ BANNER ROUTES - CORRECT ORDER
// ============================================

// ⚠️ IMPORTANT: Specific routes MUST come BEFORE generic /:id routes

// Get banner stats (specific route)
router.get('/banners/stats', can('banners.view'), adminBannerController.getBannerStats);

// Get active banners (public - no auth)
router.get('/banners/public/active', can('banners.view'), adminBannerController.getActiveBanners);

// Get all banners (admin)
router.get('/banners', can('banners.view'), adminBannerController.getBanners);

// Create banner (with image upload)
router.post(
  '/banners',
  can('banners.create'),
  upload.single('image'),
  adminBannerController.createBanner
);

// ⚠️ Generic /:id routes MUST come AFTER specific routes

// Get single banner by ID
router.get('/banners/:id', can('banners.view'), adminBannerController.getBannerById);

// Update banner (with image upload)
router.put(
  '/banners/:id',
  can('banners.edit'),
  upload.single('image'),
  adminBannerController.updateBanner
);

// Toggle banner status
router.patch('/banners/:id/toggle-status', can('banners.edit'), adminBannerController.toggleStatus);

// Delete banner
router.delete('/banners/:id', can('banners.delete'), adminBannerController.deleteBanner);

// ============================================
// SERVICE PURCHASE ROUTES
// ============================================

// Rebook discount settings (admin % OFF during in-progress booking)
router.get('/rebook-discount-settings', can('service_purchases.view', 'service_purchases.discount'), rebookDiscountController.getSettings);
router.put('/rebook-discount-settings', can('service_purchases.discount'), rebookDiscountController.updateSettings);

router.get('/service-purchases/services', can('service_purchases.view'), adminServicePurchaseController.getServices);
router.get('/service-purchases', can('service_purchases.view'), adminServicePurchaseController.getServicePurchases);
router.get('/service-purchases/stats', can('service_purchases.view'), adminServicePurchaseController.getPurchaseStats);
router.get('/service-purchases/:purchase_id', can('service_purchases.view'), adminServicePurchaseController.getServicePurchaseById);
router.get('/users/:user_id/service-purchases', can('service_purchases.view'), adminServicePurchaseController.getUserServicePurchases);
router.patch('/service-purchases/:purchase_id/amount', can('service_purchases.edit'), adminServicePurchaseController.updatePurchaseAmount);
router.post('/service-purchases/:purchase_id/remove-credits', can('service_purchases.edit'), adminServicePurchaseController.removeCredits);
router.patch('/service-purchases/:purchase_id/toggle', can('service_purchases.edit'), adminServicePurchaseController.togglePurchaseStatus);
router.post('/service-purchases/:purchase_id/make-available', can('service_purchases.edit'), adminServicePurchaseController.makeCreditAvailable);
router.get('/export/service-purchases', can('service_purchases.export'), adminServicePurchaseController.exportServicePurchases);

// ============================================
// REVIEW MANAGEMENT ROUTES
// ============================================

router.get('/reviews', can('reviews.view'), adminReviewController.getReviews);
router.get('/reviews/stats', can('reviews.view'), adminReviewController.getReviewStats);
router.get('/reviews/export', can('reviews.view'), adminReviewController.exportReviews);
router.get('/reviews/:review_id', can('reviews.view'), adminReviewController.getReviewById);
router.patch('/reviews/:review_id', can('reviews.edit'), adminReviewController.updateReview);
router.delete('/reviews/:review_id', can('reviews.delete'), adminReviewController.deleteReview);

// ============================================
// SERVICE PLAN ROUTES
// ============================================

router.get('/plans', can('service_plans.view'), adminPlanController.getPlans);
router.get('/plans/:id', can('service_plans.view'), adminPlanController.getPlanById);
router.post('/plans', can('service_plans.create'), adminPlanController.createPlan);
router.put('/plans/:id', can('service_plans.edit'), adminPlanController.updatePlan);
router.delete('/plans/:id', can('service_plans.delete'), adminPlanController.deletePlan);
router.patch('/plans/:id/toggle-status', can('service_plans.edit'), adminPlanController.togglePlanStatus);
router.patch('/plans/:id/toggle-field', can('service_plans.edit'), adminPlanController.toggleField);
router.patch('/plans/:id/order', can('service_plans.edit'), adminPlanController.updatePlanOrder);

// Public routes (no auth)
router.get('/plans/active', can('service_plans.view'), adminPlanController.getActivePlans);
router.get('/plans/home', can('service_plans.view'), adminPlanController.getHomePlans);

// ============================================
// MEMBERSHIP PLAN ROUTES
// ============================================

router.get('/membership-plans', can('membership_plans.view'), adminMembershipPlanController.getPlans);
router.get('/membership-plans/stats', can('membership_plans.view'), adminMembershipPlanController.getPlanStats);
router.get('/membership-plans/export', can('membership_plans.view'), adminMembershipPlanController.exportPlans);
router.get('/membership-plans/public/active', can('membership_plans.view'), adminMembershipPlanController.getActivePlans);
router.get('/membership-plans/:id', can('membership_plans.view'), adminMembershipPlanController.getPlanById);
router.post('/membership-plans', can('membership_plans.create'), adminMembershipPlanController.createPlan);
router.put('/membership-plans/:id', can('membership_plans.edit'), adminMembershipPlanController.updatePlan);
router.delete('/membership-plans/:id', can('membership_plans.delete'), adminMembershipPlanController.deletePlan);
router.patch('/membership-plans/:id/toggle-status', can('membership_plans.edit'), adminMembershipPlanController.toggleStatus);
router.patch('/membership-plans/:id/order', can('membership_plans.edit'), adminMembershipPlanController.updateOrder);

// ============================================
// EXPORTS
// ============================================

router.get('/export/counts', can('reports.view'), adminController.getExportCounts);
router.get('/export/users', can('reports.users'), adminController.exportUsers);
router.get('/export/bookings', can('reports.bookings'), adminController.exportBookings);
router.get('/export/gst', can('reports.gst'), adminController.exportGst);
router.get('/export/transactions', can('reports.transactions'), adminController.exportTransactions);

// ============================================
// DATABASE BACKUP
// ============================================

router.get('/db-backup/jobs', can('db_backup.view'), adminDbBackupController.listJobs);
router.post('/db-backup/start', can('db_backup.create'), adminDbBackupController.startBackup);
router.get('/db-backup/:id', can('db_backup.view'), adminDbBackupController.getJob);
router.get('/db-backup/:id/download', can('db_backup.download'), adminDbBackupController.downloadBackup);
router.post('/db-backup/:id/cancel', can('db_backup.delete'), adminDbBackupController.cancelJob);
router.delete('/db-backup/:id', can('db_backup.delete'), adminDbBackupController.deleteJob);

// ============================================
// SITE CONTENT (About, Policies, FAQ, Contact)
// ============================================

router.get('/site-content', can('site_content.view'), adminSiteContentController.listPages);
router.get('/site-content/:slug', can('site_content.view'), adminSiteContentController.getPage);
router.put('/site-content/:slug', can('site_content.edit'), adminSiteContentController.updatePage);

// ============================================
// PUSH NOTIFICATIONS (FCM)
// ============================================

router.get('/push-notifications/stats', can('push.view'), adminPushNotificationController.getStats);
router.get('/push-notifications/filter-options', can('push.view'), adminPushNotificationController.getFilterOptions);
router.get('/push-notifications/audience', can('push.view'), adminPushNotificationController.listAudienceUsers);
router.get('/push-notifications/audience/count', can('push.view'), adminPushNotificationController.countAudience);
router.post('/push-notifications/preview-audience', can('push.view'), adminPushNotificationController.previewAudience);
router.post('/push-notifications/audience/count', can('push.view'), adminPushNotificationController.countAudience);

router.get('/push-groups', can('push.view'), adminPushNotificationController.listGroups);
router.post('/push-groups', can('push.manage'), adminPushNotificationController.createGroup);
router.get('/push-groups/:id', can('push.view'), adminPushNotificationController.getGroup);
router.post('/push-groups/:id/preview-audience', can('push.view'), adminPushNotificationController.previewGroupAudience);
router.put('/push-groups/:id', can('push.manage'), adminPushNotificationController.updateGroup);
router.delete('/push-groups/:id', can('push.manage'), adminPushNotificationController.deleteGroup);
router.post('/push-groups/:id/members', can('push.manage'), adminPushNotificationController.addGroupMembers);
router.delete('/push-groups/:id/members/:user_id', can('push.manage'), adminPushNotificationController.removeGroupMember);

router.get('/push-notifications', can('push.view'), adminPushNotificationController.listCampaigns);
router.post('/push-notifications', can('push.manage'), adminPushNotificationController.createCampaign);
router.get('/push-notifications/:id', can('push.view'), adminPushNotificationController.getCampaign);
router.put('/push-notifications/:id', can('push.manage'), adminPushNotificationController.updateCampaign);
router.delete('/push-notifications/:id', can('push.manage'), adminPushNotificationController.deleteCampaign);
router.post('/push-notifications/:id/send', can('push.send'), adminPushNotificationController.sendCampaign);
router.get('/push-notifications/:id/history', can('push.view'), adminPushNotificationController.getCampaignHistory);

module.exports = router;