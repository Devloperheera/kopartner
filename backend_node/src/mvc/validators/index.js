/**
 * Express Validators for all routes
 */

const { body, param, query, header } = require('express-validator');
const { normalizePhone } = require('../utils/helpers');

// ---------- AUTH VALIDATORS ----------
// ---------- AUTH VALIDATORS ----------
const authValidators = {
  register: [
    body('phone')
      .notEmpty().withMessage('Phone number is required')
      .custom((value) => {
        try {
          normalizePhone(value);
          return true;
        } catch {
          throw new Error('Invalid Indian phone number');
        }
      }),
    body('email')
      .isEmail().withMessage('Valid email is required')
      .normalizeEmail(),
    body('password')
      .notEmpty().withMessage('Password is required'),
    body('name')
      .optional()
      .isString().withMessage('Name must be a string')
      .trim()
      .isLength({ min: 2, max: 100 }).withMessage('Name must be between 2 and 100 characters'),
    body('gender')
      .optional()
      .isIn(['male', 'female', 'other']).withMessage('Gender must be male, female, or other'),
    body('city')
      .optional()
      .isString().withMessage('City must be a string')
      .trim(),
    body('pincode')
      .optional()
      .isPostalCode('IN').withMessage('Invalid Indian pincode'),
    body('role_preference')
      .optional()
      .isIn(['client', 'kopartner', 'both']).withMessage('Invalid role preference'),
  ],

  login: [
    body('identifier')
      .notEmpty().withMessage('Email or phone is required'),
    body('password')
      .notEmpty().withMessage('Password is required'),
  ],

  loginOtp: [
    body('phone')
      .optional()
      .custom((value) => {
        try {
          normalizePhone(value);
          return true;
        } catch {
          throw new Error('Invalid phone number');
        }
      }),
    body('identifier')
      .optional()
      .isString().withMessage('Identifier must be a string'),
    body('otp')
      .isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits')
      .isNumeric().withMessage('OTP must be numeric'),
  ],

  logout: [
    body('refresh_token')
      .notEmpty().withMessage('Refresh token is required'),
  ],

  refresh: [
    body('refresh_token')
      .notEmpty().withMessage('Refresh token is required'),
  ],

  sendOtp: [
    body('identifier_type')
      .isIn(['phone', 'email']).withMessage('identifier_type must be phone or email'),
    body('value')
      .notEmpty().withMessage('Value is required')
      .custom((value, { req }) => {
        if (req.body.identifier_type === 'phone') {
          try {
            normalizePhone(value);
            return true;
          } catch {
            throw new Error('Invalid phone number');
          }
        }
        return true;
      }),
  ],

  verifyOtp: [
    body('otp')
      .isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits')
      .isNumeric().withMessage('OTP must be numeric'),
  ],

  forgotPassword: [
    body('identifier')
      .notEmpty().withMessage('Email or phone is required'),
  ],

  resetPassword: [
    body('identifier')
      .notEmpty().withMessage('Email or phone is required'),
    body('otp')
      .isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits')
      .isNumeric().withMessage('OTP must be numeric'),
    body('new_password')
      .notEmpty().withMessage('New password is required'),
  ],

  changePassword: [
    body('old_password')
      .notEmpty().withMessage('Old password is required'),
    body('new_password')
      .notEmpty().withMessage('New password is required'),
  ],

  // ✅ DELETE ACCOUNT VALIDATION - WITHOUT PASSWORD
  deleteAccount: [
    body('identifier')
      .notEmpty().withMessage('Phone or email is required')
      .trim(),
    // ❌ Password validation removed
  ],
};

// ---------- USER VALIDATORS ----------

