// 📁 services/paymentService.js
// ✅ COMPLETE WORKING - Centralized GST for Web + App

const { Op } = require('sequelize');
const { sequelize } = require('../../db');
const { settings } = require('../config');
const {
  User,
  Transaction,
  Membership,
  MembershipPlan,
  CreditHistory,
  Booking,
  KoPartnerProfile,
  ServiceCatalog,
  Profile,
} = require('../../models');
const {
  addDays,
  addHours,
  getPagination,
  sendNotification,
  activeMembership,
  recalculateProfile,
} = require('../utils/helpers');
const {
  BadRequestError,
  NotFoundError,
  ForbiddenError,
  AppError,
} = require('../errors');

const cashfree = require('../../utils/cashfree');

// How far back to look for PAID-but-unrecorded orders (missed webhooks)
const RECOVERY_LOOKBACK_MS = 3 * 24 * 60 * 60 * 1000;

// ✅ ✅ ✅ CENTRALIZED GST FUNCTION — Web + App same
const GST_PERCENTAGE = 18;
function calculateAmountWithGST(amount) {
  return Math.round(Number(amount) * (1 + GST_PERCENTAGE / 100));
}
// Example: 199 * 1.18 = 235

function calculateGSTAmount(amount) {
  return Math.round(Number(amount) * (GST_PERCENTAGE / 100));
}
// Example: 199 * 0.18 = 36

class PaymentService {
  /**
   * Get all membership plans
   */
  async getPlans() {
    const plans = await MembershipPlan.findAll({
      where: { is_active: true },
      order: [['display_order', 'ASC']],
    });
    return plans;
  }

  /**
   * Get user's membership status
   */
  async getMembershipStatus(userId) {
    let membership = await activeMembership(userId);
    let recovered = false;

    // Self-heal: payment may be PAID on Cashfree but webhook/verify never reached us
    if (!membership) {
      const recoveredTxn = await this._recoverPaidMembership(userId);
      if (recoveredTxn) {
        membership = await activeMembership(userId);
        recovered = Boolean(membership);
      }
    }

    if (!membership) {
      return { has_membership: false, is_active: false };
    }

    const plan = await MembershipPlan.findOne({
      where: { key: membership.plan_key },
    });

    const daysRemaining = membership.expires_at
      ? Math.max(0, Math.floor((membership.expires_at - new Date()) / 86400000))
      : null;

    return {
      has_membership: true,
      is_active: membership.is_active,
      plan_key: membership.plan_key,
      plan_name: plan?.name || membership.plan_key,
      starts_at: membership.starts_at,
      expires_at: membership.expires_at,
      days_remaining: daysRemaining,
      recovered,
    };
  }

  /**
   * Check the user's recent unfinished membership orders with Cashfree and
   * activate the first one that is actually PAID. Covers missed webhooks and
   * users who closed the payment page before /verify ran.
   * Returns the recovered transaction or null.
   */
  async _recoverPaidMembership(userId) {
    const since = new Date(Date.now() - RECOVERY_LOOKBACK_MS);
    const candidates = await Transaction.findAll({
      where: {
        user_id: userId,
        type: 'membership',
        status: { [Op.in]: ['pending', 'expired'] },
        provider_order_id: { [Op.ne]: null },
        created_at: { [Op.gte]: since },
      },
      order: [['created_at', 'DESC']],
      limit: 5,
    });

    for (const txn of candidates) {
      try {
        const cf = await cashfree.getOrderStatus(txn.provider_order_id);
        if (String(cf.order_status || '').toUpperCase() === 'PAID') {
          console.log(`[membership-recover] PAID order found user=${userId} order=${txn.provider_order_id}`);
          await this._processPaymentSuccess(txn, cf);
          return txn;
        }
      } catch (err) {
        console.error(`[membership-recover] Cashfree check failed order=${txn.provider_order_id}:`, err.message);
      }
    }
    return null;
  }

