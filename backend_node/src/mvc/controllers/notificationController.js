/**
 * In-app Notification Controller
 */

const notificationService = require('../services/notificationService');
const { success } = require('../utils/responses');

class NotificationController {
  async list(req, res, next) {
    try {
      const data = await notificationService.listNotifications(req.user.id, req.query);
      return success(res, data, 'Notifications fetched');
    } catch (error) {
      next(error);
    }
  }

  async unreadCount(req, res, next) {
    try {
      const data = await notificationService.getUnreadCount(req.user.id);
      return success(res, data, 'Unread count fetched');
    } catch (error) {
      next(error);
    }
  }

  async markRead(req, res, next) {
    try {
      const data = await notificationService.markRead(req.user.id, req.params.id);
      return success(res, data, 'Notification marked as read');
    } catch (error) {
      next(error);
    }
  }

  async markAllRead(req, res, next) {
    try {
      const data = await notificationService.markAllRead(req.user.id);
      return success(res, data, 'All notifications marked as read');
    } catch (error) {
      next(error);
    }
  }

  async deleteOne(req, res, next) {
    try {
      const data = await notificationService.deleteOne(req.user.id, req.params.id);
      return success(res, data, 'Notification deleted');
    } catch (error) {
      next(error);
    }
  }

  async deleteAll(req, res, next) {
    try {
      const data = await notificationService.deleteAll(req.user.id);
      return success(res, data, 'All notifications deleted');
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new NotificationController();
