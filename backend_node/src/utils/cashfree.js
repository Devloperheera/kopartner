const crypto = require("crypto");
const axios = require("axios");
const { settings } = require("../config");

function baseUrl() {
  const env = (settings.CASHFREE_ENVIRONMENT || settings.cashfree?.environment || 'sandbox').toUpperCase();
  console.log('🏷️ Cashfree Environment:', env);
  return env === "PRODUCTION"
    ? "https://api.cashfree.com/pg"
    : "https://sandbox.cashfree.com/pg";
}

function headers() {
  const appId = settings.CASHFREE_APP_ID || settings.cashfree?.appId;
  const secretKey = settings.CASHFREE_SECRET_KEY || settings.cashfree?.secretKey;
  
  console.log('🔑 Cashfree Credentials:', {
    appId: appId ? `${appId.substring(0, 8)}...` : '❌ Missing',
    secretKey: secretKey ? `${secretKey.substring(0, 8)}...` : '❌ Missing',
    environment: settings.CASHFREE_ENVIRONMENT || 'sandbox'
  });
  
  return {
    "x-client-id": appId || 'mock_app_id',
    "x-client-secret": secretKey || 'mock_secret_key',
    "x-api-version": "2022-09-01",
    "content-type": "application/json"
  };
}

async function createOrder({ orderId, amount, customerId, customerPhone, customerEmail, returnUrl }) {
  const appId = settings.CASHFREE_APP_ID || settings.cashfree?.appId;
  const secretKey = settings.CASHFREE_SECRET_KEY || settings.cashfree?.secretKey;
  
  console.log('📤 Cashfree Create Order:', { orderId, amount, customerId, customerPhone, customerEmail });
  
  // ✅ Mock mode if credentials not configured
  if (!appId || !secretKey) {
    console.log(`📱 [MOCK] Payment session for ${orderId}: mock_session_${orderId}`);
    console.log('⚠️ Using mock mode - Cashfree credentials missing!');
    return { 
      payment_session_id: `mock_session_${orderId}`,
      order_id: orderId,
      payment_url: `https://sandbox.cashfree.com/pg/checkout?payment_session_id=mock_session_${orderId}`
    };
  }

  try {
    const payload = {
      order_id: orderId,
      order_amount: amount,
      order_currency: "INR",
      customer_details: {
        customer_id: customerId || 'guest',
        customer_phone: customerPhone || '9999999999',
        customer_email: customerEmail || 'customer@example.com'
      },
      order_meta: { 
        return_url: returnUrl || `${settings.FRONTEND_URL || 'http://localhost:3000'}/payment-status?order_id=${orderId}`
      },
      order_note: `Service purchase from KoPartner`
    };

    const url = `${baseUrl()}/orders`;
    const headersData = headers();
    
    console.log('📤 Cashfree Request URL:', url);
    console.log('📤 Cashfree Request Payload:', JSON.stringify(payload, null, 2));
    console.log('📤 Cashfree Headers:', { 
      ...headersData, 
      'x-client-secret': '***' 
    });

    const response = await axios.post(url, payload, { headers: headersData });
    
    console.log('📥 Cashfree Response Status:', response.status);
    console.log('📥 Cashfree Response Data:', JSON.stringify(response.data, null, 2));
    
    const data = response.data;
    
    // ✅ Check for error in response
    if (data.code && data.code !== 'SUCCESS') {
      console.error('❌ Cashfree API Error:', data);
      
      // ✅ Better error messages
      if (data.code === 'authentication_error' || data.message === 'authentication Failed') {
        throw new Error('Invalid Cashfree credentials. Please check:\n1. App ID is correct\n2. Secret Key is correct\n3. Environment matches (Sandbox vs Production)');
      }
      if (data.code === 'request_failed') {
        throw new Error(`Cashfree request failed: ${data.message || 'Unknown error'}`);
      }
      throw new Error(`${data.code}: ${data.message || 'Unknown Cashfree error'}`);
    }
    
    if (!data.payment_session_id) {
      console.error('❌ No payment_session_id in response');
      console.error('Full response:', JSON.stringify(data, null, 2));
      throw new Error('Payment session ID not received from Cashfree');
    }
    
    console.log('✅ Cashfree Payment Session Created:', data.payment_session_id);
    return data;
    
  } catch (error) {
    console.error('❌ Cashfree Create Order Error:');
    
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', JSON.stringify(error.response.data, null, 2));
      
      const errorData = error.response.data;
      
      if (error.response.status === 401) {
        throw new Error(`Cashfree Authentication Error:
• App ID: ${appId ? '✅ Provided' : '❌ Missing'}
• Secret Key: ${secretKey ? '✅ Provided' : '❌ Missing'}
• Environment: ${settings.CASHFREE_ENVIRONMENT || 'sandbox'}
• Base URL: ${baseUrl()}
Please verify your credentials and environment match.`);
      }
      
      if (errorData.message) {
        throw new Error(`Cashfree Error: ${errorData.message}`);
      }
      throw new Error(`Cashfree API Error (${error.response.status}): ${error.response.statusText}`);
      
    } else if (error.request) {
      console.error('No response received from Cashfree');
      throw new Error('No response from Cashfree server');
    }
    throw error;
  }
}

async function getOrderStatus(orderId) {
  const appId = settings.CASHFREE_APP_ID || settings.cashfree?.appId;
  const secretKey = settings.CASHFREE_SECRET_KEY || settings.cashfree?.secretKey;
  
  if (!appId || !secretKey) {
    console.log(`📱 [MOCK] Order status for ${orderId}: PAID`);
    return { order_status: "PAID", payments: [{ cf_payment_id: `mock_${orderId}` }] };
  }

  try {
    console.log(`📤 Fetching order status: ${orderId}`);
    const { data } = await axios.get(`${baseUrl()}/orders/${orderId}`, { headers: headers() });
    console.log(`📥 Order status response:`, JSON.stringify(data, null, 2));
    return data;
  } catch (error) {
    console.error('❌ Cashfree Get Order Error:', error.response?.data || error.message);
    throw error;
  }
}

function verifyWebhookSignature(timestamp, rawBody, signature) {
  const secretKey = settings.CASHFREE_SECRET_KEY || settings.cashfree?.secretKey;
  
  if (!secretKey || !signature) {
    console.warn('⚠️ Webhook signature verification skipped - missing secret or signature');
    return true;
  }
  
  try {
    const signedPayload = `${timestamp}${rawBody.toString("utf8")}`;
    const expected = crypto.createHmac("sha256", secretKey).update(signedPayload).digest("base64");
    const isValid = crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
    console.log(`✅ Webhook signature verification: ${isValid ? 'Valid' : 'Invalid'}`);
    return isValid;
  } catch (error) {
    console.error('❌ Webhook signature verification failed:', error);
    return false;
  }
}

module.exports = { createOrder, getOrderStatus, verifyWebhookSignature };