  /**
   * Background job: reconcile recent pending transactions with Cashfree.
   * - Only looks at the last RECOVERY_LOOKBACK_MS so old abandoned orders
   *   can't block the queue.
   * - Orders still unpaid after their local 24h window are marked 'expired'
   *   (webhook can still process them later, since it only skips success/failed).
   * - Uses _processPaymentSuccess so renewals extend expiry, role upgrades, etc.
   */
  async autoReconcileRecent({ freshBatch = 20, dueBatch = 60 } = {}) {
    const now = Date.now();
    const base = {
      status: 'pending',
      provider_order_id: { [Op.ne]: null },
    };

    // A) Newest orders (5 min+ old) — catches a missed webhook within minutes
    const fresh = await Transaction.findAll({
      where: {
        ...base,
        created_at: { [Op.lt]: new Date(now - 5 * 60 * 1000) },
      },
      order: [['created_at', 'DESC']],
      limit: freshBatch,
    });

    // B) Orders past their local 24h window (oldest first) — final check, then
    //    they leave the queue as success / failed / expired
    const due = await Transaction.findAll({
      where: {
        ...base,
        created_at: { [Op.gte]: new Date(now - RECOVERY_LOOKBACK_MS) },
        expires_at: { [Op.lt]: new Date(now) },
      },
      order: [['created_at', 'ASC']],
      limit: dueBatch,
    });

    const seen = new Set();
    const pending = [...fresh, ...due].filter((t) => !seen.has(t.id) && seen.add(t.id));

    const results = { checked: pending.length, reconciled: 0, failed: 0, expired: 0, errors: 0 };

    for (const txn of pending) {
      try {
        const cf = await cashfree.getOrderStatus(txn.provider_order_id);
        const cfStatus = String(cf.order_status || '').toUpperCase();

        if (cfStatus === 'PAID') {
          await this._processPaymentSuccess(txn, cf);
          results.reconciled++;
        } else if (['EXPIRED', 'CANCELLED', 'TERMINATED'].includes(cfStatus)) {
          await txn.update({
            status: 'failed',
            completed_at: new Date(),
            provider_data: { ...(txn.provider_data || {}), reconcile_status: cfStatus },
          });
          results.failed++;
        } else if (txn.expires_at && new Date(txn.expires_at).getTime() < now) {
          await txn.update({
            status: 'expired',
            provider_data: { ...(txn.provider_data || {}), reconcile_status: cfStatus },
          });
          results.expired++;
        }
      } catch (err) {
        results.errors++;
        console.error(`[auto-reconcile] txn=${txn.id} error:`, err.message);
      }
      await new Promise((r) => setTimeout(r, 300));
    }

    return results;
  }

  /**
   * Client (upgrade) ya kopartner — membership allowed
   */
  async _canPurchaseMembership(user) {
    return user.role === 'kopartner' || user.role === 'client';
  }

