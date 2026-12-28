/**
 * User Service - Profile management business logic
 */

const { Op, QueryTypes } = require('sequelize');
const axios = require('axios');
const nodemailer = require('nodemailer');
const { sequelize } = require('../../db');
const {
  User,
  Profile,
  KoPartnerProfile,
  OTPRecord,
  ProfilePhotoHistory,
  UserDocument,
  DocumentTypeConfig,
  ServiceCatalog,
  Transaction,
  Membership,
} = require('../../models');
const {
  handleUpload,
  deleteFromS3,
  generatePresignedUrl,
  serializeDocument,
  serializeDocumentDetail,
  serializeDocumentType,
} = require('../utils/s3');
const {
  normalizePhone,
  findUserByPhone,
  getFullProfile,
  recalculateProfile,
  normalizeAvailability,
  addHours,
  randomOtp,
  verifyOtp,
  activeMembership,
} = require('../utils/helpers');
const {
  BadRequestError,
  NotFoundError,
  ConflictError,
  ForbiddenError,
} = require('../errors');

// ✅ IMPORT EMAIL SERVICE
const { sendOtpEmail } = require('../utils/email');

// ✅ Gmail Transporter (Fallback)
const gmailTransporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_EMAIL || process.env.SMTP_USER,
    pass: process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS,
  },
});

const DEFAULT_DOCUMENT_TYPES = [
  {
    key: 'aadhaar',
    label: 'Aadhaar Card',
    allowed_file_types: ['image/jpeg', 'image/png', 'application/pdf'],
    max_size_mb: 5,
    is_required: true,
    display_order: 1,
  },
  {
    key: 'pan',
    label: 'PAN Card',
    allowed_file_types: ['image/jpeg', 'image/png', 'application/pdf'],
    max_size_mb: 5,
    is_required: true,
    display_order: 2,
  },
  {
    key: 'address_proof',
    label: 'Address Proof',
    allowed_file_types: ['image/jpeg', 'image/png', 'application/pdf'],
    max_size_mb: 5,
    is_required: false,
    display_order: 3,
  },
];

let defaultDocTypesEnsured = false;

class UserService {
  async ensureDefaultDocumentTypes() {
    if (defaultDocTypesEnsured) return;
    for (const docType of DEFAULT_DOCUMENT_TYPES) {
      await DocumentTypeConfig.findOrCreate({
        where: { key: docType.key },
        defaults: {
          ...docType,
          is_active: true,
        },
      });
    }
    defaultDocTypesEnsured = true;
  }

  resolveDocumentFileUrl(doc) {
    // Identity documents are private on S3: null makes the caller sign a short-lived link
    if (doc.s3_key?.startsWith('documents/')) {
      return null;
    }
    if (doc.file_url?.startsWith('http://') || doc.file_url?.startsWith('https://')) {
      return doc.file_url;
    }
    if (doc.file_url?.startsWith('/uploads')) {
      return doc.file_url;
    }
    if (doc.file_url?.includes('/uploads/')) {
      return doc.file_url.slice(doc.file_url.indexOf('/uploads/'));
    }
    if (doc.s3_key) {
      return null;
    }
    return doc.file_url || null;
  }

  async getProfile(user) {
    const existing = await Profile.findOne({
      where: { user_id: user.id },
      attributes: ['profile_completed'],
    });
    if (!existing?.profile_completed) {
      await recalculateProfile(user.id);
    }
    const fullProfile = await getFullProfile(user);
    const paymentStatus = await this.getPaymentStatus(user);
    return {
      ...fullProfile,
      payment: paymentStatus
    };
  }

  async getPaymentStatus(user) {
    let hasPayment = false;
    let requiresPayment = false;
    let redirectTo = null;
    let status = 'none';
    let message = '';

    if (user.role === 'kopartner') {
      const membership = await activeMembership(user.id);
      hasPayment = !!membership;
      requiresPayment = !membership;
      status = membership ? 'active' : 'membership_required';
      redirectTo = membership ? null : '/membership';
      message = membership ? 'Membership active' : 'Membership required to access dashboard';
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
      message = hasAvailableCredit ? 'Service credit available' : 'Service credit required to access dashboard';

      if (totalCredits > 0 && !hasAvailableCredit) {
        status = 'exhausted';
        message = 'All service credits have been used. Please purchase more.';
        redirectTo = '/services';
      }
    }

    return {
      has_payment: hasPayment,
      requires_payment: requiresPayment,
      redirect_to: redirectTo,
      status: status,
      message: message
    };
  }

