const { SESClient, SendEmailCommand } = require("@aws-sdk/client-ses");
const nodemailer = require("nodemailer");
const { settings } = require("../config");

// ── AWS SES Client ───────────────────────────────────────────────────────────

let sesClient = null;

function getSesClient() {
  console.log('🔍 [SES] getSesClient called');
  console.log('🔍 [SES] settings.SES_ACCESS_KEY exists?', !!settings.SES_ACCESS_KEY);
  console.log('🔍 [SES] settings.SES_SECRET_KEY exists?', !!settings.SES_SECRET_KEY);
  console.log('🔍 [SES] settings.SES_REGION:', settings.SES_REGION);
  
  if (!sesClient && settings.SES_ACCESS_KEY && settings.SES_SECRET_KEY) {
    console.log('✅ [SES] Creating SES Client...');
    sesClient = new SESClient({
      region: settings.SES_REGION || "ap-south-1",
      credentials: {
        accessKeyId: settings.SES_ACCESS_KEY,
        secretAccessKey: settings.SES_SECRET_KEY,
      },
    });
    console.log('✅ [SES] SES Client created successfully');
  } else {
    console.log('⚠️ [SES] SES not configured - missing credentials');
  }
  return sesClient;
}

// ── Gmail Fallback ───────────────────────────────────────────────────────────

let gmailTransporter = null;
let gmailSentCount = 0;
let gmailCountResetDate = new Date().toDateString();

function getGmailTransporter() {
  console.log('🔍 [Gmail] getGmailTransporter called');
  console.log('🔍 [Gmail] settings.GMAIL_EMAIL exists?', !!settings.GMAIL_EMAIL);
  console.log('🔍 [Gmail] settings.GMAIL_APP_PASSWORD exists?', !!settings.GMAIL_APP_PASSWORD);
  
  if (!gmailTransporter && settings.GMAIL_EMAIL && settings.GMAIL_APP_PASSWORD) {
    console.log('✅ [Gmail] Creating Gmail Transporter...');
    gmailTransporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: settings.GMAIL_EMAIL,
        pass: settings.GMAIL_APP_PASSWORD,
      },
    });
    console.log('✅ [Gmail] Gmail Transporter created successfully');
  } else {
    console.log('⚠️ [Gmail] Gmail not configured - missing credentials');
  }
  return gmailTransporter;
}

function canSendViaGmail() {
  const today = new Date().toDateString();
  if (today !== gmailCountResetDate) {
    gmailSentCount = 0;
    gmailCountResetDate = today;
  }
  const canSend = gmailSentCount < (settings.GMAIL_DAILY_LIMIT || 100);
  console.log(`🔍 [Gmail] Daily limit: ${gmailSentCount}/${settings.GMAIL_DAILY_LIMIT || 100}, Can send: ${canSend}`);
  return canSend;
}

async function sendViaGmail(to, subject, html) {
  console.log(`📧 [Gmail] Attempting to send to ${to}`);
  
  const transporter = getGmailTransporter();
  if (!transporter) {
    console.error('❌ [Gmail] Transporter not available');
    return { success: false, error: "Gmail not configured" };
  }
  
  if (!canSendViaGmail()) {
    console.warn(`⚠️ [Gmail] Daily limit reached (${gmailSentCount}/${settings.GMAIL_DAILY_LIMIT || 100})`);
    return { success: false, error: "Gmail daily limit reached" };
  }

  try {
    console.log(`📤 [Gmail] Sending email to ${to}...`);
    const info = await transporter.sendMail({
      from: `"${settings.EMAIL_FROM_NAME || 'KoPartner'}" <${settings.GMAIL_EMAIL}>`,
      to,
      subject,
      html,
    });
    gmailSentCount++;
    console.log(`✅ [Gmail] Sent to ${to} — ${subject} (${gmailSentCount}/${settings.GMAIL_DAILY_LIMIT || 100} today)`);
    console.log(`✅ [Gmail] Message ID: ${info.messageId}`);
    return { success: true, error: null, provider: "gmail", messageId: info.messageId };
  } catch (err) {
    console.error(`❌ [Gmail] Send failed to ${to}:`, err.message);
    console.error(`❌ [Gmail] Error details:`, err);
    return { success: false, error: err.message };
  }
}