  /**
   * Purchase membership plan — Web + App same
   */
  async purchaseMembership(user, data) {
    const eligible = await this._canPurchaseMembership(user);
    if (!eligible) {
      throw new ForbiddenError('Membership is not available for this account', 'NOT_ELIGIBLE_FOR_MEMBERSHIP');
    }

    if (user.role === 'client') {
      await KoPartnerProfile.findOrCreate({
        where: { user_id: user.id },
        defaults: {
          services: [],
          membership_paid: false,
          profile_activated: false,
        },
      });
    }

    if (await activeMembership(user.id)) {
      throw new BadRequestError('You already have an active membership', 'ALREADY_ACTIVE_MEMBERSHIP');
    }

    const plan = await MembershipPlan.findOne({
      where: { key: data.plan_key, is_active: true },
    });

    if (!plan) {
      throw new BadRequestError('Invalid plan', 'INVALID_PLAN');
    }

    // ✅ ✅ ✅ GST ADDED HERE
    const baseAmount = Number(plan.base_amount);
    const gstAmount = calculateGSTAmount(baseAmount);
    const totalAmount = calculateAmountWithGST(baseAmount);

    console.log(`💰 Membership: Base: ${baseAmount}, GST: ${gstAmount}, Total: ${totalAmount}`);

    const txn = await Transaction.create({
      user_id: user.id,
      type: 'membership',
      amount: totalAmount,
      reference_id: plan.key,
      expires_at: addHours(new Date(), 24),
      status: 'pending',
      provider_data: {
        base_amount: baseAmount,
        gst_percentage: GST_PERCENTAGE,
        gst_amount: gstAmount,
        total_amount: totalAmount,
      },
    });

    const orderId = `KP_MEM_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;
    
    const environment = settings.CASHFREE_ENVIRONMENT || settings.cashfree?.environment || 'sandbox';
    const isProduction = environment.toUpperCase() === 'PRODUCTION';
    
    let frontendUrl = settings.FRONTEND_URL || 'http://localhost:3000';
    if (isProduction && frontendUrl.startsWith('http://')) {
      frontendUrl = frontendUrl.replace('http://', 'https://');
    }

    const returnUrl = `${frontendUrl}/payment-status?order_id=${orderId}`;

    console.log(`[Cashfree] Creating membership order: ${orderId} for amount: ${totalAmount}`);

    let cashfreeResponse;
    try {
      cashfreeResponse = await cashfree.createOrder({
        orderId: orderId,
        amount: Math.round(totalAmount),
        customerId: user.id,
        customerPhone: user.phone || '9999999999',
        customerEmail: user.email || 'customer@example.com',
        returnUrl: returnUrl,
      });
    } catch (error) {
      console.error('[Cashfree] Order creation failed:', error);
      await txn.update({ status: 'failed' });
      throw new BadRequestError(
        'Payment gateway error: ' + error.message,
        'PAYMENT_GATEWAY_ERROR'
      );
    }

    if (!cashfreeResponse.payment_session_id) {
      await txn.update({ status: 'failed' });
      throw new BadRequestError('Payment session not created', 'PAYMENT_SESSION_FAILED');
    }

    await txn.update({
      provider_order_id: orderId,
      provider: 'cashfree',
      provider_data: {
        ...(txn.provider_data || {}),
        cf_order_id: cashfreeResponse.order_id,
        cf_payment_session_id: cashfreeResponse.payment_session_id,
        cashfree_response: cashfreeResponse,
      },
    });

    return {
      transaction_id: txn.id,
      order_id: orderId,
      payment_session_id: cashfreeResponse.payment_session_id,
      amount: totalAmount,
      base_amount: baseAmount,
      gst_amount: gstAmount,
      gst_percentage: GST_PERCENTAGE,
      environment: environment,
      plan: {
        key: plan.key,
        name: plan.name,
        duration_days: plan.duration_days,
      },
    };
  }

  /**
   * Purchase service credits — Web + App same
   */
  async purchaseServiceCredit(user, data) {
    let total = 0;
    const services = [];

    console.log('📤 [purchaseServiceCredit] Input services:', JSON.stringify(data.services, null, 2));

    const serviceKeys = data.services.map((e) => e.service_key);
    const catalogRows = await ServiceCatalog.findAll({
      where: { key: { [Op.in]: serviceKeys }, is_active: true },
    });
    const catalogMap = Object.fromEntries(catalogRows.map((s) => [s.key, s]));

    for (const entry of data.services) {
      const svc = catalogMap[entry.service_key];

      if (!svc) {
        throw new BadRequestError(`Invalid service: ${entry.service_key}`, 'INVALID_SERVICE_KEY');
      }

      services.push({
        service_key: svc.key,
        name: svc.name,
        rate: svc.default_rate,
        duration: svc.default_duration || 1,
        description: svc.description || null,
      });

      total += svc.default_rate;
    }

    // ✅ ✅ ✅ GST ADDED HERE
    const baseAmount = total;
    const gstAmount = calculateGSTAmount(baseAmount);
    const totalAmount = calculateAmountWithGST(baseAmount);

    console.log(`💰 Service Credit: Base: ${baseAmount}, GST: ${gstAmount}, Total: ${totalAmount}`);

    const providerData = {
      services: services,
      type: 'service_credit',
      created_at: new Date().toISOString(),
      service_count: services.length,
      base_amount: baseAmount,
      gst_percentage: GST_PERCENTAGE,
      gst_amount: gstAmount,
      total_amount: totalAmount,
    };

    console.log('📦 [purchaseServiceCredit] Provider Data:', JSON.stringify(providerData, null, 2));

    const txn = await Transaction.create({
      user_id: user.id,
      type: 'booking',
      amount: totalAmount,
      reference_id: null,
      provider_data: providerData,
      expires_at: addHours(new Date(), 24),
      status: 'pending',
    });

    console.log('✅ [purchaseServiceCredit] Transaction created:', txn.id);

    const orderId = `KP_SVC_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;
    
    const environment = settings.CASHFREE_ENVIRONMENT || settings.cashfree?.environment || 'sandbox';
    const isProduction = environment.toUpperCase() === 'PRODUCTION';
    
    let frontendUrl = settings.FRONTEND_URL || 'http://localhost:3000';
    if (isProduction && frontendUrl.startsWith('http://')) {
      frontendUrl = frontendUrl.replace('http://', 'https://');
    }

    const returnUrl = `${frontendUrl}/payment-status?order_id=${orderId}`;

    console.log(`[Cashfree] Creating service order: ${orderId} for amount: ${totalAmount}`);

    let cashfreeResponse;
    try {
      cashfreeResponse = await cashfree.createOrder({
        orderId: orderId,
        amount: Math.round(totalAmount),
        customerId: user.id,
        customerPhone: user.phone || '9999999999',
        customerEmail: user.email || 'customer@example.com',
        returnUrl: returnUrl,
      });
    } catch (error) {
      console.error('[Cashfree] Order creation failed:', error);
      await txn.update({ status: 'failed' });
      throw new BadRequestError(
        'Payment gateway error: ' + error.message,
        'PAYMENT_GATEWAY_ERROR'
      );
    }

    if (!cashfreeResponse.payment_session_id) {
      await txn.update({ status: 'failed' });
      throw new BadRequestError('Payment session not created', 'PAYMENT_SESSION_FAILED');
    }

    const updatedProviderData = {
      ...txn.provider_data,
      cf_order_id: cashfreeResponse.order_id,
      cf_payment_session_id: cashfreeResponse.payment_session_id,
      cashfree_response: cashfreeResponse,
    };

    await txn.update({
      provider_order_id: orderId,
      provider: 'cashfree',
      provider_data: updatedProviderData,
    });

    await txn.reload();

    console.log('✅ [purchaseServiceCredit] Final provider_data:', JSON.stringify(txn.provider_data, null, 2));

    return {
      transaction_id: txn.id,
      order_id: orderId,
      payment_session_id: cashfreeResponse.payment_session_id,
      amount: totalAmount,
      base_amount: baseAmount,
      gst_amount: gstAmount,
      gst_percentage: GST_PERCENTAGE,
      services: services,
      environment: environment,
    };
  }