  // ============================================
  // Device / FCM helpers (mobile app)
  // ============================================

  async updateDeviceInfo(user, data = {}) {
    const allowed = [
      'device_type', 'device_name', 'device_id', 'brand', 'model',
      'brand_model', 'os_version', 'app_version', 'build_number', 'locale',
    ];
    const updates = { last_active_at: new Date() };
    for (const key of allowed) {
      if (data[key] !== undefined && data[key] !== null) updates[key] = data[key];
    }
    await User.update(updates, { where: { id: user.id } });
    return { updated: true, ...updates };
  }

  async updateFcmToken(user, fcmToken) {
    const token = String(fcmToken || '').trim();
    if (!token) {
      throw new BadRequestError('FCM token is required', 'FCM_TOKEN_REQUIRED');
    }
    await User.update(
      { fcm_token: token, last_active_at: new Date() },
      { where: { id: user.id } }
    );
    return { updated: true, has_fcm: true };
  }

  async clearFcmToken(user) {
    await User.update({ fcm_token: null }, { where: { id: user.id } });
    return { updated: true, has_fcm: false };
  }

  async updateCountryInfo(user, data = {}) {
    const updates = { last_active_at: new Date() };
    ['country_code', 'country_name', 'phone_country_code', 'timezone', 'locale'].forEach((key) => {
      if (data[key] !== undefined && data[key] !== null) updates[key] = data[key];
    });
    await User.update(updates, { where: { id: user.id } });
    return { updated: true, ...updates };
  }

  async updateBatteryInfo(user, data = {}) {
    const updates = { last_active_at: new Date() };
    if (data.battery_level !== undefined) updates.battery_level = data.battery_level;
    if (data.is_charging !== undefined) updates.is_charging = data.is_charging;
    await User.update(updates, { where: { id: user.id } });
    return { updated: true, ...updates };
  }

  async updateProfile(user, data) {
    const { services, upi_id, ...profileData } = data;

    // Normalize mobile (isActive/from/to) + web (enabled/start/end) availability
    if (profileData.availability && Array.isArray(profileData.availability)) {
      profileData.availability = normalizeAvailability(profileData.availability);
    }
    
    const profile = await Profile.findOne({ where: { user_id: user.id } });
    if (!profile) {
      throw new NotFoundError('Profile not found', 'PROFILE_NOT_FOUND');
    }

    if (Object.keys(profileData).length > 0) {
      await profile.update(profileData);
    }

    if (user.role === 'kopartner') {
      const kp = await KoPartnerProfile.findOne({ where: { user_id: user.id } });
      if (kp) {
        if (services) {
          await kp.update({ services });
        }
        if (upi_id !== undefined) {
          await kp.update({ upi_id });
        }
      }
    }

    await recalculateProfile(user.id);
    return Profile.findOne({ where: { user_id: user.id } });
  }

  async uploadPhoto(user, file) {
    if (!file) {
      throw new BadRequestError('File is required', 'FILE_REQUIRED');
    }

    const profile = await Profile.findOne({ where: { user_id: user.id } });
    if (!profile) {
      throw new NotFoundError('Profile not found', 'PROFILE_NOT_FOUND');
    }

    const saved = await handleUpload(file, 'photos', user.id);
    const old = await ProfilePhotoHistory.findOne({
      where: { user_id: user.id, is_current: true },
    });

    await ProfilePhotoHistory.create({
      user_id: user.id,
      profile_id: profile.id,
      s3_key: saved.key,
      s3_url: saved.url,
      is_current: true,
    });

    if (old) {
      await old.update({ is_current: false, is_deleted: true, deleted_at: new Date() });
      deleteFromS3(old.s3_key).catch((err) => {
        console.error('Failed to delete old photo from S3:', err);
      });
    }

    await profile.update({ profile_photo: saved.url, updated_at: new Date() });
    await recalculateProfile(user.id);

    return { profile_photo: saved.url };
  }

