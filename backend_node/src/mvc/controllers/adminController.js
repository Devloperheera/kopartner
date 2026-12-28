/**
 * Admin Controller - Admin dashboard and management
 */

const adminService = require('../services/adminService');
const adminServicePurchaseService = require('../services/adminServicePurchaseService');
const { success, created, paginated } = require('../utils/responses');
const { Booking, Transaction, CreditHistory } = require('../../models');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../errors');

const STATS_BY_PERMISSION = {
  'dashboard.users': ['total_users', 'total_kopartners', 'active_kopartners', 'users_registered_today', 'users_registered_this_week'],
  'dashboard.bookings': ['total_bookings', 'bookings_by_status'],
  'dashboard.revenue': ['total_revenue'],
  'dashboard.memberships': ['total_kopartners', 'active_memberships', 'paid_kopartners', 'unpaid_kopartners', 'expiring_in_30_days'],
};

const USER_SECTIONS_BY_PERMISSION = {
  'bookings.view': ['bookings_as_client', 'bookings_as_kopartner'],
  'transactions.view': ['transactions'],
  'users.security': ['otp_records', 'refresh_tokens'],
  'users.documents': ['documents'],
};

/** Send only the dashboard numbers this admin may see */
function filterStatsByPermission(stats, held) {
  const visible = {};
  for (const [permission, fields] of Object.entries(STATS_BY_PERMISSION)) {
    if (held.has(permission)) fields.forEach((field) => { visible[field] = stats[field]; });
  }
  return visible;
}

/** Empty the user-detail sections this admin may not see */
function filterFullUserByPermission(full, held) {
  const visible = { ...full };
  for (const [permission, sections] of Object.entries(USER_SECTIONS_BY_PERMISSION)) {
    if (!held.has(permission)) sections.forEach((section) => { visible[section] = []; });
  }
  // Service credits are stored as 'booking' transactions, so staff who manage credits still need those rows
  if (!held.has('transactions.view') && held.has('users.credits')) {
    visible.transactions = (full.transactions || []).filter((t) => t.type === 'booking');
  }
  return visible;
}

class AdminController {
  // ---------- AUTH ----------
  
  async login(req, res, next) {
    try {
      const result = await adminService.login(req.body);
      return success(res, result, 'Login successful');
    } catch (error) {
      next(error);
    }
  }

  async sendLoginOtp(req, res, next) {
    try {
      const result = await adminService.sendLoginOtp(req.body);
      return success(res, result, 'OTP sent successfully');
    } catch (error) {
      next(error);
    }
  }

  async forgotPassword(req, res, next) {
    try {
      await adminService.forgotPassword(req.body);
      return success(res, null, 'If an account exists, an OTP has been sent.');
    } catch (error) {
      next(error);
    }
  }

  async verifyOtp(req, res, next) {
    try {
      const result = await adminService.verifyOtp(req.body);
      return success(res, result, 'OTP verified successfully');
    } catch (error) {
      next(error);
    }
  }

  async resetPassword(req, res, next) {
    try {
      await adminService.resetPassword(req.body);
      return success(res, null, 'Password reset successfully');
    } catch (error) {
      next(error);
    }
  }

  // ---------- DASHBOARD ----------
  async getStats(req, res, next) {
    try {
      const stats = await adminService.getStats();
      return success(res, filterStatsByPermission(stats, req.admin.permissionSet));
    } catch (error) {
      next(error);
    }
  }

  async getLoginStats(req, res, next) {
    try {
      const stats = await adminService.getLoginStats();
      return success(res, stats);
    } catch (error) {
      next(error);
    }
  }

  async getLoginTotals(req, res, next) {
    try {
      const totals = await adminService.getLoginTotals();
      return success(res, totals);
    } catch (error) {
      next(error);
    }
  }