  /**
   * Verify payment status
   */
  async verifyPayment(user, data) {
    const { order_id } = data;
    
    console.log(`🔍 Verifying payment: ${order_id} for user: ${user.id}`);

    const txn = await Transaction.findOne({
      where: {
        provider_order_id: order_id,
        user_id: user.id,
      },
    });

    if (!txn) {
      console.error(`❌ Transaction not found: ${order_id}`);
      
      const anyTxn = await Transaction.findOne({
        where: { provider_order_id: order_id },
      });
      
      if (anyTxn) {
        console.error(`⚠️ Transaction exists for different user: ${anyTxn.user_id}`);
        throw new BadRequestError('Transaction not associated with this user', 'USER_MISMATCH');
      }
      
      throw new NotFoundError('Transaction not found', 'TRANSACTION_NOT_FOUND');
    }

    console.log(`✅ Transaction found: ${txn.id}, Status: ${txn.status}`);

    if (txn.status === 'success') {
      // Repair older app sessions that paid membership but stored type=booking
      const repaired = await this._normalizeMembershipTransaction(txn);
      if (repaired) {
        await txn.reload();
        await this._activateMembership(txn);
        await txn.reload();
      } else if (txn.type === 'membership') {
        // Ensure membership row exists even if webhook skipped activation
        const existing = await activeMembership(user.id);
        if (!existing) {
          await this._activateMembership(txn);
        }
      }

      const payment = await this._paymentStatusForUser(user);
      return {
        transaction_id: txn.id,
        status: 'success',
        type: txn.type,
        booking_id: txn.type === 'booking' ? txn.reference_id : null,
        plan_key: txn.type === 'membership' ? txn.reference_id : null,
        payment,
        message: 'Payment already verified',
      };
    }

    // 'expired' is only our local 24h window — the Cashfree order can still be
    // paid later, so fall through and ask Cashfree instead of returning early.
    if (txn.status === 'failed') {
      return {
        transaction_id: txn.id,
        status: txn.status,
        type: txn.type,
        booking_id: txn.reference_id,
        message: `Payment ${txn.status}`,
      };
    }

    try {
      console.log(`📊 Fetching Cashfree status for: ${order_id}`);
      const cf = await cashfree.getOrderStatus(order_id);
      const cfStatus = String(cf.order_status || '').toUpperCase();
      
      console.log(`📊 Cashfree status: ${cfStatus}`);

      if (cfStatus === 'PAID' || cfStatus === 'SUCCESS') {
        await this._processPaymentSuccess(txn, cf);
        await txn.reload();
        const payment = await this._paymentStatusForUser(user);
        
        return {
          transaction_id: txn.id,
          status: 'success',
          type: txn.type,
          booking_id: txn.type === 'booking' ? txn.reference_id : null,
          plan_key: txn.type === 'membership' ? txn.reference_id : null,
          payment,
          message: 'Payment verified successfully',
        };
      }

      if (cfStatus === 'PENDING' || cfStatus === 'ACTIVE') {
        return {
          transaction_id: txn.id,
          status: 'pending',
          type: txn.type,
          booking_id: txn.reference_id,
          message: 'Payment is still processing',
        };
      }

      if (txn.expires_at && new Date(txn.expires_at) < new Date()) {
        await txn.update({ status: 'expired' });
        return {
          transaction_id: txn.id,
          status: 'expired',
          type: txn.type,
          message: 'Payment request expired',
        };
      }

      await txn.update({
        status: 'failed',
        completed_at: new Date(),
        provider_data: {
          ...(txn.provider_data || {}),
          cashfree_status: cfStatus,
          failure_reason: cf.order_status || 'Payment failed',
        },
      });

      return {
        transaction_id: txn.id,
        status: 'failed',
        type: txn.type,
        booking_id: txn.reference_id,
        message: `Payment ${cfStatus.toLowerCase()}`,
      };
    } catch (error) {
      console.error(`❌ Cashfree API error:`, error.message);
      
      const refreshedTxn = await Transaction.findByPk(txn.id);
      if (refreshedTxn.status === 'success') {
        const repaired = await this._normalizeMembershipTransaction(refreshedTxn);
        if (repaired) {
          await refreshedTxn.reload();
          await this._activateMembership(refreshedTxn);
          await refreshedTxn.reload();
        }
        const payment = await this._paymentStatusForUser(user);
        return {
          transaction_id: refreshedTxn.id,
          status: 'success',
          type: refreshedTxn.type,
          booking_id: refreshedTxn.type === 'booking' ? refreshedTxn.reference_id : null,
          plan_key: refreshedTxn.type === 'membership' ? refreshedTxn.reference_id : null,
          payment,
          message: 'Payment verified (via webhook)',
        };
      }
      
      if (txn.status === 'pending') {
        return {
          transaction_id: txn.id,
          status: 'pending',
          type: txn.type,
          booking_id: txn.reference_id,
          message: 'Payment is being processed. Please check again in a few moments.',
        };
      }
      
      throw new AppError(500, 'Failed to verify payment. Please try again.', 'PAYMENT_VERIFICATION_FAILED');
    }
  }

