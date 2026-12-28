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
} = require('../utils/helpers');
const {
  BadRequestError,
  NotFoundError,
  ForbiddenError,
  AppError,
} = require('../errors');

// ✅ Use real Cashfree utility
const cashfree = require('../../utils/cashfree');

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
    const membership = await activeMembership(userId);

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
    };
  }

  /**
   * Purchase membership plan
   */
  async purchaseMembership(user, data) {
    if (user.role !== 'kopartner') {
      throw new ForbiddenError('Only KoPartners can purchase membership', 'NOT_KOPARTNER');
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

    const amount = Math.round(Number(plan.base_amount) * 1.18);

    const txn = await Transaction.create({
      user_id: user.id,
      type: 'membership',
      amount,
      reference_id: plan.key,
      expires_at: addHours(new Date(), 24),
      status: 'pending',
    });

    const orderId = `KP_MEM_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;
    
    const environment = settings.CASHFREE_ENVIRONMENT || settings.cashfree?.environment || 'sandbox';
    const isProduction = environment.toUpperCase() === 'PRODUCTION';
    
    let frontendUrl = settings.FRONTEND_URL || 'http://localhost:3000';
    if (isProduction && frontendUrl.startsWith('http://')) {
      frontendUrl = frontendUrl.replace('http://', 'https://');
    }

    const returnUrl = `${frontendUrl}/payment-status?order_id=${orderId}`;

    console.log(`[Cashfree] Creating membership order: ${orderId} for amount: ${amount}`);

    let cashfreeResponse;
    try {
      cashfreeResponse = await cashfree.createOrder({
        orderId: orderId,
        amount: Math.round(amount),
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
      amount: amount,
      environment: environment,
      plan: {
        key: plan.key,
        name: plan.name,
        duration_days: plan.duration_days,
      },
    };
  }

  /**
   * ✅ FIXED: Purchase service credits
   */
  async purchaseServiceCredit(user, data) {
    let total = 0;
    const services = [];

    console.log('📤 [purchaseServiceCredit] Input services:', JSON.stringify(data.services, null, 2));

    for (const entry of data.services) {
      const svc = await ServiceCatalog.findOne({
        where: { key: entry.service_key, is_active: true },
      });

      if (!svc) {
        throw new BadRequestError(`Invalid service: ${entry.service_key}`, 'INVALID_SERVICE_KEY');
      }

      // ✅ Store FULL service details
      services.push({
        service_key: svc.key,
        name: svc.name,
        rate: svc.default_rate,
        duration: svc.default_duration || 1,
        description: svc.description || null,
      });

      total += svc.default_rate;
    }

    const amount = Math.round(total * 1.18);

    // ✅ CORRECT: Store services directly, NOT inside serviceData
    const providerData = {
      services: services,  // ✅ Direct array
      type: 'service_credit',
      created_at: new Date().toISOString(),
      service_count: services.length,
      total_amount: total,
      total_with_gst: amount,
    };

    console.log('📦 [purchaseServiceCredit] Provider Data (CORRECT):', JSON.stringify(providerData, null, 2));

    const txn = await Transaction.create({
      user_id: user.id,
      type: 'booking',
      amount,
      reference_id: null,
      provider_data: providerData,
      expires_at: addHours(new Date(), 24),
      status: 'pending',
    });

    console.log('✅ [purchaseServiceCredit] Transaction created:', txn.id);
    console.log('✅ [purchaseServiceCredit] provider_data:', JSON.stringify(txn.provider_data, null, 2));

    const orderId = `KP_SVC_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;
    
    const environment = settings.CASHFREE_ENVIRONMENT || settings.cashfree?.environment || 'sandbox';
    const isProduction = environment.toUpperCase() === 'PRODUCTION';
    
    let frontendUrl = settings.FRONTEND_URL || 'http://localhost:3000';
    if (isProduction && frontendUrl.startsWith('http://')) {
      frontendUrl = frontendUrl.replace('http://', 'https://');
    }

    const returnUrl = `${frontendUrl}/payment-status?order_id=${orderId}`;

    console.log(`[Cashfree] Creating service order: ${orderId} for amount: ${amount}`);

    let cashfreeResponse;
    try {
      cashfreeResponse = await cashfree.createOrder({
        orderId: orderId,
        amount: Math.round(amount),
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

    // ✅ Update with Cashfree data - MERGE, don't replace
    const updatedProviderData = {
      ...txn.provider_data,  // ✅ Keep existing services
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
      amount: amount,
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
      return {
        transaction_id: txn.id,
        status: 'success',
        type: txn.type,
        booking_id: txn.reference_id,
        message: 'Payment already verified',
      };
    }

    if (['failed', 'expired'].includes(txn.status)) {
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
        
        return {
          transaction_id: txn.id,
          status: 'success',
          type: txn.type,
          booking_id: txn.reference_id,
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
        return {
          transaction_id: txn.id,
          status: 'success',
          type: refreshedTxn.type,
          booking_id: refreshedTxn.reference_id,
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
   * ✅ FIXED: Get user's available credits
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
    });

    console.log(`📋 [getCredits] Found ${credits.length} credits`);

    const annotated = credits.map((c) => {
      const raw = c.toJSON();
      
      // ✅ Parse provider_data if it's a string
      let providerData = raw.provider_data;
      if (typeof providerData === 'string') {
        try {
          providerData = JSON.parse(providerData);
        } catch (e) {
          console.error(`❌ Failed to parse provider_data for ${raw.id}:`, e);
          providerData = {};
        }
      }

      // ✅ Try multiple locations for services
      let services = [];
      
      // 1. Direct services (NEW - CORRECT)
      if (providerData?.services && Array.isArray(providerData.services)) {
        services = providerData.services;
        console.log(`✅ [getCredits] Found services in direct for ${raw.id}`);
      }
      // 2. serviceData.services (OLD - backward compatibility)
      else if (providerData?.serviceData?.services && Array.isArray(providerData.serviceData.services)) {
        services = providerData.serviceData.services;
        console.log(`✅ [getCredits] Found services in serviceData for ${raw.id}`);
      }
      
      // ✅ If services only have service_key, fetch full details
      if (services.length > 0 && !services[0]?.name) {
        console.log(`📋 [getCredits] Enriching services for ${raw.id}`);
        services = services.map((s) => {
          // If we have the service object already, use it
          if (s.name && s.rate) return s;
          
          // Otherwise fetch from catalog (we'll do this async)
          return {
            service_key: s.service_key,
            name: s.name || s.service_key,
            rate: s.rate || 0,
            duration: s.duration || 1,
          };
        });
      }

      const used = raw.reference_id !== null;

      console.log(`📋 [getCredits] Credit ${raw.id} services:`, services);

      return {
        id: raw.id,
        transaction_id: raw.id,
        amount: raw.amount,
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

    console.log(`✅ [getCredits] Returning ${annotated.length} credits, ${availableCount} available`);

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

    const rows = txns.map((t) => [
      t.id,
      t.user?.profile?.name || '',
      t.user?.phone || '',
      t.type,
      t.amount,
      t.status,
      t.provider || '',
      t.provider_order_id || '',
      t.reference_id || '',
      t.created_at?.toISOString?.() || '',
      t.completed_at?.toISOString?.() || '',
    ]);

    const { stringify } = require('csv-stringify/sync');

    return stringify([
      [
        'ID',
        'User Name',
        'User Phone',
        'Type',
        'Amount',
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
   * ✅ FIXED: Process payment success (Internal)
   */
  async _processPaymentSuccess(txn, cfData = {}) {
    console.log(`[payment] Processing success for txn=${txn.id} order=${txn.provider_order_id} type=${txn.type}`);

    // ✅ Get existing provider_data
    const existingData = txn.provider_data || {};
    
    console.log('📦 [payment] Existing provider_data:', JSON.stringify(existingData, null, 2));

    // ✅ Preserve services - don't overwrite
    const updatedData = {
      ...existingData,  // ✅ This will keep services
      payment_status: 'success',
      payment_verified_at: new Date().toISOString(),
      cf_response: cfData,
    };

    console.log('📦 [payment] Updated provider_data (preserving services):', JSON.stringify(updatedData, null, 2));

    await txn.update({
      status: 'success',
      completed_at: new Date(),
      provider_payment_id: cfData?.payments?.[0]?.cf_payment_id || null,
      provider_data: updatedData,
    });

    // ✅ Reload to get fresh data
    await txn.reload();
    
    console.log('✅ [payment] Transaction updated. Services preserved:', txn.provider_data?.services);

    if (txn.type === 'membership') {
      await this._activateMembership(txn);
    }

    if (txn.type === 'booking') {
      await this._activateServiceCredit(txn);
    }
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

    await KoPartnerProfile.update(
      {
        membership_paid: true,
        profile_activated: true,
      },
      { where: { user_id: txn.user_id } }
    );

    await sendNotification({
      userId: txn.user_id,
      type: 'membership_activated',
      title: 'Membership Activated',
      body: `Your ${plan?.name || 'membership'} has been activated successfully!`,
      metadata: {
        plan_key: txn.reference_id,
        expires_at: expiresAt,
      },
    });
  }

  /**
   * ✅ FIXED: Activate service credit (Internal)
   */
  async _activateServiceCredit(txn) {
    // ✅ Get services from provider_data (could be in different places)
    let services = [];
    
    // Try direct services (NEW - CORRECT)
    if (txn.provider_data?.services && Array.isArray(txn.provider_data.services)) {
      services = txn.provider_data.services;
      console.log(`✅ [activateServiceCredit] Found services in direct`);
    } 
    // Try serviceData.services (OLD - backward compatibility)
    else if (txn.provider_data?.serviceData?.services && Array.isArray(txn.provider_data.serviceData.services)) {
      services = txn.provider_data.serviceData.services;
      console.log(`✅ [activateServiceCredit] Found services in serviceData`);
    }
    
    console.log(`📋 [activateServiceCredit] Services:`, JSON.stringify(services, null, 2));

    // ✅ Create CreditHistory entry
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