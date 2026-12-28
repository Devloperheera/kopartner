/**
 * Payment Routes
 */

const express = require('express');
const { requireUser, requireAdmin, can } = require('../middleware/auth');
const { validate } = require('../middleware/validation');
const paymentController = require('../controllers/paymentController');
const bookingController = require('../controllers/bookingController'); // ✅ Add this import
const rebookDiscountController = require('../controllers/rebookDiscountController');
const { paymentValidators } = require('../validators');

const router = express.Router();

// ---------- PUBLIC ROUTES ----------
router.get('/plans', paymentController.getPlans);

// ---------- WEBHOOK (No Auth) ----------
router.post('/webhook', paymentController.webhook);

// ---------- PROTECTED ROUTES ----------
router.use(requireUser);

// Rebook offer while in-progress booking (client)
router.get('/rebook-offer', rebookDiscountController.getOffer);

// ✅ Create payment session for service/membership purchase
router.post(
  '/create-session',
  paymentController.createPaymentSession
);

// Membership
router.get('/membership-status', paymentController.getMembershipStatus);
router.post(
  '/membership',
  validate(paymentValidators.membershipPayment),
  paymentController.purchaseMembership
);

// Service Credits
router.post(
  '/service',
  validate(paymentValidators.servicePayment),
  paymentController.purchaseServiceCredit
);

// Credits
router.get('/credits/summary', paymentController.getCreditsSummary);
router.get('/credits', paymentController.getCredits);
router.get('/credit-history', paymentController.getCreditHistory);

// Transactions
router.get('/my', paymentController.getMyTransactions);
router.get('/:transaction_id', paymentController.getTransaction);

// Verify Payment
router.post(
  '/verify',
  validate(paymentValidators.verifyPayment),
  paymentController.verifyPayment
);

// ✅ ✅ ✅ ADD THIS: Assign booking from service credit
router.post(
  '/assign-booking',
  requireUser,
  bookingController.assignBooking
);

// ---------- ADMIN ROUTES ----------
// Payment Reconciliation
router.post(
  '/admin/payments/:transaction_id/reconcile',
  requireAdmin,
  can('transactions.reconcile'),
  paymentController.reconcilePayment
);

router.post(
  '/admin/payments/reconcile-all',
  requireAdmin,
  can('transactions.reconcile'),
  paymentController.reconcileAllPayments
);

// Admin Transactions
router.get(
  '/admin/transactions',
  requireAdmin,
  can('transactions.view'),
  paymentController.getAdminTransactions
);

// Export Transactions
router.get(
  '/admin/export/transactions',
  requireAdmin,
  can('reports.transactions'),
  paymentController.exportTransactions
);

module.exports = router;