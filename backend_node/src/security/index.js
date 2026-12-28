// Add these functions

// Hash OTP for storage
function hashOtp(otp) {
    return crypto.createHash('sha256').update(otp).digest('hex');
}

// Verify OTP
function verifyOtp(plainOtp, hashedOtp) {
    const hashed = crypto.createHash('sha256').update(plainOtp).digest('hex');
    return hashed === hashedOtp;
}

// Add minutes to date
function addMinutes(date, minutes) {
    const copy = new Date(date);
    copy.setMinutes(copy.getMinutes() + minutes);
    return copy;
}

module.exports = {
    // ... existing exports
    hashOtp,
    verifyOtp,
    addMinutes
};