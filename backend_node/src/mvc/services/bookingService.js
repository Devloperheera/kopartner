/**
 * Booking Service - Business logic for bookings
 */

const { Op } = require('sequelize');
const { sequelize } = require('../../db');
const {
  User,
  Profile,
  KoPartnerProfile,
  Booking,
  Transaction,
  CreditHistory,
  Notification,
  ServiceCatalog,
  OTPRecord,
} = require('../../models');
const {
  addHours,
  addMinutes,
  getFullProfile,
  sendNotification,
  getPagination,
  randomOtp,
} = require('../utils/helpers');
const { sendEmail, buildBookingConfirmedEmail } = require('../utils/email');
const { sendSmsOtp } = require('../../services/smsService');
const {
  stampSelectedServices,
  resolveBookingSession,
  formatDurationLabel,
} = require('../utils/serviceDuration');
const {
  BadRequestError,
  NotFoundError,
  ForbiddenError,
} = require('../errors');

const round2 = (n) => Math.round(Number(n || 0) * 100) / 100;

/**
 * Amounts shown in booking lists.
 * Service rate is the price WITHOUT GST (₹1500 rate → client pays ₹1770).
 * Source of truth is the paid credit transaction when linked (handles rebook
 * discounts); otherwise sum of service rates, falling back to catalog rate
 * (cancelled bookings lose their transaction link when the credit is returned).
 * KoPartner share = 80% of base amount (GST excluded).
 */
function computeBookingDisplayAmounts(services, txn, catalogByKey) {
  let base = 0;
  let totalPaid = 0;

  if (txn && Number(txn.amount) > 0) {
    // Paid amount always includes 18% GST (₹1770 → ₹1500, rebook ₹1593 → ₹1350)
    totalPaid = round2(txn.amount);
    base = round2(totalPaid / 1.18);
  } else {
    base = round2(services.reduce((sum, s) => {
      const rate = Number(s.rate || s.price || 0);
      return sum + (rate > 0 ? rate : Number(catalogByKey.get(s.service_key)?.default_rate || 0));
    }, 0));
    totalPaid = round2(base * 1.18);
  }

  return {
    display_base_amount: base,
    display_gst_amount: round2(totalPaid - base),
    display_total_paid: totalPaid,
    display_kopartner_share: round2(base * 0.8),
  };
}

