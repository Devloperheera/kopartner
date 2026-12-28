/**
 * Admin Service Purchase Service
 * Business logic for managing service purchases
 */

const { Op } = require('sequelize');
const { sequelize } = require('../../db');
const {
  User,
  Profile,
  Transaction,
  Booking,
  CreditHistory,
  Notification,
  ServiceCatalog,
} = require('../../models');
const {
  getPagination,
  findAdminSearchUserIds,
  sendNotification,
  formatCurrency,
} = require('../utils/helpers');
const {
  BadRequestError,
  NotFoundError,
} = require('../errors');

let purchaseStatsCache = { data: null, expiresAt: 0 };
const PURCHASE_STATS_CACHE_MS = 5 * 60 * 1000;

class AdminServicePurchaseService {

  /**
   * ✅ FIXED: Extract services from provider_data (multiple locations)
   */
  _extractServices(providerData) {
    let services = [];
    
    if (!providerData) return services;
    
    // Parse if string
    if (typeof providerData === 'string') {
      try {
        providerData = JSON.parse(providerData);
      } catch (e) {
        console.error('❌ Failed to parse provider_data:', e);
        return services;
      }
    }
    
    // 1. Direct services (NEW - CORRECT)
    if (providerData.services && Array.isArray(providerData.services)) {
      services = providerData.services;
    }
    // 2. serviceData.services (OLD - Your current data)
    else if (providerData.serviceData?.services && Array.isArray(providerData.serviceData.services)) {
      services = providerData.serviceData.services;
    }
    // 3. Check if provider_data itself is an array of services
    else if (Array.isArray(providerData)) {
      services = providerData;
    }
    
    // ✅ If services only have service_key, format name
    if (services.length > 0) {
      services = services.map((s) => ({
        service_key: s.service_key || s.key || 'unknown',
        name: s.name || s.service_key?.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) || 'Service',
        rate: s.rate || 0,
        duration: s.duration || 1,
      }));
    }
    
