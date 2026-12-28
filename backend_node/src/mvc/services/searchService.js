/**
 * Search Service - Business logic for searching KoPartners
 * Filtering, sorting, pagination, availability check
 */

const { Op, QueryTypes } = require('sequelize');
const { sequelize } = require('../../db');
const {
  User,
  Profile,
  KoPartnerProfile,
  Booking,
  ServiceCatalog,
  Transaction,
  Membership,
} = require('../../models');
const {
  getPagination,
  getFullProfile,
  sendNotification,
  activeMembership,
} = require('../utils/helpers');
const {
  BadRequestError,
  NotFoundError,
  ForbiddenError,
  UnauthorizedError,
} = require('../errors');

const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
const searchListCache = new Map();

function searchCacheKey(userId, query) {
  return JSON.stringify({
    userId,
    page: query.page || 1,
    page_size: query.page_size || 12,
    city: query.city || '',
    pincode: query.pincode || '',
    name: query.name || '',
    gender: query.gender || '',
    service: query.service || '',
    online: query.online ?? '',
    sort: query.sort || 'rating',
  });
}

function getCachedSearch(key) {
  const hit = searchListCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > SEARCH_CACHE_TTL_MS) {
    searchListCache.delete(key);
    return null;
  }
  return hit.data;
}

function setCachedSearch(key, data) {
  searchListCache.set(key, { at: Date.now(), data });
  if (searchListCache.size > 200) {
    const oldest = searchListCache.keys().next().value;
    searchListCache.delete(oldest);
  }
}

/** Normalized gender values for filter (DB may store Male, female, etc.) */
function genderFilterValues(filterGender) {
  const f = String(filterGender || '').trim().toLowerCase();
  if (f === 'female') return ['female', 'f', 'woman', 'women'];
  if (f === 'male') return ['male', 'm', 'man', 'men'];
  if (f === 'other') return ['other', 'non-binary', 'nonbinary', 'others'];
  return f ? [f] : [];
}

function profileGenderMatchesFilter(storedGender, filterGender) {
  if (!filterGender) return true;
  const allowed = genderFilterValues(filterGender);
  if (!allowed.length) return true;
  const g = String(storedGender || '').trim().toLowerCase();
  if (!g) return false;
  return allowed.includes(g);
}