// ── Main Send Function ─────────────────────────────────────────────────────

async function sendEmail(to, subject, html) {
  console.log('📧 ===== SEND EMAIL STARTED =====');
  console.log(`📧 To: ${to}`);
  console.log(`📧 Subject: ${subject}`);
  console.log(`📧 HTML length: ${html?.length || 0}`);
  
  let sesError = null;

  // ✅ Try SES first
  console.log('📧 [SES] Attempting to send via SES...');
  const client = getSesClient();
  
  if (client && settings.SES_FROM_EMAIL) {
    console.log(`📧 [SES] From: ${settings.SES_FROM_EMAIL}`);
    console.log(`📧 [SES] Region: ${settings.SES_REGION || 'ap-south-1'}`);
    
    const fromAddress = `"${settings.EMAIL_FROM_NAME || 'KoPartner'}" <${settings.SES_FROM_EMAIL}>`;
    try {
      console.log('📤 [SES] Sending command...');
      const command = new SendEmailCommand({
        Source: fromAddress,
        Destination: { ToAddresses: [to] },
        Message: {
          Subject: { Data: subject, Charset: "UTF-8" },
          Body: { Html: { Data: html, Charset: "UTF-8" } },
        },
      });
      const result = await client.send(command);
      console.log(`✅ [SES] Sent to ${to} — ${subject}`);
      console.log(`✅ [SES] Message ID: ${result.MessageId}`);
      console.log('📧 ===== SEND EMAIL COMPLETED (SES) =====');
      return { success: true, error: null, provider: "ses", messageId: result.MessageId };
    } catch (err) {
      sesError = err;
      console.error(`❌ [SES] Failed to ${to}:`, err.message);
      console.error(`❌ [SES] Error code:`, err.Code || 'No code');
      console.error(`❌ [SES] Error name:`, err.name || 'No name');
      
      if (err.name === 'MessageRejected') {
        console.error('❌ [SES] Message rejected - check email content or sender verification');
      } else if (err.name === 'InvalidParameterValue') {
        console.error('❌ [SES] Invalid parameter - check email address format');
      } else if (err.Code === 'Throttling') {
        console.error('❌ [SES] Sending limit exceeded!');
      } else if (err.Code === 'InvalidClientTokenId') {
        console.error('❌ [SES] Invalid credentials - check AWS access keys!');
      }
      
      console.log('📧 [SES] Falling back to Gmail...');
    }
  } else {
    console.warn('⚠️ [SES] Not configured - skipping');
    if (!client) console.warn('⚠️ [SES] Client is null');
    if (!settings.SES_FROM_EMAIL) console.warn('⚠️ [SES] SES_FROM_EMAIL not set');
  }

  // ✅ Fallback to Gmail
  console.log('📧 [Gmail] Attempting Gmail fallback...');
  const gmailResult = await sendViaGmail(to, subject, html);
  if (gmailResult.success) {
    console.log('📧 ===== SEND EMAIL COMPLETED (Gmail) =====');
    return gmailResult;
  }

  // ❌ Both failed
  console.error('❌ ===== SEND EMAIL FAILED =====');
  console.error(`❌ All providers failed for ${to}`);
  if (sesError) console.error(`❌ SES Error: ${sesError.message}`);
  console.error(`❌ Gmail Error: ${gmailResult.error}`);
  
  return { success: false, error: `All providers failed: ${gmailResult.error}` };
}

// ── Build OTP Email HTML ────────────────────────────────────────────────────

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

// ── Build Booking Confirmed Email (Subtotal, GST, Total REMOVED) ──────────

