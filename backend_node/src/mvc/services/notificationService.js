/**
 * In-app Notification Service (bell / inbox)
 * Table: notifications — separate from FCM push campaigns
 */

const { Notification } = require('../../models');
const { NotFoundError } = require('../errors');
const { getPagination } = require('../utils/helpers');

class NotificationService {
  async listNotifications(userId, query = {}) {
    const { page, pageSize, offset, limit } = getPagination(query, 20);
    const where = { user_id: userId };

    if (query.is_read === 'true' || query.is_read === true) where.is_read = true;
    if (query.is_read === 'false' || query.is_read === false) where.is_read = false;

    const [notifications, total, unread_count] = await Promise.all([
      Notification.findAll({
        where,
        order: [['created_at', 'DESC']],
        offset,
        limit,
      }),
      Notification.count({ where }),
      Notification.count({ where: { user_id: userId, is_read: false } }),
    ]);

    return {
      notifications,
      unread_count,
      total,
      page,
      page_size: pageSize,
    };
  }

  async getUnreadCount(userId) {
    const unread_count = await Notification.count({
      where: { user_id: userId, is_read: false },
    });
    return { unread_count };
  }

  async markRead(userId, notificationId) {
    const notif = await Notification.findByPk(notificationId);
    if (!notif || notif.user_id !== userId) {
      throw new NotFoundError('Notification not found', 'NOTIFICATION_NOT_FOUND');
    }
    await notif.update({ is_read: true });
    return { id: notif.id, is_read: true };
  }

  async markAllRead(userId) {
    const [count] = await Notification.update(
      { is_read: true },
      { where: { user_id: userId, is_read: false } }
    );
    return { count };
  }

  async deleteOne(userId, notificationId) {
    const notif = await Notification.findByPk(notificationId);
    if (!notif || notif.user_id !== userId) {
      throw new NotFoundError('Notification not found', 'NOTIFICATION_NOT_FOUND');
    }
    await notif.destroy();
    return { deleted: true, id: notificationId };
  }

  async deleteAll(userId) {
    const count = await Notification.destroy({ where: { user_id: userId } });
    return { deleted: true, count };
  }
}

module.exports = new NotificationService();
