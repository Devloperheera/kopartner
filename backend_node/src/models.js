const { DataTypes, Op } = require("sequelize");
const { randomUUID } = require("crypto");
const { sequelize } = require("./db");

const id = {
  type: DataTypes.STRING(36),
  primaryKey: true,
  defaultValue: () => randomUUID()
};

const dateDefault = () => ({
  type: DataTypes.DATE,
  allowNull: false,
  defaultValue: DataTypes.NOW
});

// ============================================
// USER MODEL
// ============================================
const User = sequelize.define("User", {
  id,
  phone: { type: DataTypes.STRING(15), allowNull: false, unique: true },
  email: { type: DataTypes.STRING(255), allowNull: true, unique: true },
  hashed_password: { type: DataTypes.STRING(255), allowNull: false },
  role: { type: DataTypes.ENUM("client", "kopartner"), allowNull: false, defaultValue: "client" },
  is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  is_deleted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  is_email_verified: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  is_phone_verified: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  terms_accepted_at: { type: DataTypes.DATE, allowNull: true },
  created_at: dateDefault(),
  last_login: { type: DataTypes.DATE, allowNull: true },
  device_type: { type: DataTypes.STRING(20), allowNull: true, defaultValue: null },
  device_name: { type: DataTypes.STRING(500), allowNull: true, defaultValue: null },
  device_id: { type: DataTypes.STRING(255), allowNull: true, defaultValue: null },
  brand: { type: DataTypes.STRING(50), allowNull: true, defaultValue: null },
  model: { type: DataTypes.STRING(50), allowNull: true, defaultValue: null },
  brand_model: { type: DataTypes.STRING(100), allowNull: true, defaultValue: null },
  os_version: { type: DataTypes.STRING(20), allowNull: true, defaultValue: null },
  app_version: { type: DataTypes.STRING(20), allowNull: true, defaultValue: null },
  build_number: { type: DataTypes.STRING(20), allowNull: true, defaultValue: null },
  locale: { type: DataTypes.STRING(20), allowNull: true, defaultValue: 'en-IN' },
  country_code: { type: DataTypes.STRING(5), allowNull: true, defaultValue: 'IN' },
  country_name: { type: DataTypes.STRING(100), allowNull: true, defaultValue: 'India' },
  phone_country_code: { type: DataTypes.STRING(5), allowNull: true, defaultValue: '+91' },
  timezone: { type: DataTypes.STRING(50), allowNull: true, defaultValue: 'Asia/Kolkata' },
  battery_level: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null, validate: { min: 0, max: 100 } },
  is_charging: { type: DataTypes.BOOLEAN, allowNull: true, defaultValue: null },
  ip_address: { type: DataTypes.STRING(45), allowNull: true, defaultValue: null },
  last_active_at: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
  fcm_token: { type: DataTypes.STRING(512), allowNull: true, defaultValue: null }
}, { 
  tableName: "users",
  timestamps: false
});

// ============================================
// OTP RECORD MODEL (UPDATED)
// ============================================
const OTPRecord = sequelize.define("OTPRecord", {
  id,
  user_id: { type: DataTypes.STRING(36), allowNull: false },
  identifier: { type: DataTypes.STRING(255), allowNull: false },
  otp_code: { type: DataTypes.STRING(6), allowNull: false },
  purpose: { type: DataTypes.STRING(50), allowNull: false },
  attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  is_used: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  created_at: dateDefault(),
  expires_at: { type: DataTypes.DATE, allowNull: false }
}, { 
  tableName: "otp_records",
  timestamps: false
});

// ============================================
// REFRESH TOKEN MODEL
// ============================================
const RefreshToken = sequelize.define("RefreshToken", {
  id,
  user_id: { type: DataTypes.STRING(36), allowNull: false },
  token_hash: { type: DataTypes.STRING(255), allowNull: false, unique: true },
  is_revoked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  user_agent: { type: DataTypes.STRING(255), allowNull: true },
  ip_address: { type: DataTypes.STRING(45), allowNull: true },
  has_fcm_token: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  created_at: dateDefault(),
  expires_at: { type: DataTypes.DATE, allowNull: false }
}, { 
  tableName: "refresh_tokens",
  timestamps: false
});