const userValidators = {
  updateProfile: [
    body('name')
      .optional()
      .isString().withMessage('Name must be a string')
      .trim()
      .isLength({ min: 2, max: 100 }).withMessage('Name must be between 2 and 100 characters'),
    body('gender')
      .optional()
      .isIn(['male', 'female', 'other']).withMessage('Gender must be male, female, or other'),
    body('city')
      .optional()
      .isString().withMessage('City must be a string')
      .trim(),
    body('pincode')
      .optional()
      .isPostalCode('IN').withMessage('Invalid Indian pincode'),
    body('birth_year')
      .optional()
      .isInt({ min: 1900, max: new Date().getFullYear() }).withMessage('Invalid birth year'),
    body('bio')
      .optional()
      .isString().withMessage('Bio must be a string')
      .isLength({ max: 500 }).withMessage('Bio must be less than 500 characters'),
    body('hobbies')
      .optional()
      .isArray().withMessage('Hobbies must be an array'),
  ],

  changePhone: [
    body('new_phone')
      .notEmpty().withMessage('New phone number is required')
      .custom((value) => {
        try {
          normalizePhone(value);
          return true;
        } catch {
          throw new Error('Invalid phone number');
        }
      }),
  ],

  changeEmail: [
    body('new_email')
      .isEmail().withMessage('Valid email is required')
      .normalizeEmail(),
  ],

  verifyChange: [
    body('otp')
      .isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits')
      .isNumeric().withMessage('OTP must be numeric'),
  ],

  uploadDocument: [
    body('doc_type_key')
      .notEmpty().withMessage('Document type is required')
      .isString().withMessage('Document type must be a string'),
    body('label')
      .optional()
      .isString().withMessage('Label must be a string')
      .isLength({ max: 100 }).withMessage('Label must be less than 100 characters'),
  ],

  updateDocument: [
    body('label')
      .optional()
      .isString().withMessage('Label must be a string')
      .isLength({ max: 100 }).withMessage('Label must be less than 100 characters'),
  ],

  kopartnerUpgrade: [
    body('services')
      .isArray({ min: 1 }).withMessage('At least one service is required')
      .custom((services) => {
        for (const service of services) {
          if (!service.service_key) {
            throw new Error('Each service must have a service_key');
          }
        }
        return true;
      }),
    body('upi_id')
      .optional()
      .isString().withMessage('UPI ID must be a string')
      .isLength({ max: 100 }).withMessage('UPI ID must be less than 100 characters'),
  ],
};

// ---------- BOOKING VALIDATORS ----------

const bookingValidators = {
  assignBooking: [
    body('transaction_id')
      .notEmpty().withMessage('Transaction ID is required')
      .isUUID().withMessage('Invalid transaction ID'),
    body('kopartner_id')
      .notEmpty().withMessage('KoPartner ID is required')
      .isUUID().withMessage('Invalid KoPartner ID'),
    body('preferred_date')
      .isISO8601().withMessage('Invalid date format')
      .custom((value) => {
        const date = new Date(value);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (date < today) {
          throw new Error('Preferred date cannot be in the past');
        }
        return true;
      }),
    body('preferred_time')
      .matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('Invalid time format (HH:MM)'),
    body('notes')
      .optional()
      .isString().withMessage('Notes must be a string')
      .isLength({ max: 500 }).withMessage('Notes must be less than 500 characters'),
  ],

  rejectBooking: [
    body('reason')
      .notEmpty().withMessage('Rejection reason is required')
      .isString().withMessage('Reason must be a string')
      .isLength({ max: 500 }).withMessage('Reason must be less than 500 characters'),
  ],

  completeBooking: [
    body('rating')
      .isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
    body('review')
      .optional()
      .isString().withMessage('Review must be a string')
      .isLength({ max: 1000 }).withMessage('Review must be less than 1000 characters'),
  ],

  getMyBookings: [
    query('page')
      .optional()
      .isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('page_size')
      .optional()
      .isInt({ min: 1, max: 50 }).withMessage('Page size must be between 1 and 50'),
    query('status')
      .optional()
      .isString().withMessage('Status must be a string'),
    query('role')
      .optional()
      .isIn(['client', 'kopartner']).withMessage('Role must be client or kopartner'),
  ],

  bookingId: [
    param('booking_id')
      .isUUID().withMessage('Invalid booking ID'),
  ],
};

// ---------- PAYMENT VALIDATORS ----------