  async deletePhoto(user) {
    const profile = await Profile.findOne({ where: { user_id: user.id } });
    if (!profile?.profile_photo) {
      throw new BadRequestError('No profile photo to delete', 'NO_PHOTO');
    }

    const old = await ProfilePhotoHistory.findOne({
      where: { user_id: user.id, is_current: true },
    });

    await profile.update({ profile_photo: null, updated_at: new Date() });

    if (old) {
      await old.update({ is_current: false, is_deleted: true, deleted_at: new Date() });
      deleteFromS3(old.s3_key).catch((err) => {
        console.error('Failed to delete photo from S3:', err);
      });
    }

    await recalculateProfile(user.id);
  }

  async acceptTerms(user) {
    if (!user) {
      throw new NotFoundError('User not found', 'USER_NOT_FOUND');
    }

    if (user.terms_accepted_at) {
      return {
        already_accepted: true,
        terms_accepted_at: user.terms_accepted_at,
        message: 'Terms already accepted',
      };
    }

    await user.update({
      terms_accepted_at: new Date(),
    });

    return {
      already_accepted: false,
      terms_accepted_at: new Date(),
      message: 'Terms accepted successfully',
    };
  }

  // ✅ WORKING CHANGE PHONE - SMS + EMAIL
  async changePhone(user, data) {
    const newPhone = normalizePhone(data.new_phone);
    
    console.log(`📞 [changePhone] Starting for user ${user.id}, new phone: ${newPhone}`);
    
    if (newPhone === user.phone) {
      throw new BadRequestError('This is already your phone number', 'SAME_PHONE');
    }

    const existing = await findUserByPhone(newPhone);
    if (existing) {
      throw new ConflictError('Phone number already registered', 'PHONE_EXISTS');
    }

    const otp = randomOtp();
    console.log(`🔑 [changePhone] Generated OTP: ${otp}`);
    
    await OTPRecord.update(
      { is_used: true },
      { where: { user_id: user.id, purpose: 'verify_phone', is_used: false } }
    );
    await OTPRecord.create({
      user_id: user.id,
      identifier: newPhone,
      otp_code: otp,
      purpose: 'verify_phone',
      expires_at: addHours(new Date(), 10 / 60),
    });

    console.log(`📱 [changePhone] OTP for ${newPhone}: ${otp}`);
    
    // ✅ SEND SMS VIA FAST2SMS - SAME AS LOGIN
    let smsSent = false;
    try {
      const templateId = process.env.DLT_OTP_TEMPLATE_ID || '201186';
      const variables = `${otp}|`;
      const apiKey = process.env.FAST2SMS_API_KEY;
      const senderId = process.env.FAST2SMS_SENDER_ID || 'KOPART';
      
      console.log(`📤 Sending SMS to ${newPhone} with template: ${templateId}`);
      
      const response = await axios.get("https://www.fast2sms.com/dev/bulkV2", {
        params: {
          authorization: apiKey,
          route: "dlt",
          sender_id: senderId,
          message: templateId,
          variables_values: variables,
          flash: "0",
          numbers: newPhone,
        },
        timeout: 15000,
      });

      console.log(`📨 Fast2SMS Response:`, response.data);

      if (response.status === 200 && response.data.return === true) {
        console.log(`✅ SMS sent successfully to ${newPhone}`);
        smsSent = true;
      } else {
        console.log(`⚠️ SMS failed: ${response.data.message}`);
      }
    } catch (err) {
      console.error(`❌ SMS error:`, err.message);
    }

    // ✅ EMAIL FALLBACK IF SMS FAILS
    if (!smsSent) {
      console.log(`📤 [changePhone] SMS failed, trying email...`);
      try {
        await sendOtpEmail(user.email, otp, 'verify_phone');
        console.log(`✅ [changePhone] Email sent to ${user.email}`);
      } catch (err) {
        console.error(`❌ [changePhone] Email error:`, err.message);
        
        // ✅ DIRECT GMAIL AS LAST RESORT
        try {
          console.log(`📤 [changePhone] Attempting direct Gmail to ${user.email}...`);
          await gmailTransporter.sendMail({
            from: `"KoPartner" <${process.env.GMAIL_EMAIL || process.env.SMTP_USER}>`,
            to: user.email,
            subject: 'OTP for Phone Change',
            html: `
              <h1>OTP for Phone Change</h1>
              <p>Your OTP for changing phone number to <strong>${newPhone}</strong> is:</p>
              <h2 style="color: #7C3AED; font-size: 32px; letter-spacing: 4px;">${otp}</h2>
              <p>This OTP is valid for 10 minutes.</p>
              <p>If you didn't request this, please ignore this email.</p>
              <hr>
              <p style="color: #6b7280; font-size: 12px;">KoPartner — India's #1 Social Support Platform</p>
            `
          });
          console.log(`✅ [changePhone] Direct Gmail sent to ${user.email}`);
        } catch (gmailErr) {
          console.error(`❌ [changePhone] All methods failed. OTP: ${otp}`);
        }
      }
    }

    console.log(`📞 [changePhone] Completed for ${newPhone}`);
    return { expires_in_seconds: 600 };
  }

