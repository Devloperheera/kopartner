-- Booking chat enhancements: reply, edit, delete, file attachments
-- Safe to run multiple times (checks via information_schema)

SET @db = DATABASE();

-- reply_to_id
SET @sql = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'booking_chat_messages' AND COLUMN_NAME = 'reply_to_id') = 0,
  'ALTER TABLE booking_chat_messages ADD COLUMN reply_to_id VARCHAR(36) NULL AFTER sender_id',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- edited_at
SET @sql = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'booking_chat_messages' AND COLUMN_NAME = 'edited_at') = 0,
  'ALTER TABLE booking_chat_messages ADD COLUMN edited_at DATETIME NULL AFTER body',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- deleted_at
SET @sql = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'booking_chat_messages' AND COLUMN_NAME = 'deleted_at') = 0,
  'ALTER TABLE booking_chat_messages ADD COLUMN deleted_at DATETIME NULL AFTER edited_at',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- file_name, file_size, mime_type
SET @sql = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'booking_chat_messages' AND COLUMN_NAME = 'file_name') = 0,
  'ALTER TABLE booking_chat_messages ADD COLUMN file_name VARCHAR(255) NULL AFTER s3_key, ADD COLUMN file_size INT NULL AFTER file_name, ADD COLUMN mime_type VARCHAR(120) NULL AFTER file_size',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- message_type enum
ALTER TABLE booking_chat_messages
  MODIFY COLUMN message_type ENUM('text', 'image', 'file') NOT NULL DEFAULT 'text';