// ============================================
// EMAIL VERIFICATION TOKEN MODEL
// ============================================
const EmailVerificationToken = sequelize.define("EmailVerificationToken", {
  id,
  user_id: { type: DataTypes.STRING(36), allowNull: false },
  token_hash: { type: DataTypes.STRING(255), allowNull: false, unique: true },
  is_used: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  created_at: dateDefault(),
  expires_at: { type: DataTypes.DATE, allowNull: false }
}, { 
  tableName: "email_verification_tokens",
  timestamps: false
});

// ============================================
// PROFILE MODEL
// ============================================
const Profile = sequelize.define("Profile", {
  id,
  user_id: { type: DataTypes.STRING(36), allowNull: false, unique: true },
  name: { type: DataTypes.STRING(100), allowNull: true },
  gender: { type: DataTypes.STRING(20), allowNull: true },
  city: { type: DataTypes.STRING(100), allowNull: true },
  pincode: { type: DataTypes.STRING(10), allowNull: true },
  birth_year: { type: DataTypes.INTEGER, allowNull: true },
  profile_photo: { type: DataTypes.STRING(500), allowNull: true },
  bio: { type: DataTypes.TEXT, allowNull: true },
  hobbies: { type: DataTypes.JSON, allowNull: true, defaultValue: [] },
  availability: { type: DataTypes.JSON, allowNull: true },
  profile_completed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  post_sanity_checked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  created_at: dateDefault(),
  updated_at: dateDefault()
}, { 
  tableName: "profiles",
  timestamps: false
});

// ============================================
// KO PARTNER PROFILE MODEL
// ============================================
const KoPartnerProfile = sequelize.define("KoPartnerProfile", {
  id,
  user_id: { type: DataTypes.STRING(36), allowNull: false, unique: true },
  services: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
  upi_id: { type: DataTypes.STRING(100), allowNull: true },
  profile_activated: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  membership_paid: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  is_online: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  last_online: { type: DataTypes.DATE, allowNull: true },
  rating: { type: DataTypes.DECIMAL(3, 2), allowNull: false, defaultValue: 0 },
  total_reviews: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  created_at: dateDefault(),
  updated_at: dateDefault() 
}, { 
  tableName: "kopartner_profiles",
  timestamps: false
});

// ============================================
// PROFILE PHOTO HISTORY MODEL
// ============================================
const ProfilePhotoHistory = sequelize.define("ProfilePhotoHistory", {
  id,
  user_id: { type: DataTypes.STRING(36), allowNull: false },
  profile_id: { type: DataTypes.STRING(36), allowNull: false },
  s3_key: { type: DataTypes.STRING(500), allowNull: false },
  s3_url: { type: DataTypes.STRING(500), allowNull: false },
  is_current: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  is_deleted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  uploaded_at: dateDefault(),
  deleted_at: { type: DataTypes.DATE, allowNull: true }
}, { 
  tableName: "profile_photo_history",
  timestamps: false
});

// ============================================
// USER DOCUMENT MODEL
// ============================================
const UserDocument = sequelize.define("UserDocument", {
  id,
  user_id: { type: DataTypes.STRING(36), allowNull: false },
  doc_type_key: { type: DataTypes.STRING(50), allowNull: false },
  label: { type: DataTypes.STRING(100), allowNull: true },
  s3_key: { type: DataTypes.STRING(500), allowNull: false },
  file_url: { type: DataTypes.STRING(500), allowNull: false },
  status: { type: DataTypes.ENUM("pending", "verified", "rejected"), allowNull: false, defaultValue: "pending" },
  rejection_reason: { type: DataTypes.TEXT, allowNull: true },
  uploaded_at: dateDefault(),
  verified_at: { type: DataTypes.DATE, allowNull: true },
  verified_by: { type: DataTypes.STRING(100), allowNull: true }
}, { 
  tableName: "user_documents",
  timestamps: false
});

// ============================================
// DOCUMENT TYPE CONFIG MODEL
// ============================================
const DocumentTypeConfig = sequelize.define("DocumentTypeConfig", {
  id,
  key: { type: DataTypes.STRING(50), allowNull: false, unique: true },
  label: { type: DataTypes.STRING(100), allowNull: false },
  allowed_file_types: { type: DataTypes.JSON, allowNull: false },
  max_size_mb: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 5 },
  is_required: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  display_order: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
  created_at: dateDefault()
}, { 
  tableName: "document_type_config",
  timestamps: false
});

