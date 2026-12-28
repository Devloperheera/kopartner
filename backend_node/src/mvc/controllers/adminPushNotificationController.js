/**
 * Admin Push Notification Controller
 */

const adminPushNotificationService = require('../services/adminPushNotificationService');
const { success } = require('../utils/responses');

console.log('🟣 [CONTROLLER] Loading adminPushNotificationController...');

class AdminPushNotificationController {
  
  // ----- Meta / audience -----
  async getStats(req, res, next) {
    console.log('🔵 [getStats] STARTED at:', new Date().toISOString());
    console.log('🔵 [getStats] Admin:', req.admin?.id || req.admin?.sub || 'NO ADMIN');
    console.log('🔵 [getStats] Headers:', req.headers.authorization ? 'Has Token' : 'No Token');
    
    try {
      console.log('🟡 [getStats] Calling service.getStats...');
      const data = await adminPushNotificationService.getStats();
      console.log('🟢 [getStats] Service returned successfully');
      console.log('🟢 [getStats] Data:', JSON.stringify(data).substring(0, 300));
      console.log('🟢 [getStats] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Push notification stats fetched');
    } catch (error) {
      console.error('🔴 [getStats] ERROR:', error.message);
      console.error('🔴 [getStats] Stack:', error.stack);
      next(error);
    }
  }

  async getFilterOptions(req, res, next) {
    console.log('🔵 [getFilterOptions] STARTED at:', new Date().toISOString());
    console.log('🔵 [getFilterOptions] Admin:', req.admin?.id || req.admin?.sub || 'NO ADMIN');
    
    try {
      console.log('🟡 [getFilterOptions] Calling service.getFilterOptions...');
      const data = await adminPushNotificationService.getFilterOptions();
      console.log('🟢 [getFilterOptions] Service returned successfully');
      console.log('🟢 [getFilterOptions] Data:', JSON.stringify(data).substring(0, 300));
      console.log('🟢 [getFilterOptions] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Filter options fetched');
    } catch (error) {
      console.error('🔴 [getFilterOptions] ERROR:', error.message);
      console.error('🔴 [getFilterOptions] Stack:', error.stack);
      next(error);
    }
  }

  async listAudienceUsers(req, res, next) {
    console.log('🔵 [listAudienceUsers] STARTED at:', new Date().toISOString());
    console.log('🔵 [listAudienceUsers] Query:', req.query);
    
    try {
      console.log('🟡 [listAudienceUsers] Calling service.listAudienceUsers...');
      const data = await adminPushNotificationService.listAudienceUsers(req.query);
      console.log('🟢 [listAudienceUsers] Service returned, users:', data.users?.length || 0);
      console.log('🟢 [listAudienceUsers] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Audience users fetched');
    } catch (error) {
      console.error('🔴 [listAudienceUsers] ERROR:', error.message);
      console.error('🔴 [listAudienceUsers] Stack:', error.stack);
      next(error);
    }
  }

  async previewAudience(req, res, next) {
    console.log('🔵 [previewAudience] STARTED at:', new Date().toISOString());
    console.log('🔵 [previewAudience] Body:', req.body);
    
    try {
      console.log('🟡 [previewAudience] Calling service.previewAudience...');
      const data = await adminPushNotificationService.previewAudience(req.body);
      console.log('🟢 [previewAudience] Service returned');
      console.log('🟢 [previewAudience] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Audience preview ready');
    } catch (error) {
      console.error('🔴 [previewAudience] ERROR:', error.message);
      console.error('🔴 [previewAudience] Stack:', error.stack);
      next(error);
    }
  }

  async countAudience(req, res, next) {
    try {
      const body = req.method === 'GET' ? req.query : req.body;
      const data = await adminPushNotificationService.countAudience(body);
      return success(res, data, 'Audience count fetched');
    } catch (error) {
      next(error);
    }
  }

  async previewGroupAudience(req, res, next) {
    try {
      const data = await adminPushNotificationService.previewGroupAudience(
        req.params.id,
        req.body?.filters || {}
      );
      return success(res, data, 'Group audience preview ready');
    } catch (error) {
      next(error);
    }
  }

  // ----- Groups -----
  async listGroups(req, res, next) {
    console.log('🔵 [listGroups] STARTED at:', new Date().toISOString());
    
    try {
      console.log('🟡 [listGroups] Calling service.listGroups...');
      const data = await adminPushNotificationService.listGroups();
      console.log('🟢 [listGroups] Service returned, groups:', data?.length || 0);
      console.log('🟢 [listGroups] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Groups fetched');
    } catch (error) {
      console.error('🔴 [listGroups] ERROR:', error.message);
      console.error('🔴 [listGroups] Stack:', error.stack);
      next(error);
    }
  }

