/**
 * Standardized API Response Helpers
 */

function success(res, data, message = 'Success', statusCode = 200) {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    timestamp: new Date().toISOString(),
  });
}

function created(res, data, message = 'Created successfully', statusCode = 201) {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    timestamp: new Date().toISOString(),
  });
}

function error(res, message = 'Error', errorCode = 'ERROR', statusCode = 400, details = null) {
  const response = {
    success: false,
    message,
    error_code: errorCode,
    timestamp: new Date().toISOString(),
  };
  if (details) response.details = details;
  return res.status(statusCode).json(response);
}

function paginated(res, data, total, page, pageSize, message = 'Success') {
  // ✅ FIX: Detect data type and use appropriate key
  let responseData;
  let dataKey = 'items';
  
  if (Array.isArray(data)) {
    // ✅ Detect what type of data this is based on context
    // Check if this is a search request (kopartners) or bookings
    const firstItem = data.length > 0 ? data[0] : null;
    
    if (firstItem) {
      // Check for kopartner-specific fields
      if (firstItem.services !== undefined || firstItem.total_reviews !== undefined || firstItem.is_online !== undefined) {
        dataKey = 'kopartners';
      }
      else if (firstItem.client_review !== undefined || firstItem.kopartner_review !== undefined) {
        dataKey = 'reviews';
      }
      // Check for booking-specific fields
      else if (firstItem.client_id !== undefined || firstItem.kopartner_id !== undefined || firstItem.preferred_date !== undefined) {
        dataKey = 'bookings';
      }
      // Check for user-specific fields
      else if (firstItem.phone !== undefined || firstItem.email !== undefined || firstItem.role !== undefined) {
        dataKey = 'users';
      }
    }
    
    responseData = {
      [dataKey]: data,
      total: total || data.length
    };
  } else if (data && typeof data === 'object') {
    // If data is already an object, keep it but ensure it has the right structure
    responseData = {
      ...data,
      total: total || 0
    };
  } else {
    responseData = {
      items: data || [],
      total: total || 0
    };
  }

  return res.status(200).json({
    success: true,
    message,
    data: responseData,
    pagination: {
      total: total || 0,
      page: parseInt(page) || 1,
      page_size: parseInt(pageSize) || 10,
      total_pages: Math.ceil((total || 0) / (parseInt(pageSize) || 10)),
    },
    timestamp: new Date().toISOString(),
  });
}

module.exports = {
  success,
  created,
  error,
  paginated,
};