// ============================================
// SERVICE CATALOG MODEL
// ============================================
const ServiceCatalog = sequelize.define("ServiceCatalog", {
  id,
  key: { type: DataTypes.STRING(50), allowNull: false, unique: true },
  name: { type: DataTypes.STRING(100), allowNull: false },
  display_name: { type: DataTypes.STRING(100), allowNull: true },
  icon: { type: DataTypes.STRING(10), allowNull: true },
  description: { type: DataTypes.TEXT, allowNull: true },
  default_rate: { type: DataTypes.INTEGER, allowNull: false },
  offer_price: { type: DataTypes.INTEGER, allowNull: true },
  duration_minutes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 60 },
  rebook_discount_percent: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 10 },
  rebook_reminder_minutes_before: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 10 },
  rebook_reminder_interval_minutes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
  is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  is_home_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  is_listing_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  display_order: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
  created_at: dateDefault()
}, { 
  tableName: "service_catalog",
  timestamps: false
});

// ============================================
// BOOKING MODEL (UPDATED)
// ============================================
const Booking = sequelize.define("Booking", {
  id,
  client_id: { type: DataTypes.STRING(36), allowNull: false },
  kopartner_id: { type: DataTypes.STRING(36), allowNull: false },
  status: { 
    type: DataTypes.ENUM(
      "payment_pending", 
      "pending", 
      "accepted", 
      "rejected", 
      "completed", 
      "cancelled",
      "in_progress",      // ✅ NEW - Service in progress
      "otp_pending"       // ✅ NEW - OTP verification pending
    ), 
    allowNull: false, 
    defaultValue: "pending" 
  },
  selected_services: { type: DataTypes.JSON, allowNull: false },
  preferred_date: { type: DataTypes.STRING(20), allowNull: false },
  preferred_time: { type: DataTypes.STRING(10), allowNull: false },
  notes: { type: DataTypes.TEXT, allowNull: true },
  rejection_reason: { type: DataTypes.TEXT, allowNull: true },
  payout_done: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  payout_amount: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
  
  // ✅ REVIEW FIELDS
  rating: { type: DataTypes.SMALLINT, allowNull: true },
  review: { type: DataTypes.TEXT, allowNull: true },
  reviewed_at: { type: DataTypes.DATE, allowNull: true },
  kopartner_rating: { type: DataTypes.SMALLINT, allowNull: true },
  kopartner_review: { type: DataTypes.TEXT, allowNull: true },
  kopartner_reviewed_at: { type: DataTypes.DATE, allowNull: true },
  
  // ✅ TIMESTAMPS
  created_at: dateDefault(),
  accepted_at: { type: DataTypes.DATE, allowNull: true },
  started_at: { type: DataTypes.DATE, allowNull: true },              // ✅ NEW - When service started
  completed_at: { type: DataTypes.DATE, allowNull: true },
  completed_by: { type: DataTypes.STRING(36), allowNull: true },      // ✅ NEW - Who completed
  auto_completed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }, // ✅ NEW
  expires_at: { type: DataTypes.DATE, allowNull: false },
  cancelled_at: { type: DataTypes.DATE, allowNull: true },
  cancellation_reason: { type: DataTypes.TEXT, allowNull: true },
  last_rebook_reminder_at: { type: DataTypes.DATE, allowNull: true },
  
  // ✅ AMOUNT FIELDS (NEW)
  amount: { type: DataTypes.DECIMAL(10, 2), allowNull: true },              // Without GST
  amount_without_gst: { type: DataTypes.DECIMAL(10, 2), allowNull: true },  // Without GST
  gst: { type: DataTypes.DECIMAL(10, 2), allowNull: true },                 // GST 18%
  commission: { type: DataTypes.DECIMAL(10, 2), allowNull: true },          // Commission 20%
  total_amount: { type: DataTypes.DECIMAL(10, 2), allowNull: true },        // With GST
}, { 
  tableName: "bookings",
  timestamps: false
});

// ============================================
// MEMBERSHIP PLAN MODEL
// ============================================
const MembershipPlan = sequelize.define("MembershipPlan", {
  id,
  key: { type: DataTypes.STRING(50), allowNull: false, unique: true },
  name: { type: DataTypes.STRING(100), allowNull: false },
  base_amount: { type: DataTypes.INTEGER, allowNull: false },
  original_amount: { type: DataTypes.INTEGER, allowNull: true },
  duration_days: { type: DataTypes.INTEGER, allowNull: true },
  description: { type: DataTypes.TEXT, allowNull: true },
  is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  display_order: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
  created_at: dateDefault()
}, { 
  tableName: "membership_plans",
  timestamps: false
});

