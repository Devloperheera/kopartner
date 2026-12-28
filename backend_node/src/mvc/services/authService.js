/**
 * Auth Service - Business logic for authentication
 */

const { Op, QueryTypes } = require('sequelize');
const { settings } = require('../config');
const { sequelize } = require('../../db');
const {
  User,
  Profile,
  KoPartnerProfile,
  RefreshToken,
  OTPRecord,
  EmailVerificationToken,
  Transaction,
  Membership,
} = require('../../models');

// ✅ Import Admin model
const AdminModel = require('../../models/Admin');

// ✅ Import SMS Service
const { sendSmsOtp } = require('../../services/smsService');

function loginHasFcmToken(deviceData = {}) {
  const token = deviceData?.fcm_token || deviceData?.fcmToken || deviceData?.firebase_token;
  return Boolean(token && String(token).trim());
}

const {
  hashPassword,
  verifyPassword,
  hashToken,
  generateRawToken,
  createAccessToken,
} = require('../utils/security');
const {
  normalizePhone,
  findUserByPhone,
  getFullProfile,
  addDays,
  addHours,
  addMinutes,
  randomOtp,
  verifyOtp,
  latestOtp,
  DEFAULT_AVAILABILITY,
  activeMembership,
} = require('../utils/helpers');
const {
  ConflictError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  BadRequestError,
  AppError,
} = require('../errors');

class AuthService {
  /**
   * Get payment status for user
   */
  async getPaymentStatus(user) {
    let hasPayment = false;
    let requiresPayment = false;
    let redirectTo = null;
    let status = 'none';

    if (user.role === 'kopartner') {
      // KoPartner: Check membership
      const membership = await activeMembership(user.id);
      hasPayment = !!membership;
      requiresPayment = !membership;
      status = membership ? 'active' : 'membership_required';
      redirectTo = membership ? null : '/membership';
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
      const hasAvailableCredit = unusedCredits > 0;

      hasPayment = hasAvailableCredit;
      requiresPayment = !hasAvailableCredit;
      status = hasAvailableCredit ? 'active' : 'service_required';
      redirectTo = hasAvailableCredit ? null : '/services';

      if (totalCredits > 0 && !hasAvailableCredit) {
        status = 'exhausted';
        redirectTo = '/services';
      }
    }

    return {
      has_payment: hasPayment,
      requires_payment: requiresPayment,
      redirect_to: redirectTo,
      status: status,
    };
  }

  /**
   * Register a new user - ✅ WITH DEVICE FIELDS
   * ✅ FIXED: Phone number without 91
   */
  async register(data) {
    // ✅ Remove country code if present (frontend se 91 add hoke aata hai toh hatao)
    let cleanPhone = data.phone.replace(/\D/g, '');
    
    // ✅ Agar 12 digit hai aur 91 se start hai toh 91 hatao
    if (cleanPhone.length === 12 && cleanPhone.startsWith('91')) {
      cleanPhone = cleanPhone.slice(2);
    }
    // ✅ Agar 10 digit hai toh wahi rakho
    // ✅ Agar 10 se zyada hai toh last 10 digits lo
    if (cleanPhone.length > 10) {
      cleanPhone = cleanPhone.slice(-10);
    }

    console.log(`📱 Original phone: ${data.phone} → Clean phone: ${cleanPhone}`);

    // Check if user exists
    if (await findUserByPhone(cleanPhone)) {
      throw new ConflictError('Phone number already registered', 'PHONE_EXISTS');
    }
    if (await User.findOne({ where: { email: data.email } })) {
      throw new ConflictError('Email already registered', 'EMAIL_EXISTS');
    }

    const result = await sequelize.transaction(async (transaction) => {
      // Determine role
      const role = ['kopartner', 'both'].includes(data.role_preference) ? 'kopartner' : 'client';
      
      // ✅ Create user with device fields
      const user = await User.create({
        phone: cleanPhone,  // ✅ Without 91
        email: data.email,
        hashed_password: hashPassword(data.password),
        role,
        // ✅ Device fields
        device_type: data.device_type || null,
        device_name: data.device_name ? data.device_name.slice(0, 499) : null,
        device_id: data.device_id || null,
        brand: data.brand || null,
        model: data.model || null,
        brand_model: data.brand_model || null,
        os_version: data.os_version || null,
        app_version: data.app_version || null,
        build_number: data.build_number || null,
        locale: data.locale || 'en-IN',
        country_code: data.country_code || 'IN',
        country_name: data.country_name || 'India',
        phone_country_code: data.phone_country_code || '+91',
        timezone: data.timezone || 'Asia/Kolkata',
        battery_level: data.battery_level || null,
        is_charging: data.is_charging || null,
        ip_address: data.ip_address || null,
        fcm_token: data.fcm_token || null,
        last_active_at: new Date(),
      }, { transaction });

      // Create profile
      await Profile.create({
        user_id: user.id,
        name: data.name || null,
        gender: data.gender || null,
        city: data.city || null,
        pincode: data.pincode || null,
        availability: DEFAULT_AVAILABILITY,
      }, { transaction });

      // Create KoPartner profile if role is kopartner
      if (role === 'kopartner') {
        await KoPartnerProfile.create({
          user_id: user.id,
          services: [],
          profile_activated: true,
        }, { transaction });
      }

      // Create refresh token
      const refreshToken = generateRawToken();
      await RefreshToken.create({
        user_id: user.id,
        token_hash: hashToken(refreshToken),
        has_fcm_token: loginHasFcmToken(data),
        expires_at: addDays(new Date(), settings.jwt.refreshTokenExpireDays),
      }, { transaction });

      return {
        user,
        refreshToken,
        accessToken: createAccessToken(user.id, user.role),
      };
    });

    const fullProfile = await getFullProfile(result.user);
    
    // ✅ Get payment status for new user
    const paymentStatus = await this.getPaymentStatus(result.user);
    
    return {
      ...fullProfile,
      payment: paymentStatus,
      access_token: result.accessToken,
      refresh_token: result.refreshToken,
      token_type: 'bearer',
    };
  }

