/**
 * Admin Plan Service - Plan Management Business Logic
 * Using ServiceCatalog model
 */

const { Op } = require('sequelize');
const { ServiceCatalog } = require('../../models');
const { NotFoundError, BadRequestError } = require('../errors');

const PLAN_ATTRS = [
  'id', 'key', 'name', 'display_name', 'icon', 'description',
  'default_rate', 'offer_price',
  'duration_minutes', 'rebook_discount_percent',
  'rebook_reminder_minutes_before', 'rebook_reminder_interval_minutes',
  'is_active', 'is_home_active',
  'is_listing_active', 'display_order', 'created_at'
];

function normalizeRebookFields(data, existing = {}) {
  const duration = data.duration_minutes !== undefined
    ? parseInt(data.duration_minutes, 10)
    : (existing.duration_minutes ?? 60);
  if (!Number.isInteger(duration) || duration < 30 || duration > 43200) {
    throw new BadRequestError('duration_minutes must be 30 to 43200 (1 month)', 'INVALID_DURATION');
  }
  const discount = data.rebook_discount_percent !== undefined
    ? Number(data.rebook_discount_percent)
    : Number(existing.rebook_discount_percent ?? 10);
  if (Number.isNaN(discount) || discount < 0 || discount > 100) {
    throw new BadRequestError('rebook_discount_percent must be 0-100', 'INVALID_DISCOUNT');
  }
  const remind = data.rebook_reminder_minutes_before !== undefined
    ? parseInt(data.rebook_reminder_minutes_before, 10)
    : (existing.rebook_reminder_minutes_before ?? 10);
  if (!Number.isInteger(remind) || remind < 1 || remind > duration) {
    throw new BadRequestError('Remind before must be 1 minute up to service duration', 'INVALID_REMINDER_WINDOW');
  }
  const every = data.rebook_reminder_interval_minutes !== undefined
    ? parseInt(data.rebook_reminder_interval_minutes, 10)
    : (existing.rebook_reminder_interval_minutes ?? 1);
  if (!Number.isInteger(every) || every < 1 || every > 1440) {
    throw new BadRequestError('Every (min) must be 1-1440', 'INVALID_REMINDER_INTERVAL');
  }
  return {
    duration_minutes: duration,
    rebook_discount_percent: discount,
    rebook_reminder_minutes_before: remind,
    rebook_reminder_interval_minutes: every,
  };
}

class AdminPlanService {
  /**
   * Get all plans with pagination and search
   * GET /api/v1/admin/plans
   */
  async getPlans(query) {
    const page = Math.max(Number(query.page || 1), 1);
    const pageSize = Math.min(Math.max(Number(query.page_size || 50), 1), 100);

    const where = {};
    if (query.search) {
      where[Op.or] = [
        { name: { [Op.like]: `%${query.search}%` } },
        { display_name: { [Op.like]: `%${query.search}%` } },
        { key: { [Op.like]: `%${query.search}%` } },
      ];
    }
    if (query.is_active !== undefined) {
      where.is_active = String(query.is_active) === 'true';
    }

    console.log('🔍 AdminPlanService.getPlans - Query:', { where, page, pageSize });

    const { rows, count } = await ServiceCatalog.findAndCountAll({
      where,
      attributes: PLAN_ATTRS,
      order: [['display_order', 'ASC'], ['created_at', 'DESC']],
      offset: (page - 1) * pageSize,
      limit: pageSize,
    });

    console.log(`✅ Found ${count} services`);

    return {
      plans: rows,
      total: count,
      page,
      page_size: pageSize,
    };
  }

  /**
   * Get single plan by ID
   * GET /api/v1/admin/plans/:id
   */
  async getPlanById(id) {
    const plan = await ServiceCatalog.findByPk(id, {
      attributes: PLAN_ATTRS
    });
    if (!plan) {
      throw new NotFoundError('Plan not found', 'PLAN_NOT_FOUND');
    }
    return plan;
  }

  /**
   * Get active plans for public
   * GET /api/v1/plans/active
   */
  async getActivePlans() {
    const plans = await ServiceCatalog.findAll({
      where: { 
        is_active: true,
        is_listing_active: true
      },
      attributes: PLAN_ATTRS.filter((a) => a !== 'created_at'),
      order: [['display_order', 'ASC']],
    });
    return plans;
  }

  /**
   * Get home page services
   * GET /api/v1/plans/home
   */
  async getHomePlans() {
    const plans = await ServiceCatalog.findAll({
      where: { 
        is_active: true,
        is_home_active: true
      },
      attributes: PLAN_ATTRS.filter((a) => a !== 'created_at'),
      order: [['display_order', 'ASC']],
      limit: 8,
    });
    return plans;
  }