class BookingService {
  /**
   * Get user's bookings (client or kopartner)
   */
  async getMyBookings(user, query) {
    const { page, pageSize, offset } = getPagination(query, 20);

    let where = {};
    if (query.role === 'client') {
      where.client_id = user.id;
    } else if (query.role === 'kopartner') {
      where.kopartner_id = user.id;
    } else {
      where = {
        [Op.or]: [
          { client_id: user.id },
          { kopartner_id: user.id },
        ],
      };
    }

    if (query.status) {
      where.status = {
        [Op.in]: String(query.status).split(',').map((s) => s.trim()),
      };
    }

    const [rows, count] = await Promise.all([
      Booking.findAll({
        where,
        include: [
          {
            model: User,
            as: 'client',
            attributes: ['id', 'phone', 'email'],
            include: [
              {
                model: Profile,
                as: 'profile',
                attributes: [
                  'name', 'city', 'pincode', 'profile_photo',
                  'bio', 'birth_year', 'gender', 'hobbies',
                  'profile_completed',
                ],
              },
            ],
          },
          {
            model: User,
            as: 'kopartner',
            attributes: ['id', 'phone', 'email'],
            include: [
              {
                model: Profile,
                as: 'profile',
                attributes: [
                  'name', 'city', 'pincode', 'profile_photo',
                  'bio', 'birth_year', 'gender', 'hobbies',
                  'profile_completed',
                ],
              },
            ],
          },
        ],
        order: [['created_at', 'DESC']],
        offset,
        limit: pageSize,
      }),
      Booking.count({ where }),
    ]);

    const showContact = (status) => ['accepted', 'completed', 'in_progress'].includes(status);

    // Service names + real paid amounts for the list
    const bookingIds = rows.map((b) => b.id);
    const [catalog, paidTxns] = await Promise.all([
      ServiceCatalog.findAll({ attributes: ['key', 'name', 'default_rate'] }),
      bookingIds.length
        ? Transaction.findAll({
            where: { reference_id: { [Op.in]: bookingIds }, type: 'booking', status: 'success' },
            attributes: ['reference_id', 'amount'],
          })
        : [],
    ]);
    const catalogByKey = new Map(catalog.map((s) => [s.key, s]));
    const txnByBooking = new Map(paidTxns.map((t) => [t.reference_id, t]));

    const bookings = rows.map((b) => {
      const raw = b.toJSON();

      const services = Array.isArray(raw.selected_services) ? raw.selected_services : [];
      raw.service_name = services
        .map((s) => catalogByKey.get(s.service_key)?.name?.replace(/^[\s\-–]+/, '').trim() || s.name)
        .filter(Boolean)
        .join(', ') || null;
      Object.assign(raw, computeBookingDisplayAmounts(services, txnByBooking.get(raw.id), catalogByKey));

      const buildInfo = (u) => {
        if (!u) return null;
        const info = {
          name: u.profile?.name || null,
          city: u.profile?.city || null,
          pincode: u.profile?.pincode || null,
          profile_photo: u.profile?.profile_photo || null,
          bio: u.profile?.bio || null,
          birth_year: u.profile?.birth_year || null,
          gender: u.profile?.gender || null,
          hobbies: u.profile?.hobbies || [],
          profile_completed: u.profile?.profile_completed || false,
        };
        if (showContact(raw.status)) {
          info.phone = u.phone;
          info.email = u.email;
        }
        return info;
      };

      raw.client_info = buildInfo(raw.client);
      raw.kopartner_info = buildInfo(raw.kopartner);
      delete raw.client;
      delete raw.kopartner;

      return raw;
    });

    return {
      bookings,
      total: count,
      page,
      page_size: pageSize,
    };
  }

  /**
   * Get single booking by ID
   */
  async getBookingById(user, bookingId) {
    const booking = await Booking.findByPk(bookingId, {
      include: [
        {
          model: User,
          as: 'client',
          attributes: ['id', 'phone', 'email'],
          include: [{ model: Profile, as: 'profile' }],
        },
        {
          model: User,
          as: 'kopartner',
          attributes: ['id', 'phone', 'email'],
          include: [{ model: Profile, as: 'profile' }],
        },
      ],
    });

    if (!booking) {
      throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
    }

    if (booking.client_id !== user.id && booking.kopartner_id !== user.id) {
      throw new ForbiddenError('Not authorized to view this booking', 'NOT_AUTHORIZED');
    }

    const raw = booking.toJSON();
    const showContact = ['accepted', 'completed', 'in_progress'].includes(raw.status);

    const stripUser = (u) => {
      if (!u) return null;
      const out = { ...u };
      if (!showContact) {
        delete out.phone;
        delete out.email;
      }
      return out;
    };

    raw.client = stripUser(raw.client);
    raw.kopartner = stripUser(raw.kopartner);
    return raw;
  }

