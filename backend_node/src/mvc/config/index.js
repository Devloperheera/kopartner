require('dotenv').config();

module.exports = {
  settings: {
    // Environment
    env: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT || 5000),
    debug: process.env.DEBUG === 'true',
    
    // Database Configuration
    db: {
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || 5432),
      username: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'password',
      database: process.env.DB_NAME || 'kopartner',
      dialect: 'postgres',
      logging: process.env.DB_LOGGING === 'true',
      pool: {
        max: 10,
        min: 0,
        acquire: 30000,
        idle: 10000,
      },
    },
    
    // JWT Configuration
    jwt: {
      secret: process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production',
      accessTokenExpiry: process.env.ACCESS_TOKEN_EXPIRE || '7d',
      refreshTokenExpireDays: parseInt(process.env.REFRESH_TOKEN_EXPIRE_DAYS || 30),
    },
    
    // URLs
    BACKEND_URL: process.env.BACKEND_URL || 'http://localhost:5000',
    FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:3000',
    
    // CORS
    corsOrigins: process.env.CORS_ORIGINS 
      ? process.env.CORS_ORIGINS.split(',') 
      : ['http://localhost:3000', 'http://localhost:5000'],
    
    // Cashfree Payment Gateway
    cashfree: {
      environment: process.env.CASHFREE_ENVIRONMENT || 'sandbox',
      appId: process.env.CASHFREE_APP_ID,
      secretKey: process.env.CASHFREE_SECRET_KEY,
    },
    
    // AWS S3 Configuration
    aws: {
      region: process.env.AWS_REGION || process.env.S3_REGION || 'ap-south-1',
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || process.env.S3_ACCESS_KEY,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || process.env.S3_SECRET_KEY,
      bucket: process.env.AWS_S3_BUCKET || process.env.S3_BUCKET_NAME,
      publicBaseUrl: process.env.S3_PUBLIC_BASE_URL,
      endpoint: process.env.S3_ENDPOINT_URL || process.env.AWS_ENDPOINT_URL,
      enabled: !!(process.env.AWS_ACCESS_KEY_ID || process.env.S3_ACCESS_KEY) && 
               !!(process.env.AWS_SECRET_ACCESS_KEY || process.env.S3_SECRET_KEY) && 
               !!(process.env.AWS_S3_BUCKET || process.env.S3_BUCKET_NAME),
    },
    
    // ============================================
    // ✅ ✅ ✅ EMAIL CONFIGURATION - ADD THIS
    // ============================================
    
    // AWS SES (Primary Email)
    SES_ACCESS_KEY: process.env.SES_ACCESS_KEY || '',
    SES_SECRET_KEY: process.env.SES_SECRET_KEY || '',
    SES_REGION: process.env.SES_REGION || 'ap-south-1',
    SES_FROM_EMAIL: process.env.SES_FROM_EMAIL || '',
    
    // Gmail (Fallback)
    GMAIL_EMAIL: process.env.GMAIL_EMAIL || '',
    GMAIL_APP_PASSWORD: process.env.GMAIL_APP_PASSWORD || '',
    GMAIL_DAILY_LIMIT: parseInt(process.env.GMAIL_DAILY_LIMIT || 100),
    
    // Common Email Settings
    EMAIL_FROM_NAME: process.env.EMAIL_FROM_NAME || 'KoPartner',
    
    // SMS Configuration
    sms: {
      provider: process.env.SMS_PROVIDER || 'fast2sms',
      FAST2SMS_API_KEY: process.env.FAST2SMS_API_KEY,
      FAST2SMS_SENDER_ID: process.env.FAST2SMS_SENDER_ID || 'SIBPLR',
      DLT_OTP_TEMPLATE_ID: process.env.DLT_OTP_TEMPLATE_ID,
      DLT_BOOKING_TEMPLATE_ID: process.env.DLT_BOOKING_TEMPLATE_ID,
      DLT_PAYMENT_REMINDER_TEMPLATE_ID: process.env.DLT_PAYMENT_REMINDER_TEMPLATE_ID,
      SMS_ENABLED: process.env.SMS_ENABLED !== 'false',
      accountSid: process.env.TWILIO_ACCOUNT_SID,
      authToken: process.env.TWILIO_AUTH_TOKEN,
      fromNumber: process.env.TWILIO_FROM_NUMBER,
    },
    
    // App Version
    APP_VERSION: process.env.APP_VERSION || '1.0.0',
    
    // Upload Limits
    upload: {
      maxFileSize: parseInt(process.env.MAX_FILE_SIZE || 5242880),
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
    },
    
    // Rate Limiting
    rateLimit: {
      windowMs: parseInt(process.env.RATE_LIMIT_WINDOW || 900000),
      max: parseInt(process.env.RATE_LIMIT_MAX || 100),
    },
    
    // OTP Configuration
    otp: {
      expiryMinutes: parseInt(process.env.OTP_EXPIRY_MINUTES || 10),
      maxAttempts: parseInt(process.env.OTP_MAX_ATTEMPTS || 5),
      resendCooldownSeconds: parseInt(process.env.OTP_RESEND_COOLDOWN || 60),
    },
    
    // Booking Configuration
    booking: {
      defaultExpiryHours: parseInt(process.env.BOOKING_EXPIRY_HOURS || 5),
      maxServicesPerBooking: parseInt(process.env.MAX_SERVICES_PER_BOOKING || 5),
    },
    
    // Membership Plans
    membershipPlans: {
      basic: {
        key: 'basic',
        name: 'Basic',
        baseAmount: 499,
        durationDays: 30,
        description: 'Basic membership for KoPartners',
      },
      premium: {
        key: 'premium',
        name: 'Premium',
        baseAmount: 999,
        durationDays: 90,
        description: 'Premium membership with more visibility',
      },
      pro: {
        key: 'pro',
        name: 'Professional',
        baseAmount: 1999,
        durationDays: 365,
        description: 'Professional membership with top features',
      },
    },
  },
};