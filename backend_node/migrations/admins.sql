-- Use your database
USE koPartner_prod;

-- Create Admins table
CREATE TABLE IF NOT EXISTS Admins (
    id INT PRIMARY KEY AUTO_INCREMENT,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    hashed_password VARCHAR(255) NOT NULL,
    is_active BOOLEAN DEFAULT true,
    last_login DATETIME NULL,
    reset_otp VARCHAR(6) NULL,
    reset_otp_expires DATETIME NULL,
    reset_otp_attempts INT DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Insert default admin (password: Admin@123)
-- First generate hash using bcrypt or use this temporary one
INSERT INTO Admins (username, email, hashed_password) 
VALUES (
    'admin', 
    'admin@example.com', 
    '$2b$10$YourHashedPasswordHere'  -- Replace with actual hash
);

-- Add index for faster lookups
CREATE INDEX idx_admin_email ON Admins(email);
CREATE INDEX idx_admin_username ON Admins(username);