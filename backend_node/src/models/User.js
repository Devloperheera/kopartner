// ============================================
// USER MODEL
// ============================================
// ============================================
// COMPLETE USER MODEL - Sab Fields Optional
// ============================================
const User = sequelize.define("User", {
  // ===== EXISTING FIELDS =====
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

  // ===== NEW: DEVICE INFO (10 fields) - ALL OPTIONAL =====
  device_type: {
    type: DataTypes.STRING(20),
    allowNull: true,
    defaultValue: null,
  },
  device_name: {
    type: DataTypes.STRING(500),  // ✅ 100 → 500 (FIX)
    allowNull: true,
    defaultValue: null,
  },
  device_id: {
    type: DataTypes.STRING(255),
    allowNull: true,
    defaultValue: null,
  },
  brand: {
    type: DataTypes.STRING(50),
    allowNull: true,
    defaultValue: null,
  },
  model: {
    type: DataTypes.STRING(50),
    allowNull: true,
    defaultValue: null,
  },
  brand_model: {
    type: DataTypes.STRING(100),
    allowNull: true,
    defaultValue: null,
  },
  os_version: {
    type: DataTypes.STRING(20),
    allowNull: true,
    defaultValue: null,
  },
  app_version: {
    type: DataTypes.STRING(20),
    allowNull: true,
    defaultValue: null,
  },
  build_number: {
    type: DataTypes.STRING(20),
    allowNull: true,
    defaultValue: null,
  },
  locale: {
    type: DataTypes.STRING(20),
    allowNull: true,
    defaultValue: 'en-IN',
  },

  // ===== NEW: COUNTRY & LOCATION (3 fields) =====
  country_code: {
    type: DataTypes.STRING(5),
    allowNull: true,
    defaultValue: 'IN',
  },
  country_name: {
    type: DataTypes.STRING(100),
    allowNull: true,
    defaultValue: 'India',
  },
  phone_country_code: {
    type: DataTypes.STRING(5),
    allowNull: true,
    defaultValue: '+91',
  },

  // ===== NEW: TIMEZONE (1 field) =====
  timezone: {
    type: DataTypes.STRING(50),
    allowNull: true,
    defaultValue: 'Asia/Kolkata',
  },

  // ===== NEW: BATTERY (2 fields) =====
  battery_level: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: null,
    validate: { min: 0, max: 100 },
  },
  is_charging: {
    type: DataTypes.BOOLEAN,
    allowNull: true,
    defaultValue: null,
  },

  // ===== NEW: IP & ACTIVE (2 fields) =====
  ip_address: {
    type: DataTypes.STRING(45),
    allowNull: true,
    defaultValue: null,
  },
  last_active_at: {
    type: DataTypes.DATE,
    allowNull: true,
    defaultValue: null,
  },

  // ===== NEW: FCM TOKEN (1 field) =====
  fcm_token: {
    type: DataTypes.STRING(512),
    allowNull: true,
    defaultValue: null,
  }

}, { 
  tableName: "users",
  timestamps: false
});