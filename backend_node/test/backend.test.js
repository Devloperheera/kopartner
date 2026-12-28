process.env.DATABASE_URL = "sqlite::memory:";
process.env.JWT_SECRET = "test-secret";
process.env.ADMIN_USERNAME = "admin";
process.env.ADMIN_PASSWORD = "adminpass";
process.env.CASHFREE_APP_ID = "";
process.env.CASHFREE_SECRET_KEY = "";
process.env.DEBUG = "false";

const assert = require("node:assert/strict");
const { before, after, test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const { app } = require("../src/app");
const { sequelize } = require("../src/db");
const {
  User,
  OTPRecord,
  EmailVerificationToken,
  Profile,
  KoPartnerProfile,
  UserDocument,
  DocumentTypeConfig,
  ServiceCatalog,
  Booking,
  MembershipPlan,
  Transaction,
  Notification
} = require("../src/models");
const { hashToken } = require("../src/security");

let server;
let baseUrl;

function jsonHeaders(token) {
  return {
    "content-type": "application/json",
    ...(token ? { authorization: `Bearer ${token}` } : {})
  };
}

async function request(method, path, { token, body, headers } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { ...jsonHeaders(token), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const contentType = res.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await res.json() : await res.text();
  return { res, data };
}

async function post(path, body, token) {
  return request("POST", path, { body, token });
}

async function get(path, token) {
  return request("GET", path, { token });
}

async function patch(path, body, token) {
  return request("PATCH", path, { body, token });
}

async function put(path, body, token) {
  return request("PUT", path, { body, token });
}

async function del(path, token) {
  return request("DELETE", path, { token });
}

async function upload(path, { token, fields = {}, fileName = "test.txt", fileContent = "hello" } = {}) {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => form.append(key, value));
  form.append("file", new Blob([fileContent], { type: "text/plain" }), fileName);
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: token ? { authorization: `Bearer ${token}` } : undefined,
    body: form
  });
  return { res, data: await res.json() };
}

async function registerUser({
  phone,
  email,
  password = "secret123",
  role_preference = "client",
  name = "Test User",
  city = "Bengaluru",
  pincode = "560001",
  gender = "other"
}) {
  const response = await post("/api/v1/auth/register", {
    phone,
    email,
    password,
    role_preference,
    name,
    city,
    pincode,
    gender
  });
  assert.equal(response.res.status, 201);
  return {
    response,
    user: response.data.data.user,
    accessToken: response.data.data.access_token,
    refreshToken: response.data.data.refresh_token,
    password
  };
}

async function adminToken() {
  const response = await post("/api/v1/admin/login", { username: "admin", password: "adminpass" });
  assert.equal(response.res.status, 200);
  return response.data.data.access_token;
}

async function makeCompleteKoPartner({ phone, email, serviceKey = "cleaning" }) {
  const kp = await registerUser({ phone, email, role_preference: "kopartner", name: "Partner Pro" });
  await Profile.update({
    birth_year: 1994,
    bio: "Experienced partner",
    profile_photo: "http://localhost/photo.jpg",
    availability: [
      { day: "Monday", enabled: true, start: "09:00", end: "18:00" },
      { day: "Tuesday", enabled: false, start: "09:00", end: "18:00" },
      { day: "Wednesday", enabled: false, start: "09:00", end: "18:00" },
      { day: "Thursday", enabled: false, start: "09:00", end: "18:00" },
      { day: "Friday", enabled: false, start: "09:00", end: "18:00" },
      { day: "Saturday", enabled: false, start: "09:00", end: "18:00" },
      { day: "Sunday", enabled: false, start: "09:00", end: "18:00" }
    ],
    profile_completed: true
  }, { where: { user_id: kp.user.id } });
  await KoPartnerProfile.update({
    services: [{ service_key: serviceKey }],
    profile_activated: true,
    membership_paid: true,
    is_online: true,
    rating: 4.5,
    total_reviews: 2
  }, { where: { user_id: kp.user.id } });
  return kp;
}