  /**
   * Login with password - ✅ WITH DEVICE FIELDS UPDATE
   */
  async login(identifier, password, ip, userAgent, deviceData = {}) {
    // Normalize phone if not email
    if (!identifier.includes('@')) {
      identifier = normalizePhone(identifier);
    }

    // Find user
    const user = identifier.includes('@')
      ? await User.findOne({ where: { email: identifier } })
      : await findUserByPhone(identifier);

    if (!user || !verifyPassword(password, user.hashed_password)) {
      throw new UnauthorizedError('Invalid credentials', 'INVALID_CREDENTIALS');
    }

    if (!user.is_active || user.is_deleted) {
      throw new ForbiddenError('Account is disabled', 'ACCOUNT_DISABLED');
    }

    // ✅ Update device info on login
    const deviceUpdateData = {};
    const deviceFields = [
      'device_type', 'device_name', 'device_id', 'brand', 'model',
      'brand_model', 'os_version', 'app_version', 'build_number', 'locale',
      'country_code', 'country_name', 'phone_country_code',
      'timezone', 'battery_level', 'is_charging', 'fcm_token'
    ];
    
    deviceFields.forEach(field => {
      if (deviceData[field] !== undefined && deviceData[field] !== null) {
        deviceUpdateData[field] = deviceData[field];
      }
    });
    
    // Always update last_active_at
    deviceUpdateData.last_active_at = new Date();
    deviceUpdateData.ip_address = ip || deviceData.ip_address || null;
    
    if (Object.keys(deviceUpdateData).length > 0) {
      await User.update(deviceUpdateData, { where: { id: user.id } });
    }

    // Create refresh token
    const refreshToken = generateRawToken();
    await RefreshToken.create({
      user_id: user.id,
      token_hash: hashToken(refreshToken),
      user_agent: userAgent || '',
      ip_address: ip,
      has_fcm_token: loginHasFcmToken(deviceData),
      expires_at: addDays(new Date(), settings.jwt.refreshTokenExpireDays),
    });

    // Update last login
    await user.update({ last_login: new Date() });

    const fullProfile = await getFullProfile(user);
    
    // ✅ Get payment status
    const paymentStatus = await this.getPaymentStatus(user);
    
    return {
      ...fullProfile,
      payment: paymentStatus,
      access_token: createAccessToken(user.id, user.role),
      refresh_token: refreshToken,
      token_type: 'bearer',
    };
  }

