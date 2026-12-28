const { SESClient, SendEmailCommand } = require("@aws-sdk/client-ses");
const nodemailer = require("nodemailer");
const { settings } = require("../config");

// ── AWS SES Client ───────────────────────────────────────────────────────────

let sesClient = null;

function getSesClient() {
  if (!sesClient && settings.SES_ACCESS_KEY && settings.SES_SECRET_KEY) {
    sesClient = new SESClient({
      region: settings.SES_REGION || "ap-south-1",
      credentials: {
        accessKeyId: settings.SES_ACCESS_KEY,
        secretAccessKey: settings.SES_SECRET_KEY,
      },
    });
  }
  return sesClient;
}

// ── Gmail Fallback ───────────────────────────────────────────────────────────

let gmailTransporter = null;
let gmailSentCount = 0;
let gmailCountResetDate = new Date().toDateString();

function getGmailTransporter() {
  if (!gmailTransporter && settings.GMAIL_EMAIL && settings.GMAIL_APP_PASSWORD) {
    gmailTransporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: settings.GMAIL_EMAIL,
        pass: settings.GMAIL_APP_PASSWORD,
      },
    });
  }
  return gmailTransporter;
}

function canSendViaGmail() {
  // Reset counter daily
  const today = new Date().toDateString();
  if (today !== gmailCountResetDate) {
    gmailSentCount = 0;
    gmailCountResetDate = today;
  }
  return gmailSentCount < settings.GMAIL_DAILY_LIMIT;
}

async function sendViaGmail(to, subject, html) {
  const transporter = getGmailTransporter();
  if (!transporter) {
    return { success: false, error: "Gmail not configured" };
  }
  if (!canSendViaGmail()) {
    console.warn(`[email] Gmail daily limit reached (${gmailSentCount}/${settings.GMAIL_DAILY_LIMIT})`);
    return { success: false, error: "Gmail daily limit reached" };
  }

  try {
    await transporter.sendMail({
      from: `"${settings.EMAIL_FROM_NAME}" <${settings.GMAIL_EMAIL}>`,
      to,
      subject,
      html,
    });
    gmailSentCount++;
    console.log(`[email][Gmail] Sent to ${to} — ${subject} (${gmailSentCount}/${settings.GMAIL_DAILY_LIMIT} today)`);
    return { success: true, error: null, provider: "gmail" };
  } catch (err) {
    console.error("[email][Gmail] Send failed to", to, err.message);
    return { success: false, error: err.message };
  }
}

// ── Main Send Function (SES primary, Gmail fallback) ─────────────────────────

/**
 * Send an email. Tries AWS SES first, falls back to Gmail if SES fails.
 * Returns { success, error, provider }
 */
async function sendEmail(to, subject, html) {
  // Try SES first
  const client = getSesClient();
  if (client && settings.SES_FROM_EMAIL) {
    const fromAddress = `"${settings.EMAIL_FROM_NAME}" <${settings.SES_FROM_EMAIL}>`;
    try {
      const command = new SendEmailCommand({
        Source: fromAddress,
        Destination: { ToAddresses: [to] },
        Message: {
          Subject: { Data: subject, Charset: "UTF-8" },
          Body: { Html: { Data: html, Charset: "UTF-8" } },
        },
      });
      await client.send(command);
      console.log("[email][SES] Sent to", to, "—", subject);
      return { success: true, error: null, provider: "ses" };
    } catch (err) {
      console.error("[email][SES] Failed to", to, err.message, "— trying Gmail fallback");
    }
  } else {
    console.warn("[email] SES not configured — trying Gmail");
  }

  // Fallback to Gmail
  const gmailResult = await sendViaGmail(to, subject, html);
  if (gmailResult.success) return gmailResult;

  // Both failed
  console.error("[email] All providers failed for", to);
  return { success: false, error: gmailResult.error || "All email providers failed" };
}

// ── Build OTP Email HTML ────────────────────────────────────────────────────

/**
 * Build OTP email HTML for different purposes
 */
