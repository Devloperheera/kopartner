require("dotenv").config();

function bool(value, fallback = false) {
  if (value === undefined) return fallback;
  return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
}

function int(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const settings = {
  APP_NAME: process.env.APP_NAME || "KoPartner API",
  APP_VERSION: process.env.APP_VERSION || "2.0.0",
  DEBUG: bool(process.env.DEBUG, false),
  PORT: int(process.env.PORT, 8000),
  DATABASE_URL: process.env.DATABASE_URL || "mysql://root:password@localhost:3306/kopartner_db",
  JWT_SECRET: process.env.JWT_SECRET || "change-me-in-production",
  JWT_ALGORITHM: process.env.JWT_ALGORITHM || "HS256",
  ACCESS_TOKEN_EXPIRE_MINUTES: int(process.env.ACCESS_TOKEN_EXPIRE_MINUTES, 15),
  REFRESH_TOKEN_EXPIRE_DAYS: int(process.env.REFRESH_TOKEN_EXPIRE_DAYS, 30),
  CORS_ORIGINS: process.env.CORS_ORIGINS || "*",
  ADMIN_USERNAME: process.env.ADMIN_USERNAME || "admin",
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || "admin",
  FRONTEND_URL: process.env.FRONTEND_URL || "http://localhost:9000",
  BACKEND_URL: process.env.BACKEND_URL || "http://localhost:9001",
  CASHFREE_APP_ID: process.env.CASHFREE_APP_ID || "",
  CASHFREE_SECRET_KEY: process.env.CASHFREE_SECRET_KEY || "",
  CASHFREE_ENVIRONMENT: process.env.CASHFREE_ENVIRONMENT || "SANDBOX",
  // Fast2SMS
  FAST2SMS_API_KEY: process.env.FAST2SMS_API_KEY || "",
  FAST2SMS_SENDER_ID: process.env.FAST2SMS_SENDER_ID || "SIBPLR",
  DLT_OTP_TEMPLATE_ID: process.env.DLT_OTP_TEMPLATE_ID || "",
  // Email (AWS SES)
  SES_ACCESS_KEY: process.env.SES_ACCESS_KEY || "",
  SES_SECRET_KEY: process.env.SES_SECRET_KEY || "",
  SES_REGION: process.env.SES_REGION || "ap-south-1",
  SES_FROM_EMAIL: process.env.SES_FROM_EMAIL || "",
  EMAIL_FROM_NAME: process.env.EMAIL_FROM_NAME || "KoPartner",
  // Gmail (fallback)
  GMAIL_EMAIL: process.env.GMAIL_EMAIL || "",
  GMAIL_APP_PASSWORD: process.env.GMAIL_APP_PASSWORD || "",
  GMAIL_DAILY_LIMIT: int(process.env.GMAIL_DAILY_LIMIT, 1500),
  // AWS S3
  S3_BUCKET_NAME: process.env.S3_BUCKET_NAME || "",
  S3_ACCESS_KEY: process.env.S3_ACCESS_KEY || "",
  S3_SECRET_KEY: process.env.S3_SECRET_KEY || "",
  S3_ENDPOINT_URL: process.env.S3_ENDPOINT_URL || "",
  S3_PUBLIC_BASE_URL: process.env.S3_PUBLIC_BASE_URL || "",
  S3_REGION: process.env.S3_REGION || "ap-south-1",
};

settings.corsOrigins = settings.CORS_ORIGINS === "*"
  ? "*"
  : settings.CORS_ORIGINS.split(",").map((origin) => origin.trim()).filter(Boolean);

module.exports = { settings };
