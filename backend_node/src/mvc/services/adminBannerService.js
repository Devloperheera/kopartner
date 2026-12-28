/**
 * Admin Banner Service - Business logic for managing banners
 */

const { Op } = require('sequelize');
const { Banner } = require('../../models');
const { handleUpload, deleteFromS3 } = require('../utils/s3');
const { BadRequestError, NotFoundError } = require('../errors');

class AdminBannerService {
  /**
   * Get all banners with filters
   */
  async getBanners(query = {}) {
    console.log('📤 [BannerService] getBanners called');
    console.log('📤 [BannerService] Query:', JSON.stringify(query, null, 2));
    
    const where = {};
    
    if (query.is_active === 'true') {
      where.is_active = true;
      console.log('📤 [BannerService] Filtering: is_active = true');
    } else if (query.is_active === 'false') {
      where.is_active = false;
      console.log('📤 [BannerService] Filtering: is_active = false');
    } else {
      console.log('📤 [BannerService] No status filter, getting all banners');
    }

    console.log('📤 [BannerService] Where clause:', JSON.stringify(where, null, 2));

    try {
      const banners = await Banner.findAll({
        where,
        order: [['display_order', 'ASC'], ['created_at', 'DESC']],
      });

      console.log(`📥 [BannerService] Found ${banners.length} banners`);
      
      if (banners.length > 0) {
        console.log('📥 [BannerService] First banner sample:', JSON.stringify(banners[0].toJSON(), null, 2));
      } else {
        console.log('📥 [BannerService] No banners found in database');
      }

      return banners;
    } catch (error) {
      console.error('❌ [BannerService] Error fetching banners:', error);
      throw error;
    }
  }

  /**
   * Get single banner by ID
   */
  async getBannerById(id) {
    console.log(`📤 [BannerService] getBannerById: ${id}`);
    
    try {
      const banner = await Banner.findByPk(id);
      if (!banner) {
        console.log(`❌ [BannerService] Banner not found: ${id}`);
        throw new NotFoundError('Banner not found', 'BANNER_NOT_FOUND');
      }
      
      console.log(`✅ [BannerService] Banner found: ${banner.id}`);
      return banner;
    } catch (error) {
      console.error(`❌ [BannerService] Error getting banner ${id}:`, error);
      throw error;
    }
  }

  /**
   * Get active banners (public)
   */
  async getActiveBanners() {
    console.log('📤 [BannerService] getActiveBanners called');
    
    try {
      const banners = await Banner.findAll({
        where: { is_active: true },
        order: [['display_order', 'ASC']],
      });

      console.log(`📥 [BannerService] Found ${banners.length} active banners`);
      return banners;
    } catch (error) {
      console.error('❌ [BannerService] Error fetching active banners:', error);
      throw error;
    }
  }

  /**
   * Create banner with S3 upload
   */
  async createBanner(data, file) {
    console.log('📤 [BannerService] createBanner called');
    console.log('📤 [BannerService] Data:', JSON.stringify(data, null, 2));
    console.log('📤 [BannerService] File:', file ? {
      originalname: file.originalname,
      mimetype: file.mimetype,
      size: file.size,
    } : 'No file');

    if (!file) {
      console.error('❌ [BannerService] No file provided');
      throw new BadRequestError('Image file is required', 'FILE_REQUIRED');
    }

    try {
      // Upload to S3
      console.log('📤 [BannerService] Uploading to S3...');
      const uploadResult = await handleUpload(
        file,
        'banners',
        'admin',
        null
      );

      console.log('📥 [BannerService] Upload result:', uploadResult);

      if (!uploadResult) {
        console.error('❌ [BannerService] Upload failed - no result');
        throw new BadRequestError('Failed to upload image', 'UPLOAD_FAILED');
      }

      // Save to database
      console.log('📤 [BannerService] Saving to database...');
      const banner = await Banner.create({
        s3_key: uploadResult.key,
        file_url: uploadResult.url,
        display_order: data.display_order || 0,
        is_active: data.is_active !== undefined ? data.is_active : true,
      });

      console.log(`✅ [BannerService] Banner created successfully: ${banner.id}`);
      console.log('📥 [BannerService] Created banner:', JSON.stringify(banner.toJSON(), null, 2));

      return banner;
    } catch (error) {
      console.error('❌ [BannerService] Error creating banner:', error);
      throw error;
    }
  }

