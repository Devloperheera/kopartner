// Admin roles and permissions. Uses an in-memory database by default.
// Set TEST_DATABASE_URL to a throwaway local MySQL database to run it there (its tables are dropped).
const testDb = process.env.TEST_DATABASE_URL || "sqlite::memory:";
if (testDb !== "sqlite::memory:" && !/@(127\.0\.0\.1|localhost)[:/]/.test(testDb)) {
  throw new Error("TEST_DATABASE_URL must be a local database");
}
process.env.DATABASE_URL = testDb;
process.env.JWT_SECRET = "test-secret";
process.env.DEBUG = "false";

const assert = require("node:assert/strict");
// Refused requests are expected here, so keep their stack traces out of the output
console.error = () => {};
console.log = () => {};
const { before, after, beforeEach, test } = require("node:test");

// Capture emails instead of sending them. This must happen before the app is loaded.
const email = require("../src/mvc/utils/email");
const outbox = [];
let mailWorks = true;
email.sendEmail = async (to, subject, html) => {
  outbox.push({ to, subject, html });
  return mailWorks ? { success: true } : { success: false, error: "test failure" };
};
email.sendAdminOtpEmail = async (to, otp) => email.sendEmail(to, "OTP", otp);

const { app } = require("../src/app");
const { sequelize } = require("../src/db");
const { Admin, AdminRole, Transaction, User } = require("../src/models");
const adminRoutes = require("../src/mvc/routes/adminRoutes");
const paymentRoutes = require("../src/mvc/routes/paymentRoutes");
const bookingRoutes = require("../src/mvc/routes/bookingRoutes");
const { requireAdmin } = require("../src/mvc/middleware/auth");
const { createAccessToken, hashPassword } = require("../src/mvc/utils/security");
const { ALL_ADMIN_PERMISSIONS } = require("../src/mvc/constants/adminPermissions");

let server;
let base;

async function call(method, path, token, body) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, data: json.data, code: json.error_code || json.code || json.error?.code };
}

const passwordIn = (html) => html.match(/Temporary password<\/td>\s*<td[^>]*>([^<]+)</)[1].replace(/&amp;/g, "&");

let superToken;
let seq = 0;

async function staff(permissions, extra = {}) {
  seq += 1;
  const role = await AdminRole.create({ name: `Role ${seq}`, permissions });
  const admin = await Admin.create({
    username: `staff${seq}`, email: `staff${seq}@test.in`, hashed_password: hashPassword("Start123"),
    role_id: role.id, is_super_admin: false, ...extra,
  });
  return { role, admin, token: createAccessToken(admin.id, "admin") };
}

before(async () => {
  await sequelize.sync({ force: true });
  const boss = await Admin.create({
    username: "boss", email: "boss@test.in", hashed_password: hashPassword("Start123"), is_super_admin: true,
  });
  superToken = createAccessToken(boss.id, "admin");
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});

beforeEach(() => { outbox.length = 0; mailWorks = true; });

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await sequelize.close();
});

test("every admin route checks a permission", () => {
  const ownAccount = new Set(["get /me", "post /me/password"]);
  const missing = [];
  let checked = 0;
  for (const [router, name] of [[adminRoutes, "admin"], [paymentRoutes, "payments"], [bookingRoutes, "bookings"]]) {
    let guarded = false;
    for (const layer of router.stack) {
      if (!layer.route) { guarded ||= layer.handle === requireAdmin; continue; }
      const handlers = layer.route.stack.map((s) => s.handle);
      if (!guarded && !handlers.includes(requireAdmin)) continue;
      const id = `${Object.keys(layer.route.methods)[0]} ${layer.route.path}`;
      checked += 1;
      if (!ownAccount.has(id) && !handlers.some((h) => h.adminPermissions)) missing.push(`${name}: ${id}`);
    }
  }
  assert.ok(checked > 100, `only ${checked} routes found`);
  assert.deepEqual(missing, []);
});

test("staff without permissions are refused on every admin route", async () => {
  const { token } = await staff([]);
  const allowed = [];
  for (const layer of adminRoutes.stack.filter((l) => l.route)) {
    const handlers = layer.route.stack.map((s) => s.handle);
    if (!handlers.some((h) => h.adminPermissions)) continue;
    const method = Object.keys(layer.route.methods)[0].toUpperCase();
    const path = layer.route.path.replace(/:\w+/g, "none");
    const res = await call(method, `/admin${path}`, token, method === "GET" ? undefined : {});
    if (res.status !== 403) allowed.push(`${method} ${path} -> ${res.status}`);
  }
  assert.deepEqual(allowed, []);
});