  /**
   * Assign service credit with GST and Commission calculation
   */
  async assignBooking(user, data) {
    console.log('📤 [assignBooking] Starting booking creation...');

    const txn = await Transaction.findOne({
      where: {
        user_id: user.id,
        type: 'booking',
        status: 'success',
        reference_id: null,
      },
      order: [['created_at', 'ASC']],
    });

    if (!txn) {
      const anyCredit = await Transaction.findOne({
        where: {
          user_id: user.id,
          type: 'booking',
          status: 'success',
        },
      });

      if (anyCredit) {
        throw new ForbiddenError(
          'All your service credits have been used. Please purchase a new one.',
          'SERVICE_CREDIT_EXHAUSTED'
        );
      }

      throw new ForbiddenError(
        'Pay for a service first to book KoPartners',
        'SERVICE_PAYMENT_REQUIRED'
      );
    }

    console.log('✅ [assignBooking] Found transaction:', txn.id);

    if (data.kopartner_id === user.id) {
      throw new BadRequestError('Cannot book yourself', 'CANNOT_BOOK_SELF');
    }

    const kp = await KoPartnerProfile.findOne({
      where: {
        user_id: data.kopartner_id,
        profile_activated: true,
        membership_paid: true,
      },
    });

    if (!kp) {
      throw new NotFoundError('KoPartner not available', 'KOPARTNER_NOT_FOUND');
    }

    let selected = [];

    if (txn.provider_data?.services && Array.isArray(txn.provider_data.services)) {
      selected = txn.provider_data.services;
    } else if (txn.provider_data?.serviceData?.services && Array.isArray(txn.provider_data.serviceData.services)) {
      selected = txn.provider_data.serviceData.services;
    }

    selected = await stampSelectedServices(selected);

    const totalWithGst = selected.reduce((sum, s) => sum + Number(s.rate || 0), 0);
    const baseAmount = Math.round((totalWithGst / 1.18) * 100) / 100;
    const gstAmount = Math.round((totalWithGst - baseAmount) * 100) / 100;
    const commissionAmount = Math.round((baseAmount * 0.20) * 100) / 100;

    const booking = await Booking.create({
      client_id: user.id,
      kopartner_id: data.kopartner_id,
      status: 'pending',
      selected_services: selected,
      preferred_date: data.preferred_date,
      preferred_time: data.preferred_time,
      notes: data.notes || null,
      amount: baseAmount,
      amount_without_gst: baseAmount,
      gst: gstAmount,
      commission: commissionAmount,
      payout_amount: Math.round((baseAmount * 0.8) * 100) / 100,
      expires_at: addHours(new Date(), 5),
    });

    await txn.update({ reference_id: booking.id });

    await CreditHistory.create({
      user_id: user.id,
      transaction_id: txn.id,
      booking_id: booking.id,
      action: 'used',
      reason: `Used for booking with ${data.kopartner_id}`,
      amount: txn.amount,
    });

    await sendNotification({
      userId: booking.kopartner_id,
      type: 'booking_created',
      title: 'New Booking Request',
      body: `New booking on ${booking.preferred_date} at ${booking.preferred_time}.`,
      link: `/bookings/${booking.id}`,
      metadata: { booking_id: booking.id },
    });

    await this._sendBookingPendingEmails(booking);

    return {
      booking,
      transaction_id: txn.id,
      breakdown: {
        totalWithGst,
        baseAmount,
        gstAmount,
        commissionAmount,
      }
    };
  }

  /**
   * Accept a booking (KoPartner)
   */
  async acceptBooking(user, bookingId) {
    console.log('📤 [acceptBooking] Starting...');

    const booking = await Booking.findByPk(bookingId, {
      include: [
        {
          model: User,
          as: 'client',
          include: [{ model: Profile, as: 'profile' }],
        },
        {
          model: User,
          as: 'kopartner',
          include: [{ model: Profile, as: 'profile' }],
        },
      ],
    });

    if (!booking) {
      throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
    }

    if (booking.kopartner_id !== user.id) {
      throw new ForbiddenError('Not authorized', 'NOT_BOOKING_KOPARTNER');
    }

    if (booking.status !== 'pending') {
      throw new BadRequestError('Booking is not pending', 'INVALID_STATUS_TRANSITION');
    }

    await booking.update({
      status: 'accepted',
      accepted_at: new Date(),
    });

    await sendNotification({
      userId: booking.client_id,
      type: 'booking_accepted',
      title: 'Booking Accepted',
      body: 'Your booking was accepted. Ask the KoPartner for OTP to start the service.',
      link: `/bookings/${booking.id}`,
      metadata: { booking_id: booking.id },
    });

    await this._sendBookingConfirmationEmails(booking);

    return booking;
  }

