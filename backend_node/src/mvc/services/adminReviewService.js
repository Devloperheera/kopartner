/**
 * Admin Review Service - Business logic for managing reviews
 */

const { Op } = require('sequelize');
const { sequelize } = require('../../db');
const {
  User,
  Profile,
  Booking,
  KoPartnerProfile,
  ServiceCatalog,
} = require('../../models');
const {
  getPagination,
  findAdminSearchUserIds,
  sendNotification,
} = require('../utils/helpers');
const {
  BadRequestError,
  NotFoundError,
} = require('../errors');

class AdminReviewService {
  /**
   * Get all reviews with filters
   */
  async getReviews(query) {
    const { page, pageSize, offset } = getPagination(query, 20);

    const where = {};

    // Filter by date range
    if (query.from) {
      where.created_at = { ...where.created_at, [Op.gte]: new Date(query.from) };
    }
    if (query.to) {
      where.created_at = { ...where.created_at, [Op.lte]: new Date(`${query.to}T23:59:59`) };
    }

    const reviewWhere = {
      [Op.and]: [
        {
          [Op.or]: [
            { rating: { [Op.ne]: null } },
            { kopartner_rating: { [Op.ne]: null } },
          ],
        },
      ],
    };

    if (query.status) {
      reviewWhere[Op.and].push({ status: query.status });
    }
    if (where.created_at) {
      reviewWhere[Op.and].push({ created_at: where.created_at });
    }
    if (query.rating) {
      reviewWhere[Op.and].push({
        [Op.or]: [
          { rating: query.rating },
          { kopartner_rating: query.rating },
        ],
      });
    }

    // Search by user name, phone, email
    if (query.search) {
      const userIds = await findAdminSearchUserIds(query.search);
      if (userIds.length === 0) {
        return { reviews: [], total: 0, page, page_size: pageSize };
      }
      reviewWhere[Op.and].push({
        [Op.or]: [
          { client_id: { [Op.in]: userIds } },
          { kopartner_id: { [Op.in]: userIds } },
        ],
      });
    }

    const reviewUserInclude = (as) => ({
      model: User,
      as,
      attributes: ['id', 'phone', 'email'],
      required: false,
      include: [{
        model: Profile,
        as: 'profile',
        attributes: ['name', 'city', 'profile_photo'],
      }],
    });

    const [rows, count] = await Promise.all([
      Booking.findAll({
        where: reviewWhere,
        include: [reviewUserInclude('client'), reviewUserInclude('kopartner')],
        attributes: [
          'id', 'client_id', 'kopartner_id', 'status', 'selected_services',
          'rating', 'review', 'reviewed_at',
          'kopartner_rating', 'kopartner_review', 'kopartner_reviewed_at',
          'created_at',
        ],
        order: [['created_at', 'DESC']],
        offset,
        limit: pageSize,
      }),
      Booking.count({ where: reviewWhere }),
    ]);

    const reviews = rows.map((booking) => {
      const raw = booking.toJSON();
      const services = raw.selected_services || [];
      const serviceNames = services.map((s) => s.name || s.service_key || 'Service').join(', ');

      const hasClientReview = raw.rating !== null && raw.rating !== undefined;
      const hasKoPartnerReview = raw.kopartner_rating !== null && raw.kopartner_rating !== undefined;

      return {
        id: raw.id,
        booking_id: raw.id,
        client: {
          id: raw.client?.id,
          name: raw.client?.profile?.name || 'N/A',
          phone: raw.client?.phone || 'N/A',
          email: raw.client?.email || 'N/A',
          profile_photo: raw.client?.profile?.profile_photo || null,
        },
        kopartner: {
          id: raw.kopartner?.id,
          name: raw.kopartner?.profile?.name || 'N/A',
          phone: raw.kopartner?.phone || 'N/A',
          email: raw.kopartner?.email || 'N/A',
          profile_photo: raw.kopartner?.profile?.profile_photo || null,
        },
        service_names: serviceNames,
        client_review: hasClientReview ? {
          rating: raw.rating,
          review: raw.review || null,
          reviewed_at: raw.reviewed_at || null,
        } : null,
        kopartner_review: hasKoPartnerReview ? {
          rating: raw.kopartner_rating,
          review: raw.kopartner_review || null,
          reviewed_at: raw.kopartner_reviewed_at || null,
        } : null,
        status: raw.status,
        created_at: raw.created_at,
        updated_at: raw.updated_at,
      };
    });

    return {
      reviews,
      total: count,
      page,
      page_size: pageSize,
    };
  }