before(async () => {
  for (const dir of ["tmp", "photos", "documents"]) {
    fs.mkdirSync(path.join(__dirname, "..", "uploads", dir), { recursive: true });
  }
  await sequelize.sync({ force: true });
  await ServiceCatalog.bulkCreate([
    { key: "cleaning", name: "Cleaning", default_rate: 500, display_order: 1 },
    { key: "cooking", name: "Cooking", default_rate: 700, display_order: 2, is_active: false }
  ]);
  await DocumentTypeConfig.bulkCreate([
    {
      key: "aadhaar",
      label: "Aadhaar",
      allowed_file_types: ["text/plain"],
      max_size_mb: 5,
      display_order: 1
    },
    {
      key: "inactive_doc",
      label: "Inactive",
      allowed_file_types: ["text/plain"],
      max_size_mb: 5,
      is_active: false,
      display_order: 2
    }
  ]);
  await MembershipPlan.create({
    key: "monthly",
    name: "Monthly",
    base_amount: 999,
    original_amount: 1499,
    duration_days: 30,
    display_order: 1
  });
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await sequelize.close();
});

test("health and missing routes return expected envelopes", async () => {
  const health = await get("/health");
  assert.equal(health.res.status, 200);
  assert.equal(health.data.status, "ok");

  const missing = await get("/does-not-exist");
  assert.equal(missing.res.status, 404);
  assert.equal(missing.data.success, false);
  assert.equal(missing.data.error_code, "NOT_FOUND");
});

test("auth supports register, validation, login, refresh, OTP verification, change password and logout", async () => {
  const badRegister = await post("/api/v1/auth/register", {
    phone: "123",
    email: "bad",
    password: "short"
  });
  assert.equal(badRegister.res.status, 400);
  assert.equal(badRegister.data.error_code, "VALIDATION_ERROR");

  const registered = await registerUser({ phone: "9876543210", email: "client@example.com" });
  assert.equal(registered.user.phone, "9876543210");
  assert.equal(registered.user.role, "client");

  const duplicate = await post("/api/v1/auth/register", {
    phone: "9876543210",
    email: "other@example.com",
    password: "secret123"
  });
  assert.equal(duplicate.res.status, 409);
  assert.equal(duplicate.data.error_code, "PHONE_EXISTS");

  const login = await post("/api/v1/auth/login", { identifier: "client@example.com", password: registered.password });
  assert.equal(login.res.status, 200);
  assert.ok(login.data.data.access_token);

  const refresh = await post("/api/v1/auth/refresh", { refresh_token: login.data.data.refresh_token });
  assert.equal(refresh.res.status, 200);
  assert.ok(refresh.data.data.access_token);

  const sendOtp = await post("/api/v1/auth/send-otp", { value: "9876543210", identifier_type: "phone" });
  assert.equal(sendOtp.res.status, 200);
  const otpRecord = await OTPRecord.findOne({ where: { identifier: "9876543210", purpose: "verify_phone" } });
  assert.ok(otpRecord);

  const verifyPhone = await post("/api/v1/auth/verify-phone", { otp: otpRecord.otp_code }, registered.accessToken);
  assert.equal(verifyPhone.res.status, 200);
  assert.equal(verifyPhone.data.data.is_phone_verified, true);

  const changePassword = await post("/api/v1/auth/change-password", {
    old_password: registered.password,
    new_password: "newsecret123"
  }, registered.accessToken);
  assert.equal(changePassword.res.status, 200);

  const relogin = await post("/api/v1/auth/login", { identifier: "9876543210", password: "newsecret123" });
  assert.equal(relogin.res.status, 200);

  const logout = await post("/api/v1/auth/logout", { refresh_token: relogin.data.data.refresh_token });
  assert.equal(logout.res.status, 200);
});