  /**
   * Handle Cashfree webhook
   */
  async handleWebhook(payload, rawBody, headers) {
    const signature = headers['x-cashfree-signature'];
    const timestamp = headers['x-cashfree-timestamp'] || '';

    if (signature && rawBody) {
      const isValid = cashfree.verifyWebhookSignature(timestamp, rawBody, signature);
      if (!isValid) {
        console.warn('[webhook] Invalid signature — rejecting');
        throw new AppError(400, 'Invalid signature', 'INVALID_WEBHOOK_SIGNATURE');
      }
    }

    const orderId =
      payload?.data?.order?.order_id ||
      payload?.data?.order_id ||
      payload?.order?.order_id ||
      null;

    const eventType = String(payload.type || payload.event || '');
    console.log(`[webhook] Received event=${eventType} orderId=${orderId}`);

    if (!orderId) {
      console.warn('[webhook] No orderId found in payload');
      return;
    }

    const txn = await Transaction.findOne({
      where: { provider_order_id: orderId },
    });

    if (!txn) {
      console.warn(`[webhook] No transaction found for orderId: ${orderId}`);
      return;
    }

    if (['success', 'failed'].includes(txn.status)) {
      console.log(`[webhook] Skipped — txn ${orderId} already in status: ${txn.status}`);
      return;
    }

    if (eventType.toUpperCase().includes('SUCCESS') || eventType.toUpperCase().includes('PAID')) {
      await this._processPaymentSuccess(txn, payload);
      console.log(`[webhook] Payment success processed for ${orderId}`);
    } else if (
      eventType.toUpperCase().includes('FAILED') ||
      eventType.toUpperCase().includes('EXPIRED')
    ) {
      await txn.update({
        status: 'failed',
        completed_at: new Date(),
        provider_data: {
          ...(txn.provider_data || {}),
          webhook_payload: payload,
        },
      });
      console.log(`[webhook] Payment failed/expired for ${orderId}`);
    }
  }

  /**
   * Payment gate status for app (/user/me.payment shape)
   */
  async _paymentStatusForUser(user) {
    if (user.role === 'kopartner') {
      const membership = await activeMembership(user.id);
      return {
        has_payment: !!membership,
        requires_payment: !membership,
        redirect_to: membership ? null : '/membership',
        status: membership ? 'active' : 'membership_required',
        message: membership ? 'Membership active' : 'Membership required to access dashboard',
      };
    }

    const unusedCredit = await Transaction.findOne({
      where: {
        user_id: user.id,
        type: 'booking',
        status: 'success',
        reference_id: null,
      },
    });
    return {
      has_payment: !!unusedCredit,
      requires_payment: !unusedCredit,
      redirect_to: unusedCredit ? null : '/services',
      status: unusedCredit ? 'active' : 'service_required',
      message: unusedCredit ? 'Service credit available' : 'Service credit required to access dashboard',
    };
  }

  /**
   * Get user's transactions
   */
  async getMyTransactions(userId, query) {
    const { page, pageSize, offset } = getPagination(query, 20);

    const where = { user_id: userId };
    if (query.type) where.type = query.type;
    if (query.status) where.status = query.status;

    const { rows, count } = await Transaction.findAndCountAll({
      where,
      order: [['created_at', 'DESC']],
      offset,
      limit: pageSize,
    });

    return {
      transactions: rows,
      total: count,
      page,
      page_size: pageSize,
    };
  }

  /**
   * Get single transaction
   */
  async getTransaction(userId, transactionId) {
    const txn = await Transaction.findByPk(transactionId);

    if (!txn) {
      throw new NotFoundError('Transaction not found', 'TRANSACTION_NOT_FOUND');
    }

    if (txn.user_id !== userId) {
      throw new ForbiddenError('Not authorized to view this transaction', 'NOT_AUTHORIZED');
    }

    return txn;
  }

