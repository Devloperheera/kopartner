/**
 * Admin Membership Plan Controller - Manage all membership plans
 */

const adminMembershipPlanService = require('../services/adminMembershipPlanService');
const { success } = require('../../utils/responses');

class AdminMembershipPlanController {
  /**
   * Get all membership plans with filters
   * GET /api/v1/admin/membership-plans
   */
  async getPlans(req, res, next) {
    try {
      const result = await adminMembershipPlanService.getPlans(req.query);
      // ✅ Return directly without paginated wrapper
      return success(res, {
        plans: result.plans,
        total: result.total,
        page: result.page,
        page_size: result.page_size
      }, 'Membership plans fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get single plan by ID
   * GET /api/v1/admin/membership-plans/:id
   */
  async getPlanById(req, res, next) {
    try {
      const { id } = req.params;
      const plan = await adminMembershipPlanService.getPlanById(id);
      return success(res, plan, 'Plan fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get active plans (public)
   * GET /api/v1/admin/membership-plans/public/active
   */
  async getActivePlans(req, res, next) {
    try {
      const plans = await adminMembershipPlanService.getActivePlans();
      return success(res, plans, 'Active plans fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get plan stats
   * GET /api/v1/admin/membership-plans/stats
   */
  async getPlanStats(req, res, next) {
    try {
      const stats = await adminMembershipPlanService.getPlanStats();
      return success(res, stats, 'Plan stats fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Create a new membership plan
   * POST /api/v1/admin/membership-plans
   */
  async createPlan(req, res, next) {
    try {
      const plan = await adminMembershipPlanService.createPlan(req.body);
      return success(res, plan, 'Plan created successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update a membership plan
   * PUT /api/v1/admin/membership-plans/:id
   */
  async updatePlan(req, res, next) {
    try {
      const { id } = req.params;
      const plan = await adminMembershipPlanService.updatePlan(id, req.body);
      return success(res, plan, 'Plan updated successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Toggle plan status (active/inactive)
   * PATCH /api/v1/admin/membership-plans/:id/toggle-status
   */
  async toggleStatus(req, res, next) {
    try {
      const { id } = req.params;
      const plan = await adminMembershipPlanService.toggleStatus(id);
      return success(
        res,
        plan,
        `Plan ${plan.is_active ? 'activated' : 'deactivated'} successfully`
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update plan display order
   * PATCH /api/v1/admin/membership-plans/:id/order
   */
  async updateOrder(req, res, next) {
    try {
      const { id } = req.params;
      const { display_order } = req.body;
      const plan = await adminMembershipPlanService.updateOrder(id, display_order);
      return success(res, plan, 'Display order updated successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Delete a membership plan
   * DELETE /api/v1/admin/membership-plans/:id
   */
  async deletePlan(req, res, next) {
    try {
      const { id } = req.params;
      await adminMembershipPlanService.deletePlan(id);
      return success(res, null, 'Plan deleted successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Export plans to CSV
   * GET /api/v1/admin/membership-plans/export
   */
  async exportPlans(req, res, next) {
    try {
      const csv = await adminMembershipPlanService.exportPlans(req.query);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=membership_plans_export.csv');
      return res.send(csv);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AdminMembershipPlanController();