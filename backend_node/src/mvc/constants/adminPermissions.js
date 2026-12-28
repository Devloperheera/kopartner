/**
 * Every permission an admin role can hold, grouped by admin-panel module.
 * A key is "<module>.<action>". Routes check these keys and the role editor lists them,
 * so a new admin feature needs its key here first.
 * `sensitive` marks actions that expose private data, move money or cannot be undone.
 */

const ADMIN_PERMISSION_MODULES = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    actions: [
      { key: 'users', label: 'User counts' },
      { key: 'bookings', label: 'Booking counts' },
      { key: 'revenue', label: 'Revenue amount', sensitive: true },
      { key: 'memberships', label: 'Membership counts' },
      { key: 'logins', label: 'Web / app login graph' },
    ],
  },
  {
    key: 'users',
    label: 'Users & KoPartners',
    actions: [
      { key: 'view', label: 'View users' },
      { key: 'edit', label: 'Edit user details' },
      { key: 'status', label: 'Activate / deactivate user' },
      { key: 'activate', label: 'Activate / deactivate KoPartner' },
      { key: 'membership', label: 'Give or change membership', sensitive: true },
      { key: 'credits', label: 'Add or remove service credits', sensitive: true },
      { key: 'documents', label: 'View Aadhaar / PAN documents', sensitive: true },
      { key: 'security', label: 'View OTPs and login sessions', sensitive: true },
      { key: 'delete', label: 'Delete / restore user', sensitive: true },
    ],
  },
  {
    key: 'bookings',
    label: 'Bookings',
    actions: [
      { key: 'view', label: 'View bookings' },
      { key: 'complete', label: 'Mark booking complete' },
      { key: 'payout', label: 'Mark payout paid', sensitive: true },
      { key: 'cancel', label: 'Cancel booking', sensitive: true },
      { key: 'chat', label: 'Read booking chat', sensitive: true },
      { key: 'chat_delete', label: 'Delete booking chat', sensitive: true },
    ],
  },
  {
    key: 'transactions',
    label: 'Transactions',
    actions: [
      { key: 'view', label: 'View transactions' },
      { key: 'edit', label: 'Change transaction amount', sensitive: true },
      { key: 'reconcile', label: 'Recheck payments with Cashfree' },
      { key: 'delete', label: 'Delete transaction', sensitive: true },
    ],
  },
  {
    key: 'service_purchases',
    label: 'Service Purchases',
    actions: [
      { key: 'view', label: 'View purchases' },
      { key: 'edit', label: 'Change amount, credits and status', sensitive: true },
      { key: 'discount', label: 'Change rebook discount' },
      { key: 'export', label: 'Export purchases', sensitive: true },
    ],
  },
  {
    key: 'membership_plans',
    label: 'Membership Plans',
    actions: [
      { key: 'view', label: 'View plans' },
      { key: 'create', label: 'Create plan' },
      { key: 'edit', label: 'Edit plan and price' },
      { key: 'delete', label: 'Delete plan', sensitive: true },
    ],
  },
  {
    key: 'service_plans',
    label: 'Service Plans',
    actions: [
      { key: 'view', label: 'View services' },
      { key: 'create', label: 'Create service' },
      { key: 'edit', label: 'Edit service and price' },
      { key: 'delete', label: 'Delete service', sensitive: true },
    ],
  },
  {
    key: 'banners',
    label: 'Banners',
    actions: [
      { key: 'view', label: 'View banners' },
      { key: 'create', label: 'Add banner' },
      { key: 'edit', label: 'Edit banner' },
      { key: 'delete', label: 'Delete banner' },
    ],
  },
  {
    key: 'push',
    label: 'Push Notifications',
    actions: [
      { key: 'view', label: 'View campaigns, groups and audience' },
      { key: 'manage', label: 'Create, edit and delete campaigns / groups' },
      { key: 'send', label: 'Send notifications to users', sensitive: true },
    ],
  },
  {
    key: 'reviews',
    label: 'Reviews',
    actions: [
      { key: 'view', label: 'View reviews' },
      { key: 'edit', label: 'Edit review' },
      { key: 'delete', label: 'Delete review' },
    ],
  },
  {
    key: 'reports',
    label: 'Reports',
    actions: [
      { key: 'view', label: 'Open reports page' },
      { key: 'users', label: 'Download user report', sensitive: true },
      { key: 'bookings', label: 'Download booking report', sensitive: true },
      { key: 'transactions', label: 'Download transaction report', sensitive: true },
      { key: 'gst', label: 'Download GST report', sensitive: true },
    ],
  },
  {
    key: 'site_content',
    label: 'Site Content',
    actions: [
      { key: 'view', label: 'View pages' },
      { key: 'edit', label: 'Edit pages' },
    ],
  },
  {
    key: 'db_backup',
    label: 'Database Backup',
    actions: [
      { key: 'view', label: 'View backups' },
      { key: 'create', label: 'Create backup' },
      { key: 'download', label: 'Download full database', sensitive: true },
      { key: 'delete', label: 'Cancel or delete backup', sensitive: true },
    ],
  },
  {
    key: 'admin_users',
    label: 'Admin Users',
    actions: [
      { key: 'view', label: 'View admin users' },
      { key: 'create', label: 'Create admin user', sensitive: true },
      { key: 'edit', label: 'Change role, status or password', sensitive: true },
      { key: 'delete', label: 'Delete admin user', sensitive: true },
    ],
  },
  {
    key: 'roles',
    label: 'Roles & Permissions',
    actions: [
      { key: 'view', label: 'View roles' },
      { key: 'create', label: 'Create role', sensitive: true },
      { key: 'edit', label: 'Edit role', sensitive: true },
      { key: 'delete', label: 'Delete role', sensitive: true },
    ],
  },
];

const ALL_ADMIN_PERMISSIONS = ADMIN_PERMISSION_MODULES.flatMap((m) =>
  m.actions.map((a) => `${m.key}.${a.key}`)
);
const PERMISSION_SET = new Set(ALL_ADMIN_PERMISSIONS);

/** Drops unknown keys and adds "<module>.view" wherever another action of that module is present. */
function normalizePermissions(list) {
  let raw = list;
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { raw = []; }
  }
  const picked = new Set((Array.isArray(raw) ? raw : []).filter((p) => PERMISSION_SET.has(p)));
  for (const key of [...picked]) {
    const view = `${key.split('.')[0]}.view`;
    if (PERMISSION_SET.has(view)) picked.add(view);
  }
  return ALL_ADMIN_PERMISSIONS.filter((p) => picked.has(p));
}

module.exports = {
  ADMIN_PERMISSION_MODULES,
  ALL_ADMIN_PERMISSIONS,
  normalizePermissions,
};