class SearchService {
  /**
   * Search KoPartners — fast path: kp-first SQL, no heavy COUNT, optional cache
   */
  async searchKoPartners(user, query) {
    await this._checkSearchEligibility(user);

    const cacheKey = searchCacheKey(user.id, query);
    const cached = getCachedSearch(cacheKey);
    if (cached) return cached;

    const { page, pageSize, offset } = getPagination(query, 20);
    const fetchLimit = pageSize + 1;
    const replacements = { limit: fetchLimit, offset };

    let orderBy = 'kp.rating DESC, kp.user_id ASC';
    if (query.sort === 'reviews') orderBy = 'kp.total_reviews DESC, kp.user_id ASC';
    else if (query.sort === 'newest') orderBy = 'u.created_at DESC, kp.user_id ASC';

    const hasProfileFilters = Boolean(query.city || query.pincode || query.name || query.gender);
    const hasKpFilters = Boolean(query.service || query.online !== undefined);
    const genderFilter = query.gender ? String(query.gender).trim().toLowerCase() : '';

    let rows;
    if (!hasProfileFilters && !hasKpFilters && query.sort !== 'newest') {
      const orderCol = query.sort === 'reviews' ? 'total_reviews' : 'rating';
      rows = await this._fetchKoPartnersFastList({
        orderCol,
        offset,
        need: fetchLimit,
        replacements,
      });
    } else {
      const profileConds = ['p.profile_completed = 1'];
      const kpConds = ['kp.profile_activated = 1', 'kp.membership_paid = 1'];

      if (query.city) {
        profileConds.push('p.city LIKE :city');
        replacements.city = `%${String(query.city).trim()}%`;
      }
      if (query.pincode) {
        profileConds.push('p.pincode = :pincode');
        replacements.pincode = String(query.pincode).trim();
      }
      if (query.name) {
        profileConds.push('p.name LIKE :name');
        replacements.name = `%${String(query.name).trim()}%`;
      }
      if (query.gender) {
        const genderList = genderFilterValues(query.gender);
        profileConds.push('LOWER(TRIM(COALESCE(p.gender, \'\'))) IN (:genderList)');
        replacements.genderList = genderList;
      }
      if (query.online !== undefined) {
        kpConds.push('kp.is_online = :isOnline');
        replacements.isOnline = String(query.online) === 'true' ? 1 : 0;
      }
      if (query.service) {
        kpConds.push("JSON_SEARCH(kp.services, 'one', :serviceKey, NULL, '$[*].service_key') IS NOT NULL");
        replacements.serviceKey = String(query.service).trim();
      }

      const fromSql = `
        FROM kopartner_profiles kp
        INNER JOIN users u ON u.id = kp.user_id
          AND u.role = 'kopartner' AND u.is_active = 1 AND u.is_deleted = 0
        INNER JOIN profiles p ON p.user_id = u.id AND ${profileConds.join(' AND ')}
        WHERE ${kpConds.join(' AND ')}
      `;

      rows = await sequelize.query(
        `SELECT
          u.id,
          p.name,
          p.city,
          p.pincode,
          p.profile_photo,
          p.bio,
          p.gender,
          kp.rating,
          kp.total_reviews,
          kp.is_online
        ${fromSql}
        ORDER BY ${orderBy}
        LIMIT :limit OFFSET :offset`,
        { replacements, type: QueryTypes.SELECT }
      );
    }

    const hasMore = rows.length > pageSize;
    let pageRows = hasMore ? rows.slice(0, pageSize) : rows;

    if (genderFilter) {
      pageRows = pageRows.filter((r) => profileGenderMatchesFilter(r.gender, genderFilter));
    }

    const kopartners = pageRows.map((r) => ({
      id: r.id,
      name: r.name,
      city: r.city,
      pincode: r.pincode,
      profile_photo: r.profile_photo,
      bio: r.bio,
      gender: r.gender || null,
      rating: Number(r.rating || 0),
      total_reviews: Number(r.total_reviews || 0),
      is_online: Boolean(r.is_online),
    }));

    const total = offset + kopartners.length + (hasMore ? pageSize : 0);

    const result = {
      kopartners,
      total,
      has_more: hasMore,
      page,
      page_size: pageSize,
    };

    setCachedSearch(cacheKey, result);
    return result;
  }

  /**
   * Fast list: pick top IDs from kopartner_profiles, then hydrate only those rows.
   */
  async _fetchKoPartnersFastList({ orderCol, offset, need, replacements }) {
    const batchSize = Math.max(need * 3, 30);
    let kpOffset = offset;
    const collected = [];
    const seen = new Set();

    while (collected.length < need && kpOffset < offset + 500) {
      const idRows = await sequelize.query(
        `SELECT user_id FROM kopartner_profiles
         WHERE profile_activated = 1 AND membership_paid = 1
         ORDER BY ${orderCol} DESC, user_id ASC
         LIMIT :batch OFFSET :kpOffset`,
        {
          replacements: { batch: batchSize, kpOffset },
          type: QueryTypes.SELECT,
        }
      );
      if (!idRows.length) break;

      const ids = idRows.map((r) => r.user_id).filter((id) => !seen.has(id));
      ids.forEach((id) => seen.add(id));
      if (!ids.length) {
        kpOffset += batchSize;
        continue;
      }

      const details = await sequelize.query(
        `SELECT
          u.id,
          p.name,
          p.city,
          p.pincode,
          p.profile_photo,
          p.bio,
          kp.rating,
          kp.total_reviews,
          kp.is_online
        FROM users u
        INNER JOIN profiles p ON p.user_id = u.id AND p.profile_completed = 1
        INNER JOIN kopartner_profiles kp ON kp.user_id = u.id
          AND kp.profile_activated = 1 AND kp.membership_paid = 1
        WHERE u.id IN (:ids)
          AND u.role = 'kopartner' AND u.is_active = 1 AND u.is_deleted = 0
        ORDER BY kp.${orderCol} DESC, kp.user_id ASC`,
        { replacements: { ids }, type: QueryTypes.SELECT }
      );

      for (const row of details) {
        if (collected.length >= need) break;
        collected.push(row);
      }

      kpOffset += batchSize;
      if (idRows.length < batchSize) break;
    }

    return collected;
  }

