/**
 * Booking Controller - Handles all booking related requests
 */

const bookingService = require('../services/bookingService');
const { success, created, paginated } = require('../utils/responses');

class BookingController {
  /**
   * Get user's bookings (client or kopartner)
   * GET /api/v1/bookings/my
   */
  async getMyBookings(req, res, next) {
    try {
      const result = await bookingService.getMyBookings(req.user, req.query);
      
      return res.status(200).json({
        success: true,
        message: 'Bookings fetched successfully',
        data: {
          bookings: result.bookings || [],
          total: result.total || 0
        },
        pagination: {
          total: result.total || 0,
          page: result.page || 1,
          page_size: result.page_size || 10,
          total_pages: Math.ceil((result.total || 0) / (result.page_size || 10)),
        },
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get single booking by ID
   * GET /api/v1/bookings/:booking_id
   */
  async getBookingById(req, res, next) {
    try {
      const booking = await bookingService.getBookingById(req.user, req.params.booking_id);
      return success(res, booking, 'Booking fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Assign service credit to a booking
   * POST /api/v1/payments/assign-booking
   */
  async assignBooking(req, res, next) {
    try {
      console.log('📤 [Controller] assignBooking called');
      console.log('📤 User ID:', req.user.id);
      console.log('📤 Request Body:', JSON.stringify(req.body, null, 2));
      
      const result = await bookingService.assignBooking(req.user, req.body);
      
      console.log('✅ [Controller] Booking created successfully');
      console.log('✅ Booking ID:', result.booking.id);
      
      return created(res, result, 'Booking created from service credit');
    } catch (error) {
      console.error('❌ [Controller] assignBooking error:', error.message);
      next(error);
    }
  }

  /**
   * Accept a booking (KoPartner)
   * POST /api/v1/bookings/:booking_id/accept
   */
  async acceptBooking(req, res, next) {
    try {
      const booking = await bookingService.acceptBooking(req.user, req.params.booking_id);
      return success(res, booking, 'Booking accepted successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Reject a booking (KoPartner)
   * POST /api/v1/bookings/:booking_id/reject
   */
  async rejectBooking(req, res, next) {
    try {
      const booking = await bookingService.rejectBooking(req.user, req.params.booking_id, req.body);
      return success(res, booking, 'Booking rejected successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Complete a booking (Client)
   * POST /api/v1/bookings/:booking_id/complete
   */
  async completeBooking(req, res, next) {
    try {
      const booking = await bookingService.completeBooking(req.user, req.params.booking_id, req.body);
      return success(res, booking, 'Booking completed. Thank you for your review!');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Review client (KoPartner)
   * POST /api/v1/bookings/:booking_id/review-client
   */
  async reviewClient(req, res, next) {
    try {
      const booking = await bookingService.reviewClient(req.user, req.params.booking_id, req.body);
      return success(res, booking, 'Client reviewed successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Cancel a booking (Client)
   * POST /api/v1/bookings/:booking_id/cancel
   */
  async cancelBooking(req, res, next) {
    try {
      const booking = await bookingService.cancelBooking(req.user, req.params.booking_id);
      return success(res, booking, 'Booking cancelled successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * ✅ NEW: Send OTP to Client
   * POST /api/v1/bookings/:booking_id/send-otp
   */
  async sendOtp(req, res, next) {
    try {
      const { booking_id } = req.params;
      const { method } = req.body; // 'email' or 'sms'

      console.log(`📤 [Controller] sendOtp called for booking: ${booking_id}, method: ${method}`);

      const result = await bookingService.sendOtp(req.user, booking_id, method);
      return success(res, result, 'OTP sent successfully');
    } catch (error) {
      console.error('❌ [Controller] sendOtp error:', error.message);
      next(error);
    }
  }

  /**
   * ✅ NEW: Verify OTP and Start Service
   * POST /api/v1/bookings/:booking_id/verify-otp
   */
  async verifyOtp(req, res, next) {
    try {
      const { booking_id } = req.params;
      const { otp } = req.body;

      console.log(`📤 [Controller] verifyOtp called for booking: ${booking_id}`);

      const result = await bookingService.verifyOtp(req.user, booking_id, otp);
      return success(res, result, 'OTP verified, service started');
    } catch (error) {
      console.error('❌ [Controller] verifyOtp error:', error.message);
      next(error);
    }
  }

  /**
   * Get KoPartner booking stats
   * GET /api/v1/bookings/stats/kopartner
   */
  async getKoPartnerStats(req, res, next) {
    try {
      const stats = await bookingService.getKoPartnerStats(req.user.id);
      return success(res, stats, 'KoPartner stats fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get Client booking stats
   * GET /api/v1/bookings/stats/client
   */
  async getClientStats(req, res, next) {
    try {
      const stats = await bookingService.getClientStats(req.user.id);
      return success(res, stats, 'Client stats fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Check expired bookings (Admin only)
   * POST /api/v1/bookings/check-expired
   */
  async checkExpiredBookings(req, res, next) {
    try {
      const count = await bookingService.checkExpiredBookings();
      return success(res, { expired_count: count }, `Processed ${count} expired bookings`);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new BookingController();