  /**
   * Login with OTP - ✅ WITH DEVICE FIELDS UPDATE
   */
  async loginWithOtp(data, ip, userAgent) {
    const identifier = data.phone || data.identifier;
    let user;

    if (identifier && identifier.includes('@')) {
      user = await User.findOne({ where: { email: identifier.trim() } });
    } else {
      const normalized = normalizePhone(identifier);
      user = await findUserByPhone(normalized);
    }

    if (!user) {
      throw new UnauthorizedError('Invalid credentials', 'INVALID_CREDENTIALS');
    }

    // Verify OTP
    const purpose = identifier.includes('@') ? 'verify_email' : 'verify_phone';
    const otpIdentifier = identifier.includes('@') ? user.email : user.phone;
    await verifyOtp(otpIdentifier, purpose, data.otp);

    // Update verification status
    if (!identifier.includes('@')) {
      await user.update({ is_phone_verified: true, last_login: new Date() });
    } else {
      await user.update({ is_email_verified: true, last_login: new Date() });
    }

    // ✅ Update device info on OTP login
    const deviceUpdateData = {};
    const deviceFields = [
      'device_type', 'device_name', 'device_id', 'brand', 'model',
      'brand_model', 'os_version', 'app_version', 'build_number', 'locale',
      'country_code', 'country_name', 'phone_country_code',
      'timezone', 'battery_level', 'is_charging', 'fcm_token'
    ];
    
    deviceFields.forEach(field => {
      if (data[field] !== undefined && data[field] !== null) {
        deviceUpdateData[field] = data[field];
      }
    });
    
    deviceUpdateData.last_active_at = new Date();
    deviceUpdateData.ip_address = ip || data.ip_address || null;
    
    if (Object.keys(deviceUpdateData).length > 0) {
      await User.update(deviceUpdateData, { where: { id: user.id } });
    }

    // Create refresh token
    const refreshToken = generateRawToken();
    await RefreshToken.create({
      user_id: user.id,
      token_hash: hashToken(refreshToken),
      user_agent: userAgent || '',
      ip_address: ip,
      has_fcm_token: loginHasFcmToken(data),
      expires_at: addDays(new Date(), settings.jwt.refreshTokenExpireDays),
    });

    const fullProfile = await getFullProfile(user);
    
    // ✅ Get payment status
    const paymentStatus = await this.getPaymentStatus(user);
    
    return {
      ...fullProfile,
      payment: paymentStatus,
      access_token: createAccessToken(user.id, user.role),
      refresh_token: refreshToken,
      token_type: 'bearer',
    };
  }

  /**
   * Logout - revoke refresh token
   */
  async logout(refreshToken) {
    await RefreshToken.update(
      { is_revoked: true },
      { where: { token_hash: hashToken(refreshToken) } }
    );
  }

  /**
   * Refresh access token
   */
  async refreshToken(refreshToken) {
    const token = await RefreshToken.findOne({
      where: { token_hash: hashToken(refreshToken) }
    });

    if (!token) {
      throw new UnauthorizedError('Invalid token', 'TOKEN_INVALID');
    }
    if (token.is_revoked) {
      throw new UnauthorizedError('Token has been revoked', 'TOKEN_REVOKED');
    }
    if (token.expires_at < new Date()) {
      throw new UnauthorizedError('Token has expired', 'TOKEN_EXPIRED');
    }

    const user = await User.findByPk(token.user_id);
    if (!user || !user.is_active || user.is_deleted) {
      throw new UnauthorizedError('User not found or inactive');
    }

    // ✅ Update last_active_at on refresh
    await User.update(
      { last_active_at: new Date() },
      { where: { id: user.id } }
    );

    return {
      access_token: createAccessToken(user.id, user.role),
      token_type: 'bearer',
    };
  }

