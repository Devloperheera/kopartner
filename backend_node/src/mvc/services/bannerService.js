/**
 * Banner Service - For User App
 */

const { Op } = require('sequelize');
const { Banner } = require('../../models');
const { NotFoundError } = require('../errors');

const BANNER_CACHE_MS = 2 * 60 * 1000;
let activeBannersCache = { data: null, expiresAt: 0 };

class BannerService {
  /**
   * Get active banners (for user app)
   */
  async getActiveBanners() {
    if (activeBannersCache.data && Date.now() < activeBannersCache.expiresAt) {
      return activeBannersCache.data;
    }

    console.log('📤 [BannerService] Fetching active banners');
    
    const banners = await Banner.findAll({
      where: { is_active: true },
      order: [['display_order', 'ASC'], ['created_at', 'DESC']],
    });

    console.log(`📥 [BannerService] Found ${banners.length} active banners`);

    activeBannersCache = {
      data: banners,
      expiresAt: Date.now() + BANNER_CACHE_MS,
    };
    
    return banners;
  }

  /**
   * Get all banners with optional filter
   */
  async getAllBanners(isActive) {
    console.log('📤 [BannerService] Fetching all banners');
    
    const where = {};
    if (isActive !== undefined) {
      where.is_active = isActive === 'true' || isActive === true;
    }

    const banners = await Banner.findAll({
      where,
      order: [['display_order', 'ASC'], ['created_at', 'DESC']],
    });

    console.log(`📥 [BannerService] Found ${banners.length} banners`);
    
    return banners;
  }

  /**
   * Get single banner by ID
   */
  async getBannerById(id) {
    console.log(`📤 [BannerService] Fetching banner: ${id}`);
    
    const banner = await Banner.findByPk(id);
    if (!banner) {
      throw new NotFoundError('Banner not found', 'BANNER_NOT_FOUND');
    }
    
    return banner;
  }

  /**
   * Increment banner views
   */
  async incrementViews(id) {
    console.log(`📤 [BannerService] Incrementing views for banner: ${id}`);
    
    const banner = await Banner.findByPk(id);
    if (!banner) {
      throw new NotFoundError('Banner not found', 'BANNER_NOT_FOUND');
    }

    await banner.increment('views');
    await banner.reload();
    
    console.log(`📥 [BannerService] Views now: ${banner.views}`);
    
    return banner;
  }

  /**
   * Increment banner clicks
   */
  async incrementClicks(id) {
    console.log(`📤 [BannerService] Incrementing clicks for banner: ${id}`);
    
    const banner = await Banner.findByPk(id);
    if (!banner) {
      throw new NotFoundError('Banner not found', 'BANNER_NOT_FOUND');
    }

    await banner.increment('clicks');
    await banner.reload();
    
    console.log(`📥 [BannerService] Clicks now: ${banner.clicks}`);
    
    return banner;
  }
}

module.exports = new BannerService();