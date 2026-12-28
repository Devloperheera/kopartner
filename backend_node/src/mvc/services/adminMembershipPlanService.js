/**
 * Admin Membership Plan Service - Business logic for managing membership plans
 */

const { Op } = require('sequelize');
const { MembershipPlan } = require('../../models');
const {
  getPagination,
} = require('../utils/helpers');
const {
  BadRequestError,
  NotFoundError,
} = require('../errors');

class AdminMembershipPlanService {
  /**
   * Get all membership plans with filters
   */
  async getPlans(query) {
    const { page, pageSize, offset } = getPagination(query, 20);

    const where = {};

    // Filter by status
    if (query.status === 'active') {
      where.is_active = true;
    } else if (query.status === 'inactive') {
      where.is_active = false;
    }

    // Search by name or key
    if (query.search) {
      const searchVal = query.search.trim();
      where[Op.or] = [
        { name: { [Op.like]: `%${searchVal}%` } },
        { key: { [Op.like]: `%${searchVal}%` } },
        { description: { [Op.like]: `%${searchVal}%` } },
      ];
    }

    const { rows, count } = await MembershipPlan.findAndCountAll({
      where,
      order: [
        ['display_order', 'ASC'],
        ['created_at', 'DESC'],
      ],
      offset,
      limit: pageSize,
    });

    return {
      plans: rows,
      total: count,
      page,
      page_size: pageSize,
    };
  }

  /**
   * Get single plan by ID
   */
  async getPlanById(planId) {
    const plan = await MembershipPlan.findByPk(planId);
    if (!plan) {
      throw new NotFoundError('Plan not found', 'PLAN_NOT_FOUND');
    }
    return plan;
  }

  /**
   * Get active plans (public)
   */
  async getActivePlans() {
    const plans = await MembershipPlan.findAll({
      where: { is_active: true },
      order: [['display_order', 'ASC']],
    });
    return plans;
  }

  /**
   * Create a new membership plan
   */
  async createPlan(data) {
    const {
      key,
      name,
      base_amount,
      original_amount,
      duration_days,
      description,
      is_active,
      display_order,
    } = data;

    // Check if key already exists
    const existing = await MembershipPlan.findOne({ where: { key } });
    if (existing) {
      throw new BadRequestError('Plan with this key already exists', 'PLAN_KEY_EXISTS');
    }

    // Validate required fields
    if (!key || !name || !base_amount) {
      throw new BadRequestError('Key, Name and Base Amount are required', 'MISSING_FIELDS');
    }

    const plan = await MembershipPlan.create({
      key,
      name,
      base_amount,
      original_amount: original_amount || null,
      duration_days: duration_days || null,
      description: description || null,
      is_active: is_active !== undefined ? is_active : true,
      display_order: display_order || 0,
    });

    return plan;
  }

  /**
   * Update a membership plan
   */
  async updatePlan(planId, data) {
    const {
      name,
      base_amount,
      original_amount,
      duration_days,
      description,
      is_active,
      display_order,
    } = data;

    const plan = await MembershipPlan.findByPk(planId);
    if (!plan) {
      throw new NotFoundError('Plan not found', 'PLAN_NOT_FOUND');
    }

    // Update fields
    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (base_amount !== undefined) updateData.base_amount = base_amount;
    if (original_amount !== undefined) updateData.original_amount = original_amount;
    if (duration_days !== undefined) updateData.duration_days = duration_days;
    if (description !== undefined) updateData.description = description;
    if (is_active !== undefined) updateData.is_active = is_active;
    if (display_order !== undefined) updateData.display_order = display_order;

    await plan.update(updateData);
    await plan.reload();

    return plan;
  }

  /**
   * Toggle plan status (active/inactive)
   */
  async toggleStatus(planId) {
    const plan = await MembershipPlan.findByPk(planId);
    if (!plan) {
      throw new NotFoundError('Plan not found', 'PLAN_NOT_FOUND');
    }

    await plan.update({ is_active: !plan.is_active });
    await plan.reload();

    return plan;
  }

  /**
   * Update plan display order
   */
  async updateOrder(planId, displayOrder) {
    const plan = await MembershipPlan.findByPk(planId);
    if (!plan) {
      throw new NotFoundError('Plan not found', 'PLAN_NOT_FOUND');
    }

    await plan.update({ display_order: displayOrder });
    await plan.reload();

    return plan;
  }

  /**
   * Delete a membership plan
   */
  async deletePlan(planId) {
    const plan = await MembershipPlan.findByPk(planId);
    if (!plan) {
      throw new NotFoundError('Plan not found', 'PLAN_NOT_FOUND');
    }

    await plan.destroy();
    return { success: true };
  }

  /**
   * Get plan stats - SIMPLIFIED (No sequelize)
   */
  async getPlanStats() {
    // ✅ Total plans
    const total = await MembershipPlan.count();

    // ✅ Active plans
    const active = await MembershipPlan.count({ 
      where: { is_active: true } 
    });

    // ✅ Inactive plans
    const inactive = await MembershipPlan.count({ 
      where: { is_active: false } 
    });

    // ✅ Lifetime plans (duration_days is null)
    const lifetimePlans = await MembershipPlan.count({
      where: { duration_days: null },
    });

    // ✅ Plans with duration (duration_days is not null)
    const durationPlans = await MembershipPlan.count({
      where: { duration_days: { [Op.ne]: null } },
    });

    // ✅ Get all plans with duration (for breakdown)
    const allPlans = await MembershipPlan.findAll({
      attributes: ['duration_days', 'key', 'name'],
      where: { duration_days: { [Op.ne]: null } },
      order: [['duration_days', 'ASC']],
    });

    // Group by duration
    const durationGroups = {};
    allPlans.forEach(plan => {
      const days = plan.duration_days;
      if (durationGroups[days]) {
        durationGroups[days]++;
      } else {
        durationGroups[days] = 1;
      }
    });

    const plansByDuration = Object.keys(durationGroups).map(days => ({
      duration_days: parseInt(days),
      count: durationGroups[days],
    }));

    return {
      total_plans: total,
      active_plans: active,
      inactive_plans: inactive,
      lifetime_plans: lifetimePlans,
      duration_plans: durationPlans,
      plans_by_duration: plansByDuration,
    };
  }

  /**
   * Export plans to CSV
   */
  async exportPlans(query) {
    const where = {};
    if (query.status === 'active') {
      where.is_active = true;
    } else if (query.status === 'inactive') {
      where.is_active = false;
    }

    const plans = await MembershipPlan.findAll({
      where,
      order: [['display_order', 'ASC']],
    });

    const { stringify } = require('csv-stringify/sync');

    const rows = plans.map((p) => [
      p.key,
      p.name,
      p.base_amount,
      p.original_amount || '',
      p.duration_days || 'Lifetime',
      p.description || '',
      p.is_active ? 'Active' : 'Inactive',
      p.display_order,
      p.created_at?.toISOString?.() || '',
    ]);

    return stringify([
      [
        'Plan Key',
        'Plan Name',
        'Base Amount',
        'Original Amount',
        'Duration (Days)',
        'Description',
        'Status',
        'Display Order',
        'Created At',
      ],
      ...rows,
    ]);
  }
}

module.exports = new AdminMembershipPlanService();