    return services;
  }

  /**
   * Get all service purchases with filters
   */
  async getServicePurchases(query) {
    const { page, pageSize, offset } = getPagination(query, 20);

    const where = {
      type: 'booking',
      status: 'success',
    };

    // Filter by user
    if (query.user_id) {
      where.user_id = query.user_id;
    }

    // Filter by date range
    if (query.from) {
      where.created_at = { ...where.created_at, [Op.gte]: new Date(query.from) };
    }
    if (query.to) {
      where.created_at = { ...where.created_at, [Op.lte]: new Date(`${query.to}T23:59:59`) };
    }

    // Filter by used status
    if (query.used !== undefined) {
      if (query.used === 'true') {
        where.reference_id = { [Op.ne]: null };
      } else {
        where.reference_id = null;
      }
    }

    // Search by user name or phone
    if (query.search) {
      const userIds = await findAdminSearchUserIds(query.search);
      if (userIds.length === 0) {
        return { purchases: [], total: 0, page, pageSize };
      }
      where.user_id = { [Op.in]: userIds };
    }

    if (query.service) {
      const svc = String(query.service).trim();
      if (svc) {
        where[Op.and] = where[Op.and] || [];
        where[Op.and].push(
          sequelize.where(
            sequelize.cast(sequelize.col('provider_data'), 'CHAR'),
            { [Op.like]: `%${svc}%` }
          )
        );
      }
    }

    const [rows, count] = await Promise.all([
      Transaction.findAll({
        where,
        include: [
          {
            model: User,
            as: 'user',
            attributes: [
              'id', 'phone', 'email', 'role', 'is_active', 'is_phone_verified',
              'is_email_verified', 'created_at', 'last_login',
              'device_type', 'country_code', 'country_name', 'phone_country_code', 'timezone',
            ],
            required: false,
            include: [
              {
                model: Profile,
                as: 'profile',
                attributes: ['name', 'city', 'pincode', 'gender', 'profile_photo', 'profile_completed'],
              },
            ],
          },
        ],
        order: [['created_at', 'DESC']],
        offset,
        limit: pageSize,
      }),
      Transaction.count({ where }),
    ]);

    // Get booking details for used credits
    const bookingIds = rows
      .filter((t) => t.reference_id)
      .map((t) => t.reference_id);

    let bookingMap = {};
    if (bookingIds.length > 0) {
      const bookings = await Booking.findAll({
        where: { id: { [Op.in]: bookingIds } },
        attributes: [
          'id', 'client_id', 'kopartner_id', 'status',
          'preferred_date', 'preferred_time', 'notes',
          'selected_services', 'started_at', 'accepted_at',
          'completed_at', 'created_at', 'expires_at',
          'amount', 'gst', 'commission', 'total_amount', 'payout_done',
        ],
        include: [
          {
            model: User,
            as: 'kopartner',
            attributes: ['id', 'phone', 'email'],
            include: [
              {
                model: Profile,
                as: 'profile',
                attributes: ['name', 'city', 'profile_photo'],
              },
            ],
          },
        ],
      });
      bookingMap = Object.fromEntries(bookings.map((b) => [b.id, b]));
    }

    // Credit "used" timestamps for used credits
    const txnIds = rows.map((t) => t.id);
    let usedAtMap = {};
    if (txnIds.length > 0) {
      const usedHistory = await CreditHistory.findAll({
        where: {
          transaction_id: { [Op.in]: txnIds },
          action: 'used',
        },
        attributes: ['transaction_id', 'created_at', 'booking_id', 'reason'],
        order: [['created_at', 'ASC']],
      });
      for (const h of usedHistory) {
        // First "used" entry = when credit was consumed
        if (!usedAtMap[h.transaction_id]) {
          usedAtMap[h.transaction_id] = {
            used_at: h.created_at,
            booking_id: h.booking_id || null,
            reason: h.reason || null,
          };
        }
      }
    }

    const purchases = rows.map((t) => {
      const raw = t.toJSON();
      const booking = raw.reference_id ? bookingMap[raw.reference_id] : null;
      const pd = typeof raw.provider_data === 'string'
        ? (() => { try { return JSON.parse(raw.provider_data); } catch { return {}; } })()
        : (raw.provider_data || {});
      const services = this._extractServices(pd);

      const baseAmount = Number(pd.base_amount ?? pd.original_amount ?? (raw.amount / 1.18));
      const gstAmount = Number(pd.gst_amount ?? (raw.amount - baseAmount));
      const purchasedAt = raw.completed_at || raw.created_at;
      const usedInfo = usedAtMap[raw.id] || null;
      // Prefer credit_history used time; fallback booking created_at
      const usedAt = usedInfo?.used_at || booking?.created_at || null;

      return {
        id: raw.id,
        user_id: raw.user_id,
        type: raw.type,
        user: {
          id: raw.user?.id,
          name: raw.user?.profile?.name || 'N/A',
          phone: raw.user?.phone || 'N/A',
          email: raw.user?.email || 'N/A',
          city: raw.user?.profile?.city || 'N/A',
          pincode: raw.user?.profile?.pincode || null,
          gender: raw.user?.profile?.gender || null,
          profile_photo: raw.user?.profile?.profile_photo || null,
          profile_completed: raw.user?.profile?.profile_completed ?? null,
          role: raw.user?.role || null,
          is_active: raw.user?.is_active ?? null,
          is_phone_verified: raw.user?.is_phone_verified ?? null,
          is_email_verified: raw.user?.is_email_verified ?? null,
          registered_at: raw.user?.created_at || null,
          last_login: raw.user?.last_login || null,
          device_type: raw.user?.device_type || null,
          country_code: raw.user?.country_code || null,
          country_name: raw.user?.country_name || null,
          phone_country_code: raw.user?.phone_country_code || null,
          timezone: raw.user?.timezone || null,
        },
        amount: Number(raw.amount),
        amount_without_gst: Math.round(baseAmount * 100) / 100,
        gst: Math.round(gstAmount * 100) / 100,
        gst_percentage: Number(pd.gst_percentage || 18),
        original_amount: raw.original_amount != null
          ? Number(raw.original_amount)
          : (pd.base_before_discount != null
            ? Math.round(Number(pd.base_before_discount) * 1.18)
            : null),
        discount_percent: raw.discount_percent != null
          ? Number(raw.discount_percent)
          : Number(pd.discount_percent || 0) || null,
        discount_amount: raw.discount_amount != null
          ? Number(raw.discount_amount)
          : (pd.discount_amount_with_gst != null
            ? Number(pd.discount_amount_with_gst)
            : null),
        rebook_from_booking_id: raw.rebook_from_booking_id || pd.rebook_from_booking_id || null,
        service_count: services.length || Number(pd.service_count || 0),
        services: services,
        status: raw.status,
        is_used: raw.reference_id !== null,
        used_at: usedAt,
        used_reason: usedInfo?.reason || null,
        booking_id: raw.reference_id || null,
        booking_status: booking?.status || null,
        booking: booking ? {
          id: booking.id,
          client_id: booking.client_id,
          kopartner_id: booking.kopartner_id,
          kopartner_name: booking.kopartner?.profile?.name || 'N/A',
          kopartner_phone: booking.kopartner?.phone || 'N/A',
          kopartner_email: booking.kopartner?.email || null,
          kopartner_city: booking.kopartner?.profile?.city || null,
          status: booking.status,
          preferred_date: booking.preferred_date,
          preferred_time: booking.preferred_time,
          notes: booking.notes || null,
          started_at: booking.started_at || null,
          accepted_at: booking.accepted_at || null,
          completed_at: booking.completed_at || null,
          created_at: booking.created_at || null,
          expires_at: booking.expires_at || null,
          payout_done: booking.payout_done ?? null,
          amount: booking.amount ?? null,
          gst: booking.gst ?? null,
          commission: booking.commission ?? null,
        } : null,
        provider: raw.provider || 'cashfree',
        provider_order_id: raw.provider_order_id || null,
        provider_payment_id: raw.provider_payment_id || null,
        cf_order_id: pd.cf_order_id || pd.cashfree_response?.order_id || null,
        payment_session_id: pd.cf_payment_session_id || pd.cashfree_response?.payment_session_id || null,
        purchased_at: purchasedAt,
        created_at: raw.created_at,
        completed_at: raw.completed_at,
        expires_at: raw.expires_at || null,
        provider_data_summary: {
          base_amount: pd.base_amount ?? null,
          gst_amount: pd.gst_amount ?? null,
          gst_percentage: pd.gst_percentage ?? null,
          total_amount: pd.total_amount ?? null,
          original_amount: pd.original_amount ?? null,
          type: pd.type || null,
          service_count: pd.service_count ?? services.length,
        },
      };
    });

    return {
      purchases,
      total: count,
      page,
      page_size: pageSize,
    };
  }

  /**
   * Get single service purchase by ID
   */
  async getServicePurchaseById(purchaseId) {
    const transaction = await Transaction.findByPk(purchaseId, {
      include: [
        {
          model: User,
          as: 'user',
          attributes: [
            'id', 'phone', 'email', 'role', 'is_active', 'is_phone_verified',
            'is_email_verified', 'created_at', 'last_login',
            'device_type', 'country_code', 'country_name', 'phone_country_code', 'timezone',
          ],
          include: [
            {
              model: Profile,
              as: 'profile',
              attributes: ['name', 'city', 'pincode', 'gender', 'profile_photo', 'profile_completed', 'bio'],
            },
          ],
        },
      ],
    });

    if (!transaction) {
      throw new NotFoundError('Service purchase not found', 'PURCHASE_NOT_FOUND');
    }

    if (transaction.type !== 'booking') {
      throw new BadRequestError('Invalid service purchase', 'INVALID_PURCHASE');
    }

    const pd = typeof transaction.provider_data === 'string'
      ? (() => { try { return JSON.parse(transaction.provider_data); } catch { return {}; } })()
      : (transaction.provider_data || {});
    const services = this._extractServices(pd);
    const booking = transaction.reference_id
      ? await Booking.findByPk(transaction.reference_id, {
          attributes: [
            'id', 'client_id', 'kopartner_id', 'status',
            'preferred_date', 'preferred_time', 'notes',
            'selected_services', 'started_at', 'accepted_at',
            'completed_at', 'created_at', 'expires_at',
            'amount', 'gst', 'commission', 'total_amount', 'payout_done',
            'rating', 'review',
          ],
          include: [
            {
              model: User,
              as: 'kopartner',
              attributes: ['id', 'phone', 'email'],
              include: [
                {
                  model: Profile,
                  as: 'profile',
                  attributes: ['name', 'city', 'profile_photo'],
                },
              ],
            },
          ],
        })
      : null;

    const baseAmount = Number(pd.base_amount ?? pd.original_amount ?? (transaction.amount / 1.18));
    const gstAmount = Number(pd.gst_amount ?? (transaction.amount - baseAmount));
    const purchasedAt = transaction.completed_at || transaction.created_at;

    // Credit history for this transaction
    let creditHistory = [];
    try {
      creditHistory = await CreditHistory.findAll({
        where: { transaction_id: transaction.id },
        order: [['created_at', 'DESC']],
        limit: 20,
      });
    } catch (_) {}

    const usedEntry = [...creditHistory].reverse().find((h) => h.action === 'used');
    const usedAt = usedEntry?.created_at || booking?.created_at || null;

    return {
      id: transaction.id,
      user_id: transaction.user_id,
      type: transaction.type,
      user: {
        id: transaction.user?.id,
        name: transaction.user?.profile?.name || 'N/A',
        phone: transaction.user?.phone || 'N/A',
        email: transaction.user?.email || 'N/A',
        city: transaction.user?.profile?.city || 'N/A',
        pincode: transaction.user?.profile?.pincode || null,
        gender: transaction.user?.profile?.gender || null,
        bio: transaction.user?.profile?.bio || null,
        profile_photo: transaction.user?.profile?.profile_photo || null,
        profile_completed: transaction.user?.profile?.profile_completed ?? null,
        role: transaction.user?.role || null,
        is_active: transaction.user?.is_active ?? null,
        is_phone_verified: transaction.user?.is_phone_verified ?? null,
        is_email_verified: transaction.user?.is_email_verified ?? null,
        registered_at: transaction.user?.created_at || null,
        last_login: transaction.user?.last_login || null,
        device_type: transaction.user?.device_type || null,
        country_code: transaction.user?.country_code || null,
        country_name: transaction.user?.country_name || null,
        phone_country_code: transaction.user?.phone_country_code || null,
        timezone: transaction.user?.timezone || null,
      },
      amount: Number(transaction.amount),
      amount_without_gst: Math.round(baseAmount * 100) / 100,
      gst: Math.round(gstAmount * 100) / 100,
      gst_percentage: Number(pd.gst_percentage || 18),
      original_amount: transaction.original_amount != null
        ? Number(transaction.original_amount)
        : (pd.base_before_discount != null
          ? Math.round(Number(pd.base_before_discount) * 1.18)
          : null),
      discount_percent: transaction.discount_percent != null
        ? Number(transaction.discount_percent)
        : Number(pd.discount_percent || 0) || null,
      discount_amount: transaction.discount_amount != null
        ? Number(transaction.discount_amount)
        : (pd.discount_amount_with_gst != null
          ? Number(pd.discount_amount_with_gst)
          : null),
      rebook_from_booking_id: transaction.rebook_from_booking_id || pd.rebook_from_booking_id || null,
      service_count: services.length || Number(pd.service_count || 0),
      services: services,
      status: transaction.status,
      is_used: transaction.reference_id !== null,
      used_at: usedAt,
      used_reason: usedEntry?.reason || null,
      booking_id: transaction.reference_id || null,
      booking_status: booking?.status || null,
      booking: booking ? {
        id: booking.id,
        client_id: booking.client_id,
        kopartner_id: booking.kopartner_id,
        kopartner_name: booking.kopartner?.profile?.name || 'N/A',
        kopartner_phone: booking.kopartner?.phone || 'N/A',
        kopartner_email: booking.kopartner?.email || null,
        kopartner_city: booking.kopartner?.profile?.city || null,
        status: booking.status,
        preferred_date: booking.preferred_date,
        preferred_time: booking.preferred_time,
        notes: booking.notes || null,
        started_at: booking.started_at || null,
        accepted_at: booking.accepted_at || null,
        completed_at: booking.completed_at || null,
        created_at: booking.created_at || null,
        expires_at: booking.expires_at || null,
        payout_done: booking.payout_done ?? null,
        amount: booking.amount ?? null,
        gst: booking.gst ?? null,
        commission: booking.commission ?? null,
        rating: booking.rating ?? null,
        review: booking.review ?? null,
        selected_services: booking.selected_services || [],
      } : null,
      provider: transaction.provider || 'cashfree',
      provider_order_id: transaction.provider_order_id || null,
      provider_payment_id: transaction.provider_payment_id || null,
      cf_order_id: pd.cf_order_id || pd.cashfree_response?.order_id || null,
      payment_session_id: pd.cf_payment_session_id || pd.cashfree_response?.payment_session_id || null,
      purchased_at: purchasedAt,
      created_at: transaction.created_at,
      completed_at: transaction.completed_at,
      expires_at: transaction.expires_at || null,
      provider_data: pd,
      provider_data_summary: {
        base_amount: pd.base_amount ?? null,
        gst_amount: pd.gst_amount ?? null,
        gst_percentage: pd.gst_percentage ?? null,
        total_amount: pd.total_amount ?? null,
        original_amount: pd.original_amount ?? null,
        type: pd.type || null,
        service_count: pd.service_count ?? services.length,
      },
      credit_history: creditHistory.map((h) => ({
        id: h.id,
        action: h.action,
        reason: h.reason,
        amount: h.amount,
        booking_id: h.booking_id,
        created_at: h.created_at,
      })),
    };
  }

  /**
   * Get service purchases by user
   */
  async getUserServicePurchases(userId, query) {
    const { page, pageSize, offset } = getPagination(query, 20);

    const user = await User.findByPk(userId);
    if (!user) {
      throw new NotFoundError('User not found', 'USER_NOT_FOUND');
    }

    const where = {
      user_id: userId,
      type: 'booking',
      status: 'success',
    };

    if (query.used !== undefined) {
      if (query.used === 'true') {
        where.reference_id = { [Op.ne]: null };
      } else {
        where.reference_id = null;
      }
    }

    const { rows, count } = await Transaction.findAndCountAll({
      where,
      order: [['created_at', 'DESC']],
      offset,
      limit: pageSize,
    });

    const purchases = rows.map((t) => {
      const services = this._extractServices(t.provider_data);
      return {
        id: t.id,
        amount: t.amount,
        amount_without_gst: t.amount / 1.18,
        gst: t.amount - (t.amount / 1.18),
        services: services,
        is_used: t.reference_id !== null,
        booking_id: t.reference_id,
        provider: t.provider || 'cashfree',
        completed_at: t.completed_at,
        created_at: t.created_at,
      };
    });

    return {
      purchases,
      total: count,
      page,
      page_size: pageSize,
    };
  }

  /**
   * Update purchase amount
   */
  async updatePurchaseAmount(purchaseId, amount) {
    if (amount === undefined || amount === null) {
      throw new BadRequestError('Amount is required', 'AMOUNT_REQUIRED');
    }

    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount < 0) {
      throw new BadRequestError('Amount must be a valid number >= 0', 'INVALID_AMOUNT');
    }

    const transaction = await Transaction.findByPk(purchaseId);
    if (!transaction) {
      throw new NotFoundError('Purchase not found', 'PURCHASE_NOT_FOUND');
    }

    if (transaction.type !== 'booking') {
      throw new BadRequestError('Only service purchases can be edited', 'INVALID_TYPE');
    }

    await transaction.update({ amount: numAmount });

    await CreditHistory.create({
      user_id: transaction.user_id,
      transaction_id: transaction.id,
      action: 'amount_updated',
      reason: `Admin updated amount to ${numAmount}`,
      amount: numAmount,
    });

    return this.getServicePurchaseById(purchaseId);
  }

  /**
   * Remove credits from a purchase
   */
  async removeCredits(purchaseId, action, reason) {
    const transaction = await Transaction.findByPk(purchaseId);
    if (!transaction) {
      throw new NotFoundError('Purchase not found', 'PURCHASE_NOT_FOUND');
    }

    if (transaction.type !== 'booking') {
      throw new BadRequestError('Only service purchases can be modified', 'INVALID_TYPE');
    }

    if (transaction.reference_id !== null) {
      throw new BadRequestError('Cannot remove credits from used purchase', 'CREDITS_USED');
    }

    const validActions = ['refund', 'remove'];
    if (!validActions.includes(action)) {
      throw new BadRequestError('Invalid action. Use "refund" or "remove"', 'INVALID_ACTION');
    }

    await transaction.update({
      status: action === 'refund' ? 'refunded' : 'cancelled',
      provider_data: {
        ...transaction.provider_data,
        admin_action: action,
        admin_reason: reason || null,
        admin_action_at: new Date(),
      },
    });

    await CreditHistory.create({
      user_id: transaction.user_id,
      transaction_id: transaction.id,
      action: action === 'refund' ? 'refunded' : 'removed',
      reason: reason || `Credits ${action === 'refund' ? 'refunded' : 'removed'} by admin`,
      amount: transaction.amount,
    });

    await sendNotification({
      userId: transaction.user_id,
      type: 'credit_removed',
      title: action === 'refund' ? 'Credits Refunded' : 'Credits Removed',
      body: `Your service credits have been ${action === 'refund' ? 'refunded' : 'removed'} by admin. ${reason || ''}`,
      metadata: {
        transaction_id: transaction.id,
        amount: transaction.amount,
        action: action,
      },
    });

    return this.getServicePurchaseById(purchaseId);
  }

  /**
   * Toggle purchase status
   */
  async togglePurchaseStatus(purchaseId, isActive) {
    const transaction = await Transaction.findByPk(purchaseId);
    if (!transaction) {
      throw new NotFoundError('Purchase not found', 'PURCHASE_NOT_FOUND');
    }

    if (transaction.type !== 'booking') {
      throw new BadRequestError('Only service purchases can be modified', 'INVALID_TYPE');
    }

    const newStatus = isActive ? 'success' : 'inactive';
    await transaction.update({ status: newStatus });

    if (!isActive && transaction.reference_id) {
      await Booking.update(
        { status: 'cancelled' },
        { where: { id: transaction.reference_id } }
      );
    }

    return this.getServicePurchaseById(purchaseId);
  }

  /**
   * ✅ FIXED: Make a used credit available again (admin)
   * POST /api/v1/admin/service-purchases/:purchase_id/make-available
   */
  async makeCreditAvailable(purchaseId, reason) {
    const transaction = await Transaction.findByPk(purchaseId);
    if (!transaction) {
      throw new NotFoundError('Purchase not found', 'PURCHASE_NOT_FOUND');
    }

    if (transaction.type !== 'booking') {
      throw new BadRequestError('Only service purchases can be modified', 'INVALID_TYPE');
    }

    if (transaction.reference_id === null) {
      throw new BadRequestError('Credit is already available', 'ALREADY_AVAILABLE');
    }

    // Get booking details
    const booking = await Booking.findByPk(transaction.reference_id);
    
    // ✅ FIXED: Check booking status AND completed_at before making available
    if (booking) {
      // ❌ Completed bookings - CANNOT make available
      // Check both status and completed_at
      if (booking.status === 'completed' || booking.completed_at !== null) {
        throw new BadRequestError(
          'Cannot make credit available - booking is already completed. Service has been delivered.',
          'BOOKING_COMPLETED'
        );
      }
      
      // ❌ Rejected bookings - Already available (should not happen)
      if (booking.status === 'rejected') {
        throw new BadRequestError(
          'Booking is already rejected. Credit should already be available.',
          'BOOKING_REJECTED'
        );
      }
      
      // ❌ Check if booking has started (in_progress) - Should not make available
      if (booking.status === 'in_progress' || booking.status === 'otp_pending') {
        throw new BadRequestError(
          'Cannot make credit available - booking is already in progress or OTP pending.',
          'BOOKING_IN_PROGRESS'
        );
      }
      
      // ✅ Pending/Accepted bookings - CAN make available
      if (booking.status === 'pending' || booking.status === 'accepted') {
        // Cancel the booking
        await booking.update({
          status: 'cancelled',
          cancelled_at: new Date(),
          cancellation_reason: reason || 'Credit made available by admin',
        });
      }
    }

    // Make credit available
    await transaction.update({
      reference_id: null,
      provider_data: {
        ...transaction.provider_data,
        admin_action: 'made_available',
        admin_reason: reason || null,
        admin_action_at: new Date(),
        previous_booking_id: transaction.reference_id,
      },
    });

    // Log in credit history
    await CreditHistory.create({
      user_id: transaction.user_id,
      transaction_id: transaction.id,
      action: 'made_available',
      reason: reason || 'Credit made available by admin',
      amount: transaction.amount,
      metadata: {
        previous_booking_id: transaction.reference_id,
        booking_status: booking?.status,
        booking_completed_at: booking?.completed_at,
      },
    });

    // ✅ FIXED: Use existing notification type 'credit_purchased'
    await sendNotification({
      userId: transaction.user_id,
      type: 'credit_purchased',
      title: 'Service Credit Restored',
      body: `Your service credit has been made available again. ${reason || ''}`,
      metadata: {
        transaction_id: transaction.id,
        amount: transaction.amount,
        action: 'restored',
      },
    });

    return this.getServicePurchaseById(purchaseId);
  }

  /**
   * Get purchase statistics
   */
  async getPurchaseStats() {
    if (purchaseStatsCache.data && Date.now() < purchaseStatsCache.expiresAt) {
      return purchaseStatsCache.data;
    }

    try {
      const [
        totalPurchases,
        totalAmount,
        usedCount,
        unusedCount,
        refundedCount,
        totalUsers,
      ] = await Promise.all([
        Transaction.count({
          where: { type: 'booking', status: 'success' },
        }),
        Transaction.sum('amount', {
          where: { type: 'booking', status: 'success' },
        }),
        Transaction.count({
          where: {
            type: 'booking',
            status: 'success',
            reference_id: { [Op.ne]: null },
          },
        }),
        Transaction.count({
          where: {
            type: 'booking',
            status: 'success',
            reference_id: null,
          },
        }),
        Transaction.count({
          where: {
            type: 'booking',
            status: 'refunded',
          },
        }),
        Transaction.count({
          where: { type: 'booking', status: 'success' },
          distinct: true,
          col: 'user_id',
        }),
      ]);

      const allTransactions = await Transaction.findAll({
        where: { type: 'booking', status: 'success' },
        attributes: ['provider_data'],
      });

      const serviceCount = {};
      for (const t of allTransactions) {
        const services = this._extractServices(t.provider_data);
        for (const s of services) {
          const key = s.name || s.service_key || 'Service';
          serviceCount[key] = (serviceCount[key] || 0) + 1;
        }
      }

      const topServices = Object.entries(serviceCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([name, count]) => ({ name, count }));

      const result = {
        total_purchases: totalPurchases,
        total_amount: Number(totalAmount || 0),
        used_count: usedCount,
        unused_count: unusedCount,
        refunded_count: refundedCount,
        total_users: totalUsers,
        top_services: topServices,
      };

      purchaseStatsCache = {
        data: result,
        expiresAt: Date.now() + PURCHASE_STATS_CACHE_MS,
      };
      return result;
    } catch (error) {
      console.error('❌ Error in getPurchaseStats:', error.message);
      // ✅ Return default values on error
      return {
        total_purchases: 0,
        total_amount: 0,
        used_count: 0,
        unused_count: 0,
        refunded_count: 0,
        total_users: 0,
        top_services: [],
      };
    }
  }

  /**
   * Export service purchases to CSV
   */
  async exportServicePurchases(query) {
    const where = {
      type: 'booking',
      status: 'success',
    };

    if (query.from) {
      where.created_at = { ...where.created_at, [Op.gte]: new Date(query.from) };
    }
    if (query.to) {
      where.created_at = { ...where.created_at, [Op.lte]: new Date(`${query.to}T23:59:59`) };
    }

    const transactions = await Transaction.findAll({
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
    });

    const rows = transactions.map((t) => {
      const services = this._extractServices(t.provider_data);
      const serviceNames = services.map((s) => s.name || s.service_key).join(', ');
      const amountWithoutGST = t.amount / 1.18;
      const gst = t.amount - amountWithoutGST;

      return [
        t.id,
        t.user?.profile?.name || '',
        t.user?.phone || '',
        t.user?.email || '',
        serviceNames,
        amountWithoutGST.toFixed(2),
        gst.toFixed(2),
        t.amount.toFixed(2),
        t.reference_id ? 'Used' : 'Available',
        t.reference_id || '',
        t.provider || '',
        t.created_at?.toISOString?.() || '',
        t.completed_at?.toISOString?.() || '',
      ];
    });

    const { stringify } = require('csv-stringify/sync');

    return stringify([
      [
        'Transaction ID',
        'User Name',
        'User Phone',
        'User Email',
        'Services',
        'Amount (Without GST)',
        'GST (18%)',
        'Total Amount',
        'Status',
        'Booking ID',
        'Provider',
        'Created At',
        'Completed At',
      ],
      ...rows,
    ]);
  }

  /**
   * Get all services for filter
   */
  async getServices() {
    try {
      const catalog = await ServiceCatalog.findAll({
        attributes: ['name', 'display_name', 'key'],
        order: [['display_order', 'ASC'], ['name', 'ASC']],
      });
      const names = catalog.map((s) => s.display_name || s.name || s.key).filter(Boolean);
      return [...new Set(names)];
    } catch (error) {
      console.error('❌ Error in getServices:', error.message);
      return [];
    }
  }
}

module.exports = new AdminServicePurchaseService();