  async getGroup(req, res, next) {
    console.log('🔵 [getGroup] STARTED at:', new Date().toISOString());
    console.log('🔵 [getGroup] ID:', req.params.id);
    
    try {
      console.log('🟡 [getGroup] Calling service.getGroup...');
      const data = await adminPushNotificationService.getGroup(req.params.id);
      console.log('🟢 [getGroup] Service returned');
      console.log('🟢 [getGroup] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Group fetched');
    } catch (error) {
      console.error('🔴 [getGroup] ERROR:', error.message);
      console.error('🔴 [getGroup] Stack:', error.stack);
      next(error);
    }
  }

  async createGroup(req, res, next) {
    console.log('🔵 [createGroup] STARTED at:', new Date().toISOString());
    console.log('🔵 [createGroup] Body:', req.body);
    
    try {
      const adminId = req.admin?.id || req.admin?.sub || null;
      console.log('🟡 [createGroup] Admin ID:', adminId);
      console.log('🟡 [createGroup] Calling service.createGroup...');
      const data = await adminPushNotificationService.createGroup(req.body, adminId);
      console.log('🟢 [createGroup] Service returned');
      console.log('🟢 [createGroup] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Group created');
    } catch (error) {
      console.error('🔴 [createGroup] ERROR:', error.message);
      console.error('🔴 [createGroup] Stack:', error.stack);
      next(error);
    }
  }

  async updateGroup(req, res, next) {
    console.log('🔵 [updateGroup] STARTED at:', new Date().toISOString());
    console.log('🔵 [updateGroup] ID:', req.params.id);
    console.log('🔵 [updateGroup] Body:', req.body);
    
    try {
      console.log('🟡 [updateGroup] Calling service.updateGroup...');
      const data = await adminPushNotificationService.updateGroup(req.params.id, req.body);
      console.log('🟢 [updateGroup] Service returned');
      console.log('🟢 [updateGroup] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Group updated');
    } catch (error) {
      console.error('🔴 [updateGroup] ERROR:', error.message);
      console.error('🔴 [updateGroup] Stack:', error.stack);
      next(error);
    }
  }

  async deleteGroup(req, res, next) {
    console.log('🔵 [deleteGroup] STARTED at:', new Date().toISOString());
    console.log('🔵 [deleteGroup] ID:', req.params.id);
    
    try {
      console.log('🟡 [deleteGroup] Calling service.deleteGroup...');
      const data = await adminPushNotificationService.deleteGroup(req.params.id);
      console.log('🟢 [deleteGroup] Service returned');
      console.log('🟢 [deleteGroup] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Group deleted');
    } catch (error) {
      console.error('🔴 [deleteGroup] ERROR:', error.message);
      console.error('🔴 [deleteGroup] Stack:', error.stack);
      next(error);
    }
  }

  async addGroupMembers(req, res, next) {
    console.log('🔵 [addGroupMembers] STARTED at:', new Date().toISOString());
    console.log('🔵 [addGroupMembers] Group ID:', req.params.id);
    console.log('🔵 [addGroupMembers] User IDs:', req.body.user_ids || req.body.members);
    
    try {
      console.log('🟡 [addGroupMembers] Calling service.addGroupMembers...');
      const data = await adminPushNotificationService.addGroupMembers(
        req.params.id,
        req.body.user_ids || req.body.members
      );
      console.log('🟢 [addGroupMembers] Service returned');
      console.log('🟢 [addGroupMembers] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Members added');
    } catch (error) {
      console.error('🔴 [addGroupMembers] ERROR:', error.message);
      console.error('🔴 [addGroupMembers] Stack:', error.stack);
      next(error);
    }
  }

  async removeGroupMember(req, res, next) {
    console.log('🔵 [removeGroupMember] STARTED at:', new Date().toISOString());
    console.log('🔵 [removeGroupMember] Group ID:', req.params.id);
    console.log('🔵 [removeGroupMember] User ID:', req.params.user_id);
    
    try {
      console.log('🟡 [removeGroupMember] Calling service.removeGroupMember...');
      const data = await adminPushNotificationService.removeGroupMember(
        req.params.id,
        req.params.user_id
      );
      console.log('🟢 [removeGroupMember] Service returned');
      console.log('🟢 [removeGroupMember] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Member removed');
    } catch (error) {
      console.error('🔴 [removeGroupMember] ERROR:', error.message);
      console.error('🔴 [removeGroupMember] Stack:', error.stack);
      next(error);
    }
  }

  // ----- Campaigns -----
  async listCampaigns(req, res, next) {
    console.log('🔵 [listCampaigns] STARTED at:', new Date().toISOString());
    console.log('🔵 [listCampaigns] Query:', req.query);
    
    try {
      console.log('🟡 [listCampaigns] Calling service.listCampaigns...');
      const data = await adminPushNotificationService.listCampaigns(req.query);
      console.log('🟢 [listCampaigns] Service returned, campaigns:', data?.campaigns?.length || 0);
      console.log('🟢 [listCampaigns] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Campaigns fetched');
    } catch (error) {
      console.error('🔴 [listCampaigns] ERROR:', error.message);
      console.error('🔴 [listCampaigns] Stack:', error.stack);
      next(error);
    }
  }

