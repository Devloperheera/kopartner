/**
 * Payment Controller - Handles all payment related requests
 * Membership plans, service credits, payment verification
 */

const paymentService = require('../services/paymentService');
const { success, created } = require('../utils/responses');
const cashfree = require('../../utils/cashfree');
const { settings } = require('../config');
const { Transaction } = require('../../models');
const { BadRequestError } = require('../errors');

class PaymentController {
  async getPlans(req, res, next) {
    try {
      const plans = await paymentService.getPlans();
      return success(res, { plans }, 'Membership plans fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  async getMembershipStatus(req, res, next) {
    try {
      const status = await paymentService.getMembershipStatus(req.user.id);
      return success(res, status, 'Membership status fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  async purchaseMembership(req, res, next) {
    try {
      const result = await paymentService.purchaseMembership(req.user, req.body);
      return created(res, result, 'Payment order created for membership');
    } catch (error) {
      next(error);
    }
  }

  async purchaseServiceCredit(req, res, next) {
    try {
      const result = await paymentService.purchaseServiceCredit(req.user, req.body);
      return created(res, result, 'Payment order created for service credit');
    } catch (error) {
      next(error);
    }
  }

  /**
   * ✅ Create payment session with GST (Web + App same)
   * App sends: { type: 'membership'|'service'|'booking', serviceData, amount }
   * Membership MUST be saved as type=membership + reference_id=planKey
   * otherwise verify/webhook never activates membership and /user/me stays membership_required.
   */
  async createPaymentSession(req, res, next) {
    try {
      const { type, serviceData, amount, rebook_booking_id } = req.body;
      const user = req.user;

      console.log('📤 Creating payment session:', { type, amount, userId: user.id, serviceData, rebook_booking_id });

      if (!amount || amount <= 0) {
        throw new BadRequestError('Invalid amount', 'INVALID_AMOUNT');
      }

      const sessionType = String(type || '').toLowerCase();
      const isMembership = sessionType === 'membership';
      const isService = !isMembership;

      // Resolve plan key for membership (app sends planKey / plan_key / planId)
      const planKey =
        serviceData?.planKey ||
        serviceData?.plan_key ||
        serviceData?.key ||
        null;

      if (isMembership) {
        if (user.role !== 'kopartner') {
          throw new BadRequestError('Only KoPartners can purchase membership', 'NOT_KOPARTNER');
        }
        if (!planKey) {
          throw new BadRequestError('planKey is required for membership payment', 'PLAN_KEY_REQUIRED');
        }
        const { MembershipPlan } = require('../../models');
        const { activeMembership } = require('../utils/helpers');
        if (await activeMembership(user.id)) {
          throw new BadRequestError('You already have an active membership', 'ALREADY_ACTIVE_MEMBERSHIP');
        }
        const plan = await MembershipPlan.findOne({ where: { key: planKey, is_active: true } });
        if (!plan) {
          throw new BadRequestError(`Invalid plan: ${planKey}`, 'INVALID_PLAN');
        }
      }

      // Base amount before GST; service rebook discount applies on this
      let originalAmount = Number(amount);
      let discountPercent = 0;
      let discountAmount = 0;
      let rebookFromBookingId = null;
      let payableBase = originalAmount;

      if (isService) {
        const rebookDiscountService = require('../services/rebookDiscountService');
        const discountInfo = await rebookDiscountService.resolveDiscountForPurchase(
          user.id,
          rebook_booking_id || null,
          originalAmount
        );
        if (discountInfo.applied) {
          originalAmount = discountInfo.original_amount;
          discountPercent = discountInfo.discount_percent;
          discountAmount = discountInfo.discount_amount;
          payableBase = discountInfo.payable_amount;
          rebookFromBookingId = discountInfo.rebook_from_booking_id;
          console.log(`🏷️ Rebook discount: ${discountPercent}% off → base ${payableBase}`);
        }
      }

      // GST 18% on payable base
      const gstPercentage = 18;
      const amountWithGST = Math.round(Number(payableBase) * 1.18);
      const gstAmount = amountWithGST - Math.round(Number(payableBase));
      const originalWithGST = Math.round(Number(originalAmount) * 1.18);
      const discountAmountWithGST = isService && discountAmount
        ? Math.max(0, originalWithGST - amountWithGST)
        : 0;

      console.log(`💰 Base: ${payableBase}, GST: ${gstAmount}, Total: ${amountWithGST}`);

      const orderPrefix = isMembership ? 'KP_MEM' : 'KP_SVC';
      const orderId = `${orderPrefix}_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;

      const environment = settings.CASHFREE_ENVIRONMENT || settings.cashfree?.environment || 'sandbox';
      const isProduction = environment.toUpperCase() === 'PRODUCTION';

      let frontendUrl = settings.FRONTEND_URL || 'http://localhost:3000';
      if (isProduction && frontendUrl.startsWith('http://')) {
        frontendUrl = frontendUrl.replace('http://', 'https://');
      }

      const returnUrl = `${frontendUrl}/payment-status?order_id=${orderId}`;
      console.log('📤 Return URL:', returnUrl);

      const customerDetails = {
        customerId: user.id,
        customerPhone: user.phone || '9999999999',
        customerEmail: user.email || 'customer@example.com',
      };

      const cashfreeResponse = await cashfree.createOrder({
        orderId: orderId,
        amount: amountWithGST,
        customerId: customerDetails.customerId,
        customerPhone: customerDetails.customerPhone,
        customerEmail: customerDetails.customerEmail,
        returnUrl: returnUrl,
      });

      console.log('✅ Cashfree Response:', cashfreeResponse);

      if (!cashfreeResponse.payment_session_id) {
        throw new Error('Payment session ID not received from Cashfree');
      }

      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      // Critical: membership vs service credit type
      const txnType = isMembership ? 'membership' : 'booking';

      const transaction = await Transaction.create({
        user_id: user.id,
        type: txnType,
        amount: amountWithGST,
        original_amount: isService ? originalWithGST : null,
        discount_percent: isService && discountPercent ? discountPercent : null,
        discount_amount: isService && discountAmountWithGST ? discountAmountWithGST : null,
        rebook_from_booking_id: rebookFromBookingId,
        status: 'pending',
        provider: 'cashfree',
        provider_order_id: orderId,
        // membership activation uses reference_id as plan_key
        reference_id: isMembership ? planKey : null,
        provider_data: {
          session_type: sessionType || txnType,
          serviceData: serviceData || null,
          customer_details: customerDetails,
          cashfree_response: cashfreeResponse,
          cf_order_id: cashfreeResponse.order_id,
          cf_payment_session_id: cashfreeResponse.payment_session_id,
          original_amount: originalAmount,
          base_amount: payableBase,
          base_before_discount: originalAmount,
          gst_percentage: gstPercentage,
          gst_amount: gstAmount,
          total_amount: amountWithGST,
          discount_percent: discountPercent || 0,
          discount_amount: discountAmount || 0,
          discount_amount_with_gst: discountAmountWithGST || 0,
          rebook_from_booking_id: rebookFromBookingId,
          ...(isMembership
            ? {
                plan_key: planKey,
                plan_id: serviceData?.planId || serviceData?.plan_id || null,
                plan_name: serviceData?.planName || serviceData?.plan_name || null,
              }
            : {}),
        },
        expires_at: expiresAt,
      });

      console.log('✅ Transaction saved:', transaction.id, 'type:', txnType, 'ref:', transaction.reference_id);

      const checkoutUrl = `https://api.cashfree.com/checkout/?payment_session_id=${cashfreeResponse.payment_session_id}`;

      return res.json({
        success: true,
        data: {
          payment_session_id: cashfreeResponse.payment_session_id,
          order_id: orderId,
          transaction_id: transaction.id,
          payment_url: checkoutUrl,
          type: txnType,
          environment: environment,
          expires_at: expiresAt,
          amount: amountWithGST,
          original_amount: isService ? originalWithGST : amountWithGST,
          base_amount: payableBase,
          gst_amount: gstAmount,
          gst_percentage: gstPercentage,
          discount_percent: discountPercent || 0,
          discount_amount: discountAmountWithGST || 0,
          rebook_from_booking_id: rebookFromBookingId,
        },
        message: 'Payment session created successfully',
      });
    } catch (error) {
      console.error('❌ Payment session error:', error);
      next(error);
    }
  }

  async verifyPayment(req, res, next) {
    try {
      const result = await paymentService.verifyPayment(req.user, req.body);
      return success(res, result, 'Payment verified successfully');
    } catch (error) {
      next(error);
    }
  }

  async webhook(req, res, next) {
    try {
      await paymentService.handleWebhook(req.body, req.rawBody, req.headers);
      return success(res, null, 'Webhook processed successfully');
    } catch (error) {
      console.error('Webhook error:', error.message);
      return success(res, null, 'Webhook received');
    }
  }

  async getMyTransactions(req, res, next) {
    try {
      const result = await paymentService.getMyTransactions(req.user.id, req.query);
      return success(res, result, 'Transactions fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  async getTransaction(req, res, next) {
    try {
      const transaction = await paymentService.getTransaction(req.user.id, req.params.transaction_id);
      return success(res, transaction, 'Transaction fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  async getCredits(req, res, next) {
    try {
      const credits = await paymentService.getCredits(req.user.id);
      return success(res, credits, 'Credits fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  async getCreditsSummary(req, res, next) {
    try {
      const summary = await paymentService.getCreditsSummary(req.user.id);
      return success(res, summary, 'Credit summary fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  async getCreditHistory(req, res, next) {
    try {
      const result = await paymentService.getCreditHistory(req.user.id, req.query);
      return success(res, result, 'Credit history fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  async reconcilePayment(req, res, next) {
    try {
      const result = await paymentService.reconcilePayment(req.params.transaction_id);
      return success(res, result, 'Payment reconciled successfully');
    } catch (error) {
      next(error);
    }
  }

  async reconcileAllPayments(req, res, next) {
    try {
      const result = await paymentService.reconcileAllPayments();
      return success(res, result, `Reconciled ${result.reconciled} payments`);
    } catch (error) {
      next(error);
    }
  }

  async getAdminTransactions(req, res, next) {
    try {
      const result = await paymentService.getAdminTransactions(req.query);
      return success(res, result, 'Transactions fetched successfully');
    } catch (error) {
      next(error);
    }
  }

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