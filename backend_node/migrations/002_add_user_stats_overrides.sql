-- Adds optional admin override columns for UserDetail stats edits

ALTER TABLE users
  ADD COLUMN total_spent DECIMAL(12,2) NULL AFTER is_phone_verified,
  ADD COLUMN total_amount DECIMAL(12,2) NULL AFTER total_spent;