// ============================================
// MEMBERSHIP MODEL
// ============================================
const Membership = sequelize.define("Membership", {
  id,
  user_id: { type: DataTypes.STRING(36), allowNull: false, unique: true },
  plan_key: { type: DataTypes.STRING(50), allowNull: false },
  transaction_id: { type: DataTypes.STRING(36), allowNull: false },
  starts_at: { type: DataTypes.DATE, allowNull: false },
  expires_at: { type: DataTypes.DATE, allowNull: true },
  is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  created_at: dateDefault(),
  updated_at: dateDefault()
}, { 
  tableName: "memberships",
  timestamps: false
});

// ============================================
// TRANSACTION MODEL
// ============================================
const Transaction = sequelize.define("Transaction", {
  id,
  user_id: { type: DataTypes.STRING(36), allowNull: false },
  type: { type: DataTypes.ENUM("membership", "booking", "service_credit"), allowNull: false },
  amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  original_amount: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
  discount_percent: { type: DataTypes.DECIMAL(5, 2), allowNull: true },
  discount_amount: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
  rebook_from_booking_id: { type: DataTypes.STRING(36), allowNull: true },
  status: { type: DataTypes.ENUM("pending", "success", "failed", "expired"), allowNull: false, defaultValue: "pending" },
  provider: { type: DataTypes.STRING(50), allowNull: false, defaultValue: "cashfree" },
  provider_order_id: { type: DataTypes.STRING(100), allowNull: true, unique: true },
  provider_payment_id: { type: DataTypes.STRING(100), allowNull: true },
  provider_data: { type: DataTypes.JSON, allowNull: true },
  reference_id: { type: DataTypes.STRING(100), allowNull: true },
  created_at: dateDefault(),
  completed_at: { type: DataTypes.DATE, allowNull: true },
  expires_at: { type: DataTypes.DATE, allowNull: false }
}, { 
  tableName: "transactions",
  timestamps: false
});

// ============================================
// REBOOK DISCOUNT SETTINGS (admin-configurable)
// ============================================
const RebookDiscountSettings = sequelize.define("RebookDiscountSettings", {
  id,
  is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  discount_percent: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 10 },
  reminder_minutes_before: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 10 },
  reminder_interval_minutes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
  updated_by: { type: DataTypes.STRING(36), allowNull: true },
  created_at: dateDefault(),
  updated_at: dateDefault()
}, {
  tableName: "rebook_discount_settings",
  timestamps: false
});

// ============================================
// NOTIFICATION MODEL
// ============================================
const Notification = sequelize.define("Notification", {
  id,
  user_id: { type: DataTypes.STRING(36), allowNull: false },
  title: { type: DataTypes.STRING(200), allowNull: false },
  body: { type: DataTypes.TEXT, allowNull: true },
  type: { 
    type: DataTypes.ENUM(
      "booking_created", 
      "booking_accepted", 
      "booking_rejected", 
      "booking_completed", 
      "payment_success", 
      "payment_reminder", 
      "membership_expiry", 
      "payout_done", 
      "system",
      "service_started",   // ✅ NEW - Service started notification
      "chat_message"
    ), 
    allowNull: false 
  },
  is_read: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  link: { type: DataTypes.STRING(500), allowNull: true },
  extra_data: { type: DataTypes.JSON, allowNull: true },
  created_at: dateDefault()
}, { 
  tableName: "notifications",
  timestamps: false
});

// ============================================
// NOTIFICATION LOG MODEL
// ============================================
const NotificationLog = sequelize.define("NotificationLog", {
  id,
  notification_id: { type: DataTypes.STRING(36), allowNull: true },
  user_id: { type: DataTypes.STRING(36), allowNull: false },
  channel: { type: DataTypes.ENUM("sms", "email"), allowNull: false },
  type: { type: DataTypes.STRING(50), allowNull: false },
  recipient: { type: DataTypes.STRING(255), allowNull: false },
  status: { type: DataTypes.ENUM("sent", "failed"), allowNull: false },
  error: { type: DataTypes.TEXT, allowNull: true },
  payload: { type: DataTypes.JSON, allowNull: true },
  created_at: dateDefault()
}, { 
  tableName: "notification_logs",
  timestamps: false
});

