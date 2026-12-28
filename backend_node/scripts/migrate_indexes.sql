-- ============================================================
-- KoPartner — SAFE performance indexes (NO data delete/change)
-- Run in Hostinger phpMyAdmin → SQL tab → Go
-- "Duplicate key name" error = index already exists → IGNORE
-- ============================================================

CREATE INDEX idx_users_deleted_role_created ON users (is_deleted, role, created_at);
CREATE INDEX idx_users_deleted_active_created ON users (is_deleted, is_active, created_at);
CREATE INDEX idx_users_role_active_deleted ON users (role, is_active, is_deleted);
CREATE INDEX idx_users_deleted_last_active ON users (is_deleted, last_active_at);

CREATE INDEX idx_profiles_name ON profiles (name);
CREATE INDEX idx_profiles_completed_city ON profiles (profile_completed, city);
CREATE INDEX idx_profiles_completed_pincode ON profiles (profile_completed, pincode);

CREATE INDEX idx_kp_active_paid_rating ON kopartner_profiles (profile_activated, membership_paid, rating);
CREATE INDEX idx_kp_active_paid_reviews ON kopartner_profiles (profile_activated, membership_paid, total_reviews);

CREATE INDEX idx_bookings_client_created ON bookings (client_id, created_at);
CREATE INDEX idx_bookings_kopartner_created ON bookings (kopartner_id, created_at);
CREATE INDEX idx_bookings_status_created ON bookings (status, created_at);
CREATE INDEX idx_bookings_kp_status_rating ON bookings (kopartner_id, status, rating);

CREATE INDEX idx_txn_type_status_created ON transactions (type, status, created_at);
CREATE INDEX idx_txn_user_type_status ON transactions (user_id, type, status);
CREATE INDEX idx_txn_user_type_status_ref ON transactions (user_id, type, status, reference_id);
CREATE INDEX idx_txn_reference_type ON transactions (reference_id, type);

CREATE INDEX idx_refresh_tokens_user_created ON refresh_tokens (user_id, created_at);
CREATE INDEX idx_otp_user_created ON otp_records (user_id, created_at);
CREATE INDEX idx_notifications_user_created ON notifications (user_id, created_at);
CREATE INDEX idx_memberships_user_active ON memberships (user_id, is_active);

-- Done. Your data is untouched — only search/filter speed improves.
