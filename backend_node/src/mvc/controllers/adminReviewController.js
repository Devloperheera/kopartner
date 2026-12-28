/**
 * Admin Review Controller - Manage all reviews
 * GET /api/v1/admin/reviews
 * PATCH /api/v1/admin/reviews/:review_id
 * DELETE /api/v1/admin/reviews/:review_id
 */

const adminReviewService = require('../services/adminReviewService');
const { success, paginated } = require('../utils/responses');

class AdminReviewController {
  /**
   * Get all reviews with filters
   * GET /api/v1/admin/reviews
   */
  async getReviews(req, res, next) {
    try {
      const result = await adminReviewService.getReviews(req.query);
      return paginated(
        res,
        result.reviews,
        result.total,
        result.page,
        result.page_size,
        'Reviews fetched successfully'
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get single review by ID
   * GET /api/v1/admin/reviews/:review_id
   */
  async getReviewById(req, res, next) {
    try {
      const review = await adminReviewService.getReviewById(req.params.review_id);
      return success(res, review, 'Review fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update review
   * PATCH /api/v1/admin/reviews/:review_id
   */
  async updateReview(req, res, next) {
    try {
      const { review_id } = req.params;
      const { rating, review, type } = req.body;

      const result = await adminReviewService.updateReview(review_id, {
        rating,
        review,
        type, // 'client_review' or 'kopartner_review'
      });

      return success(res, result, 'Review updated successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Delete review
   * DELETE /api/v1/admin/reviews/:review_id
   */
  async deleteReview(req, res, next) {
    try {
      const { review_id } = req.params;
      const { type } = req.query; // 'client_review' or 'kopartner_review'

      await adminReviewService.deleteReview(review_id, type);
      return success(res, null, 'Review deleted successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get review stats
   * GET /api/v1/admin/reviews/stats
   */
  async getReviewStats(req, res, next) {
    try {
      const stats = await adminReviewService.getReviewStats();
      return success(res, stats, 'Review stats fetched successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Export reviews to CSV
   * GET /api/v1/admin/reviews/export
   */
  async exportReviews(req, res, next) {
    try {
      const csv = await adminReviewService.exportReviews(req.query);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=reviews_export.csv');
      return res.send(csv);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AdminReviewController();