// ============================================
// PUSH NOTIFICATION GROUPS
// ============================================
const PushNotificationGroup = sequelize.define("PushNotificationGroup", {
  id,
  name: { type: DataTypes.STRING(150), allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true },
  filters: { type: DataTypes.JSON, allowNull: true },
  created_by: { type: DataTypes.STRING(36), allowNull: true },
  created_at: dateDefault(),
  updated_at: dateDefault()
}, {
  tableName: "push_notification_groups",
  timestamps: false
});

const PushNotificationGroupMember = sequelize.define("PushNotificationGroupMember", {
  id,
  group_id: { type: DataTypes.STRING(36), allowNull: false },
  user_id: { type: DataTypes.STRING(36), allowNull: false },
  created_at: dateDefault()
}, {
  tableName: "push_notification_group_members",
  timestamps: false
});

// ============================================
// PUSH NOTIFICATION CAMPAIGNS
// ============================================
const PushNotification = sequelize.define("PushNotification", {
  id,
  title: { type: DataTypes.STRING(200), allowNull: false },
  body: { type: DataTypes.TEXT, allowNull: false },
  image_url: { type: DataTypes.STRING(1000), allowNull: true },
  deep_link: { type: DataTypes.STRING(500), allowNull: true },
  data_payload: { type: DataTypes.JSON, allowNull: true },
  target_type: {
    type: DataTypes.ENUM("all", "filtered", "group", "users"),
    allowNull: false,
    defaultValue: "filtered"
  },
  filters: { type: DataTypes.JSON, allowNull: true },
  group_id: { type: DataTypes.STRING(36), allowNull: true },
  user_ids: { type: DataTypes.JSON, allowNull: true },
  status: {
    type: DataTypes.ENUM("draft", "scheduled", "sending", "sent", "partial", "failed", "cancelled"),
    allowNull: false,
    defaultValue: "draft"
  },
  scheduled_at: { type: DataTypes.DATE, allowNull: true },
  sent_at: { type: DataTypes.DATE, allowNull: true },
  total_targets: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  success_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  failure_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  skip_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  created_by: { type: DataTypes.STRING(36), allowNull: true },
  created_at: dateDefault(),
  updated_at: dateDefault()
}, {
  tableName: "push_notifications",
  timestamps: false
});

const PushNotificationHistory = sequelize.define("PushNotificationHistory", {
  id,
  push_notification_id: { type: DataTypes.STRING(36), allowNull: false },
  user_id: { type: DataTypes.STRING(36), allowNull: false },
  fcm_token: { type: DataTypes.STRING(512), allowNull: true },
  status: {
    type: DataTypes.ENUM("pending", "sent", "failed", "skipped"),
    allowNull: false,
    defaultValue: "pending"
  },
  error_message: { type: DataTypes.TEXT, allowNull: true },
  fcm_message_id: { type: DataTypes.STRING(255), allowNull: true },
  country_code: { type: DataTypes.STRING(5), allowNull: true },
  country_name: { type: DataTypes.STRING(100), allowNull: true },
  device_type: { type: DataTypes.STRING(20), allowNull: true },
  sent_at: { type: DataTypes.DATE, allowNull: true },
  created_at: dateDefault()
}, {
  tableName: "push_notification_history",
  timestamps: false
});

// ============================================
// SITE CONTENT PAGES (About, Policies, FAQ, etc.)
// ============================================
const SiteContentPage = sequelize.define("SiteContentPage", {
  id,
  slug: { type: DataTypes.STRING(80), allowNull: false, unique: true },
  title: { type: DataTypes.STRING(255), allowNull: false },
  subtitle: { type: DataTypes.TEXT, allowNull: true },
  meta_line: { type: DataTypes.STRING(255), allowNull: true },
  page_type: {
    type: DataTypes.ENUM("html", "faq", "contact", "help"),
    allowNull: false,
    defaultValue: "html",
  },
  content_html: { type: DataTypes.TEXT("long"), allowNull: true },
  content_json: { type: DataTypes.JSON, allowNull: true },
  is_published: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  updated_by: { type: DataTypes.STRING(36), allowNull: true },
  created_at: dateDefault(),
  updated_at: dateDefault(),
}, {
  tableName: "site_content_pages",
  timestamps: false,
});

