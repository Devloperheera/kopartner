/**
 * Firebase Cloud Messaging (FCM) helper
 * Project: kopartner-2969e
 *
 * Setup:
 * 1. Firebase Console → Project Settings → Service accounts → Generate new private key
 * 2. Save JSON as backend_node/config/firebase-service-account.json (do NOT commit)
 * 3. Set in .env:
 *    FIREBASE_PROJECT_ID=kopartner-2969e
 *    FIREBASE_SERVICE_ACCOUNT_PATH=./config/firebase-service-account.json
 *    OR FIREBASE_SERVICE_ACCOUNT_JSON=<minified JSON string>
 */

const path = require('path');
const fs = require('fs');

let messaging = null;
let initError = null;

function loadServiceAccount() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    try {
      return JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    } catch (e) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is invalid JSON');
    }
  }

  // Resolve relative to backend_node root (not process.cwd — may be repo root)
  const rel = process.env.FIREBASE_SERVICE_ACCOUNT_PATH || './config/firebase-service-account.json';
  const candidates = [
    path.isAbsolute(rel) ? rel : null,
    path.join(process.cwd(), rel),
    path.join(__dirname, '..', '..', '..', 'config', 'firebase-service-account.json'),
  ].filter(Boolean);

  let abs = null;
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      abs = p;
      break;
    }
  }
  if (!abs) {
    throw new Error(
      `Firebase service account not found. Tried: ${candidates.join(' | ')}. ` +
      'Download from Firebase Console → Project Settings → Service accounts → Generate new private key.'
    );
  }

  const sa = JSON.parse(fs.readFileSync(abs, 'utf8'));

  // Common mistake: placing google-services.json (Android client) here
  if (sa.project_info || sa.client || !sa.private_key) {
    throw new Error(
      'Wrong file in config/firebase-service-account.json. ' +
      'You uploaded google-services.json (Android app config). ' +
      'Need Firebase Admin service account JSON with type=service_account, client_email, private_key. ' +
      'Firebase Console → Project settings → Service accounts → Generate new private key.'
    );
  }

  if (sa.type && sa.type !== 'service_account') {
    throw new Error(`Invalid service account type: ${sa.type}`);
  }

  return sa;
}

function getMessaging() {
  if (messaging) return messaging;
  if (initError) throw initError;

  try {
    // firebase-admin v12+ modular surface: use getApps()/cert(), not admin.apps / admin.credential
    const { getApps, initializeApp, cert } = require('firebase-admin/app');
    const { getMessaging: getFirebaseMessaging } = require('firebase-admin/messaging');

    if (!getApps().length) {
      const sa = loadServiceAccount();
      initializeApp({
        credential: cert(sa),
        projectId: process.env.FIREBASE_PROJECT_ID || sa.project_id || 'kopartner-2969e',
      });
    }
    messaging = getFirebaseMessaging();
    return messaging;
  } catch (err) {
    initError = err;
    throw err;
  }
}

/** Reset cached init (e.g. after replacing service account file + hot reload) */
function resetFcm() {
  messaging = null;
  initError = null;
}

function isFcmConfigured() {
  try {
    getMessaging();
    return true;
  } catch {
    return false;
  }
}

function getFcmStatus() {
  try {
    getMessaging();
    return { ready: true, error: null };
  } catch (err) {
    return { ready: false, error: err.message || String(err) };
  }
}

/**
 * Build FCM message payload (notification + data + image)
 */
function buildMessage({ title, body, imageUrl, deepLink, dataPayload, token }) {
  const data = {};
  if (deepLink) data.deep_link = String(deepLink);
  if (dataPayload && typeof dataPayload === 'object') {
    for (const [k, v] of Object.entries(dataPayload)) {
      if (v !== undefined && v !== null) data[String(k)] = String(v);
    }
  }
  data.title = String(title || '');
  data.body = String(body || '');
  if (imageUrl) data.image_url = String(imageUrl);

  const message = {
    token,
    notification: {
      title: title || '',
      body: body || '',
      ...(imageUrl ? { imageUrl } : {}),
    },
    data,
    android: {
      priority: 'high',
      notification: {
        ...(imageUrl ? { imageUrl } : {}),
        clickAction: 'FLUTTER_NOTIFICATION_CLICK',
      },
    },
    apns: {
      payload: {
        aps: {
          'mutable-content': 1,
          sound: 'default',
        },
      },
      fcmOptions: imageUrl ? { imageUrl } : undefined,
    },
  };

  return message;
}

/**
 * Send one notification to many tokens (chunks of 500)
 * @returns {{ successCount, failureCount, results: Array<{token, success, messageId?, error?}> }}
 */
async function sendMulticast({ tokens, title, body, imageUrl, deepLink, dataPayload }) {
  const uniqueTokens = [...new Set((tokens || []).filter(Boolean))];
  if (uniqueTokens.length === 0) {
    return { successCount: 0, failureCount: 0, results: [] };
  }

  const msg = getMessaging();
  const results = [];
  let successCount = 0;
  let failureCount = 0;
  const CHUNK = 500;

  for (let i = 0; i < uniqueTokens.length; i += CHUNK) {
    const chunk = uniqueTokens.slice(i, i + CHUNK);
    const response = await msg.sendEach(
      chunk.map((token) =>
        buildMessage({ title, body, imageUrl, deepLink, dataPayload, token })
      )
    );

    response.responses.forEach((r, idx) => {
      const token = chunk[idx];
      if (r.success) {
        successCount += 1;
        results.push({ token, success: true, messageId: r.messageId });
      } else {
        failureCount += 1;
        results.push({
          token,
          success: false,
          error: r.error?.message || 'FCM send failed',
          errorCode: r.error?.code || null,
        });
      }
    });
  }

  return { successCount, failureCount, results };
}

module.exports = {
  getMessaging,
  resetFcm,
  isFcmConfigured,
  getFcmStatus,
  buildMessage,
  sendMulticast,
};