function buildBookingConfirmedEmail({
  recipientName,
  recipientRole,
  serviceName,
  preferredDate,
  preferredTime,
  duration,
  counterpartyName,
  counterpartyPhone,
  counterpartyEmail,
  counterpartyCity,
  includeContactDetails = true,
  isPendingRequest = false,
}) {
  const counterpartyRole = recipientRole === "Provider" ? "Hirer" : "Provider";
  const heading = isPendingRequest
    ? (recipientRole === "Provider" ? "📩 New Booking Request" : "📩 Booking Request Received")
    : "✅ Booking Confirmed";
  const introLine = isPendingRequest
    ? (recipientRole === "Provider"
      ? "You have received a new booking request. Please accept or reject it in the app."
      : "Your booking request has been sent. Contact details will be shared after the KoPartner accepts.")
    : "Your booking has been confirmed successfully!";
  const phoneRow = includeContactDetails && counterpartyPhone
    ? `<tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;border-bottom:1px solid #e5e7eb;">Phone:</td>
            <td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;border-bottom:1px solid #e5e7eb;">${counterpartyPhone}</td></tr>`
    : `<tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;border-bottom:1px solid #e5e7eb;">Phone:</td>
            <td style="padding:10px 16px;color:#6b7280;font-size:14px;font-style:italic;border-bottom:1px solid #e5e7eb;">Shared after booking is accepted</td></tr>`;
  const emailRow = includeContactDetails && counterpartyEmail
    ? `<tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;border-bottom:1px solid #e5e7eb;">Email:</td>
            <td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;border-bottom:1px solid #e5e7eb;">${counterpartyEmail}</td></tr>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<style>
  body { margin: 0; padding: 0; background: #f4f4f7; font-family: Arial, Helvetica, sans-serif; }
  .container { max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.06); }
  .header { background: linear-gradient(135deg, #6d28d9, #7c3aed); padding: 28px 32px; text-align: center; }
  .header h1 { margin: 0; color: #ffffff; font-size: 22px; font-weight: 700; letter-spacing: 0.5px; }
  .body { padding: 28px 32px; }
  .body h2 { margin: 0 0 8px; color: #1f2937; font-size: 20px; }
  .body p { color: #374151; font-size: 15px; line-height: 1.6; margin: 0 0 12px; }
  .details-table { width: 100%; background: #f9fafb; border-radius: 8px; border: 1px solid #e5e7eb; margin: 16px 0; }
  .details-table td { padding: 10px 16px; font-size: 14px; border-bottom: 1px solid #e5e7eb; }
  .details-table tr:last-child td { border-bottom: none; }
  .details-table .label { color: #6b7280; }
  .details-table .value { color: #1f2937; font-weight: 600; }
  .otp-box { background: #fef3c7; border: 1px solid #f59e0b; border-radius: 8px; padding: 16px; margin: 16px 0; }
  .otp-box p { margin: 0; color: #92400e; font-size: 14px; line-height: 1.6; }
  .otp-box strong { color: #78350f; }
  .footer { padding: 16px 32px 28px; text-align: center; border-top: 1px solid #e5e7eb; }
  .footer p { margin: 0 0 4px; color: #9ca3af; font-size: 12px; }
  .footer a { color: #6d28d9; font-size: 12px; text-decoration: none; }
  .important { background: #fef3c7; padding: 12px 16px; border-radius: 6px; color: #92400e; font-size: 13px; line-height: 1.6; margin: 16px 0; }
  .prohibited { background: #fef2f2; padding: 12px 16px; border-radius: 6px; border: 1px solid #fecaca; margin: 16px 0; }
  .prohibited h4 { margin: 0 0 8px; color: #dc2626; font-size: 14px; }
  .prohibited li { color: #374151; font-size: 13px; line-height: 1.8; }
  .safety { background: #eff6ff; padding: 12px 16px; border-radius: 6px; border: 1px solid #bfdbfe; margin: 16px 0; }
  .safety h4 { margin: 0 0 8px; color: #1e40af; font-size: 14px; }
  .safety li { color: #374151; font-size: 13px; line-height: 1.8; }
</style>
</head>
<body style="margin:0;padding:0;background:#f4f4f7;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f7;padding:32px 0;">
<tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.06);">
  
  <!-- Header -->
  <tr>
    <td style="background:linear-gradient(135deg,#6d28d9,#7c3aed);padding:28px 32px;text-align:center;">
      <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:700;letter-spacing:0.5px;">KoPartner</h1>
    </td>
  </tr>
  
  <!-- Body -->
  <tr>
    <td style="padding:28px 32px;">
      <h2 style="margin:0 0 8px;color:#1f2937;font-size:20px;">${heading}</h2>
      <p style="margin:0 0 12px;color:#374151;font-size:15px;line-height:1.6;">
        Hi <strong>${recipientName}</strong>,<br/>
        ${introLine}
      </p>
      
      <!-- Booking Details (Subtotal, GST, Total REMOVED) -->
      <table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border-radius:8px;border:1px solid #e5e7eb;margin:16px 0;">
        <tr><td colspan="2" style="padding:14px 16px 8px;font-weight:700;font-size:15px;color:#1f2937;border-bottom:1px solid #e5e7eb;">📋 Booking Details</td></tr>
        <tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;border-bottom:1px solid #e5e7eb;">Your Role:</td>
            <td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;border-bottom:1px solid #e5e7eb;">${recipientRole}</td></tr>
        <tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;border-bottom:1px solid #e5e7eb;">Service:</td>
            <td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;border-bottom:1px solid #e5e7eb;">${serviceName}</td></tr>
        <tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;border-bottom:1px solid #e5e7eb;">Date:</td>
            <td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;border-bottom:1px solid #e5e7eb;">${preferredDate}</td></tr>
        <tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;border-bottom:1px solid #e5e7eb;">Time:</td>
            <td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;border-bottom:1px solid #e5e7eb;">${preferredTime}</td></tr>
        <tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;">Duration:</td>
            <td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;">${duration}</td></tr>
      </table>
      
      <!-- Counterparty Details -->
      <table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border-radius:8px;border:1px solid #e5e7eb;margin:16px 0;">
        <tr><td colspan="2" style="padding:14px 16px 8px;font-weight:700;font-size:15px;color:#1f2937;border-bottom:1px solid #e5e7eb;">👤 ${counterpartyRole} Details</td></tr>
        <tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;border-bottom:1px solid #e5e7eb;">Name:</td>
            <td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;border-bottom:1px solid #e5e7eb;">${counterpartyName}</td></tr>
        ${phoneRow}
        ${emailRow}
        ${counterpartyCity ? `<tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;">City:</td>
            <td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;">${counterpartyCity}</td></tr>` : ''}
      </table>
      
      <!-- ✅ OTP INSTRUCTION BOX -->
      <div style="background:#fef3c7;border:1px solid #f59e0b;border-radius:8px;padding:16px;margin:16px 0;">
        <p style="margin:0;color:#92400e;font-size:14px;line-height:1.6;">
          <strong>🔑 OTP Verification Required to Start Service</strong><br/><br/>
          Please meet the ${counterpartyRole.toLowerCase()} in person and <strong>share the OTP</strong> 
          that will be sent to their registered phone number. 
          The service timer will start only after OTP verification.
        </p>
      </div>
      
      <!-- OTP Security Note -->
      <div style="background:#dbeafe;border:1px solid #3b82f6;border-radius:8px;padding:12px 16px;margin:16px 0;">
        <p style="margin:0;color:#1e40af;font-size:13px;line-height:1.6;">
          <strong>📌 Note:</strong> 
          The OTP is only to start your booking. Share it only after the KoPartner is physically present. 
          Never disclose it over a call or message. Booking duration starts after successful OTP verification.
        </p>
      </div>
      
      <!-- Prohibited Services -->
      <div style="background:#fef2f2;padding:12px 16px;border-radius:6px;border:1px solid #fecaca;margin:16px 0;">
        <h4 style="margin:0 0 8px;color:#dc2626;font-size:14px;font-weight:700;">🚫 Prohibited & Restricted Services</h4>
        <ul style="margin:0;padding:0 0 0 18px;color:#374151;font-size:13px;line-height:1.8;">
          <li>Any illegal, immoral, or sexual services</li>
          <li>Activities involving drugs, weapons, or any unlawful substances</li>
          <li>Harassment, stalking, intimidation, or threatening behaviour</li>
          <li>Services that endanger physical safety or mental well-being</li>
          <li>Impersonation, fraud, or misrepresentation of identity</li>
          <li>Any activity that violates Indian law or local regulations</li>
        </ul>
        <p style="margin:10px 0 0;color:#6b7280;font-size:12px;font-style:italic;">Violation of these terms will result in immediate account termination, forfeiture of all payments, and potential legal action.</p>
      </div>
      
      <!-- Safety Guidelines -->
      <div style="background:#eff6ff;padding:12px 16px;border-radius:6px;border:1px solid #bfdbfe;margin:16px 0;">
        <h4 style="margin:0 0 8px;color:#1e40af;font-size:14px;font-weight:700;">🛡️ Safety Guidelines</h4>
        <ul style="margin:0;padding:0 0 0 18px;color:#374151;font-size:13px;line-height:1.8;">
          <li>Always meet in a public place — malls, cafes, co-working spaces, or other well-populated areas</li>
          <li>Share your live location with a trusted friend or family member during the service</li>
          <li>Verify identity — confirm the other person's name and mobile before starting the service</li>
          <li>Avoid sharing personal financial details, passwords, Aadhaar, or other sensitive documents</li>
          <li>Trust your instincts — if something feels wrong, leave immediately and contact support</li>
          <li>Keep records — save all chat messages, booking confirmations, and payment receipts</li>
          <li>Report issues immediately to us at help@kopartner.in or use the SOS feature in the app</li>
        </ul>
      </div>
      
      <!-- Important Note -->
      <div style="background:#fef3c7;padding:12px 16px;border-radius:6px;color:#92400e;font-size:13px;line-height:1.6;margin:16px 0;">
        <strong>Important:</strong> Please coordinate with your ${counterpartyRole.toLowerCase()} to confirm the meeting point. 
        For any issues, contact us at <strong>help@kopartner.in</strong>
      </div>
    </td>
  </tr>
  
  <!-- Footer -->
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

async function sendAdminOtpEmail(to, otp) {
  return sendOtpEmail(to, otp, "admin_password_reset", true);
}

function buildAdminOtpEmail(otp, expiryMinutes = 10) {
  return buildOtpEmail({ 
    otp, 
    purpose: "admin_password_reset", 
    isAdmin: true 
  });
}

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

function buildAdminAccountEmail({ name, intro, rows, loginUrl, note }) {
  const rowHtml = rows.map(([label, value]) => `
        <tr><td style="padding:10px 16px;color:#6b7280;font-size:14px;border-bottom:1px solid #e5e7eb;">${escapeHtml(label)}</td>
            <td style="padding:10px 16px;color:#1f2937;font-size:14px;font-weight:600;border-bottom:1px solid #e5e7eb;">${escapeHtml(value)}</td></tr>`).join('');
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#f4f4f7;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f7;padding:32px 0;"><tr><td align="center">
<table width="520" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;">
  <tr><td style="background:#6d28d9;padding:24px 32px;text-align:center;">
    <h1 style="margin:0;color:#ffffff;font-size:20px;">KoPartner Admin</h1></td></tr>
  <tr><td style="padding:28px 32px;">
    <p style="margin:0 0 16px;color:#374151;font-size:15px;line-height:1.6;">Hi <strong>${escapeHtml(name)}</strong>,<br/>${escapeHtml(intro)}</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border-radius:8px;border:1px solid #e5e7eb;">${rowHtml}</table>
    <p style="margin:24px 0;text-align:center;">
      <a href="${escapeHtml(loginUrl)}" style="display:inline-block;background:#6d28d9;color:#ffffff;text-decoration:none;padding:12px 28px;border-radius:8px;font-size:15px;font-weight:600;">Open admin login</a></p>
    <p style="margin:0 0 12px;color:#6b7280;font-size:13px;line-height:1.6;">Link: ${escapeHtml(loginUrl)}</p>
    <p style="margin:0;color:#92400e;background:#fef3c7;border-radius:6px;padding:12px 16px;font-size:13px;line-height:1.6;">${escapeHtml(note)}</p>
  </td></tr>
</table></td></tr></table>
</body></html>`;
}

function buildAdminInviteEmail({ name, roleName, email, password, loginUrl, isReset }) {
  return buildAdminAccountEmail({
    name,
    intro: isReset
      ? 'Your KoPartner admin password was reset. Use this new password to login.'
      : 'An admin account has been created for you on KoPartner.',
    rows: [['Role', roleName || '-'], ['User ID', email], ['Temporary password', password]],
    loginUrl,
    note: 'After the password, a login OTP will be sent to this email. You will be asked to set your own password at first login. Do not share this email with anyone.',
  });
}

function buildAdminRoleChangedEmail({ name, roleName, email, loginUrl }) {
  return buildAdminAccountEmail({
    name,
    intro: 'Your role on the KoPartner admin panel has changed.',
    rows: [['New role', roleName], ['User ID', email]],
    loginUrl,
    note: 'Your password has not changed. If you forgot it, use "Forgot password" on the login page.',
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
  buildAdminInviteEmail,
  buildAdminRoleChangedEmail,
};