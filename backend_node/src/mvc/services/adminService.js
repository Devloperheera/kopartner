/**
 * Admin Service - Admin business logic
 */

const { Op, QueryTypes } = require('sequelize');
const { settings } = require('../config');
const { sequelize } = require('../../db');
const {
  User,
  Profile,
  KoPartnerProfile,
  Booking,
  Transaction,
  Membership,
  MembershipPlan,
  Notification,
  OTPRecord,
  RefreshToken,
  UserDocument,
  Admin,
} = require('../../models');
const {
  assertStrongPassword,
  hashPassword,
  verifyPassword,
  createAccessToken,
  hashToken,
} = require('../utils/security');
const { stringify } = require('csv-stringify/sync');
const {
  normalizePhone,
  addDays,
  addHours,
  addMinutes,
  randomOtp,
  sendNotification,
  findAdminSearchUserIds,
} = require('../utils/helpers');
const { generatePresignedUrl } = require('../utils/s3');
const { sendAdminOtpEmail } = require('../utils/email');
const paymentService = require('./paymentService');
const {
  AppError,
  BadRequestError,
  NotFoundError,
  UnauthorizedError,
} = require('../errors');

const STATE_CITIES = {
  delhi: ['Delhi', 'Delhi NCR', 'New Delhi', 'Noida', 'Gurgaon', 'Gurugram', 'Faridabad', 'Ghaziabad'],
  'uttar pradesh': ['Noida', 'Lucknow', 'Greater Noida', 'Ghaziabad', 'Kanpur', 'Varanasi', 'Agra'],
  haryana: ['Gurgaon', 'Gurugram', 'Faridabad', 'Panchkula', 'Ambala', 'Karnal'],
  maharashtra: ['Mumbai', 'Pune', 'Nashik', 'Nagpur', 'Thane', 'Navi Mumbai', 'Aurangabad'],
  karnataka: ['Bangalore', 'Bengaluru', 'Mysore', 'Mangalore', 'Hubli'],
  telangana: ['Hyderabad', 'Secunderabad', 'Warangal'],
  'tamil nadu': ['Chennai', 'Coimbatore', 'Madurai', 'Salem'],
  'west bengal': ['Kolkata', 'Howrah', 'Durgapur', 'Siliguri'],
  gujarat: ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot'],
  rajasthan: ['Jaipur', 'Udaipur', 'Jodhpur', 'Kota', 'Ajmer'],
  chandigarh: ['Chandigarh', 'Mohali', 'Panchkula', 'Zirakpur'],
  'madhya pradesh': ['Indore', 'Bhopal', 'Gwalior', 'Jabalpur'],
  kerala: ['Kochi', 'Cochin', 'Thiruvananthapuram', 'Kozhikode', 'Thrissur'],
  uttarakhand: ['Dehradun', 'Haridwar', 'Rishikesh', 'Nainital'],
  punjab: ['Chandigarh', 'Ludhiana', 'Amritsar', 'Mohali', 'Jalandhar'],
};

let dashboardStatsCache = { data: null, expiresAt: 0 };
let loginStatsCache = { data: null, expiresAt: 0 };
const adminBookingsCountCache = new Map();
const adminBookingsListCache = new Map();
const ADMIN_BOOKINGS_COUNT_TTL_MS = 30000;
const ADMIN_BOOKINGS_LIST_TTL_MS = 15000;
const ADMIN_BOOKINGS_CACHE_MAX = 80;

function adminBookingsCountCacheKey(where) {
  return JSON.stringify(where, (_, v) => (v instanceof Date ? v.toISOString() : v));
}

function adminBookingsListCacheKey(query, page, pageSize) {
  return JSON.stringify({
    page,
    pageSize,
    status: query.status || '',
    payout_done: query.payout_done ?? '',
    search: query.search || '',
    start_date: query.start_date || query.from || '',
    end_date: query.end_date || query.to || '',
    client_id: query.client_id || '',
    kopartner_id: query.kopartner_id || '',
  });
}

function trimAdminBookingsListCache() {
  if (adminBookingsListCache.size <= ADMIN_BOOKINGS_CACHE_MAX) return;
  const oldest = [...adminBookingsListCache.entries()]
    .sort((a, b) => a[1].expiresAt - b[1].expiresAt)
    .slice(0, adminBookingsListCache.size - ADMIN_BOOKINGS_CACHE_MAX);
  for (const [key] of oldest) adminBookingsListCache.delete(key);
}

function clearAdminBookingsCaches() {
  adminBookingsListCache.clear();
  adminBookingsCountCache.clear();
}