  /**
   * Send OTP - UPDATED with actual SMS sending
   */
  async sendOtp(data) {
    let value;
    if (data.identifier_type === 'phone') {
      value = normalizePhone(data.value);
    } else {
      value = data.value.trim();
    }

    const user = data.identifier_type === 'phone'
      ? await findUserByPhone(value)
      : await User.findOne({ where: { email: value } });

    if (!user) {
      throw new NotFoundError('No account found with this identifier');
    }

    const purpose = data.identifier_type === 'phone' ? 'verify_phone' : 'verify_email';
    const identifier = data.identifier_type === 'phone' ? user.phone : user.email;

    // Rate limiting
    const existing = await latestOtp(identifier, purpose);
    if (existing && existing.expires_at - new Date() > 540000) {
      throw new AppError(429, 'OTP already sent. Try again in 60 seconds.', 'OTP_ALREADY_SENT');
    }

    // Invalidate old OTPs
    await OTPRecord.update(
      { is_used: true },
      { where: { identifier, purpose, is_used: false } }
    );

    // Create new OTP
    const otp = randomOtp();
    await OTPRecord.create({
      user_id: user.id,
      identifier,
      otp_code: otp,
      purpose,
      expires_at: addHours(new Date(), 10 / 60),
    });

    if (settings.debug) console.log(`OTP for ${identifier}: ${otp}`);

    // ✅ Send OTP via SMS or Email
    let smsSent = false;
    if (data.identifier_type === 'phone') {
      try {
        smsSent = await sendSmsOtp(identifier, otp, purpose);
        if (smsSent) {
          console.log(`✅ SMS OTP sent successfully to ${identifier}`);
        } else {
          console.log(`⚠️ SMS sending failed, but OTP is saved in DB: ${otp}`);
        }
      } catch (error) {
        console.error(`❌ Error sending SMS to ${identifier}:`, error.message);
      }
    } else {
      console.log(`📧 Email OTP sent to ${identifier}: ${otp}`);
    }

    return { 
      expires_in_seconds: 600,
      sms_sent: smsSent
    };
  }

  /**
   * Verify phone
   */
  async verifyPhone(user, otp) {
    await verifyOtp(user.phone, 'verify_phone', otp);
    await user.update({ is_phone_verified: true });
    return {
      id: user.id,
      phone: user.phone,
      email: user.email,
      role: user.role,
      is_active: user.is_active,
      is_email_verified: user.is_email_verified,
      is_phone_verified: true,
    };
  }

  /**
   * Verify email via OTP
   */
  async verifyEmailOtp(user, otp) {
    if (!user.email) {
      throw new BadRequestError('No email set on this account', 'NO_EMAIL');
    }
    await verifyOtp(user.email, 'verify_email', otp);
    await user.update({ is_email_verified: true });
    return {
      id: user.id,
      phone: user.phone,
      email: user.email,
      role: user.role,
      is_active: user.is_active,
      is_email_verified: true,
      is_phone_verified: user.is_phone_verified,
    };
  }

  /**
   * Verify email via token link
   */
  async verifyEmailToken(token) {
    const tokenHash = hashToken(token || '');
    const record = await EmailVerificationToken.findOne({
      where: {
        token_hash: tokenHash,
        is_used: false,
        expires_at: { [Op.gt]: new Date() },
      },
    });

    if (record) {
      await User.update({ is_email_verified: true }, { where: { id: record.user_id } });
      await record.update({ is_used: true });
      return true;
    }
    return false;
  }

  /**
   * Forgot password - send OTP
   */
  async forgotPassword(identifier) {
    if (!identifier.includes('@')) {
      identifier = normalizePhone(identifier);
    }

    const user = identifier.includes('@')
      ? await User.findOne({ where: { email: identifier } })
      : await findUserByPhone(identifier);

    if (user) {
      const otpIdentifier = identifier.includes('@') ? user.email : user.phone;
      
      // Invalidate old OTPs
      await OTPRecord.update(
        { is_used: true },
        { where: { user_id: user.id, purpose: 'forgot_password', is_used: false } }
      );

      const otp = randomOtp();
      await OTPRecord.create({
        user_id: user.id,
        identifier: otpIdentifier,
        otp_code: otp,
        purpose: 'forgot_password',
        expires_at: addHours(new Date(), 10 / 60),
      });

      if (settings.debug) console.log(`Forgot password OTP for ${otpIdentifier}: ${otp}`);

      if (!identifier.includes('@')) {
        try {
          await sendSmsOtp(user.phone, otp, 'forgot_password');
          console.log(`✅ Password reset OTP sent to ${user.phone}`);
        } catch (error) {
          console.error(`❌ Error sending password reset SMS:`, error.message);
        }
      } else {
        console.log(`📧 Email OTP sent to ${identifier}: ${otp}`);
      }
    }
  }

