/**
 * Validation Middleware
 * - validate: Runs express-validator validation and returns errors
 */

const { validationResult } = require('express-validator');
const { ValidationError } = require('../errors');

/**
 * Middleware to validate request using express-validator schemas
 */
function validate(schema) {
  return async (req, res, next) => {
    // Run all validations
    await Promise.all(schema.map(validation => validation.run(req)));
    
    // Check for validation errors
    const errors = validationResult(req);
    
    if (errors.isEmpty()) {
      return next();
    }
    
    // Format validation errors
    const details = errors.array().map(err => ({
      field: err.param,
      message: err.msg,
      value: err.value,
    }));
    
    // Throw validation error
    next(new ValidationError(
      'Validation failed. Please check your input.',
      'VALIDATION_ERROR',
      details
    ));
  };
}

/**
 * Middleware to validate request parameters
 */
function validateParams(schema) {
  return validate(schema);
}

/**
 * Middleware to validate request body
 */
function validateBody(schema) {
  return validate(schema);
}

/**
 * Middleware to validate request query
 */
function validateQuery(schema) {
  return validate(schema);
}

module.exports = {
  validate,
  validateParams,
  validateBody,
  validateQuery,
};