function buildOtpEmail({ otp, purpose, isAdmin = false }) {
  let purposeText = "";
  let subject = "";

  if (isAdmin) {
    purposeText = "reset your admin password";
    subject = "Admin Password Reset OTP — KoPartner";
  } else {
    switch (purpose) {
      case "verify_email":
        purposeText = "verify your email address";
        break;
      case "verify_phone":
        purposeText = "verify your phone number";
        break;
      case "forgot_password":
        purposeText = "reset your password";
        break;
      case "admin_password_reset":
        purposeText = "reset your admin password";
        break;
      default:
        purposeText = "complete your request";
    }
  }

  const adminBadge = isAdmin ? `
    <div style="background: #fef3c7; padding: 8px 16px; border-radius: 6px; margin-bottom: 16px;">
      <span style="color: #92400e; font-size: 13px; font-weight: 600;">🔐 ADMIN SECURITY</span>
    </div>
  ` : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <title>OTP Verification</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f7;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f7;padding:40px 0;">
<tr><td align="center">
<table width="480" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.06);">
  <tr>
    <td style="background:linear-gradient(135deg,#6d28d9,#7c3aed);padding:24px 32px;text-align:center;">
      <h1 style="margin:0;color:#ffffff;font-size:20px;font-weight:700;">${isAdmin ? '🔐 Admin' : ''} KoPartner</h1>
    </td>
  </tr>
  <tr>
    <td style="padding:32px 32px 16px;text-align:center;">
      ${adminBadge}
      <p style="margin:0 0 8px;color:#374151;font-size:15px;line-height:1.6;">
        Use the following OTP to ${purposeText}:
      </p>
      <div style="margin:24px 0;padding:16px;background:#f3f0ff;border-radius:8px;border:2px dashed #6d28d9;">
        <span style="font-size:32px;font-weight:700;letter-spacing:6px;color:#6d28d9;">${otp}</span>
      </div>
      <p style="margin:0;color:#6b7280;font-size:13px;">
        This code expires in <strong>10 minutes</strong>. Do not share it with anyone.
      </p>
      ${isAdmin ? `
        <p style="margin:12px 0 0;color:#dc2626;font-size:12px;font-weight:600;">
          ⚠️ If you didn't request this, please contact support immediately.
        </p>
      ` : ''}
    </td>
  </tr>
  <tr>
    <td style="padding:24px 32px;text-align:center;border-top:1px solid #e5e7eb;">
      <p style="margin:0;color:#9ca3af;font-size:12px;">
        If you didn't request this, please ignore this email.
      </p>
      <p style="margin:8px 0 0;color:#9ca3af;font-size:12px;">
        KoPartner — India's #1 Social Support Platform
      </p>
    </td>
  </tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

// ── Send OTP via Email ──────────────────────────────────────────────────────

/**
 * Send OTP via email for both user and admin
 */
async function sendOtpEmail(to, otp, purpose, isAdmin = false) {
  let subject = "";
  
  if (isAdmin || purpose === "admin_password_reset") {
    subject = "🔐 Admin Password Reset OTP — KoPartner";
  } else if (purpose === "forgot_password") {
    subject = "Reset Your Password — KoPartner";
  } else {
    subject = "Your Verification Code — KoPartner";
  }

  const html = buildOtpEmail({ 
    otp, 
    purpose, 
    isAdmin: isAdmin || purpose === "admin_password_reset" 
  });
  
  return sendEmail(to, subject, html);
}

// ── Build Booking Confirmed Email ──────────────────────────────────────────

/**
 * Build the booking confirmed HTML email.
 */