  /**
   * Reset password with OTP
   */
  async resetPassword(data) {
    let identifier = data.identifier;
    if (!identifier.includes('@')) {
      identifier = normalizePhone(identifier);
    }

    const user = identifier.includes('@')
      ? await User.findOne({ where: { email: identifier } })
      : await findUserByPhone(identifier);

    if (!user) {
      return;
    }

    const otpIdentifier = identifier.includes('@') ? user.email : user.phone;
    await verifyOtp(otpIdentifier, 'forgot_password', data.otp);
    
    await user.update({ hashed_password: hashPassword(data.new_password) });
    await RefreshToken.update({ is_revoked: true }, { where: { user_id: user.id } });
  }

  /**
   * Change password (authenticated)
   */
  async changePassword(user, data) {
    if (!verifyPassword(data.old_password, user.hashed_password)) {
      throw new UnauthorizedError('Old password is incorrect', 'INVALID_CREDENTIALS');
    }
    await user.update({ hashed_password: hashPassword(data.new_password) });
  }

  /**
   * Accept terms
   */
  async acceptTerms(user) {
    if (!user.terms_accepted_at) {
      await user.update({ terms_accepted_at: new Date() });
    }
  }

  // ============================================
  // ✅ ADMIN LOGIN METHOD (FIXED)
  // ============================================

  /**
   * Admin Login - Authenticate admin from admin table
   * POST /api/v1/admin/login
   */
  async adminLogin(username, password, ip, userAgent) {
    try {
      const Admin = AdminModel(sequelize);

      const admin = await Admin.findOne({
        where: {
          [Op.or]: [
            { username: username },
            { email: username }
          ]
        }
      });

      if (!admin) {
        throw new UnauthorizedError('Invalid admin credentials', 'INVALID_CREDENTIALS');
      }

      if (!admin.is_active) {
        throw new ForbiddenError('Admin account is not active', 'ACCOUNT_DISABLED');
      }

      const isPasswordValid = await verifyPassword(password, admin.hashed_password);
      if (!isPasswordValid) {
        throw new UnauthorizedError('Invalid admin credentials', 'INVALID_CREDENTIALS');
      }

      const otp = randomOtp();
      await admin.update({
        reset_otp: otp,
        reset_otp_expires: addMinutes(new Date(), 10),
        reset_otp_attempts: 0,
      });

      console.log(`[Admin] Login OTP for ${admin.email}: ${otp}`);

      try {
        const { sendEmail } = require('../utils/email');
        await sendEmail(
          admin.email,
          'KoPartner Admin Login OTP',
          `<p>Your admin login OTP is <strong>${otp}</strong>.</p><p>It expires in 10 minutes.</p>`
        );
      } catch (mailErr) {
        console.warn('[Admin] OTP email failed:', mailErr.message);
      }

      return {
        otp_required: true,
        email: admin.email,
        expires_in_seconds: 600,
      };
    } catch (error) {
      throw error;
    }
  }

  /**
   * Verify admin login OTP and issue token
   * POST /api/v1/admin/login-verify-otp
   */
  async adminVerifyLoginOtp(email, otp) {
    if (!email || !otp) {
      throw new BadRequestError('Email and OTP are required', 'OTP_REQUIRED');
    }

    const Admin = AdminModel(sequelize);
    const admin = await Admin.findOne({
      where: {
        [Op.or]: [{ username: email }, { email }],
        is_active: true,
      },
    });

    if (!admin) {
      throw new UnauthorizedError('Invalid email or OTP', 'INVALID_OTP');
    }

    if (!admin.reset_otp || !admin.reset_otp_expires) {
      throw new BadRequestError('No OTP request found. Login with password first.', 'OTP_NOT_FOUND');
    }

    if (new Date(admin.reset_otp_expires) < new Date()) {
      throw new BadRequestError('OTP has expired', 'OTP_EXPIRED');
    }

    if ((admin.reset_otp_attempts || 0) >= 5) {
      throw new BadRequestError('Too many failed attempts. Login again.', 'OTP_MAX_ATTEMPTS');
    }

    if (String(otp).trim() !== String(admin.reset_otp).trim()) {
      await admin.increment('reset_otp_attempts');
      throw new UnauthorizedError('Invalid OTP', 'INVALID_OTP');
    }

    const accessToken = createAccessToken(admin.id, 'admin');
    const refreshToken = generateRawToken();

    await admin.update({
      last_login: new Date(),
      reset_otp: null,
      reset_otp_expires: null,
      reset_otp_attempts: 0,
    });

    const adminData = admin.toJSON();
    delete adminData.hashed_password;
    delete adminData.reset_otp;
    delete adminData.reset_otp_expires;
    delete adminData.reset_otp_attempts;

    return {
      admin: adminData,
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'bearer',
    };
  }

