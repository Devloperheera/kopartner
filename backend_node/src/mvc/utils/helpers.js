/**
 * Common Utility Functions
 */

const { Op, QueryTypes } = require('sequelize');
const { settings } = require('../config');
const { sequelize } = require('../../db');
const { User, Profile, KoPartnerProfile, OTPRecord, Notification } = require('../../models');
const { BadRequestError } = require('../errors');

// Default availability for new profiles
const DEFAULT_AVAILABILITY = [
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'
].map((day) => ({
  day,
  enabled: false,
  start: '09:00',
  end: '18:00'
}));

/**
 * App may send isActive/from/to; web may send enabled/start/end.
 * Normalize to a consistent shape for DB + completion checks.
 */
function normalizeAvailability(availability) {
  if (!Array.isArray(availability)) return availability;
  return availability.map((slot, index) => {
    if (!slot || typeof slot !== 'object') return slot;
    const enabled =
      slot.enabled !== undefined
        ? Boolean(slot.enabled)
        : slot.isActive !== undefined
          ? Boolean(slot.isActive)
          : false;
    return {
      day: slot.day || DEFAULT_AVAILABILITY[index]?.day || null,
      start: slot.start || slot.from || '09:00',
      end: slot.end || slot.to || '18:00',
      enabled,
      // keep aliases so older app clients still read their keys
      from: slot.from || slot.start || '09:00',
      to: slot.to || slot.end || '18:00',
      isActive: enabled,
    };
  });
}

function isAvailabilitySlotEnabled(slot) {
  if (!slot || typeof slot !== 'object') return false;
  return Boolean(slot.enabled || slot.isActive);
}

/**
 * Date helpers
 */
function addDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

function addHours(date, hours) {
  return new Date(date.getTime() + hours * 60 * 60 * 1000);
}

function addMinutes(date, minutes) {
  const copy = new Date(date);
  copy.setMinutes(copy.getMinutes() + minutes);
  return copy;
}

function formatDate(date) {
  return new Date(date).toISOString().split('T')[0];
}

function formatTime(date) {
  return new Date(date).toTimeString().split(' ')[0];
}

/**
 * Phone number normalization
 * Converts any Indian phone number to 10-digit format
 */
function normalizePhone(phone) {
  if (!phone) throw new Error('Phone number is required');
  
  // Remove all non-numeric characters except '+'
  let cleaned = phone.replace(/[^0-9+]/g, '');
  
  // Remove +91 prefix
  if (cleaned.startsWith('+91')) {
    cleaned = cleaned.slice(3);
  }
  
  // Remove 91 prefix (if 12 digits starting with 91)
  if (cleaned.startsWith('91') && cleaned.length === 12) {
    cleaned = cleaned.slice(2);
  }
  
  // Validate 10-digit number
  if (!/^[0-9]{10}$/.test(cleaned)) {
    throw new Error('Invalid phone number. Must be 10 digits.');
  }
  
  return cleaned;
}

/**
 * Find user by phone (supports both 10-digit and +91 format)
 */
async function findUserByPhone(normalized10) {
  return User.findOne({
    where: {
      [Op.or]: [
        { phone: normalized10 },
        { phone: `+91${normalized10}` }
      ]
    }
  });
}

/**
 * Get latest OTP record for a given identifier and purpose
 */
async function latestOtp(identifier, purpose) {
  return OTPRecord.findOne({
    where: {
      identifier,
      purpose,
      is_used: false,
      expires_at: { [Op.gt]: new Date() }
    },
    order: [['created_at', 'DESC']]
  });
}

/**
 * Verify OTP with attempt tracking
 */
async function verifyOtp(identifier, purpose, otpCode) {
  const record = await latestOtp(identifier, purpose);
  
  if (!record) {
    throw new BadRequestError(
      'Invalid or expired OTP. Please request a new one.',
      'OTP_EXPIRED'
    );
  }

  // Increment attempts
  await record.increment('attempts');
  await record.reload();

  // Check max attempts
  if (record.attempts > 5) {
    await record.update({ is_used: true });
    throw new BadRequestError(
      'Too many wrong attempts. Request a new OTP.',
      'OTP_MAX_ATTEMPTS'
    );
  }

  // Verify OTP
  if (record.otp_code !== otpCode) {
    throw new BadRequestError('Invalid OTP', 'OTP_INVALID');
  }

  // Mark as used
  await record.update({ is_used: true });
}

/**
 * Get full user profile with all related data
 */
async function getFullProfile(user) {
  const [profile, kp, documents] = await Promise.all([
    Profile.findOne({ where: { user_id: user.id } }),
    KoPartnerProfile.findOne({ where: { user_id: user.id } }),
    // UserDocument.findAll({ where: { user_id: user.id }, order: [['uploaded_at', 'DESC']] })
  ]);

  return {
    user: {
      id: user.id,
      phone: user.phone,
      email: user.email,
      role: user.role,
      is_active: user.is_active,
      is_email_verified: user.is_email_verified,
      is_phone_verified: user.is_phone_verified,
      terms_accepted: Boolean(user.terms_accepted_at),
      terms_accepted_at: user.terms_accepted_at,
      created_at: user.created_at,
      last_login: user.last_login
    },
    profile,
    kopartner_profile: kp,
    // documents: documents || [],
  };
}