  /**
   * Get single review by ID
   */
  async getReviewById(reviewId) {
    const booking = await Booking.findByPk(reviewId, {
      include: [
        {
          model: User,
          as: 'client',
          attributes: ['id', 'phone', 'email'],
          include: [
            {
              model: Profile,
              as: 'profile',
              attributes: ['name', 'city', 'profile_photo'],
            },
          ],
        },
        {
          model: User,
          as: 'kopartner',
          attributes: ['id', 'phone', 'email'],
          include: [
            {
              model: Profile,
              as: 'profile',
              attributes: ['name', 'city', 'profile_photo'],
            },
          ],
        },
      ],
    });

    if (!booking) {
      throw new NotFoundError('Review not found', 'REVIEW_NOT_FOUND');
    }

    const raw = booking.toJSON();
    const services = raw.selected_services || [];
    const serviceNames = services.map((s) => s.name || s.service_key || 'Service').join(', ');

    return {
      id: raw.id,
      booking_id: raw.id,
      client: {
        id: raw.client?.id,
        name: raw.client?.profile?.name || 'N/A',
        phone: raw.client?.phone || 'N/A',
        email: raw.client?.email || 'N/A',
        profile_photo: raw.client?.profile?.profile_photo || null,
      },
      kopartner: {
        id: raw.kopartner?.id,
        name: raw.kopartner?.profile?.name || 'N/A',
        phone: raw.kopartner?.phone || 'N/A',
        email: raw.kopartner?.email || 'N/A',
        profile_photo: raw.kopartner?.profile?.profile_photo || null,
      },
      service_names: serviceNames,
      client_review: raw.rating ? {
        rating: raw.rating,
        review: raw.review || null,
        reviewed_at: raw.reviewed_at || null,
      } : null,
      kopartner_review: raw.kopartner_rating ? {
        rating: raw.kopartner_rating,
        review: raw.kopartner_review || null,
        reviewed_at: raw.kopartner_reviewed_at || null,
      } : null,
      status: raw.status,
      created_at: raw.created_at,
      updated_at: raw.updated_at,
    };
  }

  /**
   * Update review - WITHOUT NOTIFICATIONS
   */
  async updateReview(reviewId, data) {
    const { rating, review, type } = data;

    if (!rating || rating < 1 || rating > 5) {
      throw new BadRequestError('Rating must be between 1 and 5', 'INVALID_RATING');
    }

    const booking = await Booking.findByPk(reviewId);
    if (!booking) {
      throw new NotFoundError('Review not found', 'REVIEW_NOT_FOUND');
    }

    const updateData = {};
    if (type === 'client_review') {
      updateData.rating = rating;
      updateData.review = review || null;
      updateData.reviewed_at = new Date();
    } else if (type === 'kopartner_review') {
      updateData.kopartner_rating = rating;
      updateData.kopartner_review = review || null;
      updateData.kopartner_reviewed_at = new Date();
    } else {
      throw new BadRequestError('Invalid review type. Use "client_review" or "kopartner_review"', 'INVALID_TYPE');
    }

    await booking.update(updateData);

    // Recalculate KoPartner rating if client review was updated
    if (type === 'client_review') {
      const stats = await Booking.findOne({
        where: {
          kopartner_id: booking.kopartner_id,
          rating: { [Op.ne]: null },
        },
        attributes: [
          [sequelize.fn('AVG', sequelize.col('rating')), 'avg'],
          [sequelize.fn('COUNT', sequelize.col('rating')), 'count'],
        ],
        raw: true,
      });

      await KoPartnerProfile.update(
        {
          rating: Number(stats.avg || 0).toFixed(2),
          total_reviews: Number(stats.count || 0),
        },
        { where: { user_id: booking.kopartner_id } }
      );
    }

    // ✅ NOTIFICATION REMOVED - No error now

    return this.getReviewById(reviewId);
  }

  /**
   * Delete review - WITHOUT NOTIFICATIONS
   */
  async deleteReview(reviewId, type) {
    const booking = await Booking.findByPk(reviewId);
    if (!booking) {
      throw new NotFoundError('Review not found', 'REVIEW_NOT_FOUND');
    }

    if (type === 'client_review') {
      await booking.update({
        rating: null,
        review: null,
        reviewed_at: null,
      });

      // Recalculate KoPartner rating
      const stats = await Booking.findOne({
        where: {
          kopartner_id: booking.kopartner_id,
          rating: { [Op.ne]: null },
        },
        attributes: [
          [sequelize.fn('AVG', sequelize.col('rating')), 'avg'],
          [sequelize.fn('COUNT', sequelize.col('rating')), 'count'],
        ],
        raw: true,
      });

      await KoPartnerProfile.update(
        {
          rating: Number(stats.avg || 0).toFixed(2),
          total_reviews: Number(stats.count || 0),
        },
        { where: { user_id: booking.kopartner_id } }
      );

    } else if (type === 'kopartner_review') {
      await booking.update({
        kopartner_rating: null,
        kopartner_review: null,
        kopartner_reviewed_at: null,
      });

    } else {
      throw new BadRequestError('Invalid review type. Use "client_review" or "kopartner_review"', 'INVALID_TYPE');
    }

    // ✅ NOTIFICATION REMOVED - No error now

    return { success: true };
  }