  /**
   * Get KoPartner details by ID
   */
  async getKoPartnerDetails(user, userId) {
    const userRecord = await User.findOne({
      where: {
        id: userId,
        role: 'kopartner',
        is_active: true,
        is_deleted: false,
      },
      include: [
        {
          model: Profile,
          as: 'profile',
          required: true,
        },
        {
          model: KoPartnerProfile,
          as: 'kopartner_profile',
          where: {
            profile_activated: true,
            membership_paid: true,
          },
          required: true,
        },
      ],
    });

    if (!userRecord) {
      throw new NotFoundError('KoPartner not found', 'KOPARTNER_NOT_FOUND');
    }

    // Get recent reviews
    const reviews = await Booking.findAll({
      where: {
        kopartner_id: userId,
        rating: { [Op.ne]: null },
        status: 'completed',
      },
      attributes: ['rating', 'review', 'reviewed_at', 'client_id'],
      include: [
        {
          model: User,
          as: 'client',
          attributes: ['id', 'phone'],
          include: [
            {
              model: Profile,
              as: 'profile',
              attributes: ['name', 'profile_photo'],
            },
          ],
        },
      ],
      order: [['reviewed_at', 'DESC']],
      limit: 5,
    });

    // Get booking stats
    const stats = await this.getKoPartnerStats(userId);

    return {
      id: userRecord.id,
      name: userRecord.profile.name,
      city: userRecord.profile.city,
      pincode: userRecord.profile.pincode,
      profile_photo: userRecord.profile.profile_photo,
      bio: userRecord.profile.bio,
      hobbies: userRecord.profile.hobbies || [],
      services: userRecord.kopartner_profile.services || [],
      availability: userRecord.profile.availability || [],
      rating: Number(userRecord.kopartner_profile.rating || 0),
      total_reviews: userRecord.kopartner_profile.total_reviews || 0,
      is_online: userRecord.kopartner_profile.is_online || false,
      member_since: userRecord.created_at,
      stats,
      recent_reviews: reviews.map((r) => ({
        rating: r.rating,
        review: r.review,
        reviewed_at: r.reviewed_at,
        client_name: r.client?.profile?.name || 'Anonymous',
        client_photo: r.client?.profile?.profile_photo || null,
      })),
    };
  }

  /**
   * Get available services for filtering
   */
  async getAvailableServices() {
    const services = await ServiceCatalog.findAll({
      where: { is_active: true },
      order: [['display_order', 'ASC']],
      attributes: ['key', 'name', 'icon', 'category', 'default_rate'],
    });

    return services;
  }

  /**
   * Get KoPartner availability by ID
   */
  async getKoPartnerAvailability(userId) {
    const profile = await Profile.findOne({
      where: { user_id: userId },
      attributes: ['availability'],
    });

    if (!profile) {
      throw new NotFoundError('KoPartner not found', 'KOPARTNER_NOT_FOUND');
    }

    return {
      user_id: userId,
      availability: profile.availability || [],
    };
  }

  /**
   * Get KoPartner reviews
   */
  async getKoPartnerReviews(userId, query) {
    const { page, pageSize, offset } = getPagination(query, 10);

    const [rows, count] = await Promise.all([
      Booking.findAll({
        where: {
          kopartner_id: userId,
          rating: { [Op.ne]: null },
          status: 'completed',
        },
        include: [
          {
            model: User,
            as: 'client',
            attributes: ['id', 'phone'],
            include: [
              {
                model: Profile,
                as: 'profile',
                attributes: ['name', 'profile_photo'],
              },
            ],
          },
        ],
        order: [['reviewed_at', 'DESC']],
        offset,
        limit: pageSize,
      }),
      Booking.count({
        where: {
          kopartner_id: userId,
          rating: { [Op.ne]: null },
          status: 'completed',
        },
      }),
    ]);

    const reviews = rows.map((r) => ({
      rating: r.rating,
      review: r.review,
      reviewed_at: r.reviewed_at,
      client_name: r.client?.profile?.name || 'Anonymous',
      client_photo: r.client?.profile?.profile_photo || null,
    }));

    const distribution = await this._getRatingDistribution(userId);

    return {
      reviews,
      distribution,
      total: count,
      page,
      page_size: pageSize,
    };
  }

