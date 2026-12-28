-- Safe booking chat table (no data loss)
CREATE TABLE IF NOT EXISTS booking_chat_messages (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  booking_id VARCHAR(36) NOT NULL,
  sender_id VARCHAR(36) NOT NULL,
  message_type ENUM('text','image') NOT NULL DEFAULT 'text',
  body TEXT NULL,
  image_url VARCHAR(500) NULL,
  s3_key VARCHAR(500) NULL,
  read_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_chat_booking_created (booking_id, created_at),
  INDEX idx_chat_booking_sender_read (booking_id, sender_id, read_at)
);

-- Add chat_message to notifications enum (ignore error if already exists)
ALTER TABLE notifications
  MODIFY COLUMN type ENUM(
    'booking_created','booking_accepted','booking_rejected','booking_completed',
    'payment_success','payment_reminder','membership_expiry','payout_done',
    'system','service_started','chat_message','credit_purchased'
  ) NOT NULL;
