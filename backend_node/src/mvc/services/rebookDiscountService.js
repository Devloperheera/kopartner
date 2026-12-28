/**
 * Rebook discount — while booking is in_progress, client can rebuy with service % off.
 * Last N minutes before end: push reminder every interval (from that service).
 */

const { Op } = require('sequelize');
const {
  Booking,
  User,
  Notification,
} = require('../../models');
const { sendMulticast, isFcmConfigured } = require('../utils/fcm');
const { resolveBookingSession } = require('../utils/serviceDuration');

class RebookDiscountService {
  async getSettings() {
    return {
      is_active: true,
      note: 'Rebook discount is configured per service in Admin → Plan (Service Catalog)',
    };
  }

  async updateSettings() {
    const { BadRequestError } = require('../errors');
    throw new BadRequestError(
      'Set Discount %, Remind before, and Every (min) on each service in Admin → Plan',
      'USE_SERVICE_CATALOG'
    );
  }

  async getActiveOffer(userId) {
    const now = new Date();
    const booking = await Booking.findOne({
      where: {
        client_id: userId,
        status: 'in_progress',
        expires_at: { [Op.gt]: now },
      },
      order: [['expires_at', 'ASC']],
    });

    if (!booking) {
      return { eligible: false, reason: 'no_in_progress_booking' };
    }

    const session = await resolveBookingSession(booking);
    const percent = Number(session.rebook_discount_percent) || 0;
    if (percent <= 0) {
      return { eligible: false, reason: 'no_discount', booking_id: booking.id };
    }

    const msLeft = new Date(booking.expires_at).getTime() - now.getTime();
    const minutesLeft = Math.max(0, Math.ceil(msLeft / 60000));

    return {
      eligible: true,
      discount_percent: percent,
      booking_id: booking.id,
      expires_at: booking.expires_at,
      started_at: booking.started_at,
      minutes_left: minutesLeft,
      duration_minutes: session.duration_minutes,
      message: `Rebook now and get ${percent}% OFF before your current session ends.`,
      settings: {
        discount_percent: percent,
        reminder_minutes_before: session.rebook_reminder_minutes_before,
        reminder_interval_minutes: session.rebook_reminder_interval_minutes,
      },
    };
  }

  async resolveDiscountForPurchase(userId, rebookBookingId, baseAmount) {
    const offer = await this.getActiveOffer(userId);
    if (!offer.eligible) {
      return {
        applied: false,
        original_amount: Number(baseAmount),
        discount_percent: 0,
        discount_amount: 0,
        payable_amount: Number(baseAmount),
        rebook_from_booking_id: null,
      };
    }

    if (rebookBookingId && rebookBookingId !== offer.booking_id) {
      const { BadRequestError } = require('../errors');
      throw new BadRequestError('Invalid rebook booking for discount', 'INVALID_REBOOK_BOOKING');
    }

    const original = Number(baseAmount);
    const percent = Number(offer.discount_percent) || 0;
    const discountAmount = Math.round((original * percent) / 100);
    const payable = Math.max(0, original - discountAmount);

    return {
      applied: percent > 0,
      original_amount: original,
      discount_percent: percent,
      discount_amount: discountAmount,
      payable_amount: payable,
      rebook_from_booking_id: offer.booking_id,
    };
  }

  async sendDueReminders() {
    const now = new Date();
    const bookings = await Booking.findAll({
      where: {
        status: 'in_progress',
        expires_at: { [Op.gt]: now },
      },
      limit: 200,
    });

    let sent = 0;
    for (const booking of bookings) {
      const session = await resolveBookingSession(booking);
      const percent = Number(session.rebook_discount_percent) || 0;
      if (percent <= 0) continue;

      const msLeft = new Date(booking.expires_at).getTime() - now.getTime();
      const windowMs = (Number(session.rebook_reminder_minutes_before) || 10) * 60 * 1000;
      const intervalMs = (Number(session.rebook_reminder_interval_minutes) || 1) * 60 * 1000;
      if (msLeft > windowMs) continue;

      const last = booking.last_rebook_reminder_at
        ? new Date(booking.last_rebook_reminder_at).getTime()
        : 0;
      if (last && now.getTime() - last < intervalMs - 2000) continue;

      const minutesLeft = Math.max(1, Math.ceil(msLeft / 60000));
      const title = 'Rebook now & save!';
      const body = `Your session ends in ~${minutesLeft} min. Book again now and get ${percent}% OFF.`;

      await Notification.create({
        user_id: booking.client_id,
        type: 'system',
        title,
        body,
        link: '/services?rebook=1',
        extra_data: {
          source: 'rebook_reminder',
          booking_id: booking.id,
          discount_percent: percent,
          minutes_left: minutesLeft,
        },
      }).catch(() => {});

      if (isFcmConfigured()) {
        const user = await User.findByPk(booking.client_id, { attributes: ['id', 'fcm_token'] });
        if (user?.fcm_token) {
          await sendMulticast({
            tokens: [user.fcm_token],
            title,
            body,
            deepLink: '/services?rebook=1',
            dataPayload: {
              type: 'rebook_reminder',
              booking_id: booking.id,
              discount_percent: String(percent),
              minutes_left: String(minutesLeft),
            },
          }).catch((err) => console.warn('[rebook-reminder] FCM', err.message));
        }
      }

      try {
        const sendToUser = global.__sendToUser || null;
        if (typeof sendToUser === 'function') {
          sendToUser(booking.client_id, 'rebook_offer', {
            booking_id: booking.id,
            discount_percent: percent,
            minutes_left: minutesLeft,
            title,
            body,
          });
        }
      } catch (_) {}

      await booking.update({ last_rebook_reminder_at: now });
      sent += 1;
    }

    return { sent, checked: bookings.length };
  }
}

module.exports = new RebookDiscountService();
