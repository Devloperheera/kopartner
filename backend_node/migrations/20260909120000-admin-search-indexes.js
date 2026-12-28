'use strict';

/** Performance indexes for admin search, filters, and list APIs (~1.4M users). */
async function addIndexSafe(queryInterface, table, fields, name) {
  try {
    await queryInterface.addIndex(table, fields, { name });
  } catch (e) {
    if (!String(e.message).includes('Duplicate')) throw e;
  }
}

async function removeIndexSafe(queryInterface, table, name) {
  try {
    await queryInterface.removeIndex(table, name);
  } catch (_) {}
}

module.exports = {
  async up(queryInterface) {
    await addIndexSafe(queryInterface, 'users', ['is_deleted', 'role', 'created_at'], 'idx_users_deleted_role_created');
    await addIndexSafe(queryInterface, 'users', ['is_deleted', 'is_active', 'created_at'], 'idx_users_deleted_active_created');
    await addIndexSafe(queryInterface, 'users', ['role', 'is_active', 'is_deleted'], 'idx_users_role_active_deleted');
    await addIndexSafe(queryInterface, 'users', ['is_deleted', 'last_active_at'], 'idx_users_deleted_last_active');
    await addIndexSafe(queryInterface, 'profiles', ['name'], 'idx_profiles_name');
    await addIndexSafe(queryInterface, 'profiles', ['profile_completed', 'city'], 'idx_profiles_completed_city');
    await addIndexSafe(queryInterface, 'profiles', ['profile_completed', 'pincode'], 'idx_profiles_completed_pincode');
    await addIndexSafe(queryInterface, 'kopartner_profiles', ['profile_activated', 'membership_paid', 'rating'], 'idx_kp_active_paid_rating');
    await addIndexSafe(queryInterface, 'kopartner_profiles', ['profile_activated', 'membership_paid', 'total_reviews'], 'idx_kp_active_paid_reviews');
    await addIndexSafe(queryInterface, 'bookings', ['client_id', 'created_at'], 'idx_bookings_client_created');
    await addIndexSafe(queryInterface, 'bookings', ['kopartner_id', 'created_at'], 'idx_bookings_kopartner_created');
    await addIndexSafe(queryInterface, 'bookings', ['status', 'created_at'], 'idx_bookings_status_created');
    await addIndexSafe(queryInterface, 'bookings', ['kopartner_id', 'status', 'rating'], 'idx_bookings_kp_status_rating');
    await addIndexSafe(queryInterface, 'transactions', ['type', 'status', 'created_at'], 'idx_txn_type_status_created');
    await addIndexSafe(queryInterface, 'transactions', ['user_id', 'type', 'status'], 'idx_txn_user_type_status');
    await addIndexSafe(queryInterface, 'transactions', ['user_id', 'type', 'status', 'reference_id'], 'idx_txn_user_type_status_ref');
    await addIndexSafe(queryInterface, 'transactions', ['reference_id', 'type'], 'idx_txn_reference_type');
    await addIndexSafe(queryInterface, 'refresh_tokens', ['user_id', 'created_at'], 'idx_refresh_tokens_user_created');
    await addIndexSafe(queryInterface, 'otp_records', ['user_id', 'created_at'], 'idx_otp_user_created');
    await addIndexSafe(queryInterface, 'notifications', ['user_id', 'created_at'], 'idx_notifications_user_created');
    await addIndexSafe(queryInterface, 'memberships', ['user_id', 'is_active'], 'idx_memberships_user_active');
  },

  async down(queryInterface) {
    await removeIndexSafe(queryInterface, 'users', 'idx_users_deleted_role_created');
    await removeIndexSafe(queryInterface, 'users', 'idx_users_deleted_active_created');
    await removeIndexSafe(queryInterface, 'users', 'idx_users_role_active_deleted');
    await removeIndexSafe(queryInterface, 'users', 'idx_users_deleted_last_active');
    await removeIndexSafe(queryInterface, 'profiles', 'idx_profiles_name');
    await removeIndexSafe(queryInterface, 'profiles', 'idx_profiles_completed_city');
    await removeIndexSafe(queryInterface, 'profiles', 'idx_profiles_completed_pincode');
    await removeIndexSafe(queryInterface, 'kopartner_profiles', 'idx_kp_active_paid_rating');
    await removeIndexSafe(queryInterface, 'kopartner_profiles', 'idx_kp_active_paid_reviews');
    await removeIndexSafe(queryInterface, 'bookings', 'idx_bookings_client_created');
    await removeIndexSafe(queryInterface, 'bookings', 'idx_bookings_kopartner_created');
    await removeIndexSafe(queryInterface, 'bookings', 'idx_bookings_status_created');
    await removeIndexSafe(queryInterface, 'bookings', 'idx_bookings_kp_status_rating');
    await removeIndexSafe(queryInterface, 'transactions', 'idx_txn_type_status_created');
    await removeIndexSafe(queryInterface, 'transactions', 'idx_txn_user_type_status');
    await removeIndexSafe(queryInterface, 'transactions', 'idx_txn_user_type_status_ref');
    await removeIndexSafe(queryInterface, 'transactions', 'idx_txn_reference_type');
    await removeIndexSafe(queryInterface, 'refresh_tokens', 'idx_refresh_tokens_user_created');
    await removeIndexSafe(queryInterface, 'otp_records', 'idx_otp_user_created');
    await removeIndexSafe(queryInterface, 'notifications', 'idx_notifications_user_created');
    await removeIndexSafe(queryInterface, 'memberships', 'idx_memberships_user_active');
  },
};
