-- Migration: Push notification campaigns, groups, members & delivery history
-- Project: kopartner-2969e (Firebase / FCM)
-- Run on MySQL before deploying push notification features

-- Longer FCM tokens (Android/iOS tokens can exceed 255)
ALTER TABLE users
  MODIFY COLUMN fcm_token VARCHAR(512) NULL DEFAULT NULL;

-- ============================================
-- GROUPS (reusable audience segments)
-- ============================================
CREATE TABLE IF NOT EXISTS push_notification_groups (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  description TEXT NULL,
  -- Default filters: { countries:[], roles:[], has_fcm:true, device_types:[], is_active:true }
  filters JSON NULL,
  created_by VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_push_groups_name (name)
);

-- Explicit members (optional; combine with filters or use alone)
CREATE TABLE IF NOT EXISTS push_notification_group_members (
  id VARCHAR(36) PRIMARY KEY,
  group_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_push_group_user (group_id, user_id),
  INDEX idx_push_group_members_group (group_id),
  INDEX idx_push_group_members_user (user_id),
  CONSTRAINT fk_push_group_members_group
    FOREIGN KEY (group_id) REFERENCES push_notification_groups(id) ON DELETE CASCADE,
  CONSTRAINT fk_push_group_members_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================
-- CAMPAIGNS (title, body, image, filters)
-- ============================================
CREATE TABLE IF NOT EXISTS push_notifications (
  id VARCHAR(36) PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  image_url VARCHAR(1000) NULL,
  deep_link VARCHAR(500) NULL,
  data_payload JSON NULL,
  target_type ENUM('all', 'filtered', 'group', 'users') NOT NULL DEFAULT 'filtered',
  -- Audience filters: country_code / country_name, role, has_fcm, device_type, is_active
  filters JSON NULL,
  group_id VARCHAR(36) NULL,
  user_ids JSON NULL,
  status ENUM('draft', 'scheduled', 'sending', 'sent', 'partial', 'failed', 'cancelled')
    NOT NULL DEFAULT 'draft',
  scheduled_at DATETIME NULL,
  sent_at DATETIME NULL,
  total_targets INT NOT NULL DEFAULT 0,
  success_count INT NOT NULL DEFAULT 0,
  failure_count INT NOT NULL DEFAULT 0,
  skip_count INT NOT NULL DEFAULT 0,
  created_by VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_push_notif_status (status),
  INDEX idx_push_notif_created (created_at),
  INDEX idx_push_notif_group (group_id),
  CONSTRAINT fk_push_notifications_group
    FOREIGN KEY (group_id) REFERENCES push_notification_groups(id) ON DELETE SET NULL
);

-- ============================================
-- DELIVERY HISTORY (per-user send log)
-- ============================================
CREATE TABLE IF NOT EXISTS push_notification_history (
  id VARCHAR(36) PRIMARY KEY,
  push_notification_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  fcm_token VARCHAR(512) NULL,
  status ENUM('pending', 'sent', 'failed', 'skipped') NOT NULL DEFAULT 'pending',
  error_message TEXT NULL,
  fcm_message_id VARCHAR(255) NULL,
  country_code VARCHAR(5) NULL,
  country_name VARCHAR(100) NULL,
  device_type VARCHAR(20) NULL,
  sent_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pnh_push (push_notification_id),
  INDEX idx_pnh_user (user_id),
  INDEX idx_pnh_status (status),
  INDEX idx_pnh_country (country_code),
  CONSTRAINT fk_pnh_push
    FOREIGN KEY (push_notification_id) REFERENCES push_notifications(id) ON DELETE CASCADE,
  CONSTRAINT fk_pnh_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