function parseSelectedServices(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function roundMoney(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function sumServiceRates(services) {
  if (!services?.length) return 0;
  return services.reduce((sum, s) => sum + Number(s.rate || 0), 0);
}

function resolveTransactionBaseAmount(t) {
  let pd = t.provider_data;
  if (typeof pd === 'string') {
    try { pd = JSON.parse(pd); } catch { pd = {}; }
  }
  pd = pd || {};
  if (pd.base_amount != null) return roundMoney(Number(pd.base_amount));
  const fromPdServices = sumServiceRates(pd.services);
  if (fromPdServices > 0) return fromPdServices;
  if (t.amount != null) return roundMoney(Number(t.amount) / 1.18);
  return 0;
}

function mapAdminBookingRow(b, paymentMap, transactionBaseMap, discountMap) {
  const services = parseSelectedServices(b.selected_services);
  let serviceName = null;
  if (services.length > 0) {
    serviceName = services
      .map((s) => s.name || s.service_key || s.key || null)
      .filter((name) => name && name !== 'Service' && name !== 'null')
      .join(', ');
  }

  let amount = sumServiceRates(services);
  if (amount === 0) {
    amount = Number(b.amount_without_gst || 0);
  }
  if (amount === 0 && Number(b.amount) > 0 && Number(b.gst) > 0) {
    amount = Number(b.amount);
  }
  if (amount === 0 && Number(b.amount) > 0) {
    amount = roundMoney(Number(b.amount) / 1.18);
  }
  if (amount === 0 && transactionBaseMap[b.id]) {
    amount = Number(transactionBaseMap[b.id] || 0);
  }

  amount = roundMoney(amount);
  const gst = amount > 0 ? roundMoney(amount * 0.18) : 0;
  const commission = amount > 0 ? roundMoney(amount * 0.20) : 0;
  const totalAmount = roundMoney(amount + gst);

  const hours = services.reduce((sum, s) => sum + Number(s.duration || 1), 0);

  return {
    id: b.id,
    client_id: b.client_id || null,
    kopartner_id: b.kopartner_id || null,
    service: serviceName || null,
    hirer: {
      id: b.client_id || null,
      name: b.client_name || null,
      phone: b.client_phone || null,
      email: b.client_email || null,
      city: b.client_city || null,
      profile_photo: b.client_photo || null,
    },
    provider: {
      id: b.kopartner_id || null,
      name: b.kp_name || null,
      phone: b.kp_phone || null,
      email: b.kp_email || null,
      city: b.kp_city || null,
      profile_photo: b.kp_photo || null,
    },
    date: b.preferred_date,
    time: b.preferred_time,
    hours,
    amount,
    gst,
    commission,
    total_amount: totalAmount,
    discount_percent: discountMap[b.id]?.discount_percent || null,
    discount_amount: discountMap[b.id]?.discount_amount || null,
    original_amount: discountMap[b.id]?.original_amount || null,
    rebook_from_booking_id: discountMap[b.id]?.rebook_from_booking_id || null,
    status: b.status,
    payment_status: paymentMap[b.id] || null,
    payout_done: Boolean(b.payout_done),
    created_at: b.created_at,
    accepted_at: b.accepted_at,
    started_at: b.started_at || null,
    completed_at: b.completed_at,
    otp_verified: Boolean(b.started_at) || b.status === 'in_progress',
    service_started: Boolean(b.started_at) || b.status === 'in_progress',
    auto_completed: Boolean(b.auto_completed),
  };
}
let loginTotalsCache = { data: null, expiresAt: 0 };
const DASHBOARD_STATS_CACHE_MS = 3 * 60 * 1000;
const LOGIN_STATS_CACHE_MS = 3 * 60 * 1000;
const LOGIN_TOTALS_CACHE_MS = 10 * 60 * 1000;

const HAS_FCM_SQL = `(fcm_token IS NOT NULL AND fcm_token <> '')`;
const NO_FCM_SQL = `(fcm_token IS NULL OR fcm_token = '')`;

function buildLoginStatsBlock(row) {
  const web = Number(row?.web || 0);
  const app = Number(row?.app || 0);
  return { web, app, total: web + app };
}

function toLocalDateKey(value) {
  if (!value) return '';
  if (typeof value === 'string') return value.slice(0, 10);
  const d = new Date(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function fillDailyLoginChart(rows) {
  const byDate = new Map(
    (rows || []).map((row) => {
      const key = toLocalDateKey(row.date);
      return [key, { date: key, web: Number(row.web || 0), app: Number(row.app || 0) }];
    })
  );
  const days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = toLocalDateKey(d);
    days.push(byDate.get(key) || { date: key, web: 0, app: 0 });
  }
  return days;
}

class AdminService {
  // ---------- AUTH ----------
  
  async login(data) {
    if (!data || !data.username) {
      throw new BadRequestError('Username/email/phone is required', 'USERNAME_REQUIRED');
    }

    const identifier = data.username.trim();
    const isPhone = /^[0-9]{10}$/.test(identifier) || /^[0-9]{11,15}$/.test(identifier);
    const isEmail = identifier.includes('@') && identifier.includes('.');

    let admin = null;

    if (isEmail) {
      admin = await Admin.findOne({
        where: {
          email: identifier,
          is_active: true,
        },
      });
    } else if (isPhone) {
      const normalizedPhone = normalizePhone(identifier);
      admin = await Admin.findOne({
        where: {
          phone: normalizedPhone,
          is_active: true,
        },
      });
    } else {
      admin = await Admin.findOne({
        where: {
          [Op.or]: [
            { email: identifier },
            { phone: identifier },
          ],
          is_active: true,
        },
      });
    }

    if (!admin) {
      throw new UnauthorizedError('Invalid credentials');
    }

    if (data.password) {
      const isValid = await verifyPassword(data.password, admin.hashed_password);
      if (!isValid) {
        throw new UnauthorizedError('Invalid credentials');
      }
    } else if (data.otp) {
      const identifier = admin.email || admin.phone;
      const purpose = admin.email ? 'admin_login_email' : 'admin_login_phone';
      
      const otpRecord = await OTPRecord.findOne({
        where: {
          identifier: identifier,
          otp_code: data.otp,
          purpose: purpose,
          is_used: false,
          expires_at: { [Op.gt]: new Date() },
        },
        order: [['created_at', 'DESC']],
      });

      if (!otpRecord) {
        throw new UnauthorizedError('Invalid or expired OTP');
      }

      await otpRecord.update({ is_used: true });
    } else {
      throw new BadRequestError('Password or OTP is required', 'AUTH_METHOD_REQUIRED');
    }

    await admin.update({ last_login: new Date() });
    const accessToken = createAccessToken(admin.id, 'admin', '24h');

    return {
      access_token: accessToken,
      token_type: 'bearer',
      admin: {
        id: admin.id,
        username: admin.username,
        email: admin.email,
        phone: admin.phone,
      },
    };
  }

  async sendLoginOtp(data) {
    if (!data || !data.identifier) {
      throw new BadRequestError('Email or phone is required', 'IDENTIFIER_REQUIRED');
    }

    const identifier = data.identifier.trim();
    const isEmail = identifier.includes('@') && identifier.includes('.');
    const isPhone = /^[0-9]{10}$/.test(identifier) || /^[0-9]{11,15}$/.test(identifier);

    let admin = null;

    if (isEmail) {
      admin = await Admin.findOne({
        where: { email: identifier, is_active: true },
      });
    } else if (isPhone) {
      const normalizedPhone = normalizePhone(identifier);
      admin = await Admin.findOne({
        where: { phone: normalizedPhone, is_active: true },
      });
    }

    if (!admin) {
      return { message: 'If account exists, OTP has been sent' };
    }

    const recentOtp = await OTPRecord.findOne({
      where: {
        identifier: identifier,
        purpose: admin.email ? 'admin_login_email' : 'admin_login_phone',
        created_at: { [Op.gt]: new Date(Date.now() - 60 * 1000) },
      },
    });

    if (recentOtp) {
      throw new AppError(429, 'Please wait 60 seconds before requesting another OTP', 'OTP_RATE_LIMIT');
    }

    const otp = randomOtp();
    const expiresAt = addMinutes(new Date(), 10);

    await OTPRecord.create({
      user_id: admin.id,
      identifier: identifier,
      otp_code: otp,
      purpose: admin.email ? 'admin_login_email' : 'admin_login_phone',
      expires_at: expiresAt,
    });

    console.log(`[Admin] Login OTP for ${identifier}: ${otp}`);

    return { expires_in_seconds: 600 };
  }

  async forgotPassword(data) {
    if (!data || !data.email) {
      throw new BadRequestError('Email is required', 'EMAIL_REQUIRED');
    }

    const admin = await Admin.findOne({
      where: { email: data.email, is_active: true },
    });

    if (!admin) {
      return;
    }

    if (admin.reset_otp_expires && new Date(admin.reset_otp_expires) > new Date()) {
      const timeLeft = Math.ceil((new Date(admin.reset_otp_expires) - new Date()) / 60000);
      if (timeLeft > 5) {
        throw new AppError(429, `Please wait ${timeLeft} minutes before requesting another OTP.`, 'OTP_RATE_LIMIT');
      }
    }

    const otp = randomOtp();
    const expiresAt = addMinutes(new Date(), 10);

    await admin.update({
      reset_otp: otp,
      reset_otp_expires: expiresAt,
      reset_otp_attempts: 0,
    });

    const mail = await sendAdminOtpEmail(admin.email, otp);
    if (!mail?.success) console.warn('[Admin] Password reset email failed:', mail?.error);

    return { expires_in_seconds: 600 };
  }

  async verifyOtp(data) {
    if (!data || !data.email) {
      throw new BadRequestError('Email is required', 'EMAIL_REQUIRED');
    }

    const admin = await Admin.findOne({
      where: { email: data.email, is_active: true },
    });

    if (!admin) {
      throw new BadRequestError('Invalid email or OTP', 'INVALID_EMAIL');
    }

    if (!admin.reset_otp || !admin.reset_otp_expires) {
      throw new BadRequestError('No OTP request found', 'OTP_NOT_FOUND');
    }

    if (new Date(admin.reset_otp_expires) < new Date()) {
      throw new BadRequestError('OTP has expired', 'OTP_EXPIRED');
    }

    if (admin.reset_otp_attempts >= 5) {
      throw new BadRequestError('Too many failed attempts', 'OTP_MAX_ATTEMPTS');
    }

    if (data.otp !== admin.reset_otp) {
      await admin.increment('reset_otp_attempts');
      throw new BadRequestError('Invalid OTP', 'OTP_INVALID');
    }

    await admin.update({ reset_otp_attempts: 0 });
    const resetToken = createAccessToken(admin.id, 'admin_reset', '15m');

    return {
      reset_token: resetToken,
      message: 'OTP verified successfully. You can now reset your password.',
    };
  }

  async resetPassword(data) {
    if (!data || !data.email) {
      throw new BadRequestError('Email is required', 'EMAIL_REQUIRED');
    }

    const admin = await Admin.findOne({
      where: { email: data.email, is_active: true },
    });

    if (!admin) {
      throw new BadRequestError('Invalid request', 'INVALID_REQUEST');
    }

    if (!admin.reset_otp || !admin.reset_otp_expires) {
      throw new BadRequestError('No OTP request found', 'OTP_NOT_FOUND');
    }

    if (new Date(admin.reset_otp_expires) < new Date()) {
      throw new BadRequestError('OTP has expired', 'OTP_EXPIRED');
    }

    if (admin.reset_otp_attempts >= 5) {
      throw new BadRequestError('Too many failed attempts', 'OTP_MAX_ATTEMPTS');
    }

    if (data.otp !== admin.reset_otp) {
      await admin.increment('reset_otp_attempts');
      throw new BadRequestError('Invalid OTP', 'OTP_INVALID');
    }

    assertStrongPassword(data.new_password);
    await admin.update({
      hashed_password: hashPassword(data.new_password),
      must_change_password: false,
      password_changed_at: new Date(),
      reset_otp: null,
      reset_otp_expires: null,
      reset_otp_attempts: 0,
    });
  }

  // ---------- DASHBOARD ----------
  async getStats() {
    const now = Date.now();
    if (dashboardStatsCache.data && dashboardStatsCache.expiresAt > now) {
      return dashboardStatsCache.data;
    }

    try {
      const [userRows, extraRows, statusRows] = await Promise.all([
      sequelize.query(
        `SELECT
           (SELECT COUNT(*) FROM users WHERE is_deleted = 0) AS total_users,
           (SELECT COUNT(*) FROM users WHERE is_deleted = 0 AND role = 'kopartner') AS total_kopartners,
           (SELECT COUNT(*) FROM users WHERE is_deleted = 0 AND created_at >= CURDATE()) AS users_registered_today,
           (SELECT COUNT(*) FROM users WHERE is_deleted = 0 AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)) AS users_registered_this_week`,
        { type: sequelize.QueryTypes.SELECT }
      ),
      sequelize.query(
        `SELECT
           (SELECT COUNT(*) FROM kopartner_profiles WHERE profile_activated = 1 AND membership_paid = 1) AS active_kopartners,
           (SELECT COUNT(*) FROM bookings) AS total_bookings,
           (SELECT COUNT(*) FROM memberships WHERE is_active = 1) AS active_memberships,
           (SELECT COALESCE(SUM(amount), 0) FROM transactions WHERE status = 'success') AS total_revenue,
           (SELECT COUNT(*) FROM kopartner_profiles WHERE membership_paid = 1) AS paid_kopartners,
           (SELECT COUNT(*) FROM kopartner_profiles WHERE membership_paid = 0) AS unpaid_kopartners,
           (SELECT COUNT(*)
              FROM memberships
             WHERE is_active = 1
               AND expires_at IS NOT NULL
               AND expires_at > NOW()
               AND expires_at <= DATE_ADD(NOW(), INTERVAL 30 DAY)) AS expiring_in_30_days`,
        { type: sequelize.QueryTypes.SELECT }
      ),
      sequelize.query(
        `SELECT status, COUNT(*) AS count FROM bookings GROUP BY status`,
        { type: sequelize.QueryTypes.SELECT }
      ),
    ]);

    const users = userRows[0] || {};
    const extra = extraRows[0] || {};
    const bookingsByStatus = Object.fromEntries(
      (statusRows || []).map((row) => [row.status, Number(row.count)])
    );

    const result = {
      total_users: Number(users.total_users || 0),
      total_kopartners: Number(users.total_kopartners || 0),
      active_kopartners: Number(extra.active_kopartners || 0),
      total_bookings: Number(extra.total_bookings || 0),
      bookings_by_status: bookingsByStatus,
      total_revenue: Number(extra.total_revenue || 0),
      active_memberships: Number(extra.active_memberships || 0),
      paid_kopartners: Number(extra.paid_kopartners || 0),
      unpaid_kopartners: Number(extra.unpaid_kopartners || 0),
      expiring_in_30_days: Number(extra.expiring_in_30_days || 0),
      users_registered_today: Number(users.users_registered_today || 0),
      users_registered_this_week: Number(users.users_registered_this_week || 0),
    };

    dashboardStatsCache = {
      data: result,
      expiresAt: Date.now() + DASHBOARD_STATS_CACHE_MS,
    };
    return result;
    } catch (error) {
      if (dashboardStatsCache.data) {
        console.warn('[getStats] refresh failed, serving cached stats:', error.message);
        return dashboardStatsCache.data;
      }
      throw error;
    }
  }

  async getLoginStats() {
    const now = Date.now();
    if (loginStatsCache.data && loginStatsCache.expiresAt > now) {
      return loginStatsCache.data;
    }

    const dailyRows = await sequelize.query(
      `SELECT
         DATE(last_login) AS date,
         SUM(${HAS_FCM_SQL}) AS app,
         SUM(${NO_FCM_SQL}) AS web
       FROM users
       WHERE is_deleted = 0
         AND last_login >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
       GROUP BY DATE(last_login)
       ORDER BY date ASC`,
      { type: sequelize.QueryTypes.SELECT }
    );

    const dailyChart = fillDailyLoginChart(dailyRows);
    const todayKey = toLocalDateKey(new Date());
    const todayRow = dailyChart.find((row) => row.date === todayKey) || { web: 0, app: 0 };
    const weekRow = dailyChart.reduce(
      (acc, row) => ({ web: acc.web + row.web, app: acc.app + row.app }),
      { web: 0, app: 0 }
    );

    const result = {
      today: buildLoginStatsBlock(todayRow),
      week: buildLoginStatsBlock(weekRow),
      daily_chart: dailyChart,
    };

    loginStatsCache = {
      data: result,
      expiresAt: Date.now() + LOGIN_STATS_CACHE_MS,
    };
    return result;
  }

  async getLoginTotals() {
    const now = Date.now();
    if (loginTotalsCache.data && loginTotalsCache.expiresAt > now) {
      return loginTotalsCache.data;
    }

    const [appRow, webRow] = await Promise.all([
      sequelize.query(
        `SELECT COUNT(*) AS count
         FROM users
         WHERE is_deleted = 0
           AND last_login IS NOT NULL
           AND ${HAS_FCM_SQL}`,
        { type: sequelize.QueryTypes.SELECT }
      ),
      sequelize.query(
        `SELECT COUNT(*) AS count
         FROM users
         WHERE is_deleted = 0
           AND last_login IS NOT NULL
           AND ${NO_FCM_SQL}`,
        { type: sequelize.QueryTypes.SELECT }
      ),
    ]);

    const result = buildLoginStatsBlock({
      app: appRow[0]?.count,
      web: webRow[0]?.count,
    });

    loginTotalsCache = {
      data: result,
      expiresAt: Date.now() + LOGIN_TOTALS_CACHE_MS,
    };
    return result;
  }

  // ---------- USER MANAGEMENT ----------
  async getUsers(query) {
    const page = Math.max(Number(query.page || 1), 1);
    const pageSize = Math.min(Math.max(Number(query.page_size || 25), 1), 100);
    const offset = (page - 1) * pageSize;

    const userWhere = { is_deleted: false };
    if (query.role) userWhere.role = query.role;
    if (query.is_active !== undefined && String(query.is_active) !== '') {
      userWhere.is_active = String(query.is_active) === 'true';
    }

    const startDate = query.start_date || query.from;
    const endDate = query.end_date || query.to;
    if (startDate || endDate) {
      userWhere.created_at = {};
      if (startDate) userWhere.created_at[Op.gte] = new Date(startDate);
      if (endDate) userWhere.created_at[Op.lte] = new Date(`${endDate}T23:59:59`);
    }

    const andFilters = [];
    if (query.country) {
      const country = query.country.trim();
      if (country) {
        andFilters.push({
          [Op.or]: [
            { country_name: { [Op.like]: `%${country}%` } },
            { country_code: { [Op.like]: `%${country}%` } },
          ],
        });
      }
    }

    const profileAnd = [];
    if (query.city) {
      const city = query.city.trim();
      if (city) profileAnd.push({ city: { [Op.like]: `%${city}%` } });
    }
    if (query.state) {
      const state = query.state.trim();
      if (state) {
        const mapped = STATE_CITIES[state.toLowerCase()] || [];
        const stateOr = [{ city: { [Op.like]: `%${state}%` } }];
        if (mapped.length) stateOr.push({ city: { [Op.in]: mapped } });
        profileAnd.push({ [Op.or]: stateOr });
      }
    }
    const profileWhere = profileAnd.length ? { [Op.and]: profileAnd } : null;
    const needsProfileFilter = Boolean(profileWhere);

    const searchVal = (query.search || '').trim();
    if (searchVal) {
      let phone = searchVal.replace(/[ -]/g, '');
      if (phone.startsWith('+')) phone = phone.slice(1);
      if (phone.startsWith('91') && phone.length === 12) phone = phone.slice(2);

      const digitsOnly = /^\d{6,}$/.test(phone);
      const looksEmail = searchVal.includes('@');

      if (digitsOnly) {
        andFilters.push({ phone: { [Op.like]: `${phone}%` } });
      } else if (looksEmail) {
        andFilters.push({ email: { [Op.like]: `%${searchVal}%` } });
      } else {
        const userIds = await findAdminSearchUserIds(searchVal);
        if (userIds.length === 0) {
          return { users: [], total: 0, page, pageSize };
        }
        andFilters.push({ id: { [Op.in]: userIds } });
      }
    }

    if (andFilters.length) userWhere[Op.and] = andFilters;

    const include = [
      {
        model: Profile,
        as: 'profile',
        required: needsProfileFilter,
        where: profileWhere || undefined,
        attributes: ['name', 'city', 'pincode', 'profile_photo', 'profile_completed', 'gender'],
      },
      {
        model: KoPartnerProfile,
        as: 'kopartner_profile',
        required: false,
        attributes: ['membership_paid', 'profile_activated', 'rating', 'total_reviews'],
      },
    ];

    const countInclude = needsProfileFilter
      ? [{
          model: Profile,
          as: 'profile',
          required: true,
          where: profileWhere || undefined,
          attributes: [],
        }]
      : [];

    const [rows, count] = await Promise.all([
      User.findAll({
        where: userWhere,
        include,
        attributes: ['id', 'phone', 'email', 'role', 'is_active', 'created_at', 'country_code', 'country_name'],
        order: [['created_at', 'DESC']],
        limit: pageSize,
        offset,
      }),
      User.count({
        where: userWhere,
        include: countInclude,
        distinct: Boolean(countInclude.length),
      }),
    ]);

    const userIds = rows.map((u) => u.id);
    const earningsData = userIds.length > 0
      ? await Booking.findAll({
          where: {
            kopartner_id: { [Op.in]: userIds },
            status: 'completed',
          },
          attributes: ['kopartner_id', [sequelize.fn('SUM', sequelize.col('payout_amount')), 'total']],
          group: ['kopartner_id'],
          raw: true,
        })
      : [];
    const earningsMap = {};
    for (const e of earningsData) {
      earningsMap[e.kopartner_id] = Number(e.total || 0);
    }

    const users = rows.map((u) => {
      const raw = u.toJSON();
      raw.earnings = earningsMap[u.id] || 0;
      raw.membership_active = raw.role === 'client'
        ? true
        : Boolean(raw.kopartner_profile?.membership_paid);
      return raw;
    });

    return { users, total: count, page, pageSize };
  }

  async updateUser(userId, data) {
    const user = await User.findByPk(userId);
    if (!user) throw new NotFoundError('User not found');

    const userUpdates = {};
    const profileUpdates = {};
    for (const key of ['email', 'phone', 'role']) {
      if (data[key] !== undefined) {
        userUpdates[key] = key === 'phone' ? normalizePhone(data[key]) : data[key];
      }
    }
    if (userUpdates.email) userUpdates.is_email_verified = false;
    if (userUpdates.phone) userUpdates.is_phone_verified = false;
    for (const key of ['name', 'city', 'pincode', 'gender']) {
      if (data[key] !== undefined) profileUpdates[key] = data[key];
    }

    await user.update(userUpdates);
    await Profile.update(profileUpdates, { where: { user_id: user.id } });
    if (userUpdates.role === 'kopartner') {
      await KoPartnerProfile.findOrCreate({
        where: { user_id: user.id },
        defaults: { services: [], profile_activated: true },
      });
    }
  }

  async updateUserStatus(userId, data) {
    const [count] = await User.update(
      { is_active: data.is_active },
      { where: { id: userId } }
    );
    if (!count) throw new NotFoundError('User not found');
  }

  async deleteUser(userId) {
    const [count] = await User.update(
      { is_deleted: true, is_active: false },
      { where: { id: userId } }
    );
    if (!count) throw new NotFoundError('User not found');
  }

  async restoreUser(userId) {
    const [count] = await User.update(
      { is_deleted: false, is_active: true },
      { where: { id: userId, is_deleted: true } }
    );
    if (!count) throw new NotFoundError('User not found or not deleted');
  }

  async getFullUser(userId) {
    const user = await User.findByPk(userId, {
      attributes: [
        'id',
        'phone',
        'email',
        'role',
        'is_active',
        'is_deleted',
        'is_email_verified',
        'is_phone_verified',
        'terms_accepted_at',
        'created_at',
        'last_login',
        'device_type',
        'device_name',
        'device_id',
        'brand',
        'model',
        'brand_model',
        'os_version',
        'app_version',
        'build_number',
        'locale',
        'country_code',
        'country_name',
        'phone_country_code',
        'timezone',
        'battery_level',
        'is_charging',
        'ip_address',
        'last_active_at',
        'fcm_token'
      ]
    });
    
    if (!user) throw new NotFoundError('User not found');

    const bookingListAttrs = [
      'id', 'client_id', 'kopartner_id', 'status', 'selected_services',
      'preferred_date', 'preferred_time', 'notes', 'rejection_reason',
      'payout_done', 'payout_amount', 'rating', 'review', 'reviewed_at',
      'kopartner_rating', 'kopartner_review', 'kopartner_reviewed_at',
      'created_at', 'accepted_at', 'started_at', 'completed_at',
      'expires_at', 'cancelled_at',
    ];

    const [
      profile,
      kopartnerProfile,
      clientBookings,
      kopartnerBookings,
      transactions,
      memberships,
      notifications,
      otps,
      tokens,
      documents,
    ] = await Promise.all([
      Profile.findOne({ where: { user_id: user.id } }),
      KoPartnerProfile.findOne({ where: { user_id: user.id } }),
      Booking.findAll({
        where: { client_id: user.id },
        attributes: bookingListAttrs,
        order: [['created_at', 'DESC']],
        limit: 50,
      }),
      Booking.findAll({
        where: { kopartner_id: user.id },
        attributes: bookingListAttrs,
        order: [['created_at', 'DESC']],
        limit: 50,
      }),
      Transaction.findAll({ where: { user_id: user.id }, order: [['created_at', 'DESC']], limit: 50 }),
      Membership.findAll({ where: { user_id: user.id }, order: [['created_at', 'DESC']], limit: 20 }),
      Notification.findAll({ where: { user_id: user.id }, order: [['created_at', 'DESC']], limit: 30 }),
      OTPRecord.findAll({ where: { user_id: user.id }, order: [['created_at', 'DESC']], limit: 20 }),
      RefreshToken.findAll({ where: { user_id: user.id }, order: [['created_at', 'DESC']], limit: 20 }),
      UserDocument.findAll({ where: { user_id: user.id }, order: [['uploaded_at', 'DESC']], limit: 30 }),
    ]);

    const documentsWithUrls = await Promise.all(
      documents.map(async (doc) => {
        const raw = doc.toJSON();
        try {
          raw.file_url = await Promise.race([
            generatePresignedUrl(doc.s3_key, 900),
            new Promise((_, reject) => setTimeout(() => reject(new Error('s3 timeout')), 2500)),
          ]);
        } catch (_) {
          raw.file_url = raw.file_url || null;
        }
        return raw;
      })
    );

    return {
      user,
      profile,
      kopartner_profile: kopartnerProfile,
      bookings_as_client: clientBookings,
      bookings_as_kopartner: kopartnerBookings,
      transactions,
      memberships,
      notifications,
      otp_records: otps,
      refresh_tokens: tokens,
      documents: documentsWithUrls,
    };
  }

  async updateUserStats(userId, data) {
    const { total_spent, total_amount } = data;

    const user = await User.findByPk(userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    if (total_spent === undefined && total_amount === undefined) {
      throw new BadRequestError(
        'At least one field (total_spent or total_amount) is required',
        'MISSING_FIELDS'
      );
    }

    if (total_spent !== undefined) {
      if (isNaN(total_spent) || total_spent < 0) {
        throw new BadRequestError(
          'total_spent must be a valid number >= 0',
          'INVALID_TOTAL_SPENT'
        );
      }
    }

    if (total_amount !== undefined) {
      if (isNaN(total_amount) || total_amount < 0) {
        throw new BadRequestError(
          'total_amount must be a valid number >= 0',
          'INVALID_TOTAL_AMOUNT'
        );
      }
    }

    const updateData = {};
    if (total_spent !== undefined) updateData.total_spent = total_spent;
    if (total_amount !== undefined) updateData.total_amount = total_amount;

    await user.update(updateData);

    const updatedUser = await this.getFullUser(userId);
    return updatedUser;
  }

  async updateTransactionAmount(transactionId, amount) {
    if (amount === undefined || amount === null) {
      throw new BadRequestError('Amount is required', 'AMOUNT_REQUIRED');
    }

    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount < 0) {
      throw new BadRequestError('Amount must be a valid number >= 0', 'INVALID_AMOUNT');
    }

    const transaction = await Transaction.findByPk(transactionId);
    if (!transaction) {
      throw new NotFoundError('Transaction not found', 'TRANSACTION_NOT_FOUND');
    }

    if (transaction.type !== 'booking') {
      throw new BadRequestError(
        'Only service credit transactions can be edited',
        'INVALID_TRANSACTION_TYPE'
      );
    }

    if (transaction.status !== 'success') {
      throw new BadRequestError(
        'Only successful transactions can be edited',
        'INVALID_TRANSACTION_STATUS'
      );
    }

    await transaction.update({ amount: numAmount });

    return transaction;
  }

  async addCredit(userId, data) {
    const { amount, services } = data;

    const user = await User.findByPk(userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    const transaction = await Transaction.create({
      user_id: userId,
      type: 'booking',
      amount: amount || 1180,
      status: 'success',
      provider: 'admin',
      provider_data: { services: services || [] },
      reference_id: null,
      completed_at: new Date()
    });

    return transaction;
  }

  async deleteCredit(transactionId) {
    const transaction = await Transaction.findByPk(transactionId);
    if (!transaction) {
      throw new NotFoundError('Transaction not found');
    }

    if (transaction.type !== 'booking') {
      throw new BadRequestError('Only service credits can be deleted');
    }

    if (transaction.reference_id !== null) {
      throw new BadRequestError('Cannot delete used credit');
    }

    await transaction.destroy();

    return { deleted: true, transaction_id: transactionId };
  }

  // ---------- KOPARTNER MANAGEMENT ----------
  async activateKoPartner(userId) {
    const [count] = await KoPartnerProfile.update(
      { profile_activated: true },
      { where: { user_id: userId } }
    );
    if (!count) throw new NotFoundError('KoPartner profile not found');
  }

  async deactivateKoPartner(userId) {
    await KoPartnerProfile.update(
      { profile_activated: false },
      { where: { user_id: userId } }
    );
  }

  async bulkActivateKoPartners() {
    const [count] = await KoPartnerProfile.update(
      { profile_activated: true },
      { where: { membership_paid: true, profile_activated: false } }
    );
    return { count };
  }

  async manageMembership(userId, data) {
    const user = await User.findByPk(userId);
    if (!user) throw new NotFoundError('User not found');

    const now = new Date();
    if (data.action === 'revoke') {
      await Membership.update({ is_active: false }, { where: { user_id: user.id } });
      await KoPartnerProfile.update({ membership_paid: false }, { where: { user_id: user.id } });
      return;
    }

    const plan = await MembershipPlan.findOne({ where: { key: data.plan_key } });
    if (!plan) throw new BadRequestError(`Invalid plan_key: ${data.plan_key}`, 'INVALID_PLAN');

    if (user.role !== 'kopartner') {
      await user.update({ role: 'kopartner' });
    }

    await KoPartnerProfile.findOrCreate({
      where: { user_id: user.id },
      defaults: { services: [], profile_activated: true, membership_paid: false },
    });

    const txn = await Transaction.create({
      user_id: user.id,
      type: 'membership',
      amount: 0,
      status: 'success',
      provider: 'admin',
      reference_id: data.plan_key,
      completed_at: now,
      expires_at: addHours(now, 1),
    });

    const expiresAt = plan.duration_days ? addDays(now, plan.duration_days) : null;
    const [membership] = await Membership.findOrCreate({
      where: { user_id: user.id },
      defaults: {
        plan_key: data.plan_key,
        transaction_id: txn.id,
        starts_at: now,
        expires_at: expiresAt,
        is_active: true,
      },
    });
    await membership.update({
      plan_key: data.plan_key,
      transaction_id: txn.id,
      starts_at: now,
      expires_at: expiresAt,
      is_active: true,
    });
    await KoPartnerProfile.update(
      { membership_paid: true, profile_activated: true },
      { where: { user_id: user.id } }
    );
  }

  // ---------- BOOKING MANAGEMENT ----------
  async getBookings(query) {
    const page = Math.max(Number(query.page || 1), 1);
    const pageSize = Math.min(Math.max(Number(query.page_size || 50), 1), 100);
    const listCacheKey = adminBookingsListCacheKey(query, page, pageSize);
    const listCached = adminBookingsListCache.get(listCacheKey);
    if (listCached && listCached.expiresAt > Date.now()) {
      return listCached.data;
    }

    const whereParts = [];
    const replacements = {
      limit: pageSize,
      offset: (page - 1) * pageSize,
    };

    for (const key of ['status', 'client_id', 'kopartner_id']) {
      if (query[key]) {
        whereParts.push(`b.${key} = :${key}`);
        replacements[key] = query[key];
      }
    }

    if (query.payout_done !== undefined && String(query.payout_done) !== '') {
      whereParts.push('b.payout_done = :payout_done');
      replacements.payout_done = String(query.payout_done) === 'true' ? 1 : 0;
    }

    const startDate = query.start_date || query.from;
    const endDate = query.end_date || query.to;
    if (startDate) {
      whereParts.push('b.created_at >= :start_date');
      replacements.start_date = new Date(startDate);
    }
    if (endDate) {
      whereParts.push('b.created_at <= :end_date');
      replacements.end_date = new Date(`${endDate}T23:59:59`);
    }

    if (query.search) {
      const userIds = await findAdminSearchUserIds(query.search);
      if (userIds.length === 0) {
        const empty = { bookings: [], total: 0, page, pageSize };
        adminBookingsListCache.set(listCacheKey, {
          data: empty,
          expiresAt: Date.now() + ADMIN_BOOKINGS_LIST_TTL_MS,
        });
        return empty;
      }
      whereParts.push('(b.client_id IN (:userIds) OR b.kopartner_id IN (:userIds))');
      replacements.userIds = userIds;
    }

    const whereSql = whereParts.length ? `WHERE ${whereParts.join(' AND ')}` : '';
    const countCacheKey = adminBookingsCountCacheKey(whereParts.join('|') + JSON.stringify(replacements.userIds || ''));

    const listSql = `
      SELECT
        b.id, b.client_id, b.kopartner_id, b.status, b.preferred_date, b.preferred_time,
        b.selected_services, b.amount, b.amount_without_gst, b.gst, b.commission,
        b.payout_amount, b.payout_done, b.created_at, b.accepted_at,
        b.started_at, b.completed_at, b.auto_completed,
        cu.phone AS client_phone, cu.email AS client_email,
        cp.name AS client_name, cp.city AS client_city, cp.profile_photo AS client_photo,
        ku.phone AS kp_phone, ku.email AS kp_email,
        kp.name AS kp_name, kp.city AS kp_city, kp.profile_photo AS kp_photo
      FROM bookings b
      LEFT JOIN users cu ON cu.id = b.client_id
      LEFT JOIN profiles cp ON cp.user_id = b.client_id
      LEFT JOIN users ku ON ku.id = b.kopartner_id
      LEFT JOIN profiles kp ON kp.user_id = b.kopartner_id
      ${whereSql}
      ORDER BY b.created_at DESC
      LIMIT :limit OFFSET :offset
    `;

    const countSql = `SELECT COUNT(*) AS total FROM bookings b ${whereSql}`;

    const cachedCount = adminBookingsCountCache.get(countCacheKey);
    const countPromise = cachedCount && cachedCount.expiresAt > Date.now()
      ? Promise.resolve(cachedCount.count)
      : sequelize.query(countSql, { replacements, type: QueryTypes.SELECT }).then((rows) => {
          const c = Number(rows[0]?.total || 0);
          adminBookingsCountCache.set(countCacheKey, {
            count: c,
            expiresAt: Date.now() + ADMIN_BOOKINGS_COUNT_TTL_MS,
          });
          return c;
        });

    const [rows, count] = await Promise.all([
      sequelize.query(listSql, { replacements, type: QueryTypes.SELECT }),
      countPromise,
    ]);

    const bookingIds = rows.map((b) => b.id);
    const txns = bookingIds.length > 0
      ? await Transaction.findAll({
          where: { reference_id: { [Op.in]: bookingIds }, type: 'booking' },
          attributes: [
            'reference_id', 'status', 'amount',
            'original_amount', 'discount_percent', 'discount_amount', 'rebook_from_booking_id',
            'provider_data',
          ],
          raw: true,
        })
      : [];

    const paymentMap = {};
    const transactionBaseMap = {};
    const discountMap = {};
    for (const t of txns) {
      paymentMap[t.reference_id] = t.status;
      transactionBaseMap[t.reference_id] = resolveTransactionBaseAmount(t);
      let pd = t.provider_data;
      if (typeof pd === 'string') {
        try { pd = JSON.parse(pd); } catch { pd = {}; }
      }
      pd = pd || {};
      discountMap[t.reference_id] = {
        discount_percent: t.discount_percent != null
          ? Number(t.discount_percent)
          : Number(pd.discount_percent || 0) || null,
        discount_amount: t.discount_amount != null
          ? Number(t.discount_amount)
          : (pd.discount_amount_with_gst != null ? Number(pd.discount_amount_with_gst) : null),
        original_amount: t.original_amount != null ? Number(t.original_amount) : null,
        rebook_from_booking_id: t.rebook_from_booking_id || pd.rebook_from_booking_id || null,
      };
    }

    const bookings = rows.map((b) => mapAdminBookingRow(b, paymentMap, transactionBaseMap, discountMap));
    const result = { bookings, total: count, page, pageSize };

    adminBookingsListCache.set(listCacheKey, {
      data: result,
      expiresAt: Date.now() + ADMIN_BOOKINGS_LIST_TTL_MS,
    });
    trimAdminBookingsListCache();

    return result;
  }

  // ✅ ADMIN COMPLETE BOOKING (NEW)
  async completeBookingByAdmin(bookingId, adminId) {
    const booking = await Booking.findByPk(bookingId);
    if (!booking) {
      throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
    }

    // ✅ accepted ya in_progress (OTP ke baad) complete ho sakte hain
    if (!['accepted', 'in_progress'].includes(booking.status)) {
      throw new BadRequestError(
        `Cannot complete booking with status: ${booking.status}. Only 'accepted' or 'in_progress' bookings can be completed.`,
        'INVALID_STATUS'
      );
    }

    // ✅ Update status to completed
    await booking.update({
      status: 'completed',
      completed_at: new Date(),
      completed_by: adminId,
    });

    clearAdminBookingsCaches();
    return booking;
  }

  async markPayout(bookingId, data) {
    const booking = await Booking.findByPk(bookingId);
    if (!booking) throw new NotFoundError('Booking not found');

    await booking.update({
      payout_done: true,
      payout_amount: data.payout_amount ?? booking.payout_amount,
    });

    await sendNotification({
      userId: booking.kopartner_id,
      type: 'payout_done',
      title: 'Payout Processed',
      body: 'Your booking payout has been marked as done.',
      link: `/bookings/${booking.id}`,
      metadata: { booking_id: booking.id },
    });

    clearAdminBookingsCaches();
  }

  async modifyReview(bookingId, data) {
    const booking = await Booking.findByPk(bookingId);
    if (!booking) throw new NotFoundError('Booking not found');

    const target = data.target || 'client_review';

    if (target === 'kopartner_review') {
      if (data.delete_review) {
        await booking.update({
          kopartner_rating: null,
          kopartner_review: null,
          kopartner_reviewed_at: null,
        });
      } else {
        const updates = {};
        if (data.rating !== undefined) updates.kopartner_rating = data.rating;
        if (data.review !== undefined) updates.kopartner_review = data.review;
        if (Object.keys(updates).length > 0) {
          updates.kopartner_reviewed_at = new Date();
          await booking.update(updates);
        }
      }
      await booking.reload();
      return {
        kopartner_rating: booking.kopartner_rating,
        kopartner_review: booking.kopartner_review,
      };
    }

    if (data.delete_review) {
      await booking.update({ rating: null, review: null, reviewed_at: null });
    } else {
      const updates = {};
      if (data.rating !== undefined) updates.rating = data.rating;
      if (data.review !== undefined) updates.review = data.review;
      if (Object.keys(updates).length > 0) {
        updates.reviewed_at = new Date();
        await booking.update(updates);
      }
    }

    const stats = await Booking.findOne({
      where: { kopartner_id: booking.kopartner_id, rating: { [Op.ne]: null } },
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
    await booking.reload();
    return { rating: booking.rating, review: booking.review };
  }

  // ---------- PAYMENT MANAGEMENT ----------
  async getTransactions(query) {
    const page = Math.max(Number(query.page || 1), 1);
    const pageSize = Math.min(Math.max(Number(query.page_size || 50), 1), 100);
    const where = {};
    for (const key of ['type', 'status', 'provider', 'user_id']) {
      if (query[key]) where[key] = query[key];
    }

    const [rows, count] = await Promise.all([
      Transaction.findAll({
        where,
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'phone', 'email'],
            include: [{ model: Profile, as: 'profile', attributes: ['name'] }],
          },
        ],
        order: [['created_at', 'DESC']],
        offset: (page - 1) * pageSize,
        limit: pageSize,
      }),
      Transaction.count({ where }),
    ]);

    const transactions = rows.map((t) => ({
      id: t.id,
      user_name: t.user?.profile?.name || null,
      user_phone: t.user?.phone || null,
      user_email: t.user?.email || null,
      type: t.type,
      amount: t.amount,
      status: t.status,
      provider: t.provider,
      provider_order_id: t.provider_order_id,
      reference_id: t.reference_id,
      created_at: t.created_at,
      completed_at: t.completed_at,
    }));

    return { transactions, total: count, page, pageSize };
  }

  async reconcilePayment(transactionId) {
    return paymentService.reconcilePayment(transactionId);
  }

  async reconcileAllPayments() {
    return paymentService.reconcileAllPayments();
  }

  // ---------- EXPORTS ----------

  _escapeCsv(value) {
    if (value == null) return '';
    const str = String(value);
    if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  }

  _csvLine(cells) {
    return `${cells.map((c) => this._escapeCsv(c)).join(',')}\n`;
  }

  _buildExportDateWhere(query) {
    if (!query?.from && !query?.to) return null;
    const created_at = {};
    if (query.from) created_at[Op.gte] = new Date(query.from);
    if (query.to) created_at[Op.lte] = new Date(`${query.to}T23:59:59.999`);
    return created_at;
  }

  _initCsvStream(res, filename) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.write('\uFEFF');
  }

  async getExportCounts(query = {}) {
    const dateWhere = this._buildExportDateWhere(query);
    const userWhere = { is_deleted: false, ...(dateWhere ? { created_at: dateWhere } : {}) };
    const bookingWhere = dateWhere ? { created_at: dateWhere } : {};
    const gstWhere = { status: 'completed', ...(dateWhere ? { created_at: dateWhere } : {}) };
    const txnWhere = dateWhere ? { created_at: dateWhere } : {};

    const [users, bookings, transactions, gst] = await Promise.all([
      User.count({ where: userWhere }),
      Booking.count({ where: bookingWhere }),
      Transaction.count({ where: txnWhere }),
      Booking.count({ where: gstWhere }),
    ]);

    return { users, bookings, transactions, gst };
  }

  async streamExportUsers(query, res) {
    const dateWhere = this._buildExportDateWhere(query);
    const where = { is_deleted: false, ...(dateWhere ? { created_at: dateWhere } : {}) };
    const headers = [
      'ID', 'Phone', 'Email', 'Role', 'Name', 'Gender', 'City', 'Pincode',
      'Active', 'Phone Verified', 'Email Verified', 'Profile Complete',
      'Membership Paid', 'Profile Activated', 'Membership Active', 'Rating', 'Reviews', 'Created At',
    ];

    this._initCsvStream(res, 'users_export.csv');
    res.write(this._csvLine(headers));

    const BATCH = 3000;
    let lastId = null;
    while (true) {
      const batchWhere = { ...where };
      if (lastId) batchWhere.id = { ...(batchWhere.id || {}), [Op.gt]: lastId };

      const users = await User.findAll({
        where: batchWhere,
        attributes: ['id', 'phone', 'email', 'role', 'is_active', 'is_phone_verified', 'is_email_verified', 'created_at'],
        include: [
          { model: Profile, as: 'profile', attributes: ['name', 'gender', 'city', 'pincode', 'profile_completed'], required: false },
          { model: KoPartnerProfile, as: 'kopartner_profile', attributes: ['membership_paid', 'profile_activated', 'rating', 'total_reviews'], required: false },
        ],
        order: [['id', 'ASC']],
        limit: BATCH,
      });

      if (!users.length) break;

      for (const u of users) {
        const membershipActive = u.role === 'client'
          ? true
          : Boolean(u.kopartner_profile?.membership_paid);
        res.write(this._csvLine([
          u.id, u.phone, u.email, u.role,
          u.profile?.name || '', u.profile?.gender || '', u.profile?.city || '', u.profile?.pincode || '',
          u.is_active, u.is_phone_verified, u.is_email_verified, u.profile?.profile_completed || false,
          u.kopartner_profile?.membership_paid || '', u.kopartner_profile?.profile_activated || '',
          membershipActive, u.kopartner_profile?.rating || '', u.kopartner_profile?.total_reviews || '',
          u.created_at?.toISOString?.() || '',
        ]));
      }

      lastId = users[users.length - 1].id;
      if (users.length < BATCH) break;
    }

    res.end();
  }

  async streamExportBookings(query, res) {
    const dateWhere = this._buildExportDateWhere(query);
    const where = {
      ...(query.status ? { status: query.status } : {}),
      ...(dateWhere ? { created_at: dateWhere } : {}),
    };
    const headers = [
      'ID', 'Services', 'Hirer Name', 'Hirer Phone', 'Provider Name', 'Provider Phone',
      'Date', 'Time', 'Hours', 'Amount', 'GST', 'Commission', 'Total',
      'Status', 'Payout Done', 'Rating', 'Review', 'Created At',
    ];

    this._initCsvStream(res, 'bookings_export.csv');
    res.write(this._csvLine(headers));

    const BATCH = 2000;
    let lastId = null;
    while (true) {
      const batchWhere = { ...where };
      if (lastId) batchWhere.id = { ...(batchWhere.id || {}), [Op.gt]: lastId };

      const bookings = await Booking.findAll({
        where: batchWhere,
        attributes: [
          'id', 'selected_services', 'preferred_date', 'preferred_time', 'payout_amount',
          'status', 'payout_done', 'rating', 'review', 'created_at',
        ],
        include: [
          { model: User, as: 'client', attributes: ['phone'], include: [{ model: Profile, as: 'profile', attributes: ['name'], required: false }], required: false },
          { model: User, as: 'kopartner', attributes: ['phone'], include: [{ model: Profile, as: 'profile', attributes: ['name'], required: false }], required: false },
        ],
        order: [['id', 'ASC']],
        limit: BATCH,
      });

      if (!bookings.length) break;

      for (const b of bookings) {
        const services = (b.selected_services || []).map((s) => s.name || s.service_key).join(', ');
        const hours = (b.selected_services || []).reduce((sum, s) => sum + Number(s.duration || 1), 0);
        const amount = Number(b.payout_amount || 0);
        const gst = Math.round(amount * 18 / 100);
        const commission = Math.round(amount * 20 / 100);
        res.write(this._csvLine([
          b.id, services,
          b.client?.profile?.name || '', b.client?.phone || '',
          b.kopartner?.profile?.name || '', b.kopartner?.phone || '',
          b.preferred_date, b.preferred_time, hours, amount, gst, commission, amount + gst,
          b.status, b.payout_done ? 'Yes' : 'No', b.rating || '', b.review || '',
          b.created_at?.toISOString?.() || '',
        ]));
      }

      lastId = bookings[bookings.length - 1].id;
      if (bookings.length < BATCH) break;
    }

    res.end();
  }

  async streamExportGst(query, res) {
    const dateWhere = this._buildExportDateWhere(query);
    const where = {
      status: 'completed',
      ...(dateWhere ? { created_at: dateWhere } : {}),
    };
    const headers = [
      'Booking ID', 'Partner Name', 'Partner Phone', 'Services', 'Date',
      'Subtotal', 'GST (18%)', 'Total', 'Created At',
    ];

    this._initCsvStream(res, 'gst_report.csv');
    res.write(this._csvLine(headers));

    const BATCH = 2000;
    let lastId = null;
    while (true) {
      const batchWhere = { ...where };
      if (lastId) batchWhere.id = { ...(batchWhere.id || {}), [Op.gt]: lastId };

      const bookings = await Booking.findAll({
        where: batchWhere,
        attributes: ['id', 'selected_services', 'preferred_date', 'payout_amount', 'created_at'],
        include: [
          { model: User, as: 'kopartner', attributes: ['phone'], include: [{ model: Profile, as: 'profile', attributes: ['name'], required: false }], required: false },
        ],
        order: [['id', 'ASC']],
        limit: BATCH,
      });

      if (!bookings.length) break;

      for (const b of bookings) {
        const services = (b.selected_services || []).map((s) => s.name || s.service_key).join(', ');
        const amount = Number(b.payout_amount || 0);
        const gst = Math.round(amount * 18 / 100);
        res.write(this._csvLine([
          b.id, b.kopartner?.profile?.name || '', b.kopartner?.phone || '',
          services, b.preferred_date, amount, gst, amount + gst,
          b.created_at?.toISOString?.() || '',
        ]));
      }

      lastId = bookings[bookings.length - 1].id;
      if (bookings.length < BATCH) break;
    }

    res.end();
  }

  async streamExportTransactions(query, res) {
    const dateWhere = this._buildExportDateWhere(query);
    const where = {
      ...(query.type ? { type: query.type } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(dateWhere ? { created_at: dateWhere } : {}),
    };
    const headers = [
      'ID', 'User Name', 'User Phone', 'Type', 'Amount', 'Status',
      'Provider', 'Order ID', 'Reference', 'Created At', 'Completed At',
    ];

    this._initCsvStream(res, 'transactions_export.csv');
    res.write(this._csvLine(headers));

    const BATCH = 3000;
    let lastId = null;
    while (true) {
      const batchWhere = { ...where };
      if (lastId) batchWhere.id = { ...(batchWhere.id || {}), [Op.gt]: lastId };

      const txns = await Transaction.findAll({
        where: batchWhere,
        attributes: [
          'id', 'type', 'amount', 'status', 'provider', 'provider_order_id',
          'reference_id', 'created_at', 'completed_at',
        ],
        include: [{
          model: User,
          as: 'user',
          attributes: ['phone'],
          required: false,
          include: [{ model: Profile, as: 'profile', attributes: ['name'], required: false }],
        }],
        order: [['id', 'ASC']],
        limit: BATCH,
      });

      if (!txns.length) break;

      for (const t of txns) {
        res.write(this._csvLine([
          t.id, t.user?.profile?.name || '', t.user?.phone || '',
          t.type, t.amount, t.status, t.provider, t.provider_order_id || '', t.reference_id || '',
          t.created_at?.toISOString?.() || '', t.completed_at?.toISOString?.() || '',
        ]));
      }

      lastId = txns[txns.length - 1].id;
      if (txns.length < BATCH) break;
    }

    res.end();
  }

  /** @deprecated use streamExportUsers */
  async exportUsers(query) {
    const dateWhere = this._buildExportDateWhere(query);
    const where = { is_deleted: false, ...(dateWhere ? { created_at: dateWhere } : {}) };

    const users = await User.findAll({
      where,
      include: [
        { model: Profile, as: 'profile' },
        { model: KoPartnerProfile, as: 'kopartner_profile' },
      ],
      order: [['created_at', 'DESC']],
    });

    const rows = users.map((u) => {
      const membershipActive = u.role === 'client'
        ? true
        : Boolean(u.kopartner_profile?.membership_paid);
      return [
        u.id, u.phone, u.email, u.role,
        u.profile?.name || '', u.profile?.gender || '', u.profile?.city || '', u.profile?.pincode || '',
        u.is_active, u.is_phone_verified, u.is_email_verified, u.profile?.profile_completed || false,
        u.kopartner_profile?.membership_paid || '', u.kopartner_profile?.profile_activated || '',
        membershipActive, u.kopartner_profile?.rating || '', u.kopartner_profile?.total_reviews || '',
        u.created_at?.toISOString?.() || '',
      ];
    });

    return stringify([
      ['ID', 'Phone', 'Email', 'Role', 'Name', 'Gender', 'City', 'Pincode', 'Active', 'Phone Verified', 'Email Verified', 'Profile Complete', 'Membership Paid', 'Profile Activated', 'Membership Active', 'Rating', 'Reviews', 'Created At'],
      ...rows,
    ]);
  }

  /** @deprecated use streamExportBookings */
  async exportBookings(query) {
    const where = {};
    if (query.status) where.status = query.status;
    if (query.from || query.to) {
      where.created_at = {};
      if (query.from) where.created_at[Op.gte] = new Date(query.from);
      if (query.to) where.created_at[Op.lte] = new Date(`${query.to}T23:59:59`);
    }

    const bookings = await Booking.findAll({
      where,
      include: [
        { model: User, as: 'client', attributes: ['phone', 'email'], include: [{ model: Profile, as: 'profile', attributes: ['name', 'city'] }] },
        { model: User, as: 'kopartner', attributes: ['phone', 'email'], include: [{ model: Profile, as: 'profile', attributes: ['name', 'city'] }] },
      ],
      order: [['created_at', 'DESC']],
    });

    const rows = bookings.map((b) => {
      const services = (b.selected_services || []).map((s) => s.name || s.service_key).join(', ');
      const hours = (b.selected_services || []).reduce((sum, s) => sum + Number(s.duration || 1), 0);
      const amount = Number(b.payout_amount || 0);
      const gst = Math.round(amount * 18 / 100);
      const commission = Math.round(amount * 20 / 100);
      return [
        b.id, services,
        b.client?.profile?.name || '', b.client?.phone || '',
        b.kopartner?.profile?.name || '', b.kopartner?.phone || '',
        b.preferred_date, b.preferred_time, hours, amount, gst, commission, amount + gst,
        b.status, b.payout_done ? 'Yes' : 'No', b.rating || '', b.review || '',
        b.created_at?.toISOString?.() || '',
      ];
    });

    return stringify([
      ['ID', 'Services', 'Hirer Name', 'Hirer Phone', 'Provider Name', 'Provider Phone', 'Date', 'Time', 'Hours', 'Amount', 'GST', 'Commission', 'Total', 'Status', 'Payout Done', 'Rating', 'Review', 'Created At'],
      ...rows,
    ]);
  }

  async exportGst(query) {
    const where = { status: 'completed' };
    if (query.from || query.to) {
      where.created_at = {};
      if (query.from) where.created_at[Op.gte] = new Date(query.from);
      if (query.to) where.created_at[Op.lte] = new Date(`${query.to}T23:59:59`);
    }

    const bookings = await Booking.findAll({
      where,
      include: [
        { model: User, as: 'kopartner', attributes: ['phone'], include: [{ model: Profile, as: 'profile', attributes: ['name'] }] },
      ],
      order: [['created_at', 'DESC']],
    });

    const rows = bookings.map((b) => {
      const services = (b.selected_services || []).map((s) => s.name || s.service_key).join(', ');
      const amount = Number(b.payout_amount || 0);
      const gst = Math.round(amount * 18 / 100);
      return [
        b.id, b.kopartner?.profile?.name || '', b.kopartner?.phone || '',
        services, b.preferred_date, amount, gst, amount + gst,
        b.created_at?.toISOString?.() || '',
      ];
    });

    return stringify([
      ['Booking ID', 'Partner Name', 'Partner Phone', 'Services', 'Date', 'Subtotal', 'GST (18%)', 'Total', 'Created At'],
      ...rows,
    ]);
  }

  async exportTransactions(query) {
    const where = {};
    if (query.type) where.type = query.type;
    if (query.status) where.status = query.status;
    if (query.from || query.to) {
      where.created_at = {};
      if (query.from) where.created_at[Op.gte] = new Date(query.from);
      if (query.to) where.created_at[Op.lte] = new Date(`${query.to}T23:59:59`);
    }

    const txns = await Transaction.findAll({
      where,
      include: [{
        model: User,
        as: 'user',
        required: false,
        include: [{ model: Profile, as: 'profile', attributes: ['name'] }],
      }],
      order: [['created_at', 'DESC']],
    });

    const rows = txns.map((t) => [
      t.id, t.user?.profile?.name || '', t.user?.phone || '',
      t.type, t.amount, t.status, t.provider, t.provider_order_id || '', t.reference_id || '',
      t.created_at?.toISOString?.() || '', t.completed_at?.toISOString?.() || '',
    ]);

    return stringify([
      ['ID', 'User Name', 'User Phone', 'Type', 'Amount', 'Status', 'Provider', 'Order ID', 'Reference', 'Created At', 'Completed At'],
      ...rows,
    ]);
  }
}

module.exports = new AdminService();