  /**
   * Send OTP to Client
   */
  async sendOtp(user, bookingId, method) {
    console.log(`📤 [sendOtp] Booking: ${bookingId}, Method: ${method}`);

    const booking = await Booking.findByPk(bookingId, {
      include: [
        {
          model: User,
          as: 'client',
          include: [{ model: Profile, as: 'profile' }],
        },
      ],
    });

    if (!booking) {
      throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
    }

    if (booking.kopartner_id !== user.id) {
      throw new ForbiddenError('Not authorized', 'NOT_BOOKING_KOPARTNER');
    }

    if (booking.status !== 'accepted') {
      throw new BadRequestError(
        'Booking must be accepted before starting service',
        'INVALID_STATUS'
      );
    }

    const client = booking.client;
    if (!client) {
      throw new NotFoundError('Client not found', 'CLIENT_NOT_FOUND');
    }

    const otp = randomOtp();
    const expiresAt = addMinutes(new Date(), 10);

    await OTPRecord.create({
      user_id: client.id,
      identifier: client.phone || client.email,
      otp_code: otp,
      purpose: 'service_start',
      expires_at: expiresAt,
    });

    let sent = false;
    if (method === 'email' && client.email) {
      try {
        await sendOtpEmail(client.email, otp, 'service_start');
        sent = true;
        console.log(`✅ OTP sent via email to ${client.email}`);
      } catch (err) {
        console.error('❌ Email send failed:', err.message);
      }
    }

    if (method === 'sms' && client.phone) {
      try {
        await sendSmsOtp(client.phone, otp, 'service_start');
        sent = true;
        console.log(`✅ OTP sent via SMS to ${client.phone}`);
      } catch (err) {
        console.error('❌ SMS send failed:', err.message);
      }
    }

    if (!sent) {
      throw new BadRequestError(
        'Failed to send OTP. Please check client contact details.',
        'OTP_SEND_FAILED'
      );
    }

    await OTPRecord.update(
      { identifier: `${client.phone || client.email}|${bookingId}` },
      { 
        where: { 
          user_id: client.id,
          otp_code: otp,
          purpose: 'service_start',
          is_used: false,
        },
        order: [['created_at', 'DESC']],
        limit: 1,
      }
    );

    return { 
      message: `OTP sent to client via ${method}`,
      expires_in_seconds: 600,
    };
  }

  /**
   * Verify OTP and Start Service
   */
  async verifyOtp(user, bookingId, otp) {
    console.log(`📤 [verifyOtp] Booking: ${bookingId}, OTP: ${otp}`);

    const booking = await Booking.findByPk(bookingId, {
      include: [
        {
          model: User,
          as: 'client',
        },
      ],
    });

    if (!booking) {
      throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
    }

    if (booking.kopartner_id !== user.id) {
      throw new ForbiddenError('Not authorized', 'NOT_BOOKING_KOPARTNER');
    }

    if (booking.status !== 'accepted') {
      throw new BadRequestError(
        'Booking must be accepted before starting service',
        'INVALID_STATUS'
      );
    }

    const client = booking.client;
    if (!client) {
      throw new NotFoundError('Client not found', 'CLIENT_NOT_FOUND');
    }

    const identifier = `${client.phone || client.email}|${bookingId}`;
    
    const otpRecord = await OTPRecord.findOne({
      where: {
        user_id: client.id,
        identifier: identifier,
        otp_code: otp,
        purpose: 'service_start',
        is_used: false,
        expires_at: { [Op.gt]: new Date() },
      },
      order: [['created_at', 'DESC']],
    });

    if (!otpRecord) {
      const fallbackRecord = await OTPRecord.findOne({
        where: {
          user_id: client.id,
          identifier: client.phone || client.email,
          otp_code: otp,
          purpose: 'service_start',
          is_used: false,
          expires_at: { [Op.gt]: new Date() },
        },
        order: [['created_at', 'DESC']],
      });

      if (!fallbackRecord) {
        throw new BadRequestError('Invalid or expired OTP', 'OTP_INVALID');
      }
      
      await fallbackRecord.update({ is_used: true });
    } else {
      await otpRecord.update({ is_used: true });
    }

    const session = await resolveBookingSession(booking);
    const expiresAt = new Date(Date.now() + session.duration_minutes * 60 * 1000);
    const durationLabel = formatDurationLabel(session.duration_minutes);

    await booking.update({
      status: 'in_progress',
      expires_at: expiresAt,
      started_at: new Date(),
    });

    await sendNotification({
      userId: booking.client_id,
      type: 'service_started',
      title: 'Service Started',
      body: `Your service has started! Duration: ${durationLabel}.`,
      link: `/bookings/${booking.id}`,
      metadata: {
        booking_id: booking.id,
        expires_at: expiresAt,
        duration_minutes: session.duration_minutes,
      },
    });

    await sendNotification({
      userId: booking.kopartner_id,
      type: 'service_started',
      title: 'Service Started',
      body: `Service has started. Timer: ${durationLabel}.`,
      link: `/bookings/${booking.id}`,
      metadata: {
        booking_id: booking.id,
        expires_at: expiresAt,
        duration_minutes: session.duration_minutes,
      },
    });

    return {
      booking,
      message: 'Service started successfully',
      expires_at: expiresAt,
      duration_minutes: session.duration_minutes,
      duration_label: durationLabel,
    };
  }