  /**
   * Fast credit summary (count only — for Find KoPartner page)
   */
  async getCreditsSummary(userId) {
    const { QueryTypes } = require('sequelize');
    const [row] = await sequelize.query(
      `SELECT
        COUNT(*) AS total_credits,
        SUM(CASE WHEN reference_id IS NULL THEN 1 ELSE 0 END) AS available_count
       FROM transactions
       WHERE user_id = :userId AND type = 'booking' AND status = 'success'`,
      { replacements: { userId }, type: QueryTypes.SELECT }
    );
    const availableCount = Number(row?.available_count || 0);
    const totalCredits = Number(row?.total_credits || 0);
    return {
      available_count: availableCount,
      total_credits: totalCredits,
      has_available: availableCount > 0,
    };
  }

  /**
   * Get user's available credits
   */
  async getCredits(userId) {
    console.log(`📤 [getCredits] Fetching for user: ${userId}`);

    const credits = await Transaction.findAll({
      where: {
        user_id: userId,
        type: 'booking',
        status: 'success',
      },
      order: [['created_at', 'DESC']],
      limit: 200,
    });

    console.log(`📋 [getCredits] Found ${credits.length} credits`);

    const annotated = credits.map((c) => {
      const raw = c.toJSON();
      
      let providerData = raw.provider_data;
      if (typeof providerData === 'string') {
        try {
          providerData = JSON.parse(providerData);
        } catch (e) {
          console.error(`❌ Failed to parse provider_data for ${raw.id}:`, e);
          providerData = {};
        }
      }

      let services = [];
      
      if (providerData?.services && Array.isArray(providerData.services)) {
        services = providerData.services;
      } else if (providerData?.serviceData?.services && Array.isArray(providerData.serviceData.services)) {
        services = providerData.serviceData.services;
      }
      
      if (services.length > 0 && !services[0]?.name) {
        services = services.map((s) => ({
          service_key: s.service_key,
          name: s.name || s.service_key,
          rate: s.rate || 0,
          duration: s.duration || 1,
        }));
      }

      const used = raw.reference_id !== null;

      return {
        id: raw.id,
        transaction_id: raw.id,
        amount: raw.amount,
        base_amount: providerData?.base_amount || raw.amount,
        gst_amount: providerData?.gst_amount || 0,
        gst_percentage: providerData?.gst_percentage || GST_PERCENTAGE,
        services: services,
        used: used,
        is_available: !used,
        booking_id: raw.reference_id || null,
        created_at: raw.created_at,
        completed_at: raw.completed_at,
        expires_at: raw.expires_at,
      };
    });

    const availableCount = annotated.filter((c) => c.is_available).length;

    return {
      credits: annotated,
      available_count: availableCount,
      total_credits: annotated.length,
    };
  }

  /**
   * Get credit history
   */
  async getCreditHistory(userId, query) {
    const { page, pageSize, offset } = getPagination(query, 20);

    const where = { user_id: userId };
    if (query.action) where.action = query.action;

    const { rows, count } = await CreditHistory.findAndCountAll({
      where,
      order: [['created_at', 'DESC']],
      offset,
      limit: pageSize,
    });

    return {
      history: rows,
      total: count,
      page,
      page_size: pageSize,
    };
  }

  /**
   * Admin: Reconcile a single transaction
   */
  async reconcilePayment(transactionId) {
    const txn = await Transaction.findByPk(transactionId);

    if (!txn) {
      throw new NotFoundError('Transaction not found', 'TRANSACTION_NOT_FOUND');
    }

    if (txn.status === 'success') {
      return {
        status: 'success',
        message: 'Already marked as success',
        transaction_id: txn.id,
      };
    }

    if (!txn.provider_order_id) {
      throw new BadRequestError('No provider order ID — cannot reconcile', 'NO_ORDER_ID');
    }

    const cf = await cashfree.getOrderStatus(txn.provider_order_id);
    const cfStatus = String(cf.order_status || '').toUpperCase();

    console.log(`[reconcile] txn=${txn.id} order=${txn.provider_order_id} cashfree_status=${cfStatus}`);

    if (cfStatus === 'PAID') {
      await this._processPaymentSuccess(txn, cf);
      await txn.reload();
      return {
        status: 'success',
        cashfree_status: cfStatus,
        message: 'Payment reconciled — marked as success',
        transaction_id: txn.id,
      };
    }

    return {
      status: txn.status,
      cashfree_status: cfStatus,
      message: `Cashfree says: ${cfStatus}. No action taken.`,
      transaction_id: txn.id,
    };
  }

  /**
   * Admin: Reconcile all pending transactions
   */
  async reconcileAllPayments() {
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);

    const pending = await Transaction.findAll({
      where: {
        status: 'pending',
        provider_order_id: { [Op.ne]: null },
        created_at: { [Op.lt]: fiveMinAgo },
      },
      order: [['created_at', 'DESC']],
      limit: 50,
    });

    const results = {
      total: pending.length,
      reconciled: 0,
      failed: 0,
      skipped: 0,
      details: [],
    };

