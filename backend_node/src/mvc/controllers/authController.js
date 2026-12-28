/**
 * Auth Controller - Handles all authentication related requests
 */

const authService = require("../services/authService");
const { success, created } = require("../utils/responses");
const { BadRequestError } = require("../errors");

class AuthController {
  /**
   * Register a new user
   * POST /api/v1/auth/register
   *
   * ✅ NEW: Device fields support added
   */
  async register(req, res, next) {
    try {
      // ✅ Combine registration data with device info
      const registrationData = {
        ...req.body,
        // ✅ Device fields from request
        device_type: req.body.device_type || null,
        device_name: req.body.device_name || null,
        device_id: req.body.device_id || null,
        brand: req.body.brand || null,
        model: req.body.model || null,
        brand_model: req.body.brand_model || null,
        os_version: req.body.os_version || null,
        app_version: req.body.app_version || null,
        build_number: req.body.build_number || null,
        locale: req.body.locale || "en-IN",
        country_code: req.body.country_code || "IN",
        country_name: req.body.country_name || "India",
        phone_country_code: req.body.phone_country_code || "+91",
        timezone: req.body.timezone || "Asia/Kolkata",
        battery_level: req.body.battery_level || null,
        is_charging: req.body.is_charging || null,
        ip_address: req.ip || req.body.ip_address || null,
        fcm_token: req.body.fcm_token || null,
        last_active_at: new Date(),
      };

      const result = await authService.register(registrationData);
      return created(res, result, "Registration successful.");
    } catch (error) {
      next(error);
    }
  }

  /**
   * Login with email/phone and password
   * POST /api/v1/auth/login
   *
   * ✅ NEW: Device fields update on login
   */
  async login(req, res, next) {
    try {
      // ✅ Update device info on login
      const loginData = {
        identifier: req.body.identifier,
        password: req.body.password,
        ip: req.ip,
        userAgent: req.headers["user-agent"],
        // ✅ Device fields
        device_type: req.body.device_type || null,
        device_name: req.body.device_name || null,
        device_id: req.body.device_id || null,
        brand: req.body.brand || null,
        model: req.body.model || null,
        brand_model: req.body.brand_model || null,
        os_version: req.body.os_version || null,
        app_version: req.body.app_version || null,
        build_number: req.body.build_number || null,
        locale: req.body.locale || "en-IN",
        country_code: req.body.country_code || "IN",
        country_name: req.body.country_name || "India",
        phone_country_code: req.body.phone_country_code || "+91",
        timezone: req.body.timezone || "Asia/Kolkata",
        battery_level: req.body.battery_level || null,
        is_charging: req.body.is_charging || null,
        fcm_token: req.body.fcm_token || null,
      };

      const result = await authService.login(
        loginData.identifier,
        loginData.password,
        loginData.ip,
        req.headers["user-agent"],
        loginData, // ✅ Pass device data
      );
      return success(res, result, "Login successful");
    } catch (error) {
      next(error);
    }
  }

  /**
   * Login with OTP (email or phone)
   * POST /api/v1/auth/login-otp
   *
   * ✅ NEW: Device fields update on OTP login
   */
  async loginWithOtp(req, res, next) {
    try {
      // ✅ Combine with device info
      const otpLoginData = {
        ...req.body,
        ip: req.ip,
        userAgent: req.headers["user-agent"],
        device_type: req.body.device_type || null,
        device_name: req.body.device_name || null,
        device_id: req.body.device_id || null,
        brand: req.body.brand || null,
        model: req.body.model || null,
        brand_model: req.body.brand_model || null,
        os_version: req.body.os_version || null,
        app_version: req.body.app_version || null,
        build_number: req.body.build_number || null,
        locale: req.body.locale || "en-IN",
        country_code: req.body.country_code || "IN",
        country_name: req.body.country_name || "India",
        phone_country_code: req.body.phone_country_code || "+91",
        timezone: req.body.timezone || "Asia/Kolkata",
        battery_level: req.body.battery_level || null,
        is_charging: req.body.is_charging || null,
        fcm_token: req.body.fcm_token || null,
      };

      const result = await authService.loginWithOtp(
        otpLoginData,
        req.ip,
        req.headers["user-agent"],
      );
      return success(res, result, "Login successful");
    } catch (error) {
      next(error);
    }
  }

  /**
   * Logout user
   * POST /api/v1/auth/logout
   */
  async logout(req, res, next) {
    try {
      await authService.logout(req.body.refresh_token);
      return success(res, null, "Logged out successfully");
    } catch (error) {
      next(error);
    }
  }

  /**
   * Refresh access token
   * POST /api/v1/auth/refresh
   */
  async refreshToken(req, res, next) {
    try {
      const result = await authService.refreshToken(req.body.refresh_token);
      return success(res, result, "Token refreshed successfully");
    } catch (error) {
      next(error);
    }
  }

