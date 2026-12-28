const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { settings } = require("./config");
const { UnauthorizedError } = require("./errors");

function hashPassword(plain) {
  return bcrypt.hashSync(plain, 12);
}

function verifyPassword(plain, hashed) {
  return bcrypt.compareSync(plain, hashed || "");
}

function hashToken(rawToken) {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

function generateRawToken() {
  return crypto.randomBytes(48).toString("base64url");
}

function createAccessToken(userId, role, expiresIn = `${settings.ACCESS_TOKEN_EXPIRE_MINUTES}m`) {
  return jwt.sign(
    { sub: userId, role, type: "access" },
    settings.JWT_SECRET,
    { algorithm: settings.JWT_ALGORITHM, expiresIn }
  );
}

function decodeAccessToken(token) {
  try {
    const payload = jwt.verify(token, settings.JWT_SECRET, { algorithms: [settings.JWT_ALGORITHM] });
    if (payload.type !== "access") throw new Error("wrong token type");
    return payload;
  } catch (err) {
    throw new UnauthorizedError(err.name === "TokenExpiredError" ? "Token has expired" : "Invalid token", err.name === "TokenExpiredError" ? "TOKEN_EXPIRED" : "TOKEN_INVALID");
  }
}

function decodeAccessTokenSafe(token) {
  try {
    const payload = decodeAccessToken(token);
    return payload.sub || null;
  } catch {
    return null;
  }
}

// ✅ ADD THESE FUNCTIONS

/**
 * Hash OTP for secure storage
 */
function hashOtp(otp) {
  return crypto.createHash("sha256").update(otp).digest("hex");
}

/**
 * Verify OTP against hashed OTP
 */
function verifyOtp(plainOtp, hashedOtp) {
  if (!plainOtp || !hashedOtp) return false;
  const hashed = crypto.createHash("sha256").update(plainOtp).digest("hex");
  return hashed === hashedOtp;
}

/**
 * Generate random 6-digit OTP
 */
function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

/**
 * Add minutes to date
 */
function addMinutes(date, minutes) {
  const copy = new Date(date);
  copy.setMinutes(copy.getMinutes() + minutes);
  return copy;
}

module.exports = {
  hashPassword,
  verifyPassword,
  hashToken,
  generateRawToken,
  createAccessToken,
  decodeAccessToken,
  decodeAccessTokenSafe,
  hashOtp,       // ✅ NEW
  verifyOtp,     // ✅ NEW
  generateOtp,   // ✅ NEW
  addMinutes     // ✅ NEW
};