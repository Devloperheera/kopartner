/**
 * Global Error Handler Middleware
 */

const { error } = require('../utils/responses');
const { AppError } = require('../errors');

/**
 * 404 Not Found Handler
 */
function notFound(req, res) {
  error(res, `Route ${req.method} ${req.originalUrl} not found`, 'NOT_FOUND', 404);
}

/**
 * Global Error Handler
 */
function errorHandler(err, _req, res, _next) {
  // Log error
  console.error('Error:', err);
  
  // Handle custom AppError
  if (err instanceof AppError) {
    return error(res, err.message, err.errorCode, err.statusCode, err.details);
  }

  // Handle express-validator validation errors
  if (err.errorCode === 'VALIDATION_ERROR') {
    return error(res, err.message, 'VALIDATION_ERROR', 422, err.details);
  }

  // Handle Sequelize validation errors
  if (err.name === 'SequelizeValidationError') {
    const details = err.errors.map(e => ({
      field: e.path,
      message: e.message,
      value: e.value,
    }));
    return error(res, 'Database validation error', 'DB_VALIDATION_ERROR', 422, details);
  }

  // Handle Sequelize unique constraint errors
  if (err.name === 'SequelizeUniqueConstraintError') {
    const details = err.errors.map(e => ({
      field: e.path,
      message: `${e.path} already exists.`,
      value: e.value,
    }));
    return error(res, 'Duplicate entry error', 'DUPLICATE_ERROR', 409, details);
  }

  // Handle JWT errors
  if (err.name === 'JsonWebTokenError') {
    return error(res, 'Invalid authentication token.', 'INVALID_TOKEN', 401);
  }
  if (err.name === 'TokenExpiredError') {
    return error(res, 'Authentication token has expired.', 'TOKEN_EXPIRED', 401);
  }

  // Handle Multer errors
  if (err.code === 'LIMIT_FILE_SIZE') {
    return error(res, 'File too large. Maximum size is 5MB.', 'FILE_TOO_LARGE', 413);
  }
  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    return error(res, 'Unexpected file field.', 'INVALID_FILE_FIELD', 400);
  }

  // Handle Rate Limiting errors
  if (err.statusCode === 429) {
    return error(res, err.message || 'Too many requests. Please try again later.', 'RATE_LIMIT', 429);
  }

  // Handle unknown errors
  console.error('Unhandled error:', err);
  console.error('Stack:', err.stack);
  
  // Don't expose internal errors in production
  const message = process.env.NODE_ENV === 'production'
    ? 'Something went wrong. Please try again later.'
    : err.message || 'Internal server error';
  
  return error(res, message, 'INTERNAL_ERROR', 500);
}

module.exports = {
  notFound,
  errorHandler,
};