test("auth covers login by OTP, email OTP, email redirect, forgot password and reset password", async () => {
  const user = await registerUser({ phone: "9876543220", email: "auth-extra@example.com" });

  await OTPRecord.create({
    user_id: user.user.id,
    identifier: user.user.phone,
    otp_code: "123456",
    purpose: "verify_phone",
    expires_at: new Date(Date.now() + 600000)
  });
  const loginOtp = await post("/api/v1/auth/login-otp", { phone: user.user.phone, otp: "123456" });
  assert.equal(loginOtp.res.status, 200);
  assert.ok(loginOtp.data.data.access_token);

  const sendEmailOtp = await post("/api/v1/auth/send-otp", {
    value: user.user.email,
    identifier_type: "email"
  });
  assert.equal(sendEmailOtp.res.status, 200);
  const emailOtp = await OTPRecord.findOne({ where: { identifier: user.user.email, purpose: "verify_email" } });
  assert.ok(emailOtp);

  const verifyEmailOtp = await post("/api/v1/auth/verify-email-otp", { otp: emailOtp.otp_code }, user.accessToken);
  assert.equal(verifyEmailOtp.res.status, 200);
  assert.equal(verifyEmailOtp.data.data.is_email_verified, true);

  const rawEmailToken = "email-token-123";
  await EmailVerificationToken.create({
    user_id: user.user.id,
    token_hash: hashToken(rawEmailToken),
    expires_at: new Date(Date.now() + 600000)
  });
  const redirect = await fetch(`${baseUrl}/api/v1/auth/verify-email?token=${rawEmailToken}`, { redirect: "manual" });
  assert.equal(redirect.status, 302);
  assert.match(redirect.headers.get("location"), /verify-email\?status=success$/);

  const forgot = await post("/api/v1/auth/forgot-password", { identifier: user.user.email });
  assert.equal(forgot.res.status, 200);
  const resetOtp = await OTPRecord.findOne({ where: { identifier: user.user.email, purpose: "forgot_password", is_used: false } });
  assert.ok(resetOtp);

  const reset = await post("/api/v1/auth/reset-password", {
    identifier: user.user.email,
    otp: resetOtp.otp_code,
    new_password: "resetsecret123"
  });
  assert.equal(reset.res.status, 200);

  const relogin = await post("/api/v1/auth/login", {
    identifier: user.user.email,
    password: "resetsecret123"
  });
  assert.equal(relogin.res.status, 200);
});

test("user profile, services, search gating and notifications work for authenticated users", async () => {
  const client = await registerUser({ phone: "9876543211", email: "profile@example.com" });

  const unauthenticated = await get("/api/v1/user/me");
  assert.equal(unauthenticated.res.status, 401);

  const me = await get("/api/v1/user/me", client.accessToken);
  assert.equal(me.res.status, 200);
  assert.equal(me.data.data.user.email, "profile@example.com");

  const update = await put("/api/v1/user/me/profile", {
    birth_year: 1993,
    bio: "I need help at home",
    hobbies: ["music"],
    pincode: "560002"
  }, client.accessToken);
  assert.equal(update.res.status, 200);
  assert.equal(update.data.data.birth_year, 1993);

  const services = await get("/api/v1/services");
  assert.equal(services.res.status, 200);
  assert.deepEqual(services.data.data.services.map((service) => service.key), ["cleaning"]);

  const blockedSearch = await get("/api/v1/search/kopartners", client.accessToken);
  assert.equal(blockedSearch.res.status, 403);
  assert.equal(blockedSearch.data.error_code, "SERVICE_PAYMENT_REQUIRED");

  await Notification.create({ user_id: client.user.id, type: "system", title: "Welcome" });
  const notifications = await get("/api/v1/notifications", client.accessToken);
  assert.equal(notifications.res.status, 200);
  assert.equal(notifications.data.data.unread_count, 1);

  const readAll = await post("/api/v1/notifications/read-all", {}, client.accessToken);
  assert.equal(readAll.res.status, 200);
  assert.equal(readAll.data.data.count, 1);
});

