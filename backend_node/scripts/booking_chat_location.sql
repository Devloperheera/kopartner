-- Booking chat: share current / live location
ALTER TABLE booking_chat_messages
  ADD COLUMN IF NOT EXISTS latitude DECIMAL(10, 7) NULL AFTER mime_type,
  ADD COLUMN IF NOT EXISTS longitude DECIMAL(10, 7) NULL AFTER latitude;

ALTER TABLE booking_chat_messages
  MODIFY COLUMN message_type ENUM('text', 'image', 'file', 'location') NOT NULL DEFAULT 'text';