const paymentValidators = {
  membershipPayment: [
    body('plan_key')
      .notEmpty().withMessage('Plan key is required')
      .isString().withMessage('Plan key must be a string')
      .isIn(['6month', '1year', 'lifetime', 'basic', 'premium', 'pro'])
      .withMessage('Invalid plan key. Valid options: 6month, 1year, lifetime, basic, premium, pro'),
  ],

  servicePayment: [
    body('services')
      .isArray({ min: 1 }).withMessage('At least one service is required')
      .custom((services) => {
        for (const service of services) {
          if (!service.service_key) {
            throw new Error('Each service must have a service_key');
          }
        }
        return true;
      }),
  ],

  verifyPayment: [
    body('order_id')
      .notEmpty().withMessage('Order ID is required')
      .isString().withMessage('Order ID must be a string'),
  ],

  getMyTransactions: [
    query('page')
      .optional()
      .isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('page_size')
      .optional()
      .isInt({ min: 1, max: 50 }).withMessage('Page size must be between 1 and 50'),
    query('type')
      .optional()
      .isIn(['membership', 'booking']).withMessage('Type must be membership or booking'),
    query('status')
      .optional()
      .isIn(['pending', 'success', 'failed', 'expired']).withMessage('Invalid status'),
  ],

  getCreditHistory: [
    query('page')
      .optional()
      .isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('page_size')
      .optional()
      .isInt({ min: 1, max: 50 }).withMessage('Page size must be between 1 and 50'),
    query('action')
      .optional()
      .isIn(['purchased', 'used', 'refunded']).withMessage('Invalid action'),
  ],

  transactionId: [
    param('transaction_id')
      .isUUID().withMessage('Invalid transaction ID'),
  ],
};

// ---------- ADMIN VALIDATORS ----------

const adminValidators = {
  adminLogin: [
    body('username')
      .notEmpty().withMessage('Username is required'),
    body('password')
      .notEmpty().withMessage('Password is required'),
      // ✅ No restrictions
  ],

  adminForgotPassword: [
    body('email')
      .isEmail().withMessage('Valid email is required')
      .normalizeEmail(),
  ],

  adminVerifyOtp: [
    body('email')
      .isEmail().withMessage('Valid email is required')
      .normalizeEmail(),
    body('otp')
      .isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits')
      .isNumeric().withMessage('OTP must be numeric'),
  ],

  adminResetPassword: [
    body('email')
      .isEmail().withMessage('Valid email is required')
      .normalizeEmail(),
    body('otp')
      .isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits')
      .isNumeric().withMessage('OTP must be numeric'),
    body('new_password')
      .notEmpty().withMessage('New password is required'),
      // ✅ REMOVED: .isLength({ min: 6 })
    body('confirm_password')
      .custom((value, { req }) => {
        if (value !== req.body.new_password) {
          throw new Error('Passwords do not match');
        }
        return true;
      }),
  ],

  userEdit: [
    body('email')
      .optional()
      .isEmail().withMessage('Valid email is required')
      .normalizeEmail(),
    body('phone')
      .optional()
      .custom((value) => {
        try {
          normalizePhone(value);
          return true;
        } catch {
          throw new Error('Invalid phone number');
        }
      }),
    body('role')
      .optional()
      .isIn(['client', 'kopartner']).withMessage('Role must be client or kopartner'),
    body('name')
      .optional()
      .isString().withMessage('Name must be a string')
      .trim(),
    body('city')
      .optional()
      .isString().withMessage('City must be a string')
      .trim(),
    body('pincode')
      .optional()
      .isPostalCode('IN').withMessage('Invalid Indian pincode'),
    body('gender')
      .optional()
      .isIn(['male', 'female', 'other']).withMessage('Gender must be male, female, or other'),
  ],

  userStatus: [
    body('is_active')
      .isBoolean().withMessage('is_active must be a boolean'),
  ],

  membershipAction: [
    body('action')
      .isIn(['grant', 'revoke']).withMessage('Action must be grant or revoke'),
    body('plan_key')
      .if(body('action').equals('grant'))
      .notEmpty().withMessage('Plan key is required for grant action'),
  ],

  payout: [
    body('payout_amount')
      .optional()
      .isNumeric().withMessage('Payout amount must be a number')
      .isFloat({ min: 0 }).withMessage('Payout amount must be positive'),
  ],

  modifyReview: [
    body('rating')
      .optional()
      .isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
    body('review')
      .optional()
      .isString().withMessage('Review must be a string'),
    body('target')
      .optional()
      .isIn(['client_review', 'kopartner_review']).withMessage('Target must be client_review or kopartner_review'),
    body('delete_review')
      .optional()
      .isBoolean().withMessage('delete_review must be a boolean'),
  ],

  getAdminBookings: [
    query('page')
      .optional()
      .isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('page_size')
      .optional()
      .isInt({ min: 1, max: 100 }).withMessage('Page size must be between 1 and 100'),
    query('status')
      .optional()
      .isString().withMessage('Status must be a string'),
    query('search')
      .optional()
      .isString().withMessage('Search must be a string'),
    query('payout_done')
      .optional()
      .isBoolean().withMessage('payout_done must be a boolean'),
  ],
};