  /**
   * Reject a booking (KoPartner)
   */
  async rejectBooking(user, bookingId, data) {
    const booking = await Booking.findByPk(bookingId);

    if (!booking) {
      throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
    }

    if (booking.kopartner_id !== user.id) {
      throw new ForbiddenError('Not authorized', 'NOT_BOOKING_KOPARTNER');
    }

    if (booking.status !== 'pending') {
      throw new BadRequestError('Booking is not pending', 'INVALID_STATUS_TRANSITION');
    }

    await booking.update({
      status: 'rejected',
      rejection_reason: data.reason,
    });

    const txn = await Transaction.findOne({
      where: {
        reference_id: booking.id,
        type: 'booking',
        status: 'success',
      },
    });

    if (txn) {
      await txn.update({ reference_id: null });

      await CreditHistory.create({
        user_id: booking.client_id,
        transaction_id: txn.id,
        booking_id: booking.id,
        action: 'refunded',
        reason: `Booking rejected by provider: ${data.reason}`,
        amount: txn.amount,
      });
    }

    await sendNotification({
      userId: booking.client_id,
      type: 'booking_rejected',
      title: 'Booking Declined',
      body: `Reason: ${data.reason}. Your service credit has been restored.`,
      link: `/bookings/${booking.id}`,
      metadata: {
        booking_id: booking.id,
        reason: data.reason,
      },
    });

    return booking;
  }

  /**
   * Recalculate a KoPartner's average rating and review count from all rated bookings
   */
  async _refreshKoPartnerRating(kopartnerId) {
    const stats = await Booking.findOne({
      where: {
        kopartner_id: kopartnerId,
        rating: { [Op.ne]: null },
      },
      attributes: [
        [sequelize.fn('AVG', sequelize.col('rating')), 'avg'],
        [sequelize.fn('COUNT', sequelize.col('rating')), 'count'],
      ],
      raw: true,
    });

    await KoPartnerProfile.update(
      {
        rating: Number(stats.avg || 0).toFixed(2),
        total_reviews: Number(stats.count || 0),
      },
      { where: { user_id: kopartnerId } }
    );
  }