  async verifyChangePhone(user, data) {
    console.log(`🔐 [verifyChangePhone] Verifying OTP for user ${user.id}`);
    
    const record = await OTPRecord.findOne({
      where: {
        user_id: user.id,
        purpose: 'verify_phone',
        is_used: false,
        expires_at: { [Op.gt]: new Date() },
      },
      order: [['created_at', 'DESC']],
    });

    if (!record) {
      throw new BadRequestError('Invalid or expired OTP', 'OTP_EXPIRED');
    }

    await record.increment('attempts');
    await record.reload();

    if (record.attempts > 5) {
      await record.update({ is_used: true });
      throw new BadRequestError('Too many wrong attempts', 'OTP_MAX_ATTEMPTS');
    }

    if (record.otp_code !== data.otp) {
      throw new BadRequestError('Invalid OTP', 'OTP_INVALID');
    }

    await record.update({ is_used: true });
    await user.update({ phone: record.identifier, is_phone_verified: true });

    console.log(`✅ [verifyChangePhone] Phone updated to ${record.identifier}`);

    return {
      id: user.id,
      phone: user.phone,
      email: user.email,
      role: user.role,
    };
  }

  // ✅ WORKING CHANGE EMAIL
  async changeEmail(user, data) {
    const newEmail = data.new_email.trim().toLowerCase();

    console.log(`📧 [changeEmail] Starting for user ${user.id}, new email: ${newEmail}`);

    if (newEmail === user.email) {
      throw new BadRequestError('This is already your email', 'SAME_EMAIL');
    }

    const existing = await User.findOne({ where: { email: newEmail } });
    if (existing) {
      throw new ConflictError('Email already registered to another account', 'EMAIL_EXISTS');
    }

    const otp = randomOtp();
    console.log(`🔑 [changeEmail] Generated OTP: ${otp}`);

    await OTPRecord.update(
      { is_used: true },
      { where: { user_id: user.id, purpose: 'verify_email', is_used: false } }
    );
    await OTPRecord.create({
      user_id: user.id,
      identifier: newEmail,
      otp_code: otp,
      purpose: 'verify_email',
      expires_at: addHours(new Date(), 10 / 60),
    });

    console.log(`📧 [changeEmail] OTP for ${newEmail}: ${otp}`);
    
    // ✅ SEND EMAIL
    let emailSent = false;
    try {
      console.log(`📤 [changeEmail] Attempting email to ${newEmail}...`);
      await sendOtpEmail(newEmail, otp, 'verify_email');
      emailSent = true;
      console.log(`✅ [changeEmail] Email sent to ${newEmail}`);
    } catch (err) {
      console.error(`❌ [changeEmail] Email error:`, err.message);
      
      // ✅ DIRECT GMAIL AS FALLBACK
      try {
        console.log(`📤 [changeEmail] Attempting direct Gmail to ${newEmail}...`);
        await gmailTransporter.sendMail({
          from: `"KoPartner" <${process.env.GMAIL_EMAIL || process.env.SMTP_USER}>`,
          to: newEmail,
          subject: 'OTP for Email Change',
          html: `
            <h1>OTP for Email Change</h1>
            <p>Your OTP for changing email address is:</p>
            <h2 style="color: #7C3AED; font-size: 32px; letter-spacing: 4px;">${otp}</h2>
            <p>This OTP is valid for 10 minutes.</p>
            <p>If you didn't request this, please ignore this email.</p>
            <hr>
            <p style="color: #6b7280; font-size: 12px;">KoPartner — India's #1 Social Support Platform</p>
          `
        });
        emailSent = true;
        console.log(`✅ [changeEmail] Direct Gmail sent to ${newEmail}`);
      } catch (gmailErr) {
        console.error(`❌ [changeEmail] Direct Gmail failed:`, gmailErr.message);
      }
    }

    if (!emailSent) {
      console.log(`⚠️ [changeEmail] All email attempts failed. OTP: ${otp}`);
      console.log(`🔑 [changeEmail] PLEASE COPY THIS OTP: ${otp}`);
    }

    console.log(`📧 [changeEmail] Completed for ${newEmail}`);
    return { expires_in_seconds: 600 };
  }