// ============================================
// CREDIT HISTORY MODEL
// ============================================
const CreditHistory = sequelize.define("CreditHistory", {
  id,
  user_id: { type: DataTypes.STRING(36), allowNull: false },
  transaction_id: { type: DataTypes.STRING(36), allowNull: false },
  booking_id: { type: DataTypes.STRING(36), allowNull: true },
  action: { type: DataTypes.ENUM("purchased", "used", "refunded"), allowNull: false },
  reason: { type: DataTypes.STRING(255), allowNull: true },
  amount: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
  created_at: dateDefault()
}, { 
  tableName: "credit_history",
  timestamps: false
});

// ============================================
// ADMIN MODEL
// ============================================
const Admin = sequelize.define("Admin", {
  // The live table uses a numeric auto-increment id, unlike the other tables
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING(100), allowNull: true },
  // Super admins skip permission checks; everyone else gets access from their role
  is_super_admin: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  role_id: { type: DataTypes.STRING(36), allowNull: true },
  must_change_password: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  password_changed_at: { type: DataTypes.DATE, allowNull: true },
  created_by: { type: DataTypes.STRING(36), allowNull: true },
  username: { 
    type: DataTypes.STRING(50), 
    allowNull: false, 
    unique: true,
    validate: { len: [3, 50] }
  },
  email: { 
    type: DataTypes.STRING(100), 
    allowNull: false, 
    unique: true,
    validate: { isEmail: true }
  },
  hashed_password: { 
    type: DataTypes.STRING(255), 
    allowNull: false 
  },
  is_active: { 
    type: DataTypes.BOOLEAN, 
    allowNull: false, 
    defaultValue: true 
  },
  last_login: { 
    type: DataTypes.DATE, 
    allowNull: true 
  },
  reset_otp: { 
    type: DataTypes.STRING(255), 
    allowNull: true 
  },
  reset_otp_expires: { 
    type: DataTypes.DATE, 
    allowNull: true 
  },
  reset_otp_attempts: { 
    type: DataTypes.INTEGER, 
    allowNull: false, 
    defaultValue: 0 
  },
  created_at: dateDefault(),
  updated_at: dateDefault()
}, { 
  tableName: "admins",
  timestamps: false,
  indexes: [
    { fields: ['email'] },
    { fields: ['username'] }
  ]
});

const AdminRole = sequelize.define("AdminRole", {
  id,
  name: { type: DataTypes.STRING(60), allowNull: false, unique: true },
  description: { type: DataTypes.STRING(255), allowNull: true },
  permissions: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
  created_by: { type: DataTypes.STRING(36), allowNull: true },
  created_at: dateDefault(),
  updated_at: dateDefault()
}, { tableName: "admin_roles", timestamps: false });

// ============================================
// ✅ BANNER MODEL (UPDATED WITH S3)
// ============================================
const Banner = sequelize.define("Banner", {
  id,
  s3_key: {
    type: DataTypes.STRING(500),
    allowNull: false,
  },
  file_url: {
    type: DataTypes.STRING(500),
    allowNull: false,
  },
  image_url: {
    type: DataTypes.STRING(500),
    allowNull: true,
  },
  display_order: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  },
  created_at: dateDefault(),
  updated_at: dateDefault()
}, {
  tableName: "banners",
  timestamps: false,
});

// ============================================
// BOOKING CHAT MESSAGE MODEL
// ============================================
const BookingChatMessage = sequelize.define("BookingChatMessage", {
  id,
  booking_id: { type: DataTypes.STRING(36), allowNull: false },
  sender_id: { type: DataTypes.STRING(36), allowNull: false },
  reply_to_id: { type: DataTypes.STRING(36), allowNull: true },
  message_type: {
    type: DataTypes.ENUM("text", "image", "file", "location"),
    allowNull: false,
    defaultValue: "text",
  },
  body: { type: DataTypes.TEXT, allowNull: true },
  edited_at: { type: DataTypes.DATE, allowNull: true },
  deleted_at: { type: DataTypes.DATE, allowNull: true },
  image_url: { type: DataTypes.STRING(500), allowNull: true },
  s3_key: { type: DataTypes.STRING(500), allowNull: true },
  file_name: { type: DataTypes.STRING(255), allowNull: true },
  file_size: { type: DataTypes.INTEGER, allowNull: true },
  mime_type: { type: DataTypes.STRING(120), allowNull: true },
  latitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
  longitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
  read_at: { type: DataTypes.DATE, allowNull: true },
  created_at: dateDefault(),
}, {
  tableName: "booking_chat_messages",
  timestamps: false,
});