  async getCampaign(req, res, next) {
    console.log('🔵 [getCampaign] STARTED at:', new Date().toISOString());
    console.log('🔵 [getCampaign] ID:', req.params.id);
    
    try {
      console.log('🟡 [getCampaign] Calling service.getCampaign...');
      const data = await adminPushNotificationService.getCampaign(req.params.id);
      console.log('🟢 [getCampaign] Service returned');
      console.log('🟢 [getCampaign] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Campaign fetched');
    } catch (error) {
      console.error('🔴 [getCampaign] ERROR:', error.message);
      console.error('🔴 [getCampaign] Stack:', error.stack);
      next(error);
    }
  }

  async createCampaign(req, res, next) {
    console.log('🔵 [createCampaign] STARTED at:', new Date().toISOString());
    console.log('🔵 [createCampaign] Body:', req.body);
    
    try {
      const adminId = req.admin?.id || req.admin?.sub || null;
      console.log('🟡 [createCampaign] Admin ID:', adminId);
      console.log('🟡 [createCampaign] Calling service.createCampaign...');
      const data = await adminPushNotificationService.createCampaign(req.body, adminId);
      console.log('🟢 [createCampaign] Service returned');
      console.log('🟢 [createCampaign] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Campaign created');
    } catch (error) {
      console.error('🔴 [createCampaign] ERROR:', error.message);
      console.error('🔴 [createCampaign] Stack:', error.stack);
      next(error);
    }
  }

  async updateCampaign(req, res, next) {
    console.log('🔵 [updateCampaign] STARTED at:', new Date().toISOString());
    console.log('🔵 [updateCampaign] ID:', req.params.id);
    console.log('🔵 [updateCampaign] Body:', req.body);
    
    try {
      console.log('🟡 [updateCampaign] Calling service.updateCampaign...');
      const data = await adminPushNotificationService.updateCampaign(req.params.id, req.body);
      console.log('🟢 [updateCampaign] Service returned');
      console.log('🟢 [updateCampaign] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Campaign updated');
    } catch (error) {
      console.error('🔴 [updateCampaign] ERROR:', error.message);
      console.error('🔴 [updateCampaign] Stack:', error.stack);
      next(error);
    }
  }

  async deleteCampaign(req, res, next) {
    console.log('🔵 [deleteCampaign] STARTED at:', new Date().toISOString());
    console.log('🔵 [deleteCampaign] ID:', req.params.id);
    
    try {
      console.log('🟡 [deleteCampaign] Calling service.deleteCampaign...');
      const data = await adminPushNotificationService.deleteCampaign(req.params.id);
      console.log('🟢 [deleteCampaign] Service returned');
      console.log('🟢 [deleteCampaign] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Campaign deleted');
    } catch (error) {
      console.error('🔴 [deleteCampaign] ERROR:', error.message);
      console.error('🔴 [deleteCampaign] Stack:', error.stack);
      next(error);
    }
  }

  async sendCampaign(req, res, next) {
    console.log('🔵 [sendCampaign] STARTED at:', new Date().toISOString());
    console.log('🔵 [sendCampaign] ID:', req.params.id);
    
    try {
      console.log('🟡 [sendCampaign] Calling service.sendCampaign...');
      const data = await adminPushNotificationService.sendCampaign(req.params.id);
      console.log('🟢 [sendCampaign] Service returned');
      console.log('🟢 [sendCampaign] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Campaign sent');
    } catch (error) {
      console.error('🔴 [sendCampaign] ERROR:', error.message);
      console.error('🔴 [sendCampaign] Stack:', error.stack);
      next(error);
    }
  }

  async getCampaignHistory(req, res, next) {
    console.log('🔵 [getCampaignHistory] STARTED at:', new Date().toISOString());
    console.log('🔵 [getCampaignHistory] ID:', req.params.id);
    console.log('🔵 [getCampaignHistory] Query:', req.query);
    
    try {
      console.log('🟡 [getCampaignHistory] Calling service.getCampaignHistory...');
      const data = await adminPushNotificationService.getCampaignHistory(
        req.params.id,
        req.query
      );
      console.log('🟢 [getCampaignHistory] Service returned');
      console.log('🟢 [getCampaignHistory] COMPLETED at:', new Date().toISOString());
      return success(res, data, 'Delivery history fetched');
    } catch (error) {
      console.error('🔴 [getCampaignHistory] ERROR:', error.message);
      console.error('🔴 [getCampaignHistory] Stack:', error.stack);
      next(error);
    }
  }
}

console.log('🟣 [CONTROLLER] adminPushNotificationController loaded successfully');
module.exports = new AdminPushNotificationController();