test("creating an admin user emails user ID, password and link, and forces a new password", async () => {
  const role = (await call("POST", "/admin/roles", superToken, {
    name: "Support", permissions: ["bookings.cancel", "bogus.key"],
  })).data;
  assert.deepEqual(role.permissions, ["bookings.view", "bookings.cancel"]);

  const made = await call("POST", "/admin/admin-users", superToken, {
    name: "Asha <b>", email: "Asha@Test.in", role_id: role.id,
  });
  assert.equal(made.status, 201);
  assert.equal(made.data.email_sent, true);
  assert.equal(outbox.length, 1);
  const mail = outbox[0];
  assert.equal(mail.to, "asha@test.in");
  assert.match(mail.html, /\/KoPartnerAdmin/);
  assert.match(mail.html, /asha@test\.in/);
  assert.match(mail.html, /Support/);
  assert.equal(mail.html.includes("Asha <b>"), false);
  const temp = passwordIn(mail.html);
  const response = JSON.stringify(made.json);
  assert.equal(response.includes(temp) || response.includes("hashed_password"), false);

  // Real login: password, then OTP
  outbox.length = 0;
  assert.equal((await call("POST", "/admin/login", null, { username: "asha@test.in", password: temp })).status, 200);
  const otp = outbox[0].html.match(/\d{6}/)[0];
  const login = await call("POST", "/admin/login-verify-otp", null, { email: "asha@test.in", otp });
  assert.equal(login.status, 200);
  const token = login.data.access_token;

  const me = await call("GET", "/admin/me", token);
  assert.equal(me.data.must_change_password, true);
  assert.equal((await call("GET", "/admin/roles", token)).code, "PASSWORD_CHANGE_REQUIRED");
  assert.equal((await call("POST", "/admin/me/password", token, { current_password: "bad", new_password: "Fresh1234" })).status, 400);
  assert.equal((await call("POST", "/admin/me/password", token, { current_password: temp, new_password: "short" })).status, 400);
  const changed = await call("POST", "/admin/me/password", token, { current_password: temp, new_password: "Fresh1234" });
  assert.equal(changed.status, 200);
  const after = await call("GET", "/admin/me", changed.data.access_token);
  assert.equal(after.data.must_change_password, false);
  assert.deepEqual(after.data.permissions, ["bookings.view", "bookings.cancel"]);
  assert.equal((await call("GET", "/admin/roles", changed.data.access_token)).code, "PERMISSION_DENIED");
});

test("a failed email is reported and can be sent again with a new password", async () => {
  const { role } = await staff(["reviews.view"]);
  mailWorks = false;
  const made = await call("POST", "/admin/admin-users", superToken, { name: "Ravi", email: "ravi@test.in", role_id: role.id });
  assert.equal(made.status, 201);
  assert.equal(made.data.email_sent, false);
  const first = passwordIn(outbox[0].html);
  mailWorks = true;
  const again = await call("POST", `/admin/admin-users/${made.data.admin.id}/resend-credentials`, superToken, {});
  assert.equal(again.data.email_sent, true);
  assert.notEqual(passwordIn(outbox[1].html), first);
  assert.equal((await call("POST", "/admin/login", null, { username: "ravi@test.in", password: first })).status, 401);
  assert.equal((await call("POST", "/admin/admin-users", superToken, { name: "Ravi", email: "RAVI@test.in", role_id: role.id })).status, 409);
});

test("staff cannot raise their own access", async () => {
  const me = await staff(["admin_users.create", "admin_users.edit", "admin_users.delete", "roles.create", "roles.edit", "roles.delete", "users.view"]);
  const strong = await staff(["db_backup.download"]);
  const weak = await staff(["users.view"]);
  const boss = await Admin.findOne({ where: { username: "boss" } });
  const refused = [
    ["POST", "/admin/roles", { name: "Big", permissions: ["db_backup.download"] }],
    ["PUT", `/admin/roles/${me.role.id}`, { name: "Mine", permissions: ["users.view"] }],
    ["PUT", `/admin/roles/${weak.role.id}`, { name: "Weak", permissions: ["users.delete"] }],
    ["PUT", `/admin/roles/${strong.role.id}`, { name: "Strong", permissions: ["users.view"] }],
    ["DELETE", `/admin/roles/${strong.role.id}`],
    ["POST", "/admin/admin-users", { name: "Xyz", email: "xyz@test.in", role_id: strong.role.id }],
    ["PATCH", `/admin/admin-users/${me.admin.id}`, { role_id: strong.role.id }],
    ["PATCH", `/admin/admin-users/${weak.admin.id}`, { role_id: strong.role.id }],
    ["PATCH", `/admin/admin-users/${strong.admin.id}`, { is_active: false }],
    ["POST", `/admin/admin-users/${strong.admin.id}/resend-credentials`, {}],
    ["PATCH", `/admin/admin-users/${boss.id}`, { is_active: false }],
    ["POST", `/admin/admin-users/${boss.id}/resend-credentials`, {}],
    ["DELETE", `/admin/admin-users/${boss.id}`],
  ];
  for (const [method, path, body] of refused) {
    const res = await call(method, path, me.token, body);
    assert.equal(res.status, 403, `${method} ${path} -> ${res.status}`);
  }
  assert.equal((await call("POST", "/admin/admin-users", me.token, {
    name: "Sneaky", email: "sneaky@test.in", role_id: weak.role.id, is_super_admin: true, must_change_password: false,
  })).status, 201);
  const sneaky = await Admin.findOne({ where: { email: "sneaky@test.in" } });
  assert.equal(Boolean(sneaky.is_super_admin), false);
  assert.equal(Boolean(sneaky.must_change_password), true);
  assert.equal((await call("DELETE", `/admin/admin-users/${boss.id}`, superToken)).status, 403);
});

