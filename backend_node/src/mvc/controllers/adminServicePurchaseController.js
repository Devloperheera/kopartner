/**
 * Admin Service Purchase Controller
 * Manages all service purchases made by users
 */

const adminServicePurchaseService = require('../services/adminServicePurchaseService');
const { success, paginated } = require('../utils/responses');

class AdminServicePurchaseController {
  
  /**
   * Get all service purchases with filters
   * GET /api/v1/admin/service-purchases
   */
  async getServicePurchases(req, res, next) {
    try {
      const result = await adminServicePurchaseService.getServicePurchases(req.query);
      return paginated(
        res,
        result.purchases,
        result.total,
        result.page,
        result.page_size,
        'Service purchases fetched successfully'
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get single service purchase by ID
   * GET /api/v1/admin/service-purchases/:purchase_id
   */
  async getServicePurchaseById(req, res, next) {
    try {
      const result = await adminServicePurchaseService.getServicePurchaseById(req.params.purchase_id);
      return success(res, result, 'Service purchase fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get service purchases by user
   * GET /api/v1/admin/users/:user_id/service-purchases
   */
  async getUserServicePurchases(req, res, next) {
    try {
      const result = await adminServicePurchaseService.getUserServicePurchases(
        req.params.user_id,
        req.query
      );
      return paginated(
        res,
        result.purchases,
        result.total,
        result.page,
        result.page_size,
        'User service purchases fetched successfully'
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update service purchase amount
   * PATCH /api/v1/admin/service-purchases/:purchase_id/amount
   */
  async updatePurchaseAmount(req, res, next) {
    try {
      const { purchase_id } = req.params;
      const { amount } = req.body;

      const result = await adminServicePurchaseService.updatePurchaseAmount(purchase_id, amount);
      return success(res, result, 'Purchase amount updated successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Remove credits from a purchase (mark as used/refunded)
   * POST /api/v1/admin/service-purchases/:purchase_id/remove-credits
   */
  async removeCredits(req, res, next) {
    try {
      const { purchase_id } = req.params;
      const { action, reason } = req.body;

      const result = await adminServicePurchaseService.removeCredits(purchase_id, action, reason);
      return success(res, result, `Credits ${action === 'refund' ? 'refunded' : 'removed'} successfully`);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Toggle purchase status (active/inactive)
   * PATCH /api/v1/admin/service-purchases/:purchase_id/toggle
   */
  async togglePurchaseStatus(req, res, next) {
    try {
      const { purchase_id } = req.params;
      const { is_active } = req.body;

      const result = await adminServicePurchaseService.togglePurchaseStatus(purchase_id, is_active);
      return success(res, result, `Purchase ${is_active ? 'activated' : 'deactivated'} successfully`);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get purchase statistics
   * GET /api/v1/admin/service-purchases/stats
   */
  async getPurchaseStats(req, res, next) {
    try {
      const stats = await adminServicePurchaseService.getPurchaseStats();
      return success(res, stats, 'Purchase stats fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Export service purchases to CSV
   * GET /api/v1/admin/export/service-purchases
   */
  async exportServicePurchases(req, res, next) {
    try {
      const csv = await adminServicePurchaseService.exportServicePurchases(req.query);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=service_purchases_export.csv');
      return res.send(csv);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get all services for filter
   * GET /api/v1/admin/service-purchases/services
   */
  async getServices(req, res, next) {
    try {
      const services = await adminServicePurchaseService.getServices();
      return success(res, services, 'Services fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * ✅ NEW: Make a used credit available again
   * POST /api/v1/admin/service-purchases/:purchase_id/make-available
   * 
   * Request Body: { reason: "Optional reason" }
   */
  async makeCreditAvailable(req, res, next) {
    try {
      const { purchase_id } = req.params;
      const { reason } = req.body;

      const result = await adminServicePurchaseService.makeCreditAvailable(purchase_id, reason);
      return success(res, result, 'Credit made available successfully');
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AdminServicePurchaseController();