  /**
   * Update banner with S3 upload
   */
  async updateBanner(id, data, file) {
    console.log(`📤 [BannerService] updateBanner: ${id}`);
    console.log('📤 [BannerService] Data:', JSON.stringify(data, null, 2));
    console.log('📤 [BannerService] File:', file ? {
      originalname: file.originalname,
      mimetype: file.mimetype,
      size: file.size,
    } : 'No file');

    try {
      const banner = await Banner.findByPk(id);
      if (!banner) {
        console.log(`❌ [BannerService] Banner not found: ${id}`);
        throw new NotFoundError('Banner not found', 'BANNER_NOT_FOUND');
      }

      console.log(`✅ [BannerService] Found banner: ${banner.id}`);
      console.log('📥 [BannerService] Current banner:', JSON.stringify(banner.toJSON(), null, 2));

      const updateData = {};

      // If new file uploaded
      if (file) {
        console.log('📤 [BannerService] New file uploaded, deleting old...');
        // Delete old file from S3
        if (banner.s3_key) {
          console.log(`📤 [BannerService] Deleting old file: ${banner.s3_key}`);
          await deleteFromS3(banner.s3_key).catch((err) => {
            console.error('⚠️ [BannerService] Failed to delete from S3:', err);
          });
        }

        // Upload new file
        console.log('📤 [BannerService] Uploading new file...');
        const uploadResult = await handleUpload(
          file,
          'banners',
          'admin',
          null
        );

        console.log('📥 [BannerService] Upload result:', uploadResult);

        if (!uploadResult) {
          console.error('❌ [BannerService] Upload failed - no result');
          throw new BadRequestError('Failed to upload image', 'UPLOAD_FAILED');
        }

        updateData.s3_key = uploadResult.key;
        updateData.file_url = uploadResult.url;
        console.log('📤 [BannerService] New file URLs set:', {
          s3_key: uploadResult.key,
          file_url: uploadResult.url,
        });
      }

      // Update display fields
      if (data.display_order !== undefined) {
        updateData.display_order = data.display_order;
        console.log(`📤 [BannerService] Updating display_order: ${data.display_order}`);
      }
      if (data.is_active !== undefined) {
        updateData.is_active = data.is_active;
        console.log(`📤 [BannerService] Updating is_active: ${data.is_active}`);
      }

      console.log('📤 [BannerService] Update data:', JSON.stringify(updateData, null, 2));

      await banner.update(updateData);
      await banner.reload();

      console.log(`✅ [BannerService] Banner updated successfully: ${banner.id}`);
      console.log('📥 [BannerService] Updated banner:', JSON.stringify(banner.toJSON(), null, 2));

      return banner;
    } catch (error) {
      console.error(`❌ [BannerService] Error updating banner ${id}:`, error);
      throw error;
    }
  }

  /**
   * Toggle banner status (active/inactive)
   */
  async toggleStatus(id) {
    console.log(`📤 [BannerService] toggleStatus: ${id}`);
    
    try {
      const banner = await Banner.findByPk(id);
      if (!banner) {
        console.log(`❌ [BannerService] Banner not found: ${id}`);
        throw new NotFoundError('Banner not found', 'BANNER_NOT_FOUND');
      }

      console.log(`📤 [BannerService] Current status: ${banner.is_active}`);
      
      await banner.update({ is_active: !banner.is_active });
      await banner.reload();

      console.log(`✅ [BannerService] Status toggled to: ${banner.is_active}`);
      console.log('📥 [BannerService] Updated banner:', JSON.stringify(banner.toJSON(), null, 2));

      return banner;
    } catch (error) {
      console.error(`❌ [BannerService] Error toggling status for ${id}:`, error);
      throw error;
    }
  }

  /**
   * Delete banner (also delete from S3)
   */
  async deleteBanner(id) {
    console.log(`📤 [BannerService] deleteBanner: ${id}`);
    
    try {
      const banner = await Banner.findByPk(id);
      if (!banner) {
        console.log(`❌ [BannerService] Banner not found: ${id}`);
        throw new NotFoundError('Banner not found', 'BANNER_NOT_FOUND');
      }

      console.log('📥 [BannerService] Banner to delete:', JSON.stringify(banner.toJSON(), null, 2));

      // Delete from S3
      if (banner.s3_key) {
        console.log(`📤 [BannerService] Deleting from S3: ${banner.s3_key}`);
        await deleteFromS3(banner.s3_key).catch((err) => {
          console.error('⚠️ [BannerService] Failed to delete from S3:', err);
        });
      }

      console.log('📤 [BannerService] Deleting from database...');
      await banner.destroy();

      console.log(`✅ [BannerService] Banner deleted successfully: ${id}`);
      return { success: true };
    } catch (error) {
      console.error(`❌ [BannerService] Error deleting banner ${id}:`, error);
      throw error;
    }
  }

  /**
   * Get banner stats
   */
  async getBannerStats() {
    console.log('📤 [BannerService] getBannerStats called');
    
    try {
      console.log('📤 [BannerService] Counting total banners...');
      const total = await Banner.count();
      console.log(`📥 [BannerService] Total: ${total}`);

      console.log('📤 [BannerService] Counting active banners...');
      const active = await Banner.count({ where: { is_active: true } });
      console.log(`📥 [BannerService] Active: ${active}`);

      console.log('📤 [BannerService] Counting inactive banners...');
      const inactive = await Banner.count({ where: { is_active: false } });
      console.log(`📥 [BannerService] Inactive: ${inactive}`);

      const stats = {
        total_banners: total,
        active_banners: active,
        inactive_banners: inactive,
      };

      console.log('📥 [BannerService] Stats:', JSON.stringify(stats, null, 2));
      return stats;
    } catch (error) {
      console.error('❌ [BannerService] Error getting banner stats:', error);
      throw error;
    }
  }
}

module.exports = new AdminBannerService();