  /**
   * Create new plan
   * POST /api/v1/admin/plans
   */
  async createPlan(data) {
    // Validation
    if (!data.key || !data.key.trim()) {
      throw new BadRequestError('Service key is required', 'KEY_REQUIRED');
    }
    if (!data.name || !data.name.trim()) {
      throw new BadRequestError('Service name is required', 'NAME_REQUIRED');
    }
    if (data.default_rate === undefined || data.default_rate === null) {
      throw new BadRequestError('Default rate is required', 'RATE_REQUIRED');
    }

    // Check for duplicate key
    const existing = await ServiceCatalog.findOne({
      where: { key: data.key.trim() },
    });
    if (existing) {
      throw new BadRequestError('Service with this key already exists', 'DUPLICATE_KEY');
    }

    // Check for duplicate name
    const existingName = await ServiceCatalog.findOne({
      where: { name: data.name.trim() },
    });
    if (existingName) {
      throw new BadRequestError('Service with this name already exists', 'DUPLICATE_NAME');
    }

    // Set display order
    const maxOrder = await ServiceCatalog.max('display_order');
    const display_order = (maxOrder || 0) + 1;

    const rebook = normalizeRebookFields(data);

    const plan = await ServiceCatalog.create({
      key: data.key.trim(),
      name: data.name.trim(),
      display_name: data.display_name?.trim() || data.name.trim(),
      icon: data.icon || '📌',
      description: data.description || null,
      default_rate: parseFloat(data.default_rate) || 0,
      offer_price: data.offer_price ? parseFloat(data.offer_price) : null,
      ...rebook,
      is_active: data.is_active !== undefined ? data.is_active : true,
      is_home_active: data.is_home_active !== undefined ? data.is_home_active : true,
      is_listing_active: data.is_listing_active !== undefined ? data.is_listing_active : true,
      display_order: display_order,
    });

    return plan;
  }

  /**
   * Update plan
   * PUT /api/v1/admin/plans/:id
   */
  async updatePlan(id, data) {
    const plan = await this.getPlanById(id);

    // Check duplicate key
    if (data.key && data.key.trim() !== plan.key) {
      const existing = await ServiceCatalog.findOne({
        where: {
          key: data.key.trim(),
          id: { [Op.ne]: id },
        },
      });
      if (existing) {
        throw new BadRequestError('Service with this key already exists', 'DUPLICATE_KEY');
      }
    }

    // Check duplicate name
    if (data.name && data.name.trim() !== plan.name) {
      const existing = await ServiceCatalog.findOne({
        where: {
          name: data.name.trim(),
          id: { [Op.ne]: id },
        },
      });
      if (existing) {
        throw new BadRequestError('Service with this name already exists', 'DUPLICATE_NAME');
      }
    }

    const rebook = normalizeRebookFields(data, plan);

    await plan.update({
      key: data.key !== undefined ? data.key.trim() : plan.key,
      name: data.name !== undefined ? data.name.trim() : plan.name,
      display_name: data.display_name !== undefined ? data.display_name.trim() : plan.display_name,
      icon: data.icon || plan.icon,
      description: data.description !== undefined ? data.description : plan.description,
      default_rate: data.default_rate !== undefined ? parseFloat(data.default_rate) : plan.default_rate,
      offer_price: data.offer_price !== undefined ? (data.offer_price ? parseFloat(data.offer_price) : null) : plan.offer_price,
      ...rebook,
      is_active: data.is_active !== undefined ? data.is_active : plan.is_active,
      is_home_active: data.is_home_active !== undefined ? data.is_home_active : plan.is_home_active,
      is_listing_active: data.is_listing_active !== undefined ? data.is_listing_active : plan.is_listing_active,
      display_order: data.display_order !== undefined ? parseInt(data.display_order) : plan.display_order,
    });

    return plan;
  }

  /**
   * Delete plan
   * DELETE /api/v1/admin/plans/:id
   */
  async deletePlan(id) {
    const plan = await this.getPlanById(id);
    await plan.destroy();
    return { deleted: true };
  }

  /**
   * Toggle plan status
   * PATCH /api/v1/admin/plans/:id/toggle-status
   */
  async togglePlanStatus(id) {
    const plan = await this.getPlanById(id);
    await plan.update({ is_active: !plan.is_active });
    return plan;
  }

  /**
   * Update plan display order
   * PATCH /api/v1/admin/plans/:id/order
   */
  async updatePlanOrder(id, display_order) {
    if (display_order === undefined || display_order === null) {
      throw new BadRequestError('Display order is required', 'ORDER_REQUIRED');
    }

    const plan = await this.getPlanById(id);
    await plan.update({ display_order: parseInt(display_order) });
    return plan;
  }

  /**
   * Toggle specific status field (home/listing/active)
   * PATCH /api/v1/admin/plans/:id/toggle-field
   */
  async toggleField(id, field, value) {
    const validFields = ['is_active', 'is_home_active', 'is_listing_active'];
    if (!validFields.includes(field)) {
      throw new BadRequestError(`Invalid field: ${field}`, 'INVALID_FIELD');
    }

    const plan = await this.getPlanById(id);
    await plan.update({ [field]: value });
    return plan;
  }
}

module.exports = new AdminPlanService();