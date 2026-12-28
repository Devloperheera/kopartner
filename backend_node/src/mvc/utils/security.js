/**
 * Security Helpers - Password Hashing, JWT, Token Generation
 */

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { settings } = require('../config');
const { BadRequestError } = require('../errors');

const SALT_ROUNDS = 10;

/**
 * Hash a password using bcrypt
 */
function hashPassword(password) {
  return bcrypt.hashSync(password, SALT_ROUNDS);
}

/**
 * Verify a password against its hash
 */
function verifyPassword(password, hashedPassword) {
  return bcrypt.compareSync(password, hashedPassword);
}

/**
 * Generate a random secure token (for refresh tokens, etc.)
 */
function generateRawToken() {
  return crypto.randomBytes(40).toString('hex');
}

/**
 * Hash a token using SHA256 (for storing in database)
 */
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Create a JWT access token
 */
function createAccessToken(userId, role, expiresIn = null) {
  const secret = settings.jwt.secret;
  const expiry = expiresIn || settings.jwt.accessTokenExpiry;
  return jwt.sign(
    { sub: userId, role },
    secret,
    { expiresIn: expiry }
  );
}

/**
 * Decode and verify a JWT token
 */
function decodeAccessToken(token) {
  try {
    return jwt.verify(token, settings.jwt.secret);
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new Error('Token expired');
    }
    throw new Error('Invalid token');
  }
}

/**
 * Generate a secure random OTP
 */
function generateOtp(length = 6) {
  return String(Math.floor(Math.pow(10, length - 1) + Math.random() * 9 * Math.pow(10, length - 1)));
}

/** Rule for passwords that admins choose themselves */
function assertStrongPassword(password) {
  if (typeof password !== 'string' || password.length < 8 || !/[a-z]/i.test(password) || !/\d/.test(password)) {
    throw new BadRequestError('Password must be at least 8 characters with a letter and a number.', 'WEAK_PASSWORD');
  }
}

module.exports = {
  assertStrongPassword,
  hashPassword,
  verifyPassword,
  generateRawToken,
  hashToken,
  createAccessToken,
  decodeAccessToken,
  generateOtp,
};