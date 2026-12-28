/**
 * User Controller - Profile management
 */

const userService = require('../services/userService');
const { success, created, error } = require('../utils/responses');
const { BadRequestError } = require('../errors');

class UserController {
  async getProfile(req, res, next) {
    try {
      const result = await userService.getProfile(req.user);
      
      // ✅ Payment status already included in result from userService
      return success(res, result);
    } catch (error) {
      next(error);
    }
  }

  async updateProfile(req, res, next) {
    try {
      const result = await userService.updateProfile(req.user, req.body);
      return success(res, result, 'Profile updated successfully');
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // ✅ NEW: Device Info APIs
  // ============================================

  /**
   * Update device info only
   * POST /api/v1/user/device-info
   */
  async updateDeviceInfo(req, res, next) {
    try {
      const result = await userService.updateDeviceInfo(req.user, req.body);
      return success(res, result, 'Device info updated successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update FCM token only
   * POST /api/v1/user/fcm-token
   */
  async updateFcmToken(req, res, next) {
    try {
      const { fcm_token } = req.body;
      if (!fcm_token) {
        throw new BadRequestError('FCM token is required', 'FCM_TOKEN_REQUIRED');
      }
      const result = await userService.updateFcmToken(req.user, fcm_token);
      return success(res, result, 'FCM token updated successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Clear FCM token (logout / uninstall)
   * DELETE /api/v1/user/fcm-token
   */
  async clearFcmToken(req, res, next) {
    try {
      const result = await userService.clearFcmToken(req.user);
      return success(res, result, 'FCM token cleared');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update country info only
   * POST /api/v1/user/country-info
   */
  async updateCountryInfo(req, res, next) {
    try {
      const result = await userService.updateCountryInfo(req.user, req.body);
      return success(res, result, 'Country info updated successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update battery info only
   * POST /api/v1/user/battery-info
   */
  async updateBatteryInfo(req, res, next) {
    try {
      const result = await userService.updateBatteryInfo(req.user, req.body);
      return success(res, result, 'Battery info updated successfully');
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // ✅ Existing APIs
  // ============================================

  async uploadPhoto(req, res, next) {
    try {
      if (!req.file) {
        throw new BadRequestError('File is required', 'FILE_REQUIRED');
      }
      
      const result = await userService.uploadPhoto(req.user, req.file);
      return success(res, result, 'Profile photo updated');
    } catch (error) {
      next(error);
    }
  }

  async deletePhoto(req, res, next) {
    try {
      await userService.deletePhoto(req.user);
      return success(res, null, 'Profile photo deleted');
    } catch (error) {
      next(error);
    }
  }

  async acceptTerms(req, res, next) {
    try {
      const result = await userService.acceptTerms(req.user);
      return success(res, result, 'Terms accepted successfully');
    } catch (error) {
      next(error);
    }
  }

  async changePhone(req, res, next) {
    try {
      const result = await userService.changePhone(req.user, req.body);
      return success(res, result, 'OTP sent to new phone number');
    } catch (error) {
      next(error);
    }
  }

  async verifyChangePhone(req, res, next) {
    try {
      const result = await userService.verifyChangePhone(req.user, req.body);
      return success(res, result, 'Phone number updated successfully');
    } catch (error) {
      next(error);
    }
  }

  async changeEmail(req, res, next) {
    try {
      const result = await userService.changeEmail(req.user, req.body);
      return success(res, result, 'OTP sent to new email address');
    } catch (error) {
      next(error);
    }
  }

  async verifyChangeEmail(req, res, next) {
    try {
      const result = await userService.verifyChangeEmail(req.user, req.body);
      return success(res, result, 'Email address updated successfully');
    } catch (error) {
      next(error);
    }
  }

  async upgradeToKoPartner(req, res, next) {
    try {
      const result = await userService.upgradeToKoPartner(req.user, req.body);
      return success(
        res,
        result,
        'Services save ho gayi. Membership payment ke baad aapka role KoPartner ban jayega.'
      );
    } catch (error) {
      next(error);
    }
  }

  async getDocuments(req, res, next) {
    try {
      const result = await userService.getDocuments(req.user);
      return success(res, result);
    } catch (error) {
      next(error);
    }
  }

  // ✅ FIXED: Document upload with file check
  async uploadDocument(req, res, next) {
    try {
      // ✅ Check if file exists
      if (!req.file) {
        throw new BadRequestError('File is required', 'FILE_REQUIRED');
      }
      
      const result = await userService.uploadDocument(req.user, req.body, req.file);
      return created(res, result, 'Document uploaded');
    } catch (error) {
      next(error);
    }
  }

  async getDocument(req, res, next) {
    try {
      const result = await userService.getDocument(req.user, req.params.document_id);
      return success(res, result);
    } catch (error) {
      next(error);
    }
  }

  // ✅ FIXED: Document update with file check
  async updateDocument(req, res, next) {
    try {
      // ✅ Check if file is provided for update
      const result = await userService.updateDocument(
        req.user, 
        req.params.document_id, 
        req.body, 
        req.file || null
      );
      return success(res, result, 'Document updated');
    } catch (error) {
      next(error);
    }
  }

  async deleteDocument(req, res, next) {
    try {
      await userService.deleteDocument(req.user, req.params.document_id);
      return success(res, null, 'Document deleted');
    } catch (error) {
      next(error);
    }
  }

  async getPublicProfile(req, res, next) {
    try {
      const result = await userService.getPublicProfile(req.params.user_id);
      return success(res, result);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new UserController();