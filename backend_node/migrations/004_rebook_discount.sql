-- Rebook discount during in-progress booking
-- Run on MySQL before deploy

CREATE TABLE IF NOT EXISTS rebook_discount_settings (
  id VARCHAR(36) PRIMARY KEY,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  discount_percent DECIMAL(5,2) NOT NULL DEFAULT 10.00,
  reminder_minutes_before INT NOT NULL DEFAULT 10,
  reminder_interval_minutes INT NOT NULL DEFAULT 1,
  updated_by VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT INTO rebook_discount_settings (id, is_active, discount_percent, reminder_minutes_before, reminder_interval_minutes)
SELECT UUID(), 1, 10.00, 10, 1
WHERE NOT EXISTS (SELECT 1 FROM rebook_discount_settings LIMIT 1);

ALTER TABLE transactions
  ADD COLUMN IF NOT EXISTS original_amount DECIMAL(10,2) NULL DEFAULT NULL AFTER amount,
  ADD COLUMN IF NOT EXISTS discount_percent DECIMAL(5,2) NULL DEFAULT NULL AFTER original_amount,
  ADD COLUMN IF NOT EXISTS discount_amount DECIMAL(10,2) NULL DEFAULT NULL AFTER discount_percent,
  ADD COLUMN IF NOT EXISTS rebook_from_booking_id VARCHAR(36) NULL DEFAULT NULL AFTER discount_amount;

-- MySQL < 8 may not support IF NOT EXISTS on columns — fallback statements:
-- ALTER TABLE transactions ADD COLUMN original_amount DECIMAL(10,2) NULL;
-- ALTER TABLE transactions ADD COLUMN discount_percent DECIMAL(5,2) NULL;
-- ALTER TABLE transactions ADD COLUMN discount_amount DECIMAL(10,2) NULL;
-- ALTER TABLE transactions ADD COLUMN rebook_from_booking_id VARCHAR(36) NULL;

CREATE INDEX IF NOT EXISTS idx_txn_rebook_booking ON transactions (rebook_from_booking_id);

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS last_rebook_reminder_at DATETIME NULL DEFAULT NULL;