/**
 * Check if profile is complete
 */
function isProfileComplete(profile, kpProfile = null, isKoPartner = false) {
  if (!profile) return false;
  
  const base = Boolean(
    profile.name &&
    profile.city &&
    profile.pincode &&
    profile.birth_year &&
    profile.bio &&
    profile.profile_photo
  );
  
  if (!base) return false;
  if (!isKoPartner) return true;
  
  const availability = profile.availability || [];
  // Mobile app saves isActive; web/default uses enabled — accept both
  const hasEnabledDay = Array.isArray(availability) &&
    availability.some((slot) => isAvailabilitySlotEnabled(slot));
  
  return hasEnabledDay && 
    Boolean(kpProfile && Array.isArray(kpProfile.services) && kpProfile.services.length);
}

/**
 * Recalculate profile completion status
 */
async function recalculateProfile(userId) {
  const user = await User.findByPk(userId);
  const profile = await Profile.findOne({ where: { user_id: userId } });
  const kp = await KoPartnerProfile.findOne({ where: { user_id: userId } });

  if (profile && Array.isArray(profile.availability)) {
    const normalized = normalizeAvailability(profile.availability);
    // Persist normalized keys so future checks + clients stay consistent
    const needsNormalize = profile.availability.some(
      (slot) => slot && (slot.isActive !== undefined || slot.from !== undefined || slot.to !== undefined) && slot.enabled === undefined
    );
    if (needsNormalize) {
      await profile.update({ availability: normalized });
      await profile.reload();
    }
  }
  
  const completed = isProfileComplete(profile, kp, user?.role === 'kopartner');
  if (profile) {
    await profile.update({ profile_completed: completed });
  }
  return completed;
}

/**
 * Generate a random OTP
 */
function randomOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

/**
 * Check if user has active membership
 */
async function activeMembership(userId) {
  const { Membership } = require('../../models');
  return Membership.findOne({
    where: {
      user_id: userId,
      is_active: true,
      [Op.or]: [
        { expires_at: null },
        { expires_at: { [Op.gt]: new Date() } }
      ]
    }
  });
}

/**
 * Get pagination params from request
 */
/**
 * Cap search so admin lists never load lakhs of user ids into memory.
 */
async function findAdminSearchUserIds(searchVal, limit = 400) {
  const trimmed = String(searchVal || '').trim();
  if (!trimmed) return [];

  let phone = trimmed.replace(/[ -]/g, '');
  if (phone.startsWith('+')) phone = phone.slice(1);
  if (phone.startsWith('91') && phone.length === 12) phone = phone.slice(2);

  const digitsOnly = /^\d{6,}$/.test(phone);

  if (digitsOnly) {
    const rows = await sequelize.query(
      'SELECT id FROM users WHERE phone LIKE :phone LIMIT :limit',
      { replacements: { phone: `${phone}%`, limit }, type: QueryTypes.SELECT }
    );
    return rows.map((r) => r.id);
  }

  if (trimmed.includes('@')) {
    const rows = await sequelize.query(
      'SELECT id FROM users WHERE email LIKE :email LIMIT :limit',
      { replacements: { email: `%${trimmed}%`, limit }, type: QueryTypes.SELECT }
    );
    return rows.map((r) => r.id);
  }

  const per = Math.max(50, Math.ceil(limit / 2));
  const rows = await sequelize.query(
    `(SELECT id FROM users WHERE phone LIKE :phoneLike OR email LIKE :textLike LIMIT :per)
     UNION
     (SELECT user_id AS id FROM profiles WHERE name LIKE :textLike OR city LIKE :textLike LIMIT :per)
     LIMIT :limit`,
    {
      replacements: {
        phoneLike: `%${phone}%`,
        textLike: `%${trimmed}%`,
        per,
        limit,
      },
      type: QueryTypes.SELECT,
    }
  );
  return [...new Set(rows.map((r) => r.id).filter(Boolean))];
}

function getPagination(query, defaultPageSize = 20) {
  const page = Math.max(Number(query.page || 1), 1);
  const pageSize = Math.min(
    Math.max(Number(query.page_size || defaultPageSize), 1),
    100
  );
  return {
    page,
    pageSize,
    offset: (page - 1) * pageSize,
    limit: pageSize,
  };
}

async function sendNotification({ userId, type, title, body = null, link = null, metadata = null }) {
  return Notification.create({
    user_id: userId,
    type,
    title,
    body,
    link,
    extra_data: metadata,
  });
}

module.exports = {
  DEFAULT_AVAILABILITY,
  addDays,
  addHours,
  addMinutes,
  formatDate,
  formatTime,
  normalizePhone,
  findUserByPhone,
  latestOtp,
  verifyOtp,
  getFullProfile,
  isProfileComplete,
  recalculateProfile,
  normalizeAvailability,
  isAvailabilitySlotEnabled,
  randomOtp,
  activeMembership,
  getPagination,
  findAdminSearchUserIds,
  sendNotification,
};