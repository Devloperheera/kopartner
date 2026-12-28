/**
 * Admin Plan Controller - Service Plan Management
 * Using ServiceCatalog model
 */

const adminPlanService = require('../services/adminPlanService');
const { success, created } = require('../utils/responses');

class AdminPlanController {
  /**
   * Get all plans with pagination and search
   * GET /api/v1/admin/plans
   */
  async getPlans(req, res, next) {
    try {
      const result = await adminPlanService.getPlans(req.query);
      return success(res, {
        plans: result.plans || [],
        total: result.total || 0,
        page: result.page || 1,
        page_size: result.page_size || 50,
      });
    } catch (error) {
      console.error('❌ Error in getPlans:', error);
      next(error);
    }
  }

  /**
   * Get single plan by ID
   * GET /api/v1/admin/plans/:id
   */
  async getPlanById(req, res, next) {
    try {
      const plan = await adminPlanService.getPlanById(req.params.id);
      return success(res, plan);
    } catch (error) {
      console.error(`❌ Error in getPlanById: ${req.params.id}`, error);
      next(error);
    }
  }

  /**
   * Get active plans for public
   * GET /api/v1/plans/active
   */
  async getActivePlans(req, res, next) {
    try {
      const plans = await adminPlanService.getActivePlans();
      return success(res, plans);
    } catch (error) {
      console.error('❌ Error in getActivePlans:', error);
      next(error);
    }
  }

  /**
   * Get home page services
   * GET /api/v1/plans/home
   */
  async getHomePlans(req, res, next) {
    try {
      const plans = await adminPlanService.getHomePlans();
      return success(res, plans);
    } catch (error) {
      console.error('❌ Error in getHomePlans:', error);
      next(error);
    }
  }

  /**
   * Create new plan
   * POST /api/v1/admin/plans
   */
  async createPlan(req, res, next) {
    try {
      const plan = await adminPlanService.createPlan(req.body);
      return created(res, plan, 'Plan created successfully');
    } catch (error) {
      console.error('❌ Error in createPlan:', error);
      next(error);
    }
  }

  /**
   * Update plan
   * PUT /api/v1/admin/plans/:id
   */
  async updatePlan(req, res, next) {
    try {
      const plan = await adminPlanService.updatePlan(req.params.id, req.body);
      return success(res, plan, 'Plan updated successfully');
    } catch (error) {
      console.error(`❌ Error in updatePlan: ${req.params.id}`, error);
      next(error);
    }
  }

  /**
   * Delete plan
   * DELETE /api/v1/admin/plans/:id
   */
  async deletePlan(req, res, next) {
    try {
      await adminPlanService.deletePlan(req.params.id);
      return success(res, null, 'Plan deleted successfully');
    } catch (error) {
      console.error(`❌ Error in deletePlan: ${req.params.id}`, error);
      next(error);
    }
  }

  /**
   * Toggle plan status (active/inactive)
   * PATCH /api/v1/admin/plans/:id/toggle-status
   */
  async togglePlanStatus(req, res, next) {
    try {
      const plan = await adminPlanService.togglePlanStatus(req.params.id);
      return success(res, plan, `Plan ${plan.is_active ? 'activated' : 'deactivated'} successfully`);
    } catch (error) {
      console.error(`❌ Error in togglePlanStatus: ${req.params.id}`, error);
      next(error);
    }
  }

  /**
   * Toggle specific field (home/listing/active)
   * PATCH /api/v1/admin/plans/:id/toggle-field
   */
  async toggleField(req, res, next) {
    try {
      const { field, value } = req.body;
      const plan = await adminPlanService.toggleField(req.params.id, field, value);
      return success(res, plan, `Plan ${field} updated successfully`);
    } catch (error) {
      console.error(`❌ Error in toggleField: ${req.params.id}`, error);
      next(error);
    }
  }

  /**
   * Update plan display order
   * PATCH /api/v1/admin/plans/:id/order
   */
  async updatePlanOrder(req, res, next) {
    try {
      const plan = await adminPlanService.updatePlanOrder(req.params.id, req.body.display_order);
      return success(res, plan, 'Plan order updated successfully');
    } catch (error) {
      console.error(`❌ Error in updatePlanOrder: ${req.params.id}`, error);
      next(error);
    }
  }
}

module.exports = new AdminPlanController();