  /**
   * Get review stats
   */
  async getReviewStats() {
    const [agg] = await sequelize.query(`
      SELECT
        COUNT(*) AS total_bookings,
        SUM(CASE WHEN rating IS NOT NULL THEN 1 ELSE 0 END) AS total_client_reviews,
        SUM(CASE WHEN kopartner_rating IS NOT NULL THEN 1 ELSE 0 END) AS total_kopartner_reviews,
        AVG(rating) AS average_client_rating,
        AVG(kopartner_rating) AS average_kopartner_rating,
        SUM(CASE WHEN rating = 1 OR kopartner_rating = 1 THEN 1 ELSE 0 END) AS r1,
        SUM(CASE WHEN rating = 2 OR kopartner_rating = 2 THEN 1 ELSE 0 END) AS r2,
        SUM(CASE WHEN rating = 3 OR kopartner_rating = 3 THEN 1 ELSE 0 END) AS r3,
        SUM(CASE WHEN rating = 4 OR kopartner_rating = 4 THEN 1 ELSE 0 END) AS r4,
        SUM(CASE WHEN rating = 5 OR kopartner_rating = 5 THEN 1 ELSE 0 END) AS r5
      FROM bookings
    `, { type: sequelize.QueryTypes.SELECT });

    const topKoPartners = await KoPartnerProfile.findAll({
      where: {
        rating: { [Op.ne]: null },
        total_reviews: { [Op.gt]: 0 },
      },
      order: [['rating', 'DESC']],
      limit: 5,
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id'],
          include: [
            {
              model: Profile,
              as: 'profile',
              attributes: ['name', 'profile_photo'],
            },
          ],
        },
      ],
    });

    return {
      total_bookings: Number(agg?.total_bookings || 0),
      total_client_reviews: Number(agg?.total_client_reviews || 0),
      total_kopartner_reviews: Number(agg?.total_kopartner_reviews || 0),
      average_client_rating: Number(agg?.average_client_rating || 0).toFixed(2),
      average_kopartner_rating: Number(agg?.average_kopartner_rating || 0).toFixed(2),
      rating_distribution: {
        1: Number(agg?.r1 || 0),
        2: Number(agg?.r2 || 0),
        3: Number(agg?.r3 || 0),
        4: Number(agg?.r4 || 0),
        5: Number(agg?.r5 || 0),
      },
      top_kopartners: topKoPartners.map((kp) => ({
        name: kp.user?.profile?.name || 'N/A',
        rating: Number(kp.rating || 0).toFixed(2),
        total_reviews: kp.total_reviews || 0,
        profile_photo: kp.user?.profile?.profile_photo || null,
      })),
    };
  }

  /**
   * Export reviews to CSV
   */
  async exportReviews(query) {
    const where = {};
    if (query.from) {
      where.created_at = { ...where.created_at, [Op.gte]: new Date(query.from) };
    }
    if (query.to) {
      where.created_at = { ...where.created_at, [Op.lte]: new Date(`${query.to}T23:59:59`) };
    }

    const bookings = await Booking.findAll({
      where: {
        [Op.or]: [
          { rating: { [Op.ne]: null } },
          { kopartner_rating: { [Op.ne]: null } },
        ],
        ...where,
      },
      include: [
        {
          model: User,
          as: 'client',
          include: [{ model: Profile, as: 'profile', attributes: ['name'] }],
        },
        {
          model: User,
          as: 'kopartner',
          include: [{ model: Profile, as: 'profile', attributes: ['name'] }],
        },
      ],
      order: [['created_at', 'DESC']],
    });

    const rows = bookings.map((b) => {
      const services = b.selected_services || [];
      const serviceNames = services.map((s) => s.name || s.service_key).join(', ');

      return [
        b.id,
        b.client?.profile?.name || '',
        b.kopartner?.profile?.name || '',
        serviceNames,
        b.rating || '',
        b.review || '',
        b.kopartner_rating || '',
        b.kopartner_review || '',
        b.status || '',
        b.created_at?.toISOString?.() || '',
        b.reviewed_at?.toISOString?.() || '',
        b.kopartner_reviewed_at?.toISOString?.() || '',
      ];
    });

    const { stringify } = require('csv-stringify/sync');

    return stringify([
      [
        'Booking ID',
        'Client Name',
        'KoPartner Name',
        'Services',
        'Client Rating',
        'Client Review',
        'KoPartner Rating',
        'KoPartner Review',
        'Status',
        'Created At',
        'Client Reviewed At',
        'KoPartner Reviewed At',
      ],
      ...rows,
    ]);
  }
}

module.exports = new AdminReviewService();