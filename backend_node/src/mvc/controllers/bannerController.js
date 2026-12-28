/**
 * Banner Controller - For User App (Public)
 * GET /api/v1/banners
 * GET /api/v1/banners/active
 */

const bannerService = require('../services/bannerService');
const { success } = require('../utils/responses');

class BannerController {
  /**
   * Get all active banners (for user app)
   * GET /api/v1/banners
   */
  async getActiveBanners(req, res, next) {
    try {
      console.log('📤 [BannerController] Fetching active banners for user app');
      
      const banners = await bannerService.getActiveBanners();
      
      console.log(`📥 [BannerController] Found ${banners.length} active banners`);
      
      return success(res, banners, 'Banners fetched successfully');
    } catch (error) {
      console.error('❌ [BannerController] Error fetching banners:', error);
      next(error);
    }
  }

  /**
   * Get all banners (with optional filter) - For admin use
   * GET /api/v1/banners/all
   */
  async getAllBanners(req, res, next) {
    try {
      const { is_active } = req.query;
      
      console.log('📤 [BannerController] Fetching all banners');
      
      const banners = await bannerService.getAllBanners(is_active);
      
      console.log(`📥 [BannerController] Found ${banners.length} banners`);
      
      return success(res, banners, 'Banners fetched successfully');
    } catch (error) {
      console.error('❌ [BannerController] Error fetching banners:', error);
      next(error);
    }
  }

  /**
   * Get single banner by ID
   * GET /api/v1/banners/:id
   */
  async getBannerById(req, res, next) {
    try {
      const { id } = req.params;
      
      console.log(`📤 [BannerController] Fetching banner: ${id}`);
      
      const banner = await bannerService.getBannerById(id);
      
      return success(res, banner, 'Banner fetched successfully');
    } catch (error) {
      console.error(`❌ [BannerController] Error fetching banner ${req.params.id}:`, error);
      next(error);
    }
  }

  /**
   * Track banner view (increment view count)
   * POST /api/v1/banners/:id/view
   */
  async trackView(req, res, next) {
    try {
      const { id } = req.params;
      
      console.log(`📤 [BannerController] Tracking view for banner: ${id}`);
      
      const banner = await bannerService.incrementViews(id);
      
      return success(res, { views: banner.views }, 'View tracked successfully');
    } catch (error) {
      console.error(`❌ [BannerController] Error tracking view:`, error);
      next(error);
    }
  }

  /**
   * Track banner click (increment click count)
   * POST /api/v1/banners/:id/click
   */
  async trackClick(req, res, next) {
    try {
      const { id } = req.params;
      
      console.log(`📤 [BannerController] Tracking click for banner: ${id}`);
      
      const banner = await bannerService.incrementClicks(id);
      
      return success(res, { clicks: banner.clicks }, 'Click tracked successfully');
    } catch (error) {
      console.error(`❌ [BannerController] Error tracking click:`, error);
      next(error);
    }
  }
}

module.exports = new BannerController();