const BookingChatReaction = sequelize.define("BookingChatReaction", {
  id,
  message_id: { type: DataTypes.STRING(36), allowNull: false },
  user_id: { type: DataTypes.STRING(36), allowNull: false },
  emoji: { type: DataTypes.STRING(32), allowNull: false },
  created_at: dateDefault(),
}, {
  tableName: "booking_chat_reactions",
  timestamps: false,
});

// ============================================
// MODEL RELATIONSHIPS
// ============================================

// User Relationships
User.hasOne(Profile, { foreignKey: "user_id", as: "profile" });
Profile.belongsTo(User, { foreignKey: "user_id", as: "user" });

User.hasOne(KoPartnerProfile, { foreignKey: "user_id", as: "kopartner_profile" });
KoPartnerProfile.belongsTo(User, { foreignKey: "user_id", as: "user" });

User.hasMany(UserDocument, { foreignKey: "user_id", as: "documents" });
UserDocument.belongsTo(User, { foreignKey: "user_id", as: "user" });

User.hasMany(Notification, { foreignKey: "user_id", as: "notifications" });
Notification.belongsTo(User, { foreignKey: "user_id", as: "user" });

// Booking Relationships
Booking.belongsTo(User, { foreignKey: "client_id", as: "client" });
Booking.belongsTo(User, { foreignKey: "kopartner_id", as: "kopartner" });

Booking.hasMany(BookingChatMessage, { foreignKey: "booking_id", as: "chat_messages" });
BookingChatMessage.belongsTo(Booking, { foreignKey: "booking_id", as: "booking" });
BookingChatMessage.belongsTo(User, { foreignKey: "sender_id", as: "sender" });
BookingChatMessage.belongsTo(BookingChatMessage, { foreignKey: "reply_to_id", as: "reply_to" });
BookingChatMessage.hasMany(BookingChatReaction, { foreignKey: "message_id", as: "reactions" });
BookingChatReaction.belongsTo(BookingChatMessage, { foreignKey: "message_id", as: "message" });
BookingChatReaction.belongsTo(User, { foreignKey: "user_id", as: "user" });

// Transaction Relationships
Transaction.belongsTo(User, { foreignKey: "user_id", as: "user" });

// Notification Relationships
Notification.hasMany(NotificationLog, { foreignKey: "notification_id", as: "logs" });
NotificationLog.belongsTo(Notification, { foreignKey: "notification_id", as: "notification" });

// Credit History Relationships
CreditHistory.belongsTo(User, { foreignKey: "user_id", as: "user" });
CreditHistory.belongsTo(Transaction, { foreignKey: "transaction_id", as: "transaction" });
CreditHistory.belongsTo(Booking, { foreignKey: "booking_id", as: "booking" });

// Push Notification Relationships
PushNotificationGroup.hasMany(PushNotificationGroupMember, { foreignKey: "group_id", as: "members" });
PushNotificationGroupMember.belongsTo(PushNotificationGroup, { foreignKey: "group_id", as: "group" });
PushNotificationGroupMember.belongsTo(User, { foreignKey: "user_id", as: "user" });
PushNotificationGroup.hasMany(PushNotification, { foreignKey: "group_id", as: "campaigns" });
PushNotification.belongsTo(PushNotificationGroup, { foreignKey: "group_id", as: "group" });
PushNotification.hasMany(PushNotificationHistory, { foreignKey: "push_notification_id", as: "history" });
PushNotificationHistory.belongsTo(PushNotification, { foreignKey: "push_notification_id", as: "campaign" });
PushNotificationHistory.belongsTo(User, { foreignKey: "user_id", as: "user" });
User.hasMany(PushNotificationHistory, { foreignKey: "user_id", as: "push_history" });

// ============================================
// EXPORTS
// ============================================
module.exports = {
  sequelize,
  Op,
  User,
  OTPRecord,
  RefreshToken,
  EmailVerificationToken,
  Profile,
  KoPartnerProfile,
  ProfilePhotoHistory,
  UserDocument,
  DocumentTypeConfig,
  ServiceCatalog,
  Booking,
  MembershipPlan,
  Membership,
  Transaction,
  Notification,
  NotificationLog,
  CreditHistory,
  Admin,
  AdminRole,
  Banner,
  PushNotificationGroup,
  PushNotificationGroupMember,
  PushNotification,
  PushNotificationHistory,
  RebookDiscountSettings,
  BookingChatMessage,
  BookingChatReaction,
  SiteContentPage,
};