    for (const txn of pending) {
      try {
        const cf = await cashfree.getOrderStatus(txn.provider_order_id);
        const cfStatus = String(cf.order_status || '').toUpperCase();

        if (cfStatus === 'PAID') {
          await this._processPaymentSuccess(txn, cf);
          results.reconciled++;
          results.details.push({
            order_id: txn.provider_order_id,
            action: 'success',
          });
        } else if (['EXPIRED', 'CANCELLED', 'TERMINATED'].includes(cfStatus)) {
          await txn.update({
            status: 'failed',
            completed_at: new Date(),
            provider_data: {
              ...(txn.provider_data || {}),
              reconcile_status: cfStatus,
            },
          });
          results.failed++;
          results.details.push({
            order_id: txn.provider_order_id,
            action: 'marked_failed',
            cf_status: cfStatus,
          });
        } else {
          results.skipped++;
          results.details.push({
            order_id: txn.provider_order_id,
            action: 'skipped',
            cf_status: cfStatus,
          });
        }
      } catch (err) {
        results.skipped++;
        results.details.push({
          order_id: txn.provider_order_id,
          action: 'error',
          error: err.message,
        });
      }
    }

    console.log(
      `[reconcile-all] Processed ${results.total}: ${results.reconciled} success, ${results.failed} failed, ${results.skipped} skipped`
    );

