/**
 * Payment Controller - Handles all payment related requests
 * Membership plans, service credits, payment verification
 */

const paymentService = require('../services/paymentService');
const { success, created } = require('../utils/responses');
// ✅ FIXED: Correct path for cashfree
const cashfree = require('../../utils/cashfree');  // src/utils/cashfree.js
const { settings } = require('../config');
const { Transaction } = require('../../models');
const { BadRequestError } = require('../errors');

class PaymentController {
  /**
   * Get all membership plans
   * GET /api/v1/payments/plans
   */
  async getPlans(req, res, next) {
    try {
      const plans = await paymentService.getPlans();
      return success(res, { plans }, 'Membership plans fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get current user's membership status
   * GET /api/v1/payments/membership-status
   */
  async getMembershipStatus(req, res, next) {
    try {
      const status = await paymentService.getMembershipStatus(req.user.id);
      return success(res, status, 'Membership status fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Purchase membership plan
   * POST /api/v1/payments/membership
   */
  async purchaseMembership(req, res, next) {
    try {
      const result = await paymentService.purchaseMembership(req.user, req.body);
      return created(res, result, 'Payment order created for membership');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Purchase service credits
   * POST /api/v1/payments/service
   */
  async purchaseServiceCredit(req, res, next) {
    try {
      const result = await paymentService.purchaseServiceCredit(req.user, req.body);
      return created(res, result, 'Payment order created for service credit');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Create payment session for service purchase
   * POST /api/v1/payments/create-session
   */
  async createPaymentSession(req, res, next) {
    try {
      const { type, serviceData, amount } = req.body;
      const user = req.user;

      console.log('📤 Creating payment session:', { type, amount, userId: user.id });

      // Validate amount
      if (!amount || amount <= 0) {
        throw new BadRequestError('Invalid amount', 'INVALID_AMOUNT');
      }

      // Generate unique order ID
      const orderId = `KP_SVC_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;

      // ✅ Get environment
      const environment = settings.CASHFREE_ENVIRONMENT || settings.cashfree?.environment || 'sandbox';
      const isProduction = environment.toUpperCase() === 'PRODUCTION';

      // ✅ Build return URL with HTTPS for production
      let frontendUrl = settings.FRONTEND_URL || 'http://localhost:3000';
      
      // ✅ If production and URL is http, convert to https
      if (isProduction && frontendUrl.startsWith('http://')) {
        frontendUrl = frontendUrl.replace('http://', 'https://');
        console.log('⚠️ Production mode: Converting to HTTPS:', frontendUrl);
      }

      const returnUrl = `${frontendUrl}/payment-status?order_id=${orderId}`;
      console.log('📤 Return URL:', returnUrl);

      // Prepare customer details
      const customerDetails = {
        customerId: user.id,
        customerPhone: user.phone || '9999999999',
        customerEmail: user.email || 'customer@example.com',
      };

      // Create order in Cashfree
      const cashfreeResponse = await cashfree.createOrder({
        orderId: orderId,
        amount: amount,
        customerId: customerDetails.customerId,
        customerPhone: customerDetails.customerPhone,
        customerEmail: customerDetails.customerEmail,
        returnUrl: returnUrl,
      });

      console.log('✅ Cashfree Response:', cashfreeResponse);

      // ✅ Check if payment_session_id exists
      if (!cashfreeResponse.payment_session_id) {
        throw new Error('Payment session ID not received from Cashfree');
      }

      // Save transaction in database
      const transaction = await Transaction.create({
        user_id: user.id,
        type: 'booking',
        amount: amount,
        status: 'pending',
        provider: 'cashfree',
        provider_order_id: orderId,
        provider_data: {
          serviceData: serviceData,
          customer_details: customerDetails,
          cashfree_response: cashfreeResponse,
        },
        reference_id: null,
        expires_at: new Date(Date.now() + 30 * 60 * 1000),
      });

      console.log('✅ Transaction saved:', transaction.id);

      // ✅ Build checkout URL
      const checkoutUrl = `https://${isProduction ? 'api' : 'sandbox'}.cashfree.com/pg/checkout?payment_session_id=${cashfreeResponse.payment_session_id}`;

      return res.json({
        success: true,
        data: {
          payment_session_id: cashfreeResponse.payment_session_id,
          order_id: orderId,
          transaction_id: transaction.id,
          payment_url: checkoutUrl,
          environment: environment,
        },
        message: 'Payment session created successfully',
      });

    } catch (error) {
      console.error('❌ Payment session error:', error);
      next(error);
    }
  }

  /**
   * Verify payment status
   * POST /api/v1/payments/verify
   */
  async verifyPayment(req, res, next) {
    try {
      const result = await paymentService.verifyPayment(req.user, req.body);
      return success(res, result, 'Payment verified successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Cashfree Webhook handler
   * POST /api/v1/payments/webhook
   */
  async webhook(req, res, next) {
    try {
      await paymentService.handleWebhook(req.body, req.rawBody, req.headers);
      return success(res, null, 'Webhook processed successfully');
    } catch (error) {
      // Always return 200 for webhooks to prevent retries
      console.error('Webhook error:', error.message);
      return success(res, null, 'Webhook received');
    }
  }

  /**
   * Get user's transactions
   * GET /api/v1/payments/my
   */
  async getMyTransactions(req, res, next) {
    try {
      const result = await paymentService.getMyTransactions(req.user.id, req.query);
      return success(res, result, 'Transactions fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get single transaction
   * GET /api/v1/payments/:transaction_id
   */
  async getTransaction(req, res, next) {
    try {
      const transaction = await paymentService.getTransaction(req.user.id, req.params.transaction_id);
      return success(res, transaction, 'Transaction fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get user's available credits
   * GET /api/v1/payments/credits
   */
  async getCredits(req, res, next) {
    try {
      const credits = await paymentService.getCredits(req.user.id);
      return success(res, credits, 'Credits fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get credit history
   * GET /api/v1/payments/credit-history
   */
  async getCreditHistory(req, res, next) {
    try {
      const result = await paymentService.getCreditHistory(req.user.id, req.query);
      return success(res, result, 'Credit history fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: Reconcile a single transaction
   * POST /api/v1/admin/payments/:transaction_id/reconcile
   */
  async reconcilePayment(req, res, next) {
    try {
      const result = await paymentService.reconcilePayment(req.params.transaction_id);
      return success(res, result, 'Payment reconciled successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: Reconcile all pending transactions
   * POST /api/v1/admin/payments/reconcile-all
   */
  async reconcileAllPayments(req, res, next) {
    try {
      const result = await paymentService.reconcileAllPayments();
      return success(res, result, `Reconciled ${result.reconciled} payments`);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: Get all transactions
   * GET /api/v1/admin/transactions
   */
  async getAdminTransactions(req, res, next) {
    try {
      const result = await paymentService.getAdminTransactions(req.query);
      return success(res, result, 'Transactions fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: Export transactions
   * GET /api/v1/admin/export/transactions
   */
  async exportTransactions(req, res, next) {
    try {
      const csv = await paymentService.exportTransactions(req.query);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=transactions_export.csv');
      return res.send(csv);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new PaymentController();