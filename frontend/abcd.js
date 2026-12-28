// ============================================
// WEB (Browser)
// ============================================
const deviceData = {
    device_type: 'web',           // ✅ Web hai
    device_name: 'Chrome Browser',
    device_id: null,              // ❌ Nahi hai
    brand: null,                  // ❌ Nahi hai
    model: null,                  // ❌ Nahi hai
    brand_model: null,            // ❌ Nahi hai
    os_version: 'Windows 11',     // ✅ Detect kar sakte hain
    app_version: null,            // ❌ Nahi hai
    build_number: null,           // ❌ Nahi hai
    locale: navigator.language,   // ✅ 'en-US'
    country_code: 'IN',           // ✅ IP se detect
    country_name: 'India',        // ✅ IP se detect
    phone_country_code: '+91',    // ✅ IP se detect
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, // ✅ 'Asia/Kolkata'
    battery_level: null,          // ❌ Nahi hai
    is_charging: null,            // ❌ Nahi hai
    ip_address: null,             // ✅ Backend se detect
    fcm_token: null,              // ❌ Web ke liye nahi
  };
  
  // ============================================
  // APP (Android/iOS)
  // ============================================
  const deviceData = {
    device_type: 'android',       // ✅ Android/iOS
    device_name: 'sdk_gphone64_arm64',
    device_id: 'b6b8cfa60217f23c', // ✅ Unique ID
    brand: 'Google',              // ✅ Brand
    model: 'Pixel 8',             // ✅ Model
    brand_model: 'Google Pixel 8', // ✅ Full name
    os_version: 'Android 16',     // ✅ OS Version
    app_version: '1.6',           // ✅ App Version
    build_number: '7',            // ✅ Build Number
    locale: 'en-IN',              // ✅ Locale
    country_code: 'IN',           // ✅ Country
    country_name: 'India',        // ✅ Country Name
    phone_country_code: '+91',    // ✅ Phone Code
    timezone: 'Asia/Kolkata',     // ✅ Timezone
    battery_level: 85,            // ✅ Battery Level
    is_charging: false,           // ✅ Charging Status
    ip_address: null,             // ✅ Backend se detect
    fcm_token: 'fcm_token_here',  // ✅ FCM Token
  };




  POST /api/v1/auth/register
{
  "phone": "9876543210",
  "password": "Password@123",
  "name": "Rahul Sharma",
  "email": "rahul@gmail.com",
  "gender": "male",
  "city": "Delhi",
  "pincode": "110001",
  "role_preference": "client",  // ✅ "client" | "kopartner" | "both"
  
  // ✅ Device fields (optional)
  "device_type": "android",
  "device_name": "sdk_gphone64_arm64",
  "device_id": "b6b8cfa60217f23c",
  "brand": "Google",
  "model": "Pixel 8",
  "brand_model": "Google Pixel 8",
  "os_version": "Android 16",
  "app_version": "1.6",
  "build_number": "7",
  "locale": "en-IN",
  "country_code": "IN",
  "country_name": "India",
  "phone_country_code": "+91",
  "timezone": "Asia/Kolkata",
  "battery_level": 85,
  "is_charging": false,
  "fcm_token": "fcm_token_here"
  
  // ❌ IP MAT BHEJEN! Backend automatically detect karega
}




{
    "success": true,
    "message": "Registration successful.",
    "data": {
      "id": "uuid_here",
      "phone": "9876543210",
      "email": "rahul@gmail.com",
      "role": "kopartner",
      "profile": {
        "name": "Rahul Sharma",
        "gender": "male",
        "city": "Delhi",
        "pincode": "110001"
      },
      "payment": {
        "has_payment": false,
        "requires_payment": true,
        "redirect_to": "/membership",
        "status": "membership_required"
      },
      "device_type": "android",
      "device_id": "b6b8cfa60217f23c",
      "fcm_token": "fcm_token_here",
      "access_token": "jwt_token_here",
      "refresh_token": "refresh_token_here",
      "token_type": "bearer"
    }
  }






  ┌─────────────────────────────────────────────────────────────────────┐
│                    APP INSTALL FLOW                                │
├─────────────────────────────────────────────────────────────────────┤
│                                                                   │
│  1. App Install & Open                                            │
│     └── Splash Screen                                             │
│                        ↓                                          │
│  2. Device Info Collect                                           │
│     └── react-native-device-info                                  │
│                        ↓                                          │
│  3. FCM Token Generate                                            │
│     └── Firebase Cloud Messaging                                  │
│                        ↓                                          │
│  4. API Calls (Login/Register)                                    │
│     └── Auth APIs                                                 │
│                        ↓                                          │
│  5. Device Info & FCM Token Save                                  │
│     └── User Profile API                                          │
│                                                                   │
└─────────────────────────────────────────────────────────────────────┘


#	API	Purpose	When
1	POST /api/v1/auth/register	New user registration	Register karte waqt
2	POST /api/v1/auth/login	Existing user login	Login karte waqt
3	POST /api/v1/auth/login-otp	OTP login	OTP se login karte waqt
4	POST /api/v1/user/device-info	Device info update	Login/Register ke baad
5	POST /api/v1/user/fcm-token	FCM token update	FCM token generate hone ke baad