    return results;
  }

  /**
   * Admin: Get all transactions
   */
  async getAdminTransactions(query) {
    const { page, pageSize, offset } = getPagination(query, 50);

    const where = {};
    if (query.type) where.type = query.type;
    if (query.status) where.status = query.status;
    if (query.provider) where.provider = query.provider;
    if (query.user_id) where.user_id = query.user_id;

    const { rows, count } = await Transaction.findAndCountAll({
      where,
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'phone', 'email'],
          include: [
            {
              model: Profile,
              as: 'profile',
              attributes: ['name'],
            },
          ],
        },
      ],
      order: [['created_at', 'DESC']],
      offset,
      limit: pageSize,
      distinct: true,
    });

    const transactions = rows.map((t) => ({
      id: t.id,
      user_name: t.user?.profile?.name || null,
      user_phone: t.user?.phone || null,
      user_email: t.user?.email || null,
      type: t.type,
      amount: t.amount,
      base_amount: t.provider_data?.base_amount || null,
      gst_amount: t.provider_data?.gst_amount || null,
      gst_percentage: t.provider_data?.gst_percentage || GST_PERCENTAGE,
      status: t.status,
      provider: t.provider,
      provider_order_id: t.provider_order_id,
      reference_id: t.reference_id,
      created_at: t.created_at,
      completed_at: t.completed_at,
    }));

    return {
      transactions,
      total: count,
      page,
      page_size: pageSize,
    };
  }

  /**
   * Admin: Export transactions to CSV
   */
  async exportTransactions(query) {
    const where = {};
    if (query.type) where.type = query.type;
    if (query.status) where.status = query.status;

    if (query.from || query.to) {
      where.created_at = {};
      if (query.from) where.created_at[Op.gte] = new Date(query.from);
      if (query.to) where.created_at[Op.lte] = new Date(query.to + 'T23:59:59');
    }

    const txns = await Transaction.findAll({
      where,
      include: [
        {
          model: User,
          as: 'user',
          required: false,
          include: [{ model: Profile, as: 'profile', attributes: ['name'] }],
        },
      ],
      order: [['created_at', 'DESC']],
    });

    const rows = txns.map((t) => {
      const baseAmount = t.provider_data?.base_amount || t.amount;
      const gstAmount = t.provider_data?.gst_amount || 0;
      const gstPercentage = t.provider_data?.gst_percentage || GST_PERCENTAGE;
      
      return [
        t.id,
        t.user?.profile?.name || '',
        t.user?.phone || '',
        t.type,
        t.amount,
        baseAmount,
        gstAmount,
        `${gstPercentage}%`,
        t.status,
        t.provider || '',
        t.provider_order_id || '',
        t.reference_id || '',
        t.created_at?.toISOString?.() || '',
        t.completed_at?.toISOString?.() || '',
      ];
    });

    const { stringify } = require('csv-stringify/sync');

    return stringify([
      [
        'ID',
        'User Name',
        'User Phone',
        'Type',
        'Total Amount',
        'Base Amount',
        'GST Amount',
        'GST Percentage',
        'Status',
        'Provider',
        'Order ID',
        'Reference',
        'Created At',
        'Completed At',
      ],
      ...rows,
    ]);
  }

  /**
   * Process payment success (Internal)
   */
  async _processPaymentSuccess(txn, cfData = {}) {
    console.log(`[payment] Processing success for txn=${txn.id} order=${txn.provider_order_id} type=${txn.type}`);

    // Repair: app create-session used to save membership as type=booking
    const repaired = await this._normalizeMembershipTransaction(txn);
    if (repaired) {
      await txn.reload();
      console.log(`[payment] Repaired txn type → membership, plan=${txn.reference_id}`);
    }

    const existingData = txn.provider_data || {};
    
    const updatedData = {
      ...existingData,
      payment_status: 'success',
      payment_verified_at: new Date().toISOString(),
      cf_response: cfData,
    };

    await txn.update({
      status: 'success',
      completed_at: new Date(),
      provider_payment_id: cfData?.payments?.[0]?.cf_payment_id || null,
      provider_data: updatedData,
    });

    await txn.reload();

    if (txn.type === 'membership') {
      await this._activateMembership(txn);
    }

    if (txn.type === 'booking') {
      await this._activateServiceCredit(txn);
    }
  }

  /**
   * If create-session wrongly stored membership as booking, fix type + reference_id
   */
  async _normalizeMembershipTransaction(txn) {
    if (txn.type === 'membership' && txn.reference_id) return false;

    const pd = txn.provider_data || {};
    const sd = pd.serviceData || {};
    const planKey =
      pd.plan_key ||
      sd.planKey ||
      sd.plan_key ||
      sd.key ||
      null;
    const looksLikeMembership =
      String(pd.session_type || '').toLowerCase() === 'membership' ||
      Boolean(planKey && (sd.planId || sd.planName || sd.plan_name || pd.plan_name));

    if (!looksLikeMembership || !planKey) return false;

    await txn.update({
      type: 'membership',
      reference_id: planKey,
      provider_data: {
        ...pd,
        plan_key: planKey,
        session_type: 'membership',
        repaired_from_booking: txn.type === 'booking',
      },
    });
    return true;
  }

  /**
   * Activate membership (Internal)
   */
  async _activateMembership(txn) {
    const plan = await MembershipPlan.findOne({
      where: { key: txn.reference_id },
    });

    const now = new Date();
    const expiresAt = plan?.duration_days ? addDays(now, plan.duration_days) : null;

    const [membership] = await Membership.findOrCreate({
      where: { user_id: txn.user_id },
      defaults: {
        plan_key: txn.reference_id,
        transaction_id: txn.id,
        starts_at: now,
        expires_at: expiresAt,
        is_active: true,
      },
    });

    await membership.update({
      plan_key: txn.reference_id,
      transaction_id: txn.id,
      starts_at: now,
      expires_at: expiresAt,
      is_active: true,
    });

    const user = await User.findByPk(txn.user_id);
    if (user?.role === 'client') {
      await user.update({ role: 'kopartner' });
    }

    await KoPartnerProfile.update(
      {
        membership_paid: true,
        profile_activated: true,
      },
      { where: { user_id: txn.user_id } }
    );

    await recalculateProfile(txn.user_id);

    // 'membership_activated' is not in the notifications.type ENUM — inserting it
    // threw after every activation. Use an existing type and never let a
    // notification failure break payment processing.
    try {
      await sendNotification({
        userId: txn.user_id,
        type: 'payment_success',
        title: 'Membership Activated',
        body: `Your ${plan?.name || 'membership'} has been activated successfully!`,
        metadata: {
          plan_key: txn.reference_id,
          expires_at: expiresAt,
        },
      });
    } catch (err) {
      console.error(`[membership] Notification failed for user=${txn.user_id}:`, err.message);
    }
  }

  /**
   * Activate service credit (Internal)
   */
  async _activateServiceCredit(txn) {
    let services = [];
    
    if (txn.provider_data?.services && Array.isArray(txn.provider_data.services)) {
      services = txn.provider_data.services;
    } else if (txn.provider_data?.serviceData?.services && Array.isArray(txn.provider_data.serviceData.services)) {
      services = txn.provider_data.serviceData.services;
    }
    
    console.log(`📋 [activateServiceCredit] Services:`, JSON.stringify(services, null, 2));

    await CreditHistory.create({
      user_id: txn.user_id,
      transaction_id: txn.id,
      booking_id: null,
      action: 'purchased',
      reason: 'Service credit purchased',
      amount: txn.amount,
      metadata: {
        services: services,
        service_count: services.length,
        base_amount: txn.provider_data?.base_amount || txn.amount,
        gst_amount: txn.provider_data?.gst_amount || 0,
        gst_percentage: txn.provider_data?.gst_percentage || GST_PERCENTAGE,
      },
    });

    if (txn.reference_id) {
      await Booking.update(
        { status: 'pending' },
        {
          where: {
            id: txn.reference_id,
            status: 'payment_pending',
          },
        }
      );
    }

    const serviceNames = services.map((s) => s.name || s.service_key).join(', ');

    await sendNotification({
      userId: txn.user_id,
      type: 'credit_purchased',
      title: 'Service Credits Purchased',
      body: `You have purchased credits for: ${serviceNames}`,
      metadata: {
        transaction_id: txn.id,
        amount: txn.amount,
        services,
      },
    });
  }
}

module.exports = new PaymentService();