/**
 * Custom Error Classes
 * Hierarchy: AppError -> Specific Errors
 */

class AppError extends Error {
  constructor(statusCode, message, errorCode = 'APP_ERROR', details = null) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

class BadRequestError extends AppError {
  constructor(message = 'Bad request', errorCode = 'BAD_REQUEST', details = null) {
    super(400, message, errorCode, details);
  }
}

class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized', errorCode = 'UNAUTHORIZED', details = null) {
    super(401, message, errorCode, details);
  }
}

class ForbiddenError extends AppError {
  constructor(message = 'Forbidden', errorCode = 'FORBIDDEN', details = null) {
    super(403, message, errorCode, details);
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Not found', errorCode = 'NOT_FOUND', details = null) {
    super(404, message, errorCode, details);
  }
}

class ConflictError extends AppError {
  constructor(message = 'Conflict', errorCode = 'CONFLICT', details = null) {
    super(409, message, errorCode, details);
  }
}

class ValidationError extends AppError {
  constructor(message = 'Validation error', errorCode = 'VALIDATION_ERROR', details = null) {
    super(422, message, errorCode, details);
  }
}

class RateLimitError extends AppError {
  constructor(message = 'Too many requests', errorCode = 'RATE_LIMIT', details = null) {
    super(429, message, errorCode, details);
  }
}

class InternalServerError extends AppError {
  constructor(message = 'Internal server error', errorCode = 'INTERNAL_ERROR', details = null) {
    super(500, message, errorCode, details);
  }
}

module.exports = {
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  ValidationError,
  RateLimitError,
  InternalServerError,
};