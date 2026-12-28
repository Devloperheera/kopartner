/**
 * Admin Banner Controller - Manage all banners
 */

const adminBannerService = require('../services/adminBannerService');
const { success } = require('../../utils/responses');

class AdminBannerController {
  /**
   * Get all banners with filters
   * GET /api/v1/admin/banners
   */
  async getBanners(req, res, next) {
    try {
      const banners = await adminBannerService.getBanners(req.query);
      return success(res, banners, 'Banners fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get single banner by ID
   * GET /api/v1/admin/banners/:id
   */
  async getBannerById(req, res, next) {
    try {
      const { id } = req.params;
      const banner = await adminBannerService.getBannerById(id);
      return success(res, banner, 'Banner fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get active banners (public)
   * GET /api/v1/admin/banners/public/active
   */
  async getActiveBanners(req, res, next) {
    try {
      const banners = await adminBannerService.getActiveBanners();
      return success(res, banners, 'Active banners fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Create banner with image upload
   * POST /api/v1/admin/banners
   */
  async createBanner(req, res, next) {
    try {
      const file = req.file;
      const banner = await adminBannerService.createBanner(req.body, file);
      return success(res, banner, 'Banner created successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update banner with image upload
   * PUT /api/v1/admin/banners/:id
   */
  async updateBanner(req, res, next) {
    try {
      const { id } = req.params;
      const file = req.file;
      const banner = await adminBannerService.updateBanner(id, req.body, file);
      return success(res, banner, 'Banner updated successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Toggle banner status (active/inactive)
   * PATCH /api/v1/admin/banners/:id/toggle-status
   */
  async toggleStatus(req, res, next) {
    try {
      const { id } = req.params;
      const banner = await adminBannerService.toggleStatus(id);
      return success(
        res,
        banner,
        `Banner ${banner.is_active ? 'activated' : 'deactivated'} successfully`
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Delete banner
   * DELETE /api/v1/admin/banners/:id
   */
  async deleteBanner(req, res, next) {
    try {
      const { id } = req.params;
      await adminBannerService.deleteBanner(id);
      return success(res, null, 'Banner deleted successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get banner stats
   * GET /api/v1/admin/banners/stats
   */
  async getBannerStats(req, res, next) {
    try {
      const stats = await adminBannerService.getBannerStats();
      return success(res, stats, 'Banner stats fetched successfully');
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AdminBannerController();