  /**
   * ✅ FIXED: Complete a booking (Client) - WITH completed_at
   */
  async completeBooking(user, bookingId, data) {
    console.log('📤 [completeBooking] Starting for booking:', bookingId);

    const booking = await Booking.findByPk(bookingId, {
      include: [
        {
          model: User,
          as: 'kopartner',
          include: [{ model: Profile, as: 'profile' }],
        },
      ],
    });

    if (!booking) {
      throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
    }

    if (booking.client_id !== user.id) {
      throw new ForbiddenError('Not authorized', 'NOT_BOOKING_CLIENT');
    }

    // ✅ Check if already reviewed
    if (booking.status === 'completed' && booking.rating) {
      throw new BadRequestError(
        'You have already reviewed this booking',
        'ALREADY_REVIEWED'
      );
    }

    // Service starts only after OTP verification (verifyOtp sets in_progress + started_at).
    // An accepted booking must never be completed or rated without it.
    if (booking.status === 'accepted') {
      throw new BadRequestError(
        'Service has not started yet. Please share the OTP with your KoPartner to start the service. You can complete and rate the booking after that.',
        'OTP_NOT_VERIFIED'
      );
    }

    // Allow in_progress, and completed (no review yet)
    if (!['in_progress', 'completed'].includes(booking.status)) {
      throw new BadRequestError(
        `Booking must be in progress or completed. Current status: ${booking.status}`,
        'INVALID_STATUS_TRANSITION'
      );
    }

    // ✅ If already completed but no review, just save the review
    if (booking.status === 'completed') {
      await booking.update({
        rating: data.rating,
        review: data.review || null,
        reviewed_at: new Date(),
      });

      // Auto-completed bookings are rated here, so the average must be updated too
      await this._refreshKoPartnerRating(booking.kopartner_id);

      await sendNotification({
        userId: booking.kopartner_id,
        type: 'booking_completed',
        title: 'Booking Review Added',
        body: `Rating: ${data.rating}/5`,
        link: `/bookings/${booking.id}`,
        metadata: {
          booking_id: booking.id,
          rating: data.rating,
        },
      });

      return booking;
    }

    // ✅ COMPLETE THE BOOKING - Set completed_at
    const now = new Date();
    await booking.update({
      status: 'completed',
      completed_at: now, // ✅ ✅ ✅ COMPLETED AT SET HERE
      rating: data.rating,
      review: data.review || null,
      reviewed_at: now,
    });

    console.log(`✅ [completeBooking] Booking ${bookingId} completed at:`, now);

    // ✅ Update KoPartner rating
    await this._refreshKoPartnerRating(booking.kopartner_id);

    await sendNotification({
      userId: booking.kopartner_id,
      type: 'booking_completed',
      title: 'Booking Completed',
      body: `Rating: ${data.rating}/5`,
      link: `/bookings/${booking.id}`,
      metadata: {
        booking_id: booking.id,
        rating: data.rating,
        completed_at: now,
      },
    });

    // ✅ Send notification to client too
    await sendNotification({
      userId: booking.client_id,
      type: 'booking_completed',
      title: 'Booking Completed Successfully',
      body: `Your booking has been completed. Thank you for using KoPartner!`,
      link: `/bookings/${booking.id}`,
      metadata: {
        booking_id: booking.id,
        completed_at: now,
      },
    });

    return booking;
  }

  /**
   * Review client (KoPartner)
   */
  async reviewClient(user, bookingId, data) {
    const booking = await Booking.findByPk(bookingId);

    if (!booking) {
      throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
    }

    if (booking.kopartner_id !== user.id) {
      throw new ForbiddenError('Not authorized', 'NOT_BOOKING_KOPARTNER');
    }

    if (booking.status !== 'completed') {
      throw new BadRequestError(
        'Booking must be completed before reviewing',
        'INVALID_STATUS_TRANSITION'
      );
    }

    if (booking.kopartner_rating) {
      throw new BadRequestError(
        'You have already reviewed this client',
        'ALREADY_REVIEWED'
      );
    }

    await booking.update({
      kopartner_rating: data.rating,
      kopartner_review: data.review || null,
      kopartner_reviewed_at: new Date(),
    });

    await sendNotification({
      userId: booking.client_id,
      type: 'booking_completed',
      title: 'You received a review',
      body: `Your KoPartner rated you ${data.rating}/5`,
      link: `/bookings/${booking.id}`,
      metadata: {
        booking_id: booking.id,
        rating: data.rating,
      },
    });

    return booking;
  }

