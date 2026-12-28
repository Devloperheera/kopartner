const Joi = require("joi");

// ============================================
// HELPER FUNCTIONS
// ============================================

function normalizePhone(value) {
  let phone = String(value || "").trim().replace(/[ -]/g, "");
  if (phone.startsWith("+")) phone = phone.slice(1);
  if (phone.startsWith("91") && phone.length === 12) phone = phone.slice(2);
  if (!/^\d{10}$/.test(phone)) {
    throw new Error("Invalid phone number. Enter a 10-digit Indian mobile number.");
  }
  return phone;
}

// ✅ FIXED: validate function - properly defined
function validate(schema, source = "body") {
  return (req, _res, next) => {
    // Check if schema exists
    if (!schema || typeof schema.validate !== 'function') {
      const error = new Error("Validation schema is invalid or missing");
      error.statusCode = 500;
      error.errorCode = "VALIDATION_SCHEMA_ERROR";
      return next(error);
    }
    
    const { value, error } = schema.validate(req[source], {
      abortEarly: false,
      stripUnknown: true,
      convert: true
    });
    
    if (error) {
      error.statusCode = 400;
      error.errorCode = "VALIDATION_ERROR";
      error.details = error.details.map((d) => d.message);
      return next(error);
    }
    req[source] = value;
    return next();
  };
}

// ============================================
// CUSTOM VALIDATORS
// ============================================

const phone = Joi.string().custom((v, helpers) => {
  try {
    return normalizePhone(v);
  } catch (err) {
    return helpers.error("any.invalid", { message: err.message });
  }
});

const otp = Joi.string().trim().pattern(/^\d{6}$/).required().messages({
  "string.pattern.base": "OTP must be a 6-digit number"
});

const availabilitySlot = Joi.object({
  day: Joi.string().valid("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday").required(),
  enabled: Joi.boolean().required(),
  start: Joi.string().pattern(/^\d{2}:\d{2}$/).required(),
  end: Joi.string().pattern(/^\d{2}:\d{2}$/).required()
});

const serviceEntry = Joi.object({ 
  service_key: Joi.string().trim().required() 
});

// ============================================
// ADMIN SCHEMAS
// ============================================

const adminLogin = Joi.object({
  username: Joi.string().email().required(),  // ← Email validation
  password: Joi.string().required().min(6)
});

const adminForgotPassword = Joi.object({
  email: Joi.string().email().required()
});

const adminVerifyOtp = Joi.object({
  email: Joi.string().email().required(),
  otp: Joi.string().length(6).pattern(/^[0-9]+$/).required()
});

const adminResetPassword = Joi.object({
  email: Joi.string().email().required(),
  otp: Joi.string().length(6).pattern(/^[0-9]+$/).required(),
  new_password: Joi.string().min(6).required(),
  confirm_password: Joi.string().valid(Joi.ref('new_password')).required()
});

// ============================================
// ALL SCHEMAS
// ============================================