  /**
   * Send OTP for verification
   * POST /api/v1/auth/send-otp
   */
  async sendOtp(req, res, next) {
    try {
      const result = await authService.sendOtp(req.body);
      return success(res, result, "OTP sent successfully");
    } catch (error) {
      next(error);
    }
  }

  /**
   * Verify phone with OTP
   * POST /api/v1/auth/verify-phone
   */
  async verifyPhone(req, res, next) {
    try {
      const result = await authService.verifyPhone(req.user, req.body.otp);
      return success(res, result, "Phone verified successfully");
    } catch (error) {
      next(error);
    }
  }

  /**
   * Verify email with OTP
   * POST /api/v1/auth/verify-email-otp
   */
  async verifyEmailOtp(req, res, next) {
    try {
      const result = await authService.verifyEmailOtp(req.user, req.body.otp);
      return success(res, result, "Email verified successfully");
    } catch (error) {
      next(error);
    }
  }

  /**
   * Verify email via token (email link)
   * GET /api/v1/auth/verify-email
   */
  async verifyEmail(req, res, next) {
    try {
      const { settings } = require("../config");
      await authService.verifyEmailToken(req.query.token);
      return res.redirect(
        `${settings.FRONTEND_URL}/verify-email?status=success`,
      );
    } catch (error) {
      const { settings } = require("../config");
      return res.redirect(
        `${settings.FRONTEND_URL}/verify-email?status=expired`,
      );
    }
  }

  /**
   * Forgot password - send OTP
   * POST /api/v1/auth/forgot-password
   */
  async forgotPassword(req, res, next) {
    try {
      await authService.forgotPassword(req.body.identifier);
      return success(res, null, "If an account exists, an OTP has been sent.");
    } catch (error) {
      next(error);
    }
  }

  /**
   * Reset password with OTP
   * POST /api/v1/auth/reset-password
   */
  async resetPassword(req, res, next) {
    try {
      await authService.resetPassword(req.body);
      return success(res, null, "Password reset successfully. Please log in.");
    } catch (error) {
      next(error);
    }
  }

  /**
   * Change password (authenticated)
   * POST /api/v1/auth/change-password
   */
  async changePassword(req, res, next) {
    try {
      await authService.changePassword(req.user, req.body);
      return success(res, null, "Password changed successfully");
    } catch (error) {
      next(error);
    }
  }

  /**
   * Accept terms and conditions
   * POST /api/v1/auth/accept-terms
   */
  async acceptTerms(req, res, next) {
    try {
      await authService.acceptTerms(req.user);
      return success(res, null, "Terms accepted successfully");
    } catch (error) {
      next(error);
    }
  }

/**
 * Delete user account WITHOUT password verification
 * DELETE /api/v1/auth/delete-account
 */
async deleteAccount(req, res, next) {
  try {
    const { identifier } = req.body;

    if (!identifier) {
      throw new BadRequestError(
        "Phone or email is required",
        "IDENTIFIER_REQUIRED"
      );
    }

    // ✅ Password validation removed
    const result = await authService.deleteAccount(identifier);
    return success(res, result, "Account deleted successfully");
  } catch (error) {
    next(error);
  }
}
  /**
   * Admin Login - Uses Admin table
   * POST /api/v1/admin/login
   */
  async adminLogin(req, res, next) {
    try {
      const { username, password } = req.body;

      if (!username) {
        throw new BadRequestError("Username is required", "USERNAME_REQUIRED");
      }
      if (!password) {
        throw new BadRequestError("Password is required", "PASSWORD_REQUIRED");
      }

      console.log(`🔐 Admin login attempt: ${username}`);

      const result = await authService.adminLogin(
        username,
        password,
        req.ip,
        req.headers["user-agent"],
      );

      if (result.otp_required) {
        return success(res, result, "OTP sent to your email");
      }

      console.log(`✅ Admin login success: ${result.admin.email}`);
      return success(res, result, "Admin login successful");
    } catch (error) {
      console.error(`❌ Admin login failed: ${error.message}`);
      next(error);
    }
  }

  /**
   * Admin login OTP verify
   * POST /api/v1/admin/login-verify-otp
   */
  async adminVerifyLoginOtp(req, res, next) {
    try {
      const { email, username, otp } = req.body;
      const identifier = email || username;
      if (!identifier || !otp) {
        throw new BadRequestError("Email and OTP are required", "OTP_REQUIRED");
      }

      const result = await authService.adminVerifyLoginOtp(identifier, otp);
      console.log(`✅ Admin OTP login success: ${result.admin.email}`);
      return success(res, result, "Admin login successful");
    } catch (error) {
      console.error(`❌ Admin OTP verify failed: ${error.message}`);
      next(error);
    }
  }
}

module.exports = new AuthController();
