/**
 * Search Controller - Handles all search related requests
 * Search KoPartners, filter, sort, get details
 */

const searchService = require('../services/searchService');
const { success, paginated } = require('../utils/responses');

class SearchController {
  /**
   * Search KoPartners with filters
   * GET /api/v1/search/kopartners
   * 
   * Query Parameters:
   * - page: number (default: 1)
   * - page_size: number (default: 20, max: 100)
   * - city: string
   * - pincode: string
   * - service: string (service key)
   * - name: string
   * - gender: string (male/female/other)
   * - sort: string (rating/reviews/newest)
   * - online: boolean
   */
  async searchKoPartners(req, res, next) {
    try {
      const result = await searchService.searchKoPartners(req.user, req.query);
      
      // ✅ FIX: Send response with 'kopartners' key
      return res.status(200).json({
        success: true,
        message: 'KoPartners fetched successfully',
        data: {
          kopartners: result.kopartners || [],
          total: result.total ?? (result.kopartners || []).length,
          has_more: Boolean(result.has_more),
        },
        pagination: {
          page: result.page || 1,
          page_size: result.page_size || 20,
          total: result.total || 0,
          total_pages: Math.ceil((result.total || 0) / (result.page_size || 20))
        },
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get KoPartner details by ID
   * GET /api/v1/search/kopartners/:user_id
   */
  async getKoPartnerDetails(req, res, next) {
    try {
      const result = await searchService.getKoPartnerDetails(req.user, req.params.user_id);
      return success(res, result, 'KoPartner details fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get available services for filtering
   * GET /api/v1/search/services
   */
  async getAvailableServices(req, res, next) {
    try {
      const services = await searchService.getAvailableServices();
      return success(res, { services }, 'Available services fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get KoPartner availability by ID
   * GET /api/v1/search/kopartners/:user_id/availability
   */
  async getKoPartnerAvailability(req, res, next) {
    try {
      const result = await searchService.getKoPartnerAvailability(req.params.user_id);
      return success(res, result, 'Availability fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get KoPartner reviews
   * GET /api/v1/search/kopartners/:user_id/reviews
   */
  async getKoPartnerReviews(req, res, next) {
    try {
      const result = await searchService.getKoPartnerReviews(req.params.user_id, req.query);
      return success(res, result, 'Reviews fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Suggest KoPartners based on location
   * GET /api/v1/search/kopartners/suggest
   */
  async suggestKoPartners(req, res, next) {
    try {
      const result = await searchService.suggestKoPartners(req.user, req.query);
      return success(res, result, 'Suggested KoPartners fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get popular KoPartners
   * GET /api/v1/search/kopartners/popular
   */
  async getPopularKoPartners(req, res, next) {
    try {
      const result = await searchService.getPopularKoPartners(req.user, req.query);
      return success(res, result, 'Popular KoPartners fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get nearby KoPartners (based on pincode)
   * GET /api/v1/search/kopartners/nearby
   */
  async getNearbyKoPartners(req, res, next) {
    try {
      const result = await searchService.getNearbyKoPartners(req.user, req.query);
      return success(res, result, 'Nearby KoPartners fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get KoPartner statistics
   * GET /api/v1/search/kopartners/:user_id/stats
   */
  async getKoPartnerStats(req, res, next) {
    try {
      const result = await searchService.getKoPartnerStats(req.params.user_id);
      return success(res, result, 'KoPartner stats fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Search by service category
   * GET /api/v1/search/services/:service_key/kopartners
   */
  async searchByService(req, res, next) {
    try {
      const result = await searchService.searchByService(req.user, req.params.service_key, req.query);
      
      return res.status(200).json({
        success: true,
        message: `KoPartners for service ${req.params.service_key} fetched successfully`,
        data: {
          kopartners: result.kopartners || [],
          total: result.total || 0
        },
        pagination: {
          page: result.page || 1,
          page_size: result.page_size || 20,
          total: result.total || 0,
          total_pages: Math.ceil((result.total || 0) / (result.page_size || 20))
        },
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Check if KoPartner is available for booking
   * GET /api/v1/search/kopartners/:user_id/check-availability
   */
  async checkAvailability(req, res, next) {
    try {
      const result = await searchService.checkAvailability(
        req.params.user_id,
        req.query.date,
        req.query.time
      );
      return success(res, result, 'Availability checked successfully');
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new SearchController();