function buildBookingConfirmedEmail({
  recipientName,
  recipientRole,
  serviceName,
  preferredDate,
  preferredTime,
  duration,
  subtotal,
  gst,
  totalAmount,
  counterpartyName,
  counterpartyPhone,
  counterpartyEmail,
  counterpartyCity,
}) {
  const counterpartyRole = recipientRole === "Provider" ? "Hirer" : "Provider";

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#f4f4f7;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f7;padding:32px 0;">
<tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.06);">
  <tr>
    <td style="background:linear-gradient(135deg,#6d28d9,#7c3aed);padding:28px 32px;text-align:center;">
      <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:700;letter-spacing:0.5px;">KoPartner</h1>
    </td>
  </tr>
  <tr>
    <td style="padding:28px 32px 8px;">
      <h2 style="margin:0;color:#1f2937;font-size:20px;">Booking Confirmed</h2>
    </td>
  </tr>
  <tr>
    <td style="padding:8px 32px 20px;color:#374151;font-size:15px;line-height:1.6;">
      Hi ${recipientName},<br/>
      Great news! Your booking has been confirmed. Here are the details:
    </td>
  </tr>
  <tr>
    <td style="padding:0 32px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border-radius:8px;border:1px solid #e5e7eb;">
        <tr><td colspan="2" style="padding:14px 16px 6px;font-weight:700;font-size:15px;color:#1f2937;border-bottom:1px solid #e5e7eb;">Booking Details</td></tr>
        <tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;">Your Role:</td><td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;">${recipientRole}</td></tr>
        <tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;">Service:</td><td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;">${serviceName}</td></tr>
        <tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;">Date:</td><td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;">${preferredDate}</td></tr>
        <tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;">Time:</td><td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;">${preferredTime}</td></tr>
        <tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;">Duration:</td><td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;">${duration}</td></tr>
        ${subtotal ? `<tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;">Subtotal:</td><td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;">₹${subtotal}</td></tr>` : ""}
        ${gst ? `<tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;">GST (18%):</td><td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;">₹${gst}</td></tr>` : ""}
        ${totalAmount ? `<tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;">Total Amount:</td><td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:700;color:#6d28d9;">₹${totalAmount}</td></tr>` : ""}
      </table>
    </td>
  </tr>
  <tr>
    <td style="padding:20px 32px 0;">
      <table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border-radius:8px;border:1px solid #e5e7eb;">
        <tr><td colspan="2" style="padding:14px 16px 6px;font-weight:700;font-size:15px;color:#1f2937;border-bottom:1px solid #e5e7eb;">${counterpartyRole} Contact Details</td></tr>
        <tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;">Name:</td><td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;">${counterpartyName}</td></tr>
        <tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;">Mobile:</td><td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;">${counterpartyPhone}</td></tr>
        ${counterpartyEmail ? `<tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;">Email:</td><td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;">${counterpartyEmail}</td></tr>` : ""}
        ${counterpartyCity ? `<tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;">City:</td><td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;">${counterpartyCity}</td></tr>` : ""}
      </table>
    </td>
  </tr>
  <tr>
    <td style="padding:24px 32px 0;">
      <h3 style="margin:0 0 10px;color:#dc2626;font-size:14px;font-weight:700;">Prohibited &amp; Restricted Services</h3>
      <ul style="margin:0;padding:0 0 0 18px;color:#374151;font-size:13px;line-height:1.8;">
        <li>Any illegal, immoral, or sexual services</li>
        <li>Activities involving drugs, weapons, or any unlawful substances</li>
        <li>Harassment, stalking, intimidation, or threatening behaviour</li>
        <li>Services that endanger physical safety or mental well-being</li>
        <li>Impersonation, fraud, or misrepresentation of identity</li>
        <li>Any activity that violates Indian law or local regulations</li>
      </ul>
      <p style="margin:10px 0 0;color:#6b7280;font-size:12px;font-style:italic;">Violation of these terms will result in immediate account termination, forfeiture of all payments, and potential legal action.</p>
    </td>
  </tr>
  <tr>
    <td style="padding:20px 32px 0;">
      <h3 style="margin:0 0 10px;color:#1f2937;font-size:14px;font-weight:700;">Safety Guidelines</h3>
      <ul style="margin:0;padding:0 0 0 18px;color:#374151;font-size:13px;line-height:1.8;">
        <li>Always meet in a public place — malls, cafes, co-working spaces, or other well-populated areas</li>
        <li>Share your live location with a trusted friend or family member during the service</li>
        <li>Verify identity — confirm the other person's name and mobile before starting the service</li>
        <li>Avoid sharing personal financial details, passwords, Aadhaar, or other sensitive documents</li>
        <li>Trust your instincts — if something feels wrong, leave immediately and contact support</li>
        <li>Keep records — save all chat messages, booking confirmations, and payment receipts</li>
        <li>Report issues immediately to us at help@kopartner.in or use the SOS feature in the app</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td style="padding:20px 32px;">
      <p style="margin:0;padding:12px 16px;background:#fef3c7;border-radius:6px;color:#92400e;font-size:13px;line-height:1.6;">
        <strong>Important:</strong> Please coordinate with your ${counterpartyRole.toLowerCase()} to confirm the meeting point and any specific requirements. For any issues, contact us at help@kopartner.in or call our helpline.
      </p>
    </td>
  </tr>
  <tr>
    <td style="padding:16px 32px 28px;text-align:center;border-top:1px solid #e5e7eb;">
      <p style="margin:0 0 4px;color:#9ca3af;font-size:12px;">This is an automated email from KoPartner</p>
      <p style="margin:0;"><a href="https://kopartner.in" style="color:#6d28d9;font-size:12px;text-decoration:none;">Visit us at kopartner.in</a></p>
    </td>
  </tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

// ── Admin Email Functions ──────────────────────────────────────────────────

/**
 * Send admin OTP email for password reset
 */
async function sendAdminOtpEmail(to, otp) {
  return sendOtpEmail(to, otp, "admin_password_reset", true);
}

/**
 * Build admin OTP email
 */
function buildAdminOtpEmail(otp, expiryMinutes = 10) {
  return buildOtpEmail({ 
    otp, 
    purpose: "admin_password_reset", 
    isAdmin: true 
  });
}

// ── Exports ──────────────────────────────────────────────────────────────────

module.exports = {
  sendEmail,
  sendOtpEmail,
  sendAdminOtpEmail,
  buildOtpEmail,
  buildAdminOtpEmail,
  buildBookingConfirmedEmail,
};