test("role, status and password changes apply at once", async () => {
  const s = await staff(["roles.view"]);
  const other = await staff(["admin_users.view"]);
  assert.equal((await call("GET", "/admin/roles", s.token)).status, 200);
  await call("PUT", `/admin/roles/${s.role.id}`, superToken, { name: "Now reviews", permissions: ["reviews.view"] });
  assert.equal((await call("GET", "/admin/roles", s.token)).status, 403);

  const moved = await call("PATCH", `/admin/admin-users/${s.admin.id}`, superToken, { role_id: other.role.id });
  assert.equal(moved.data.email_sent, true);
  assert.match(outbox[0].html, /\/KoPartnerAdmin/);
  assert.equal(outbox[0].html.includes("Temporary password"), false);
  assert.equal((await call("GET", "/admin/admin-users", s.token)).status, 200);

  assert.equal((await call("DELETE", `/admin/roles/${other.role.id}`, superToken)).status, 409);
  assert.equal((await call("DELETE", `/admin/roles/${s.role.id}`, superToken)).status, 200);

  await call("PATCH", `/admin/admin-users/${s.admin.id}`, superToken, { is_active: false });
  assert.equal((await call("GET", "/admin/me", s.token)).status, 401);
  await call("PATCH", `/admin/admin-users/${s.admin.id}`, superToken, { is_active: true });
  assert.equal((await call("GET", "/admin/me", s.token)).status, 200);

  await s.admin.update({ password_changed_at: new Date(Date.now() + 5000) });
  assert.equal((await call("GET", "/admin/me", s.token)).status, 401);
  await call("DELETE", `/admin/admin-users/${s.admin.id}`, superToken);
  assert.equal((await call("GET", "/admin/me", s.token)).status, 401);
});

test("forgot password emails the OTP and ends older sessions", async () => {
  const s = await staff(["reviews.view"], { must_change_password: true });
  await call("POST", "/admin/forgot-password", null, { email: s.admin.email });
  assert.equal(outbox.length, 1);
  const otp = outbox[0].html;
  assert.equal((await call("POST", "/admin/reset-password", null, { email: s.admin.email, otp, new_password: "short" })).status, 400);
  assert.equal((await call("POST", "/admin/reset-password", null, { email: s.admin.email, otp, new_password: "Better123" })).status, 200);
  await s.admin.reload();
  assert.equal(Boolean(s.admin.must_change_password), false);
  assert.ok(s.admin.password_changed_at);
});

test("the owner's super admin has every permission", async () => {
  const me = await call("GET", "/admin/me", superToken);
  assert.deepEqual(me.data.permissions, ALL_ADMIN_PERMISSIONS);
  const catalog = await call("GET", "/admin/permissions", superToken);
  assert.equal(catalog.data.flatMap((m) => m.actions).length, ALL_ADMIN_PERMISSIONS.length);
});

test("user details leave out sections the role may not see", async () => {
  const user = await User.create({ phone: "9000000001", role: "client", hashed_password: "x" });
  const s = await staff(["users.view"]);
  const full = await call("GET", `/admin/users/${user.id}/full`, s.token);
  assert.equal(full.status, 200);
  for (const key of ["transactions", "bookings_as_client", "otp_records", "refresh_tokens", "documents"]) {
    assert.deepEqual(full.data[key], [], key);
  }
  await s.role.update({ permissions: ["users.edit"] });
  assert.equal((await call("PATCH", `/admin/users/${user.id}`, s.token, { role: "kopartner" })).status, 403);
});

test("the transactions page lists payments", async () => {
  const user = await User.create({ phone: "9000000002", role: "client", hashed_password: "x" });
  await Transaction.create({ user_id: user.id, type: "booking", amount: 1180, status: "success", expires_at: new Date() });
  const s = await staff(["transactions.view"]);
  const res = await call("GET", "/admin/transactions?page=1&page_size=25", s.token);
  assert.equal(res.status, 200);
  assert.ok(JSON.stringify(res.data).includes("9000000002"));
});

test("dashboard sends only the permitted numbers", { skip: testDb === "sqlite::memory:" && "needs MySQL" }, async () => {
  const s = await staff(["dashboard.bookings"]);
  const mine = await call("GET", "/admin/stats", s.token);
  assert.deepEqual(Object.keys(mine.data).sort(), ["bookings_by_status", "total_bookings"]);
  const all = await call("GET", "/admin/stats", superToken);
  assert.ok("total_revenue" in all.data && "total_users" in all.data);
});
