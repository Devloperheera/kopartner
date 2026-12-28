/**
 * Success Response Handler
 * @param {Object} res - Express response object
 * @param {*} data - Response data
 * @param {string} message - Success message
 * @param {number} statusCode - HTTP status code (default: 200)
 * @returns {Object} JSON response
 */
function success(res, data = null, message = "Success", statusCode = 200) {
  // ✅ Safety check - if res is invalid
  if (!res || typeof res.status !== 'function') {
    console.error("❌ Invalid response object in success()");
    console.error("   Message:", message);
    console.error("   Data:", data);
    return { 
      success: true, 
      message, 
      data,
      _error: "Invalid response object" 
    };
  }
  
  return res.status(statusCode).json({ 
    success: true, 
    message, 
    data 
  });
}

/**
 * Created Response Handler (201)
 * @param {Object} res - Express response object
 * @param {*} data - Response data
 * @param {string} message - Success message
 * @returns {Object} JSON response
 */
function created(res, data = null, message = "Created successfully") {
  // ✅ Safety check - if res is invalid
  if (!res || typeof res.status !== 'function') {
    console.error("❌ Invalid response object in created()");
    console.error("   Message:", message);
    console.error("   Data:", data);
    return { 
      success: true, 
      message, 
      data,
      _error: "Invalid response object" 
    };
  }
  
  return success(res, data, message, 201);
}

/**
 * Error Response Handler
 * @param {Object} res - Express response object
 * @param {string} message - Error message
 * @param {string} errorCode - Error code (default: "ERROR")
 * @param {number} statusCode - HTTP status code (default: 400)
 * @param {*} details - Additional error details
 * @returns {Object} JSON response
 */
function error(res, message, errorCode = "ERROR", statusCode = 400, details = undefined) {
  // ✅ Safety check - if res is invalid
  if (!res || typeof res.status !== 'function') {
    console.error("❌ Invalid response object in error()");
    console.error("   Message:", message);
    console.error("   ErrorCode:", errorCode);
    console.error("   StatusCode:", statusCode);
    console.error("   Details:", details);
    
    const errorResponse = { 
      success: false, 
      message, 
      error_code: errorCode,
      _error: "Invalid response object" 
    };
    if (details !== undefined) errorResponse.details = details;
    return errorResponse;
  }
  
  // Build error response body
  const body = { 
    success: false, 
    message, 
    error_code: errorCode 
  };
  
  // Add details if provided
  if (details !== undefined) {
    body.details = details;
  }
  
  return res.status(statusCode).json(body);
}

module.exports = { success, created, error };