  /**
   * Suggest KoPartners based on location
   */
  async suggestKoPartners(user, query) {
    const limit = Math.min(Number(query.limit || 10), 20);

    const userProfile = await Profile.findOne({
      where: { user_id: user.id },
      attributes: ['city', 'pincode'],
    });

    const city = query.city || userProfile?.city;

    if (!city) {
      return this.getPopularKoPartners(user, { limit });
    }

    const kopartners = await User.findAll({
      where: {
        role: 'kopartner',
        is_active: true,
        is_deleted: false,
      },
      include: [
        {
          model: Profile,
          as: 'profile',
          where: {
            profile_completed: true,
            city: { [Op.like]: `%${city}%` },
          },
          required: true,
        },
        {
          model: KoPartnerProfile,
          as: 'kopartner_profile',
          where: {
            profile_activated: true,
            membership_paid: true,
          },
          required: true,
        },
      ],
      order: [
        [{ model: KoPartnerProfile, as: 'kopartner_profile' }, 'rating', 'DESC'],
      ],
      limit,
    });

    return kopartners.map((u) => ({
      id: u.id,
      name: u.profile.name,
      city: u.profile.city,
      profile_photo: u.profile.profile_photo,
      rating: Number(u.kopartner_profile.rating || 0),
      total_reviews: u.kopartner_profile.total_reviews || 0,
      services: u.kopartner_profile.services || [],
    }));
  }

  /**
   * Get popular KoPartners
   */
  async getPopularKoPartners(user, query) {
    const limit = Math.min(Number(query.limit || 10), 20);

    const kopartners = await User.findAll({
      where: {
        role: 'kopartner',
        is_active: true,
        is_deleted: false,
      },
      include: [
        {
          model: Profile,
          as: 'profile',
          where: { profile_completed: true },
          required: true,
        },
        {
          model: KoPartnerProfile,
          as: 'kopartner_profile',
          where: {
            profile_activated: true,
            membership_paid: true,
          },
          required: true,
        },
      ],
      order: [
        [{ model: KoPartnerProfile, as: 'kopartner_profile' }, 'total_reviews', 'DESC'],
        [{ model: KoPartnerProfile, as: 'kopartner_profile' }, 'rating', 'DESC'],
      ],
      limit,
    });

    return kopartners.map((u) => ({
      id: u.id,
      name: u.profile.name,
      city: u.profile.city,
      profile_photo: u.profile.profile_photo,
      rating: Number(u.kopartner_profile.rating || 0),
      total_reviews: u.kopartner_profile.total_reviews || 0,
      services: u.kopartner_profile.services || [],
    }));
  }

  /**
   * Get nearby KoPartners based on pincode
   */
  async getNearbyKoPartners(user, query) {
    const limit = Math.min(Number(query.limit || 10), 20);

    let pincode = query.pincode;
    if (!pincode) {
      const userProfile = await Profile.findOne({
        where: { user_id: user.id },
        attributes: ['pincode'],
      });
      pincode = userProfile?.pincode;
    }

    if (!pincode) {
      return this.getPopularKoPartners(user, { limit });
    }

    const kopartners = await User.findAll({
      where: {
        role: 'kopartner',
        is_active: true,
        is_deleted: false,
      },
      include: [
        {
          model: Profile,
          as: 'profile',
          where: {
            profile_completed: true,
            pincode: pincode,
          },
          required: true,
        },
        {
          model: KoPartnerProfile,
          as: 'kopartner_profile',
          where: {
            profile_activated: true,
            membership_paid: true,
          },
          required: true,
        },
      ],
      order: [
        [{ model: KoPartnerProfile, as: 'kopartner_profile' }, 'rating', 'DESC'],
      ],
      limit,
    });

    return kopartners.map((u) => ({
      id: u.id,
      name: u.profile.name,
      city: u.profile.city,
      pincode: u.profile.pincode,
      profile_photo: u.profile.profile_photo,
      rating: Number(u.kopartner_profile.rating || 0),
      total_reviews: u.kopartner_profile.total_reviews || 0,
      services: u.kopartner_profile.services || [],
    }));
  }