  async verifyChangeEmail(user, data) {
    console.log(`🔐 [verifyChangeEmail] Verifying OTP for user ${user.id}`);
    
    const record = await OTPRecord.findOne({
      where: {
        user_id: user.id,
        purpose: 'verify_email',
        is_used: false,
        expires_at: { [Op.gt]: new Date() },
      },
      order: [['created_at', 'DESC']],
    });

    if (!record) {
      throw new BadRequestError('Invalid or expired OTP. Please request a new one.', 'OTP_EXPIRED');
    }

    await record.increment('attempts');
    await record.reload();

    if (record.attempts > 5) {
      await record.update({ is_used: true });
      throw new BadRequestError('Too many wrong attempts.', 'OTP_MAX_ATTEMPTS');
    }

    if (record.otp_code !== data.otp) {
      throw new BadRequestError('Invalid OTP', 'OTP_INVALID');
    }

    await record.update({ is_used: true });
    await user.update({ email: record.identifier, is_email_verified: true });

    console.log(`✅ [verifyChangeEmail] Email updated to ${record.identifier}`);

    return {
      id: user.id,
      phone: user.phone,
      email: user.email,
      role: user.role,
    };
  }

  async upgradeToKoPartner(user, data) {
    const services = Array.isArray(data.services) ? data.services : [];

    for (const entry of services) {
      const svc = await ServiceCatalog.findOne({
        where: { key: entry.service_key, is_active: true },
      });
      if (!svc) {
        throw new BadRequestError(`Invalid service key: ${entry.service_key}`, 'INVALID_SERVICE_KEY');
      }
    }

    // Role client → kopartner sirf membership payment success ke baad (paymentService._activateMembership)
    const [kp] = await KoPartnerProfile.findOrCreate({
      where: { user_id: user.id },
      defaults: {
        services,
        upi_id: data.upi_id || null,
        profile_activated: false,
        membership_paid: false,
      },
    });
    await kp.update({
      services,
      upi_id: data.upi_id || null,
      ...(user.role === 'client'
        ? { profile_activated: false, membership_paid: false }
        : {}),
    });
    await recalculateProfile(user.id);
    await user.reload();
    return {
      ...kp.toJSON(),
      role: user.role,
      pending_membership: user.role === 'client',
    };
  }

  async getDocuments(user) {
    await this.ensureDefaultDocumentTypes();

    const [documents, documentTypes] = await Promise.all([
      UserDocument.findAll({
        where: { user_id: user.id },
        order: [['uploaded_at', 'DESC']],
      }),
      DocumentTypeConfig.findAll({
        where: { is_active: true },
        order: [['display_order', 'ASC']],
      }),
    ]);

    return {
      documents: documents.map(serializeDocument),
      document_types: documentTypes.map(serializeDocumentType),
    };
  }

