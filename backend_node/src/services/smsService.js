/**
 * SMS delivery via Fast2SMS — mirrors Python backend's sms.py channel.
 */
const axios = require("axios");
const { settings } = require("../mvc/config");

/**
 * Strip to 10-digit Indian number for Fast2SMS.
 */
function cleanPhone(phone) {
  let clean = phone.replace(/^\+/, "");
  clean = clean.replace(/\D/g, ""); // Remove all non-digits
  
  if (clean.startsWith("91") && clean.length === 12) {
    clean = clean.slice(2);
  }
  if (clean.length === 10) {
    return clean;
  }
  // If still not 10 digits, return as is
  return clean;
}

/**
 * Send OTP via Fast2SMS DLT route.
 * variables: pipe-separated e.g. "123456|" for OTP.
 * Returns { success: boolean, error: string }
 */
async function sendDltSms(phone, templateId, variables) {
  // Get credentials from settings
  const apiKey = settings.sms?.FAST2SMS_API_KEY || process.env.FAST2SMS_API_KEY;
  const senderId = settings.sms?.FAST2SMS_SENDER_ID || process.env.FAST2SMS_SENDER_ID || "SIBPLR";
  
  if (!apiKey) {
    console.warn('⚠️ FAST2SMS_API_KEY not configured');
    return { success: false, error: "FAST2SMS_API_KEY not configured" };
  }
  
  if (!templateId) {
    console.warn('⚠️ Template ID not configured');
    return { success: false, error: "Template ID not configured" };
  }

  const cleanedPhone = cleanPhone(phone);
  console.log(`📤 Sending SMS to ${cleanedPhone} with template: ${templateId}`);

  try {
    const response = await axios.get("https://www.fast2sms.com/dev/bulkV2", {
      params: {
        authorization: apiKey,
        route: "dlt",
        sender_id: senderId,
        message: templateId,
        variables_values: variables,
        flash: "0",
        numbers: cleanedPhone,
      },
      timeout: 15000,
    });

    const data = response.data;
    console.log('📨 Fast2SMS Response:', JSON.stringify(data));

    if (response.status === 200 && data.return === true) {
      console.log(`✅ SMS sent successfully to ${cleanedPhone}`);
      return { success: true, error: "" };
    }
    
    const errorMsg = data.message || "Unknown error";
    console.error(`❌ Fast2SMS error for ${cleanedPhone}:`, errorMsg);
    return { success: false, error: String(errorMsg) };
    
  } catch (err) {
    console.error(`❌ Fast2SMS network error:`, err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Send OTP via Quick SMS (fallback for testing without DLT)
 */
async function sendQuickSms(phone, message) {
  try {
    const apiKey = settings.sms?.FAST2SMS_API_KEY || process.env.FAST2SMS_API_KEY;
    if (!apiKey) return false;
    
    const cleanedPhone = cleanPhone(phone);
    const url = "https://www.fast2sms.com/dev/bulkV2";
    const params = {
      authorization: apiKey,
      route: "q",
      message: message,
      flash: "0",
      numbers: cleanedPhone,
    };
    
    const response = await axios.get(url, { params, timeout: 15000 });
    console.log('📨 Quick SMS Response:', JSON.stringify(response.data));
    return response.data.return === true;
  } catch (err) {
    console.error('❌ Quick SMS failed:', err.message);
    return false;
  }
}

/**
 * Send OTP SMS for a given purpose.
 * Returns true on success, false on failure (non-fatal — OTP is still saved in DB).
 */
async function sendSmsOtp(phone, otp, purpose) {
  console.log(`📱 Sending OTP to ${phone} for purpose: ${purpose}`);
  
  // Check if SMS is enabled
  const smsEnabled = settings.sms?.SMS_ENABLED !== false;
  if (!smsEnabled) {
    console.log(`📱 [SMS DISABLED] OTP for ${phone}: ${otp}`);
    return false;
  }

  // Get template ID based on purpose
  let templateId;
  if (purpose === 'verify_phone' || purpose === 'login' || purpose === 'forgot_password') {
    templateId = settings.sms?.DLT_OTP_TEMPLATE_ID || process.env.DLT_OTP_TEMPLATE_ID;
  } else if (purpose === 'booking') {
    templateId = settings.sms?.DLT_BOOKING_TEMPLATE_ID || process.env.DLT_BOOKING_TEMPLATE_ID;
  } else {
    templateId = settings.sms?.DLT_OTP_TEMPLATE_ID || process.env.DLT_OTP_TEMPLATE_ID;
  }
  
  // If DLT template is not set, try Quick SMS route
  if (!templateId) {
    console.warn(`⚠️ No template ID for purpose: ${purpose} — trying Quick SMS`);
    
    const message = `Your KoPartner OTP is ${otp}. Valid for 10 minutes.`;
    const quickSuccess = await sendQuickSms(phone, message);
    
    if (quickSuccess) {
      console.log(`✅ OTP sent via Quick SMS to ${phone}`);
      return true;
    }
    
    console.log(`📱 [NO SMS] OTP for ${phone}: ${otp} (no template configured)`);
    return false;
  }

  // Try DLT route
  const { success, error } = await sendDltSms(phone, templateId, `${otp}|`);

  if (success) {
    console.log(`✅ OTP sent to ${phone} (purpose: ${purpose})`);
    return true;
  } else {
    console.error(`❌ Failed to send OTP to ${phone}: ${error}`);
    
    // Fallback: Try Quick SMS
    console.log(`🔄 Trying Quick SMS as fallback for ${phone}`);
    const message = `Your KoPartner OTP is ${otp}. Valid for 10 minutes.`;
    const quickSuccess = await sendQuickSms(phone, message);
    
    if (quickSuccess) {
      console.log(`✅ OTP sent via Quick SMS (fallback) to ${phone}`);
      return true;
    }
    
    console.log(`📱 [FALLBACK] OTP for ${phone}: ${otp}`);
    return false;
  }
}

/**
 * Send Booking SMS
 */
async function sendBookingSms(phone, bookingDetails) {
  const templateId = settings.sms?.DLT_BOOKING_TEMPLATE_ID || process.env.DLT_BOOKING_TEMPLATE_ID;
  
  if (!templateId) {
    console.warn('⚠️ Booking template ID not configured');
    return false;
  }
  
  // Format variables for booking
  const variables = `${bookingDetails.bookingId}|${bookingDetails.date}|${bookingDetails.time}`;
  
  const { success } = await sendDltSms(phone, templateId, variables);
  return success;
}

/**
 * Send Payment Reminder SMS
 */
async function sendPaymentReminderSms(phone, paymentDetails) {
  const templateId = settings.sms?.DLT_PAYMENT_REMINDER_TEMPLATE_ID || process.env.DLT_PAYMENT_REMINDER_TEMPLATE_ID;
  
  if (!templateId) {
    console.warn('⚠️ Payment reminder template ID not configured');
    return false;
  }
  
  // Format variables for payment reminder
  const variables = `${paymentDetails.amount}|${paymentDetails.dueDate}`;
  
  const { success } = await sendDltSms(phone, templateId, variables);
  return success;
}

module.exports = { 
  sendSmsOtp, 
  sendBookingSms, 
  sendPaymentReminderSms,
  sendDltSms,
  sendQuickSms
};