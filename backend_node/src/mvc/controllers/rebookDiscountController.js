const rebookDiscountService = require('../services/rebookDiscountService');
const { success } = require('../utils/responses');

class RebookDiscountController {
  async getOffer(req, res, next) {
    try {
      const data = await rebookDiscountService.getActiveOffer(req.user.id);
      return success(res, data, 'Rebook offer fetched');
    } catch (error) {
      next(error);
    }
  }

  async getSettings(req, res, next) {
    try {
      const data = await rebookDiscountService.getSettings();
      return success(res, data, 'Rebook discount settings fetched');
    } catch (error) {
      next(error);
    }
  }

  async updateSettings(req, res, next) {
    try {
      const adminId = req.admin?.id || req.admin?.sub || null;
      const data = await rebookDiscountService.updateSettings(req.body, adminId);
      return success(res, data, 'Rebook discount settings updated');
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new RebookDiscountController();