const schemas = {
  // Auth Schemas
  register: Joi.object({
    phone: phone.required(),
    email: Joi.string().email().required(),
    password: Joi.string().min(6).required(),
    name: Joi.string().allow(null, ""),
    city: Joi.string().allow(null, ""),
    pincode: Joi.string().allow(null, ""),
    gender: Joi.string().valid("male", "female", "other").allow(null),
    role_preference: Joi.string().valid("client", "kopartner", "both").allow(null)
  }),
  
  login: Joi.object({ 
    identifier: Joi.string().required(), 
    password: Joi.string().required() 
  }),
  
  loginOtp: Joi.object({ 
    phone: Joi.string().allow(null, ""), 
    identifier: Joi.string().allow(null, ""), 
    otp 
  }).or("phone", "identifier"),
  
  refresh: Joi.object({ 
    refresh_token: Joi.string().required() 
  }),
  
  logout: Joi.object({ 
    refresh_token: Joi.string().required() 
  }),
  
  sendOtp: Joi.object({ 
    value: Joi.string().required(), 
    identifier_type: Joi.string().valid("phone", "email").required() 
  }),
  
  verifyOtp: Joi.object({ otp }),
  
  forgotPassword: Joi.object({ 
    identifier: Joi.string().required() 
  }),
  
  resetPassword: Joi.object({ 
    identifier: Joi.string().required(), 
    otp, 
    new_password: Joi.string().min(6).required() 
  }),
  
  changePassword: Joi.object({ 
    old_password: Joi.string().required(), 
    new_password: Joi.string().min(6).required() 
  }),

  // User Profile Schemas
  profileUpdate: Joi.object({
    name: Joi.string().allow(null, ""),
    gender: Joi.string().valid("male", "female", "other").allow(null),
    city: Joi.string().allow(null, ""),
    pincode: Joi.string().pattern(/^\d{6}$/).allow(null),
    birth_year: Joi.number().integer().min(new Date().getFullYear() - 70).max(new Date().getFullYear() - 18).allow(null),
    bio: Joi.string().allow(null, ""),
    hobbies: Joi.array().items(Joi.string().max(50)).max(20).allow(null),
    availability: Joi.array().items(availabilitySlot).length(7).allow(null),
    services: Joi.array().items(serviceEntry).allow(null),
    upi_id: Joi.string().pattern(/^[a-zA-Z0-9.\-_]{3,}@[a-zA-Z0-9]{2,}$/).allow(null, "")
  }).min(1),
  
  changePhone: Joi.object({ 
    new_phone: phone.required() 
  }),
  
  changeEmail: Joi.object({ 
    new_email: Joi.string().email().required() 
  }),
  
  verifyChange: Joi.object({ 
    otp: Joi.string().length(6).required() 
  }),
  
  kopartnerUpgrade: Joi.object({
    services: Joi.array().items(serviceEntry).min(1).required(),
    upi_id: Joi.string().allow(null, "")
  }),

  // Payment Schemas
  servicePayment: Joi.object({ 
    services: Joi.array().items(serviceEntry).min(1).required() 
  }),
  
  membershipPayment: Joi.object({ 
    plan_key: Joi.string().required() 
  }),
  
  verifyPayment: Joi.object({ 
    order_id: Joi.string().required() 
  }),
  
  assignBooking: Joi.object({
    transaction_id: Joi.string().required(),
    kopartner_id: Joi.string().required(),
    preferred_date: Joi.string().required(),
    preferred_time: Joi.string().pattern(/^\d{2}:\d{2}$/).required(),
    notes: Joi.string().max(1000).allow(null, "")
  }),

  // Booking Schemas
  rejectBooking: Joi.object({ 
    reason: Joi.string().trim().required() 
  }),
  
  completeBooking: Joi.object({ 
    rating: Joi.number().integer().min(1).max(5).required(), 
    review: Joi.string().max(500).allow(null, "") 
  }),

  // ✅ Admin Schemas
  adminLogin: adminLogin,
  adminForgotPassword: adminForgotPassword,
  adminVerifyOtp: adminVerifyOtp,
  adminResetPassword: adminResetPassword,

  // Admin Management Schemas
  userStatus: Joi.object({ 
    is_active: Joi.boolean().required() 
  }),
  
  userEdit: Joi.object({
    name: Joi.string().allow(null, ""),
    email: Joi.string().email().allow(null, ""),
    phone: Joi.string().allow(null, ""),
    city: Joi.string().allow(null, ""),
    pincode: Joi.string().allow(null, ""),
    role: Joi.string().valid("client", "kopartner"),
    gender: Joi.string().valid("male", "female", "other").allow(null)
  }).min(1),
  
  membershipAction: Joi.object({ 
    plan_key: Joi.string().required(), 
    action: Joi.string().valid("activate", "extend", "revoke").required() 
  }),
  
  payout: Joi.object({ 
    payout_amount: Joi.number().allow(null) 
  }),
  
  modifyReview: Joi.object({ 
    rating: Joi.number().integer().min(1).max(5).allow(null), 
    review: Joi.string().max(500).allow(null, ""), 
    delete_review: Joi.boolean(), 
    target: Joi.string().valid("client_review", "kopartner_review") 
  })
};

// ============================================
// ✅ CORRECT EXPORTS
// ============================================

module.exports = {
  Joi,
  validate,          // ✅ validate function exported
  normalizePhone,
  schemas            // ✅ schemas object exported
};