  async uploadDocument(user, data, file) {
    if (!file) {
      throw new BadRequestError('File is required', 'FILE_REQUIRED');
    }

    const docType = await DocumentTypeConfig.findOne({
      where: { key: data.doc_type_key, is_active: true },
    });
    if (!docType) {
      throw new BadRequestError(`Invalid document type: ${data.doc_type_key}`, 'INVALID_DOC_TYPE');
    }

    const saved = await handleUpload(file, 'documents', user.id, docType);
    const doc = await UserDocument.create({
      user_id: user.id,
      doc_type_key: data.doc_type_key,
      label: data.label || null,
      s3_key: saved.key,
      file_url: saved.url,
      status: 'pending',
    });

    return serializeDocument(doc);
  }

  async getDocument(user, documentId) {
    const doc = await UserDocument.findByPk(documentId);
    if (!doc || doc.user_id !== user.id) {
      throw new NotFoundError('Document not found', 'DOCUMENT_NOT_FOUND');
    }

    let fileUrl = this.resolveDocumentFileUrl(doc);
    
    if (!fileUrl && doc.s3_key) {
      try {
        console.log(`🔑 Generating presigned URL for: ${doc.s3_key}`);
        fileUrl = await generatePresignedUrl(doc.s3_key, 300);
        console.log(`✅ Presigned URL generated`);
      } catch (err) {
        console.error('❌ Failed to generate presigned URL:', err);
        fileUrl = doc.file_url;
      }
    }

    if (!fileUrl) {
      fileUrl = doc.file_url;
    }

    return serializeDocumentDetail(doc, fileUrl);
  }

  async updateDocument(user, documentId, data, file) {
    const doc = await UserDocument.findByPk(documentId);
    if (!doc || doc.user_id !== user.id) {
      throw new NotFoundError('Document not found', 'DOCUMENT_NOT_FOUND');
    }
    if (doc.status === 'verified') {
      throw new ForbiddenError('Cannot modify a verified document', 'DOCUMENT_VERIFIED');
    }

    const updates = {};
    if (data.label !== undefined) updates.label = data.label;

    if (file) {
      const docType = await DocumentTypeConfig.findOne({
        where: { key: doc.doc_type_key, is_active: true },
      });
      const saved = await handleUpload(file, 'documents', user.id, docType);
      const oldKey = doc.s3_key;
      Object.assign(updates, {
        s3_key: saved.key,
        file_url: saved.url,
        status: 'pending',
        rejection_reason: null,
      });
      if (oldKey) {
        deleteFromS3(oldKey).catch((err) => {
          console.error('Failed to delete old document from S3:', err);
        });
      }
    }

    await doc.update(updates);
    await doc.reload();
    return serializeDocument(doc);
  }

  async deleteDocument(user, documentId) {
    const doc = await UserDocument.findByPk(documentId);
    if (!doc || doc.user_id !== user.id) {
      throw new NotFoundError('Document not found', 'DOCUMENT_NOT_FOUND');
    }

    const oldKey = doc.s3_key;
    await doc.destroy();

    if (oldKey) {
      deleteFromS3(oldKey).catch((err) => {
        console.error('Failed to delete document from S3:', err);
      });
    }
  }

  async getPublicProfile(userId) {
    const user = await User.findByPk(userId);
    if (!user || user.is_deleted || !user.is_active) {
      throw new NotFoundError('User not found', 'USER_NOT_FOUND');
    }

    const [profile, kp] = await Promise.all([
      Profile.findOne({ where: { user_id: user.id } }),
      KoPartnerProfile.findOne({ where: { user_id: user.id } }),
    ]);

    return {
      id: user.id,
      name: profile?.name || null,
      city: profile?.city || null,
      profile_photo: profile?.profile_photo || null,
      bio: profile?.bio || null,
      hobbies: profile?.hobbies || [],
      role: user.role,
      kopartner_profile: user.role === 'kopartner' ? kp : null,
    };
  }
}

module.exports = new UserService();