  /**
   * Cancel a booking (Client)
   */
  async cancelBooking(user, bookingId) {
    console.log('📤 [cancelBooking] Starting cancel for booking:', bookingId);

    const booking = await Booking.findByPk(bookingId);

    if (!booking) {
      throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
    }

    if (booking.client_id !== user.id) {
      throw new ForbiddenError('Not authorized', 'NOT_BOOKING_CLIENT');
    }

    if (!['pending', 'accepted'].includes(booking.status)) {
      throw new BadRequestError(
        'Booking cannot be cancelled in current status',
        'INVALID_STATUS_TRANSITION'
      );
    }

    const oldStatus = booking.status;

    await booking.update({
      status: 'cancelled',
      cancelled_at: new Date(),
      cancellation_reason: 'Cancelled by client',
    });

    const txn = await Transaction.findOne({
      where: {
        reference_id: booking.id,
        type: 'booking',
        status: 'success',
      },
    });

    if (txn) {
      await txn.update({
        reference_id: null,
        provider_data: {
          ...(txn.provider_data || {}),
          admin_action: 'refunded',
          admin_reason: `Booking cancelled by client (status: ${oldStatus})`,
          admin_action_at: new Date(),
          previous_booking_id: booking.id,
        },
      });

      await CreditHistory.create({
        user_id: booking.client_id,
        transaction_id: txn.id,
        booking_id: booking.id,
        action: 'refunded',
        reason: `Booking cancelled by client (status: ${oldStatus})`,
        amount: txn.amount,
        metadata: {
          previous_status: oldStatus,
          cancelled_by: 'client',
        },
      });
    }

    await sendNotification({
      userId: booking.kopartner_id,
      type: 'booking_cancelled',
      title: 'Booking Cancelled',
      body: `A booking has been cancelled. (Status before: ${oldStatus})`,
      link: `/bookings/${booking.id}`,
      metadata: { 
        booking_id: booking.id,
        previous_status: oldStatus,
      },
    });

    await sendNotification({
      userId: booking.client_id,
      type: 'booking_cancelled',
      title: 'Booking Cancelled',
      body: `Your booking has been cancelled. Your service credit has been restored.`,
      link: `/bookings/${booking.id}`,
      metadata: { 
        booking_id: booking.id,
        previous_status: oldStatus,
      },
    });

    return booking;
  }

  /**
   * Get booking stats for a KoPartner
   */
  async getKoPartnerStats(userId) {
    const [total, pending, accepted, completed, rejected, cancelled] =
      await Promise.all([
        Booking.count({ where: { kopartner_id: userId } }),
        Booking.count({ where: { kopartner_id: userId, status: 'pending' } }),
        Booking.count({ where: { kopartner_id: userId, status: 'accepted' } }),
        Booking.count({ where: { kopartner_id: userId, status: 'completed' } }),
        Booking.count({ where: { kopartner_id: userId, status: 'rejected' } }),
        Booking.count({ where: { kopartner_id: userId, status: 'cancelled' } }),
      ]);

    const earnings = await Booking.sum('payout_amount', {
      where: {
        kopartner_id: userId,
        status: 'completed',
        payout_done: true,
      },
    });

    return {
      total,
      pending,
      accepted,
      completed,
      rejected,
      cancelled,
      earnings: Number(earnings || 0),
    };
  }

  /**
   * Get booking stats for a Client
   */
  async getClientStats(userId) {
    const [total, pending, accepted, completed, rejected, cancelled] =
      await Promise.all([
        Booking.count({ where: { client_id: userId } }),
        Booking.count({ where: { client_id: userId, status: 'pending' } }),
        Booking.count({ where: { client_id: userId, status: 'accepted' } }),
        Booking.count({ where: { client_id: userId, status: 'completed' } }),
        Booking.count({ where: { client_id: userId, status: 'rejected' } }),
        Booking.count({ where: { client_id: userId, status: 'cancelled' } }),
      ]);

    return {
      total,
      pending,
      accepted,
      completed,
      rejected,
      cancelled,
    };
  }

