/**
 * SMS delivery via Fast2SMS — mirrors Python backend's sms.py channel.
 */
const axios = require("axios");
const { settings } = require("../config");

/**
 * Strip to 10-digit Indian number for Fast2SMS.
 */
function cleanPhone(phone) {
  let clean = phone.replace(/^\+/, "");
  if (clean.startsWith("91") && clean.length === 12) {
    clean = clean.slice(2);
  }
  return clean;
}

/**
 * Send OTP via Fast2SMS DLT route.
 * variables: pipe-separated e.g. "123456|" for OTP.
 * Returns { success: boolean, error: string }
 */
async function sendDltSms(phone, templateId, variables) {
  if (!settings.FAST2SMS_API_KEY) {
    return { success: false, error: "FAST2SMS_API_KEY not configured" };
  }
  if (!templateId) {
    return { success: false, error: "DLT template ID not configured" };
  }

  try {
    const response = await axios.get("https://www.fast2sms.com/dev/bulkV2", {
      params: {
        authorization: settings.FAST2SMS_API_KEY,
        route: "dlt",
        sender_id: settings.FAST2SMS_SENDER_ID,
        message: templateId,
        variables_values: variables,
        flash: "0",
        numbers: cleanPhone(phone),
      },
      timeout: 15000,
    });

    const data = response.data;
    if (response.status === 200 && data.return === true) {
      return { success: true, error: "" };
    }
    return { success: false, error: String(data.message || "Unknown error") };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Send OTP SMS for a given purpose.
 * Returns true on success, false on failure (non-fatal — OTP is still saved in DB).
 */
async function sendSmsOtp(phone, otp, purpose) {
  const templateId = settings.DLT_OTP_TEMPLATE_ID;
  if (!templateId) {
    if (settings.DEBUG) console.warn(`[SMS] DLT_OTP_TEMPLATE_ID not set — skipping SMS for ${phone}`);
    return false;
  }

  const { success, error } = await sendDltSms(phone, templateId, `${otp}|`);

  if (success) {
    if (settings.DEBUG) console.log(`[SMS] OTP sent to ${phone} (purpose: ${purpose})`);
  } else {
    console.error(`[SMS] Failed to send OTP to ${phone}: ${error}`);
  }

  return success;
}

module.exports = { sendSmsOtp };