  /**
   * Get KoPartner statistics
   */
  async getKoPartnerStats(userId) {
    const [
      totalBookings,
      completedBookings,
      pendingBookings,
      acceptedBookings,
      rejectedBookings,
      totalEarnings,
      averageRating,
    ] = await Promise.all([
      Booking.count({ where: { kopartner_id: userId } }),
      Booking.count({ where: { kopartner_id: userId, status: 'completed' } }),
      Booking.count({ where: { kopartner_id: userId, status: 'pending' } }),
      Booking.count({ where: { kopartner_id: userId, status: 'accepted' } }),
      Booking.count({ where: { kopartner_id: userId, status: 'rejected' } }),
      Booking.sum('payout_amount', {
        where: {
          kopartner_id: userId,
          status: 'completed',
          payout_done: true,
        },
      }),
      Booking.findOne({
        where: {
          kopartner_id: userId,
          rating: { [Op.ne]: null },
        },
        attributes: [
          [sequelize.fn('AVG', sequelize.col('rating')), 'avg'],
        ],
        raw: true,
      }),
    ]);

    // ✅ FIX: MySQL ke liye DATE_FORMAT use karein (DATE_TRUNC PostgreSQL syntax hai)
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const monthlyBookings = await Booking.findAll({
      where: {
        kopartner_id: userId,
        created_at: { [Op.gte]: sixMonthsAgo },
      },
      attributes: [
        [sequelize.fn('DATE_FORMAT', sequelize.col('created_at'), '%Y-%m'), 'month'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      ],
      group: [sequelize.fn('DATE_FORMAT', sequelize.col('created_at'), '%Y-%m')],
      order: [[sequelize.fn('DATE_FORMAT', sequelize.col('created_at'), '%Y-%m'), 'ASC']],
      raw: true,
    });

    return {
      total_bookings: totalBookings,
      completed_bookings: completedBookings,
      pending_bookings: pendingBookings,
      accepted_bookings: acceptedBookings,
      rejected_bookings: rejectedBookings,
      total_earnings: Number(totalEarnings || 0),
      average_rating: Number(averageRating?.avg || 0),
      monthly_bookings: monthlyBookings.map((m) => ({
        month: m.month,
        count: Number(m.count),
      })),
      completion_rate: totalBookings > 0
        ? Math.round((completedBookings / totalBookings) * 100)
        : 0,
    };
  }

  /**
   * Search KoPartners by service category
   */
  async searchByService(user, serviceKey, query) {
    await this._checkSearchEligibility(user);

    const { page, pageSize, offset } = getPagination(query, 20);

    const kpWhere = {
      profile_activated: true,
      membership_paid: true,
      [Op.and]: [
        sequelize.where(
          sequelize.fn(
            'JSON_SEARCH',
            sequelize.col('services'),
            'one',
            serviceKey,
            null,
            '$[*].service_key'
          ),
          { [Op.ne]: null }
        ),
      ],
    };

    const [rows, count] = await Promise.all([
      User.findAll({
        where: {
          role: 'kopartner',
          is_active: true,
          is_deleted: false,
        },
        include: [
          {
            model: Profile,
            as: 'profile',
            where: { profile_completed: true },
            required: true,
          },
          {
            model: KoPartnerProfile,
            as: 'kopartner_profile',
            where: kpWhere,
            required: true,
          },
        ],
        order: [[{ model: KoPartnerProfile, as: 'kopartner_profile' }, 'rating', 'DESC']],
        offset,
        limit: pageSize,
      }),
      User.count({
        where: {
          role: 'kopartner',
          is_active: true,
          is_deleted: false,
        },
        include: [
          {
            model: Profile,
            as: 'profile',
            where: { profile_completed: true },
            required: true,
            attributes: [],
          },
          {
            model: KoPartnerProfile,
            as: 'kopartner_profile',
            where: kpWhere,
            required: true,
            attributes: [],
          },
        ],
        distinct: true,
      }),
    ]);

    const kopartners = rows.map((u) => ({
      id: u.id,
      name: u.profile.name,
      city: u.profile.city,
      pincode: u.profile.pincode,
      profile_photo: u.profile.profile_photo,
      bio: u.profile.bio,
      rating: Number(u.kopartner_profile.rating || 0),
      total_reviews: u.kopartner_profile.total_reviews || 0,
      is_online: u.kopartner_profile.is_online || false,
    }));

    return {
      kopartners,
      total: count,
      page,
      page_size: pageSize,
    };
  }

  /**
   * Check if KoPartner is available for booking
   */
  async checkAvailability(userId, date, time) {
    const profile = await Profile.findOne({
      where: { user_id: userId },
      attributes: ['availability'],
    });

    if (!profile) {
      throw new NotFoundError('KoPartner not found', 'KOPARTNER_NOT_FOUND');
    }

    const availability = profile.availability || [];
    const dayOfWeek = new Date(date).toLocaleString('en-US', { weekday: 'long' });

    const daySlot = availability.find((slot) => slot.day === dayOfWeek);

    if (!daySlot || !daySlot.enabled) {
      return {
        available: false,
        message: `Not available on ${dayOfWeek}`,
        day: dayOfWeek,
        day_slot: null,
      };
    }

    const requestedTime = time;
    const startTime = daySlot.start;
    const endTime = daySlot.end;

    const isWithinHours = requestedTime >= startTime && requestedTime <= endTime;

    const existingBooking = await Booking.findOne({
      where: {
        kopartner_id: userId,
        preferred_date: date,
        preferred_time: time,
        status: {
          [Op.in]: ['pending', 'accepted'],
        },
      },
    });

    return {
      available: isWithinHours && !existingBooking,
      message: isWithinHours
        ? existingBooking
          ? 'Already booked at this time'
          : 'Available for booking'
        : `Working hours are ${startTime} - ${endTime}`,
      day: dayOfWeek,
      day_slot: daySlot,
      existing_booking: existingBooking ? true : false,
      working_hours: {
        start: startTime,
        end: endTime,
      },
    };
  }

  /**
   * Check if user is eligible to search
   */
  async _checkSearchEligibility(user) {
    if (user.role === 'kopartner') {
      const kpSelf = await KoPartnerProfile.findOne({
        where: { user_id: user.id },
      });
      if (!kpSelf?.membership_paid) {
        throw new ForbiddenError(
          'Pay your membership first to search KoPartners',
          'MEMBERSHIP_REQUIRED'
        );
      }
    } else {
      const [creditStats] = await sequelize.query(
        `SELECT
          COUNT(*) AS total_credits,
          SUM(CASE WHEN reference_id IS NULL THEN 1 ELSE 0 END) AS unused_credits
         FROM transactions
         WHERE user_id = :userId AND type = 'booking' AND status = 'success'`,
        { replacements: { userId: user.id }, type: QueryTypes.SELECT }
      );

      const totalCredits = Number(creditStats?.total_credits || 0);
      const unusedCredits = Number(creditStats?.unused_credits || 0);

      if (unusedCredits > 0) return;

      if (totalCredits > 0) {
        throw new ForbiddenError(
          'All your service credits have been used. Please purchase a new one.',
          'SERVICE_CREDIT_EXHAUSTED'
        );
      }

      throw new ForbiddenError(
        'Pay for a service first to search KoPartners',
        'SERVICE_PAYMENT_REQUIRED'
      );
    }
  }

  /**
   * Get rating distribution for a KoPartner
   */
  async _getRatingDistribution(userId) {
    const distribution = {
      1: 0,
      2: 0,
      3: 0,
      4: 0,
      5: 0,
    };

    const ratingRows = await Booking.findAll({
      where: {
        kopartner_id: userId,
        rating: { [Op.ne]: null },
        status: 'completed',
      },
      attributes: [
        'rating',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      ],
      group: ['rating'],
      raw: true,
    });

    for (const row of ratingRows) {
      const rating = Number(row.rating);
      const count = Number(row.count || 0);
      if (distribution[rating] !== undefined) {
        distribution[rating] = count;
      }
    }

    const total = Object.values(distribution).reduce((sum, val) => sum + val, 0);

    return {
      distribution,
      total,
      percentages: {
        1: total > 0 ? Math.round((distribution[1] / total) * 100) : 0,
        2: total > 0 ? Math.round((distribution[2] / total) * 100) : 0,
        3: total > 0 ? Math.round((distribution[3] / total) * 100) : 0,
        4: total > 0 ? Math.round((distribution[4] / total) * 100) : 0,
        5: total > 0 ? Math.round((distribution[5] / total) * 100) : 0,
      },
    };
  }
}

module.exports = new SearchService();