  /**
   * Auto-complete expired in_progress bookings
   */
  async checkExpiredBookings() {
    console.log('🔍 [checkExpiredBookings] Checking for expired bookings...');
    
    const expired = await Booking.findAll({
      where: {
        status: 'in_progress',
        expires_at: { [Op.lt]: new Date() },
      },
    });

    console.log(`📋 [checkExpiredBookings] Found ${expired.length} expired bookings`);

    for (const booking of expired) {
      console.log(`⏰ [checkExpiredBookings] Auto-completing booking: ${booking.id}`);
      
      const now = new Date();
      await booking.update({
        status: 'completed',
        completed_at: now, // ✅ ✅ ✅ SET AUTO-COMPLETE TIME
        auto_completed: true,
      });

      await sendNotification({
        userId: booking.client_id,
        type: 'booking_completed',
        title: 'Booking Auto-Completed',
        body: 'Your booking has been automatically completed after the service time.',
        link: `/bookings/${booking.id}`,
        metadata: { booking_id: booking.id, auto_completed: true, completed_at: now },
      });

      await sendNotification({
        userId: booking.kopartner_id,
        type: 'booking_completed',
        title: 'Booking Auto-Completed',
        body: 'The booking has been automatically completed. Please wait for client review.',
        link: `/bookings/${booking.id}`,
        metadata: { booking_id: booking.id, auto_completed: true, completed_at: now },
      });
    }

    return expired.length;
  }

  /**
   * Pending booking — no phone/email until KoPartner accepts
   */
  async _sendBookingPendingEmails(booking) {
    return this._sendBookingEmails(booking, { includeContactDetails: false, isPendingRequest: true });
  }

  /**
   * Accepted booking — full contact details
   */
  async _sendBookingConfirmationEmails(booking) {
    return this._sendBookingEmails(booking, { includeContactDetails: true, isPendingRequest: false });
  }

  async _sendBookingEmails(booking, { includeContactDetails, isPendingRequest }) {
    console.log('📧 ===== STARTING EMAIL SENDING =====');
    console.log('📧 Booking ID:', booking.id);
    
    try {
      const client = await User.findByPk(booking.client_id, {
        include: [{ model: Profile, as: 'profile' }],
      });
      const kopartner = await User.findByPk(booking.kopartner_id, {
        include: [{ model: Profile, as: 'profile' }],
      });

      if (!client || !kopartner) {
        console.error('❌ Client or KoPartner not found');
        return;
      }

      const services = booking.selected_services || [];
      const serviceName = services.map((s) => s.name || s.key || 'Service').join(', ') || 'Service';
      
      const baseAmount = Number(booking.amount_without_gst || booking.amount || 0);
      const gst = Number(booking.gst || 0);
      const totalAmount = baseAmount + gst;
      const duration = services.reduce((sum, s) => sum + Number(s.duration || 1), 0);

      const commonData = {
        serviceName,
        preferredDate: booking.preferred_date,
        preferredTime: booking.preferred_time,
        duration: `${duration} hour(s)`,
        subtotal: baseAmount,
        gst: gst,
        totalAmount: totalAmount,
      };

      const contactFor = (partyUser, partyProfile) => ({
        counterpartyPhone: includeContactDetails ? (partyUser.phone || '') : '',
        counterpartyEmail: includeContactDetails ? (partyUser.email || '') : '',
        counterpartyCity: partyProfile?.city || '',
      });

      if (kopartner.email) {
        const html = buildBookingConfirmedEmail({
          ...commonData,
          recipientName: kopartner.profile?.name || 'Partner',
          recipientRole: 'Provider',
          counterpartyName: client.profile?.name || 'Client',
          ...contactFor(client, client.profile),
          includeContactDetails,
          isPendingRequest,
        });
        const subject = isPendingRequest
          ? `New Booking Request - ${serviceName} on ${booking.preferred_date}`
          : `Booking Confirmed - ${serviceName} on ${booking.preferred_date}`;
        await sendEmail(kopartner.email, subject, html);
      }

      if (client.email) {
        const html = buildBookingConfirmedEmail({
          ...commonData,
          recipientName: client.profile?.name || 'Client',
          recipientRole: 'Hirer',
          counterpartyName: kopartner.profile?.name || 'Partner',
          ...contactFor(kopartner, kopartner.profile),
          includeContactDetails,
          isPendingRequest,
        });
        const subject = isPendingRequest
          ? `Booking Request Received - ${serviceName} on ${booking.preferred_date}`
          : `Booking Confirmed - ${serviceName} on ${booking.preferred_date}`;
        await sendEmail(client.email, subject, html);
      }

      console.log('✅ [EMAIL] Done');
    } catch (err) {
      console.error('❌ [EMAIL] Error:', err.message);
    }
  }
}

module.exports = new BookingService();