test("user endpoints cover terms, public profile, KoPartner upgrade and photo upload/delete", async () => {
  const user = await registerUser({ phone: "9876543221", email: "user-extra@example.com" });

  const terms = await post("/api/v1/user/me/accept-terms", {}, user.accessToken);
  assert.equal(terms.res.status, 200);

  const publicUser = await get(`/api/v1/user/${user.user.id}`, user.accessToken);
  assert.equal(publicUser.res.status, 200);
  assert.equal(publicUser.data.data.name, "Test User");

  const upgrade = await post("/api/v1/user/me/kopartner-upgrade", {
    services: [{ service_key: "cleaning" }],
    upi_id: "userextra@upi"
  }, user.accessToken);
  assert.equal(upgrade.res.status, 200);
  assert.deepEqual(upgrade.data.data.services, [{ service_key: "cleaning" }]);

  const photo = await upload("/api/v1/user/me/photo", {
    token: user.accessToken,
    fileName: "photo.txt",
    fileContent: "profile-photo"
  });
  assert.equal(photo.res.status, 200);
  assert.match(photo.data.data.profile_photo, /\/uploads\/photos\//);

  const deletePhoto = await del("/api/v1/user/me/photo", user.accessToken);
  assert.equal(deletePhoto.res.status, 200);
});

test("document APIs cover list, upload, detail, update, delete and ownership checks", async () => {
  const owner = await registerUser({ phone: "9876543222", email: "docs-owner@example.com" });
  const other = await registerUser({ phone: "9876543223", email: "docs-other@example.com" });

  const list = await get("/api/v1/user/me/documents", owner.accessToken);
  assert.equal(list.res.status, 200);
  assert.equal(list.data.data.document_types[0].key, "aadhaar");

  const uploaded = await upload("/api/v1/user/me/documents", {
    token: owner.accessToken,
    fields: { doc_type_key: "aadhaar", label: "ID proof" },
    fileName: "aadhaar.txt",
    fileContent: "document"
  });
  assert.equal(uploaded.res.status, 201);
  assert.equal(uploaded.data.data.doc_type_key, "aadhaar");

  const detail = await get(`/api/v1/user/me/documents/${uploaded.data.data.id}`, owner.accessToken);
  assert.equal(detail.res.status, 200);

  const forbiddenDetail = await get(`/api/v1/user/me/documents/${uploaded.data.data.id}`, other.accessToken);
  assert.equal(forbiddenDetail.res.status, 404);

  const verifiedUpdate = await put(`/api/v1/user/me/documents/${uploaded.data.data.id}`, { label: "Cannot edit" }, owner.accessToken);
  assert.equal(verifiedUpdate.res.status, 403);

  const pending = await UserDocument.create({
    user_id: owner.user.id,
    doc_type_key: "aadhaar",
    label: "Pending",
    s3_key: "documents/manual.txt",
    file_url: "http://localhost/uploads/documents/manual.txt",
    status: "pending"
  });
  const pendingUpdate = await request("PUT", `/api/v1/user/me/documents/${pending.id}`, {
    token: owner.accessToken,
    body: { label: "Updated pending" }
  });
  assert.equal(pendingUpdate.res.status, 200);
  assert.equal(pendingUpdate.data.data.label, "Updated pending");

  const deleteDoc = await del(`/api/v1/user/me/documents/${pending.id}`, owner.accessToken);
  assert.equal(deleteDoc.res.status, 200);
});

test("payments, search and booking lifecycle work end to end with mock Cashfree", async () => {
  const client = await registerUser({ phone: "9876543212", email: "booking-client@example.com" });
  const kp = await makeCompleteKoPartner({ phone: "9876543213", email: "booking-kp@example.com" });

  const servicePayment = await post("/api/v1/payments/service", {
    services: [{ service_key: "cleaning" }]
  }, client.accessToken);
  assert.equal(servicePayment.res.status, 201);
  assert.match(servicePayment.data.data.payment_session_id, /^mock_session_/);

  const verifyPayment = await post("/api/v1/payments/verify", {
    order_id: servicePayment.data.data.order_id
  }, client.accessToken);
  assert.equal(verifyPayment.res.status, 200);
  assert.equal(verifyPayment.data.data.status, "success");

  const search = await get("/api/v1/search/kopartners?service=cleaning&city=Bengaluru", client.accessToken);
  assert.equal(search.res.status, 200);
  assert.equal(search.data.data.kopartners.length, 1);
  assert.equal(search.data.data.kopartners[0].id, kp.user.id);

  const assign = await post("/api/v1/payments/assign-booking", {
    transaction_id: servicePayment.data.data.transaction_id,
    kopartner_id: kp.user.id,
    preferred_date: "2026-06-10",
    preferred_time: "10:30",
    notes: "Please arrive on time"
  }, client.accessToken);
  assert.equal(assign.res.status, 201);
  const bookingId = assign.data.data.booking.id;

  const kpBookings = await get("/api/v1/bookings/my?role=kopartner", kp.accessToken);
  assert.equal(kpBookings.res.status, 200);
  assert.equal(kpBookings.data.data.total, 1);

  const accept = await post(`/api/v1/bookings/${bookingId}/accept`, {}, kp.accessToken);
  assert.equal(accept.res.status, 200);
  assert.equal(accept.data.data.status, "accepted");

  const complete = await post(`/api/v1/bookings/${bookingId}/complete`, {
    rating: 5,
    review: "Great work"
  }, client.accessToken);
  assert.equal(complete.res.status, 200);
  assert.equal(complete.data.data.status, "completed");

  const detail = await get(`/api/v1/bookings/${bookingId}`, client.accessToken);
  assert.equal(detail.res.status, 200);
  assert.equal(detail.data.data.rating, 5);

  const kpNotifications = await get("/api/v1/notifications/unread-count", kp.accessToken);
  assert.equal(kpNotifications.res.status, 200);
  assert.equal(kpNotifications.data.data.unread_count, 2);
});

test("payment APIs cover credits, transaction detail, expiry and webhook success", async () => {
  const user = await registerUser({ phone: "9876543224", email: "payment-extra@example.com" });

  const credit = await Transaction.create({
    user_id: user.user.id,
    type: "booking",
    amount: 590,
    status: "success",
    provider_order_id: "credit_order_1",
    provider_data: { services: [{ service_key: "cleaning", name: "Cleaning", rate: 500 }] },
    expires_at: new Date(Date.now() + 3600000)
  });

  const credits = await get("/api/v1/payments/credits", user.accessToken);
  assert.equal(credits.res.status, 200);
  assert.ok(credits.data.data.credits.some((item) => item.id === credit.id));

  const detail = await get(`/api/v1/payments/${credit.id}`, user.accessToken);
  assert.equal(detail.res.status, 200);
  assert.equal(detail.data.data.id, credit.id);

  const expired = await Transaction.create({
    user_id: user.user.id,
    type: "booking",
    amount: 100,
    provider_order_id: "expired_order_1",
    expires_at: new Date(Date.now() - 1000)
  });
  const verifyExpired = await post("/api/v1/payments/verify", { order_id: expired.provider_order_id }, user.accessToken);
  assert.equal(verifyExpired.res.status, 200);
  assert.equal(verifyExpired.data.data.status, "expired");

  const webhookTxn = await Transaction.create({
    user_id: user.user.id,
    type: "booking",
    amount: 100,
    provider_order_id: "webhook_order_1",
    expires_at: new Date(Date.now() + 3600000)
  });
  const webhook = await post("/api/v1/payments/webhook", {
    type: "PAYMENT_SUCCESS_WEBHOOK",
    data: { order: { order_id: webhookTxn.provider_order_id }, payments: [{ cf_payment_id: "cf_webhook_1" }] }
  });
  assert.equal(webhook.res.status, 200);
  await webhookTxn.reload();
  assert.equal(webhookTxn.status, "success");
});

test("search detail works after credit and hides unavailable KoPartners", async () => {
  const client = await registerUser({ phone: "9876543225", email: "search-client@example.com" });
  const kp = await makeCompleteKoPartner({ phone: "9876543226", email: "search-kp@example.com" });
  await Transaction.create({
    user_id: client.user.id,
    type: "booking",
    amount: 590,
    status: "success",
    provider_data: { services: [{ service_key: "cleaning", name: "Cleaning", rate: 500 }] },
    expires_at: new Date(Date.now() + 3600000)
  });

  const detail = await get(`/api/v1/search/kopartners/${kp.user.id}`, client.accessToken);
  assert.equal(detail.res.status, 200);
  assert.equal(detail.data.data.id, kp.user.id);

  await KoPartnerProfile.update({ membership_paid: false }, { where: { user_id: kp.user.id } });
  const hidden = await get(`/api/v1/search/kopartners/${kp.user.id}`, client.accessToken);
  assert.equal(hidden.res.status, 404);
});

test("notification read endpoint marks one notification as read and rejects other users", async () => {
  const owner = await registerUser({ phone: "9876543227", email: "notif-owner@example.com" });
  const other = await registerUser({ phone: "9876543228", email: "notif-other@example.com" });
  const notification = await Notification.create({
    user_id: owner.user.id,
    type: "system",
    title: "One notification"
  });

  const forbidden = await post(`/api/v1/notifications/${notification.id}/read`, {}, other.accessToken);
  assert.equal(forbidden.res.status, 404);

  const read = await post(`/api/v1/notifications/${notification.id}/read`, {}, owner.accessToken);
  assert.equal(read.res.status, 200);
  await notification.reload();
  assert.equal(notification.is_read, true);
});

test("membership payment and admin endpoints cover management workflows", async () => {
  const admin = await adminToken();
  const kp = await registerUser({
    phone: "9876543214",
    email: "member-kp@example.com",
    role_preference: "kopartner"
  });

  const plans = await get("/api/v1/payments/plans");
  assert.equal(plans.res.status, 200);
  assert.equal(plans.data.data.plans[0].key, "monthly");

  const membershipPayment = await post("/api/v1/payments/membership", {
    plan_key: "monthly"
  }, kp.accessToken);
  assert.equal(membershipPayment.res.status, 201);

  const verify = await post("/api/v1/payments/verify", {
    order_id: membershipPayment.data.data.order_id
  }, kp.accessToken);
  assert.equal(verify.res.status, 200);
  assert.equal(verify.data.data.status, "success");

  const status = await get("/api/v1/payments/membership-status", kp.accessToken);
  assert.equal(status.res.status, 200);
  assert.equal(status.data.data.has_membership, true);

  const stats = await get("/api/v1/admin/stats", admin);
  assert.equal(stats.res.status, 200);
  assert.ok(stats.data.data.total_users >= 1);

  const users = await get("/api/v1/admin/users?role=kopartner", admin);
  assert.equal(users.res.status, 200);
  assert.ok(users.data.data.total >= 1);

  const patchUser = await patch(`/api/v1/admin/users/${kp.user.id}`, {
    city: "Mysuru",
    name: "Managed Partner"
  }, admin);
  assert.equal(patchUser.res.status, 200);

  const fullUser = await get(`/api/v1/admin/users/${kp.user.id}/full`, admin);
  assert.equal(fullUser.res.status, 200);
  assert.equal(fullUser.data.data.profile.city, "Mysuru");

  const deactivate = await patch(`/api/v1/admin/users/${kp.user.id}/status`, { is_active: false }, admin);
  assert.equal(deactivate.res.status, 200);

  const restoreStatus = await patch(`/api/v1/admin/users/${kp.user.id}/status`, { is_active: true }, admin);
  assert.equal(restoreStatus.res.status, 200);

  const revokeTokens = await post(`/api/v1/admin/users/${kp.user.id}/revoke-tokens`, {}, admin);
  assert.equal(revokeTokens.res.status, 200);

  const exportUsers = await get("/api/v1/admin/export/users", admin);
  assert.equal(exportUsers.res.status, 200);
  assert.match(exportUsers.data, /^ID,Phone,Email,Role/);
});

test("admin KoPartner, membership, OTP, notification and export-transaction APIs work", async () => {
  const admin = await adminToken();
  const kp = await registerUser({
    phone: "9876543229",
    email: "admin-kp@example.com",
    role_preference: "kopartner"
  });

  await OTPRecord.create({
    user_id: kp.user.id,
    identifier: kp.user.phone,
    otp_code: "654321",
    purpose: "verify_phone",
    expires_at: new Date(Date.now() + 600000)
  });
  await Notification.create({ user_id: kp.user.id, type: "system", title: "Admin cleanup" });

  const deactivate = await post(`/api/v1/admin/kopartners/${kp.user.id}/deactivate`, {}, admin);
  assert.equal(deactivate.res.status, 200);

  const activate = await post(`/api/v1/admin/kopartners/${kp.user.id}/activate`, {}, admin);
  assert.equal(activate.res.status, 200);

  await KoPartnerProfile.update({ profile_activated: false, membership_paid: true }, { where: { user_id: kp.user.id } });
  const bulkActivate = await post("/api/v1/admin/kopartners/bulk-activate", {}, admin);
  assert.equal(bulkActivate.res.status, 200);
  assert.ok(bulkActivate.data.data.count >= 1);

  const activateMembership = await post(`/api/v1/admin/kopartners/${kp.user.id}/membership`, {
    plan_key: "monthly",
    action: "activate"
  }, admin);
  assert.equal(activateMembership.res.status, 200);

  const revokeMembership = await post(`/api/v1/admin/kopartners/${kp.user.id}/membership`, {
    plan_key: "monthly",
    action: "revoke"
  }, admin);
  assert.equal(revokeMembership.res.status, 200);

  const deleteOtps = await del(`/api/v1/admin/users/${kp.user.id}/otps`, admin);
  assert.equal(deleteOtps.res.status, 200);

  const deleteNotifications = await del(`/api/v1/admin/users/${kp.user.id}/notifications`, admin);
  assert.equal(deleteNotifications.res.status, 200);

  const exportTransactions = await get("/api/v1/admin/export/transactions", admin);
  assert.equal(exportTransactions.res.status, 200);
  assert.match(exportTransactions.data, /^ID,User Phone,User Name,Type/);
});

test("admin booking and transaction views, rejection, delete and restore paths respond correctly", async () => {
  const admin = await adminToken();
  const client = await registerUser({ phone: "9876543215", email: "reject-client@example.com" });
  const kp = await makeCompleteKoPartner({ phone: "9876543216", email: "reject-kp@example.com" });
  const txn = await Transaction.create({
    user_id: client.user.id,
    type: "booking",
    amount: 590,
    status: "success",
    provider_data: { services: [{ service_key: "cleaning", name: "Cleaning", rate: 500 }] },
    expires_at: new Date(Date.now() + 3600000)
  });
  const booking = await Booking.create({
    client_id: client.user.id,
    kopartner_id: kp.user.id,
    status: "pending",
    selected_services: [{ service_key: "cleaning", name: "Cleaning", rate: 500 }],
    preferred_date: "2026-06-15",
    preferred_time: "11:00",
    payout_amount: 500,
    expires_at: new Date(Date.now() + 3600000)
  });
  await txn.update({ reference_id: booking.id });

  const reject = await post(`/api/v1/bookings/${booking.id}/reject`, { reason: "Unavailable" }, kp.accessToken);
  assert.equal(reject.res.status, 200);
  assert.equal(reject.data.data.status, "rejected");

  const adminBookings = await get("/api/v1/admin/bookings?status=rejected", admin);
  assert.equal(adminBookings.res.status, 200);
  assert.ok(adminBookings.data.data.total >= 1);

  const payout = await post(`/api/v1/admin/bookings/${booking.id}/payout`, { payout_amount: 450 }, admin);
  assert.equal(payout.res.status, 200);

  const transactions = await get(`/api/v1/admin/transactions?user_id=${client.user.id}`, admin);
  assert.equal(transactions.res.status, 200);
  assert.ok(transactions.data.data.total >= 1);

  const myTransactions = await get("/api/v1/payments/my?type=booking", client.accessToken);
  assert.equal(myTransactions.res.status, 200);
  assert.ok(myTransactions.data.data.total >= 1);

  const deleteUser = await del(`/api/v1/admin/users/${client.user.id}`, admin);
  assert.equal(deleteUser.res.status, 200);

  const restoreUser = await post(`/api/v1/admin/users/${client.user.id}/restore`, {}, admin);
  assert.equal(restoreUser.res.status, 200);
});
