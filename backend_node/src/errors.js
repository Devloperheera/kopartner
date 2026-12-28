class AppError extends Error {
  constructor(statusCode, message, errorCode) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

class BadRequestError extends AppError {
  constructor(message, errorCode = "BAD_REQUEST") {
    super(400, message, errorCode);
  }
}

class UnauthorizedError extends AppError {
  constructor(message = "Not authenticated", errorCode = "UNAUTHORIZED") {
    super(401, message, errorCode);
  }
}

class ForbiddenError extends AppError {
  constructor(message = "Access denied", errorCode = "FORBIDDEN") {
    super(403, message, errorCode);
  }
}

class NotFoundError extends AppError {
  constructor(message = "Resource not found", errorCode = "NOT_FOUND") {
    super(404, message, errorCode);
  }
}

class ConflictError extends AppError {
  constructor(message, errorCode = "CONFLICT") {
    super(409, message, errorCode);
  }
}

module.exports = {
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError
};