  // ---------- USER MANAGEMENT ----------
  async getUsers(req, res, next) {
    try {
      const result = await adminService.getUsers(req.query);
      return success(res, {
        users: result.users,
        total: result.total,
        page: result.page,
        page_size: result.pageSize,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateUser(req, res, next) {
    try {
      // Making someone a KoPartner also activates them, so it needs that permission too
      if (req.body?.role !== undefined && !req.admin.permissionSet.has('users.activate')) {
        throw new ForbiddenError('You do not have permission to change the user type.', 'PERMISSION_DENIED');
      }
      await adminService.updateUser(req.params.user_id, req.body);
      return success(res, null, 'User updated');
    } catch (error) {
      next(error);
    }
  }

  async updateUserStatus(req, res, next) {
    try {
      await adminService.updateUserStatus(req.params.user_id, req.body);
      return success(res, null, `User ${req.body.is_active ? 'activated' : 'deactivated'}`);
    } catch (error) {
      next(error);
    }
  }

  async deleteUser(req, res, next) {
    try {
      await adminService.deleteUser(req.params.user_id);
      return success(res, null, 'User deleted');
    } catch (error) {
      next(error);
    }
  }

  async restoreUser(req, res, next) {
    try {
      await adminService.restoreUser(req.params.user_id);
      return success(res, null, 'User restored');
    } catch (error) {
      next(error);
    }
  }

  async getFullUser(req, res, next) {
    try {
      const result = await adminService.getFullUser(req.params.user_id);
      return success(res, filterFullUserByPermission(result, req.admin.permissionSet));
    } catch (error) {
      next(error);
    }
  }

  async updateUserStats(req, res, next) {
    try {
      const { user_id } = req.params;
      const { total_spent, total_amount } = req.body;

      const result = await adminService.updateUserStats(user_id, {
        total_spent,
        total_amount
      });

      return success(res, result, 'Stats updated successfully');
    } catch (error) {
      next(error);
    }
  }

  async updateTransactionAmount(req, res, next) {
    try {
      const { transaction_id } = req.params;
      const { amount } = req.body;

      const result = await adminService.updateTransactionAmount(transaction_id, amount);
      return success(res, result, 'Transaction amount updated successfully');
    } catch (error) {
      next(error);
    }
  }

  async addCredit(req, res, next) {
    try {
      const { user_id } = req.params;
      const { amount, services } = req.body;

      const result = await adminService.addCredit(user_id, { amount, services });
      return created(res, result, 'Credit added successfully');
    } catch (error) {
      next(error);
    }
  }

  async deleteCredit(req, res, next) {
    try {
      const { transaction_id } = req.params;

      const result = await adminService.deleteCredit(transaction_id);
      return success(res, result, 'Credit deleted successfully');
    } catch (error) {
      next(error);
    }
  }

  // ---------- SERVICE PURCHASE MANAGEMENT ----------
  
  async getServicePurchases(req, res, next) {
    try {
      const result = await adminServicePurchaseService.getServicePurchases(req.query);
      
      return paginated(
        res,
        result.purchases || [],
        result.total || 0,
        result.page || 1,
        result.page_size || 20,
        'Service purchases fetched successfully'
      );
    } catch (error) {
      next(error);
    }
  }

  async getServicePurchaseById(req, res, next) {
    try {
      const purchase = await adminServicePurchaseService.getServicePurchaseById(req.params.id);
      return success(res, purchase, 'Service purchase fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  async getServicePurchaseStats(req, res, next) {
    try {
      const stats = await adminServicePurchaseService.getPurchaseStats();
      return success(res, stats, 'Stats fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  async getServicePurchaseServices(req, res, next) {
    try {
      const services = await adminServicePurchaseService.getServices();
      return success(res, services, 'Services fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  async updatePurchaseAmount(req, res, next) {
    try {
      const purchase = await adminServicePurchaseService.updatePurchaseAmount(
        req.params.id,
        req.body.amount
      );
      return success(res, purchase, 'Amount updated successfully');
    } catch (error) {
      next(error);
    }
  }

  async removeCredits(req, res, next) {
    try {
      const { action, reason } = req.body;
      const purchase = await adminServicePurchaseService.removeCredits(
        req.params.id,
        action,
        reason
      );
      return success(res, purchase, `Credits ${action === 'refund' ? 'refunded' : 'removed'} successfully`);
    } catch (error) {
      next(error);
    }
  }

  async togglePurchaseStatus(req, res, next) {
    try {
      const { is_active } = req.body;
      const purchase = await adminServicePurchaseService.togglePurchaseStatus(
        req.params.id,
        is_active
      );
      return success(res, purchase, `Purchase ${is_active ? 'activated' : 'deactivated'} successfully`);
    } catch (error) {
      next(error);
    }
  }

  async exportServicePurchases(req, res, next) {
    try {
      const csv = await adminServicePurchaseService.exportServicePurchases(req.query);
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=service-purchases-${new Date().toISOString().split('T')[0]}.csv`);
      return res.send(csv);
    } catch (error) {
      next(error);
    }
  }

  // ---------- KOPARTNER MANAGEMENT ----------
  async activateKoPartner(req, res, next) {
    try {
      await adminService.activateKoPartner(req.params.user_id);
      return success(res, null, 'KoPartner activated');
    } catch (error) {
      next(error);
    }
  }

  async deactivateKoPartner(req, res, next) {
    try {
      await adminService.deactivateKoPartner(req.params.user_id);
      return success(res, null, 'KoPartner deactivated');
    } catch (error) {
      next(error);
    }
  }

  async bulkActivateKoPartners(req, res, next) {
    try {
      const result = await adminService.bulkActivateKoPartners();
      return success(res, result, `Activated ${result.count} KoPartners`);
    } catch (error) {
      next(error);
    }
  }

  async manageMembership(req, res, next) {
    try {
      await adminService.manageMembership(req.params.user_id, req.body);
      return success(res, null, `Membership ${req.body.action} successful`);
    } catch (error) {
      next(error);
    }
  }

  // ---------- BOOKING MANAGEMENT ----------
  async getBookings(req, res, next) {
    try {
      const result = await adminService.getBookings(req.query);
      return success(res, {
        bookings: result.bookings,
        total: result.total,
        page: result.page,
        page_size: result.pageSize,
      });
    } catch (error) {
      next(error);
    }
  }

  // ✅ ADMIN COMPLETE BOOKING (NEW)
  async completeBookingByAdmin(req, res, next) {
    try {
      const { booking_id } = req.params;
      const adminId = req.admin.id;

      console.log(`📤 [Admin] Completing booking: ${booking_id} by admin: ${adminId}`);

      // ✅ Find booking
      const booking = await Booking.findByPk(booking_id);
      if (!booking) {
        throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
      }

      // ✅ Only accepted bookings can be completed
      if (booking.status !== 'accepted') {
        throw new BadRequestError(
          `Cannot complete booking with status: ${booking.status}. Only 'accepted' bookings can be completed.`,
          'INVALID_STATUS'
        );
      }

      // ✅ Update status to completed
      await booking.update({
        status: 'completed',
        completed_at: new Date(),
        completed_by: adminId,
      });

      console.log(`✅ [Admin] Booking ${booking_id} completed by admin`);

      return success(res, booking, 'Booking completed by admin successfully');
    } catch (error) {
      console.error(`❌ [Admin] Error completing booking:`, error);
      next(error);
    }
  }

  async markPayout(req, res, next) {
    try {
      await adminService.markPayout(req.params.booking_id, req.body);
      return success(res, null, 'Payout marked as done');
    } catch (error) {
      next(error);
    }
  }

  async modifyReview(req, res, next) {
    try {
      const result = await adminService.modifyReview(req.params.booking_id, req.body);
      return success(res, result, req.body.delete_review ? 'Review deleted' : 'Review updated');
    } catch (error) {
      next(error);
    }
  }

  async cancelBooking(req, res, next) {
    try {
      const { booking_id } = req.params;
      const { reason } = req.body;

      console.log(`📤 [Admin] cancelBooking called for booking: ${booking_id}`);

      const booking = await Booking.findByPk(booking_id);
      if (!booking) {
        throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
      }

      if (!['pending', 'accepted'].includes(booking.status)) {
        throw new BadRequestError(
          `Booking cannot be cancelled in current status: ${booking.status}`,
          'INVALID_STATUS_TRANSITION'
        );
      }

      const oldStatus = booking.status;

      await booking.update({
        status: 'cancelled',
        cancelled_at: new Date(),
        cancellation_reason: reason || 'Cancelled by admin',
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
            admin_reason: `Booking cancelled by admin: ${reason || 'No reason provided'}`,
            admin_action_at: new Date(),
            previous_booking_id: booking.id,
          },
        });

        await CreditHistory.create({
          user_id: booking.client_id,
          transaction_id: txn.id,
          booking_id: booking.id,
          action: 'refunded',
          reason: `Booking cancelled by admin: ${reason || 'No reason provided'}`,
          amount: txn.amount,
          metadata: {
            previous_status: oldStatus,
            cancelled_by: 'admin',
          },
        });
      }

      return success(res, booking, 'Booking cancelled successfully');
    } catch (error) {
      console.error('❌ [Admin] cancelBooking error:', error);
      next(error);
    }
  }

  // ---------- PAYMENT MANAGEMENT ----------
  async getTransactions(req, res, next) {
    try {
      const result = await adminService.getTransactions(req.query);
      return success(res, {
        transactions: result.transactions,
        total: result.total,
        page: result.page,
        page_size: result.pageSize,
      });
    } catch (error) {
      next(error);
    }
  }

  async reconcilePayment(req, res, next) {
    try {
      const result = await adminService.reconcilePayment(req.params.transaction_id);
      return success(res, result);
    } catch (error) {
      next(error);
    }
  }

  async reconcileAllPayments(req, res, next) {
    try {
      const result = await adminService.reconcileAllPayments();
      return success(res, result, `Reconciled ${result.reconciled} payments`);
    } catch (error) {
      next(error);
    }
  }

  // ---------- EXPORTS ----------
  async getExportCounts(req, res, next) {
    try {
      const data = await adminService.getExportCounts(req.query);
      return success(res, data, 'Export counts fetched');
    } catch (error) {
      next(error);
    }
  }

  async exportUsers(req, res, next) {
    try {
      await adminService.streamExportUsers(req.query, res);
    } catch (error) {
      next(error);
    }
  }

  async exportBookings(req, res, next) {
    try {
      await adminService.streamExportBookings(req.query, res);
    } catch (error) {
      next(error);
    }
  }

  async exportGst(req, res, next) {
    try {
      await adminService.streamExportGst(req.query, res);
    } catch (error) {
      next(error);
    }
  }

  async exportTransactions(req, res, next) {
    try {
      await adminService.streamExportTransactions(req.query, res);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AdminController();