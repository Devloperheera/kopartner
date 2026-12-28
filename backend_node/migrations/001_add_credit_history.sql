-- Migration: Add credit_history table for tracking credit purchases, usage, and refunds
-- Run this on production before deploying the updated code

CREATE TABLE IF NOT EXISTS credit_history (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  transaction_id VARCHAR(36) NOT NULL,
  booking_id VARCHAR(36) NULL,
  action ENUM('purchased', 'used', 'refunded') NOT NULL,
  reason VARCHAR(255) NULL,
  amount DECIMAL(10, 2) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_credit_history_user_id (user_id),
  INDEX idx_credit_history_transaction_id (transaction_id),
  INDEX idx_credit_history_booking_id (booking_id),
  CONSTRAINT fk_credit_history_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_credit_history_transaction FOREIGN KEY (transaction_id) REFERENCES transactions(id),
  CONSTRAINT fk_credit_history_booking FOREIGN KEY (booking_id) REFERENCES bookings(id)
);