  // ============================================
  // ✅ DELETE ACCOUNT (WITHOUT OTP)
  // ============================================

  /**
   * Delete user account WITHOUT password verification
   * DELETE /api/v1/auth/delete-account
   */
  async deleteAccount(identifier) {
    // Normalize phone if not email
    if (!identifier.includes('@')) {
      identifier = normalizePhone(identifier);
    }

    // Find user by identifier
    const user = identifier.includes('@')
      ? await User.findOne({ where: { email: identifier } })
      : await findUserByPhone(identifier);

    if (!user) {
      throw new NotFoundError('User not found', 'USER_NOT_FOUND');
    }

    if (!user.is_active || user.is_deleted) {
      throw new ForbiddenError('Account is disabled or already deleted', 'ACCOUNT_DISABLED');
    }

    // ❌ Password verification removed

    // Start transaction
    const transaction = await sequelize.transaction();

    try {
      // Delete all related data in correct order (foreign key constraints)
      await this.deleteUserRelatedData(user.id, transaction);

      // Hard delete user (permanent)
      await User.destroy({
        where: { id: user.id },
        transaction
      });

      await transaction.commit();

      // Log activity (optional)
      try {
        const ActivityLog = require('../../models/ActivityLog');
        await ActivityLog.create({
          user_id: user.id,
          action: 'ACCOUNT_DELETED',
          details: {
            identifier: identifier,
            deleted_at: new Date().toISOString()
          }
        });
      } catch (logError) {
        // Silently fail if ActivityLog doesn't exist
        console.log('Activity log skipped:', logError.message);
      }

      return {
        success: true,
        message: 'Account deleted successfully',
        user_id: user.id
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  /**
   * Delete all user related data
   */
  async deleteUserRelatedData(userId, transaction) {
    const models = require('../../models');
    
    // List of models to delete in order (respecting foreign key constraints)
    const deleteOrder = [
      // 1. Session tokens and auth related
      'RefreshToken',
      'TokenBlacklist',
      
      // 2. OTP records
      'OTPRecord',
      'EmailVerificationToken',
      
      // 3. Notifications
      'Notification',
      'NotificationPreference',
      
      // 4. Documents and media
      'Document',
      'Media',
      
      // 5. Reviews and ratings
      'Review',
      'Rating',
      
      // 6. Payments and transactions
      'Payment',
      'Transaction',
      'Membership',
      'Subscription',
      
      // 7. Bookings and services
      'Booking',
      'ServiceRequest',
      'ServiceHistory',
      
      // 8. KoPartner related
      'KoPartnerProfile',
      'KoPartnerAvailability',
      'KoPartnerService',
      'KoPartnerReview',
      
      // 9. User profile
      'Profile',
      
      // 10. User settings
      'UserSetting',
      'UserPreference',
      'UserDevice',
      
      // 11. Chat and messages
      'Message',
      'Conversation',
      'ChatHistory',
      
      // 12. Activity logs
      'ActivityLog',
      'AuditLog',
    ];

    for (const modelName of deleteOrder) {
      try {
        const Model = models[modelName];
        if (Model) {
          await Model.destroy({
            where: { user_id: userId },
            transaction
          });
          console.log(`✅ Deleted from ${modelName} for user ${userId}`);
        }
      } catch (error) {
        // If model doesn't exist or column doesn't exist, skip silently
        console.log(`⚠️ Skipped ${modelName}: ${error.message}`);
      }
    }
  }

  /**
   * Invalidate all user tokens
   */
  async invalidateAllTokens(userId, transaction) {
    try {
      const models = require('../../models');
      
      // Revoke all refresh tokens
      await models.RefreshToken.update(
        { is_revoked: true },
        { 
          where: { user_id: userId },
          transaction 
        }
      );
      
      // Delete all tokens (optional)
      await models.Token.destroy({
        where: { user_id: userId },
        transaction
      });
      
      console.log(`✅ All tokens invalidated for user ${userId}`);
    } catch (error) {
      console.log(`⚠️ Token invalidation skipped: ${error.message}`);
    }
  }
}

module.exports = new AuthService();