// ---------- SEARCH VALIDATORS ----------

const searchValidators = {
  searchKoPartners: [
    query('page')
      .optional()
      .isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('page_size')
      .optional()
      .isInt({ min: 1, max: 100 }).withMessage('Page size must be between 1 and 100'),
    query('city')
      .optional()
      .isString().withMessage('City must be a string')
      .trim(),
    query('pincode')
      .optional()
      .isPostalCode('IN').withMessage('Invalid Indian pincode'),
    query('service')
      .optional()
      .isString().withMessage('Service must be a string'),
    query('name')
      .optional()
      .isString().withMessage('Name must be a string')
      .trim(),
    query('gender')
      .optional()
      .isIn(['male', 'female', 'other']).withMessage('Gender must be male, female, or other'),
    query('sort')
      .optional()
      .isIn(['rating', 'reviews', 'newest']).withMessage('Sort must be rating, reviews, or newest'),
    query('online')
      .optional()
      .isBoolean().withMessage('online must be a boolean'),
  ],

  getKoPartnerDetail: [
    param('user_id')
      .isUUID().withMessage('Invalid user ID'),
  ],

  searchByService: [
    param('service_key')
      .notEmpty().withMessage('Service key is required')
      .isString().withMessage('Service key must be a string'),
    query('page')
      .optional()
      .isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('page_size')
      .optional()
      .isInt({ min: 1, max: 100 }).withMessage('Page size must be between 1 and 100'),
  ],

  checkAvailability: [
    param('user_id')
      .isUUID().withMessage('Invalid user ID'),
    query('date')
      .notEmpty().withMessage('Date is required')
      .isISO8601().withMessage('Invalid date format'),
    query('time')
      .notEmpty().withMessage('Time is required')
      .matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('Invalid time format (HH:MM)'),
  ],

  getKoPartnerReviews: [
    param('user_id')
      .isUUID().withMessage('Invalid user ID'),
    query('page')
      .optional()
      .isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('page_size')
      .optional()
      .isInt({ min: 1, max: 50 }).withMessage('Page size must be between 1 and 50'),
  ],

  suggestKoPartners: [
    query('city')
      .optional()
      .isString().withMessage('City must be a string')
      .trim(),
    query('limit')
      .optional()
      .isInt({ min: 1, max: 20 }).withMessage('Limit must be between 1 and 20'),
  ],

  getPopularKoPartners: [
    query('limit')
      .optional()
      .isInt({ min: 1, max: 20 }).withMessage('Limit must be between 1 and 20'),
  ],

  getNearbyKoPartners: [
    query('pincode')
      .optional()
      .isPostalCode('IN').withMessage('Invalid Indian pincode'),
    query('limit')
      .optional()
      .isInt({ min: 1, max: 20 }).withMessage('Limit must be between 1 and 20'),
  ],
};

// ---------- EXPORT ALL (Single Export) ----------

module.exports = {
  authValidators,
  userValidators,
  bookingValidators,
  paymentValidators,
  adminValidators,
  searchValidators,
};