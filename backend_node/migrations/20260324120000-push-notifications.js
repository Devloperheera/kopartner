'use strict';

/**
 * Sequelize migration: Push notification tables + widen users.fcm_token
 */

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.changeColumn('users', 'fcm_token', {
      type: Sequelize.STRING(512),
      allowNull: true,
      defaultValue: null,
    });

    await queryInterface.createTable('push_notification_groups', {
      id: { type: Sequelize.STRING(36), primaryKey: true },
      name: { type: Sequelize.STRING(150), allowNull: false },
      description: { type: Sequelize.TEXT, allowNull: true },
      filters: { type: Sequelize.JSON, allowNull: true },
      created_by: { type: Sequelize.STRING(36), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });

    await queryInterface.createTable('push_notification_group_members', {
      id: { type: Sequelize.STRING(36), primaryKey: true },
      group_id: {
        type: Sequelize.STRING(36),
        allowNull: false,
        references: { model: 'push_notification_groups', key: 'id' },
        onDelete: 'CASCADE',
      },
      user_id: {
        type: Sequelize.STRING(36),
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('push_notification_group_members', ['group_id', 'user_id'], {
      unique: true,
      name: 'uq_push_group_user',
    });

    await queryInterface.createTable('push_notifications', {
      id: { type: Sequelize.STRING(36), primaryKey: true },
      title: { type: Sequelize.STRING(200), allowNull: false },
      body: { type: Sequelize.TEXT, allowNull: false },
      image_url: { type: Sequelize.STRING(1000), allowNull: true },
      deep_link: { type: Sequelize.STRING(500), allowNull: true },
      data_payload: { type: Sequelize.JSON, allowNull: true },
      target_type: {
        type: Sequelize.ENUM('all', 'filtered', 'group', 'users'),
        allowNull: false,
        defaultValue: 'filtered',
      },
      filters: { type: Sequelize.JSON, allowNull: true },
      group_id: {
        type: Sequelize.STRING(36),
        allowNull: true,
        references: { model: 'push_notification_groups', key: 'id' },
        onDelete: 'SET NULL',
      },
      user_ids: { type: Sequelize.JSON, allowNull: true },
      status: {
        type: Sequelize.ENUM('draft', 'scheduled', 'sending', 'sent', 'partial', 'failed', 'cancelled'),
        allowNull: false,
        defaultValue: 'draft',
      },
      scheduled_at: { type: Sequelize.DATE, allowNull: true },
      sent_at: { type: Sequelize.DATE, allowNull: true },
      total_targets: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      success_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      failure_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      skip_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      created_by: { type: Sequelize.STRING(36), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });

    await queryInterface.createTable('push_notification_history', {
      id: { type: Sequelize.STRING(36), primaryKey: true },
      push_notification_id: {
        type: Sequelize.STRING(36),
        allowNull: false,
        references: { model: 'push_notifications', key: 'id' },
        onDelete: 'CASCADE',
      },
      user_id: {
        type: Sequelize.STRING(36),
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      fcm_token: { type: Sequelize.STRING(512), allowNull: true },
      status: {
        type: Sequelize.ENUM('pending', 'sent', 'failed', 'skipped'),
        allowNull: false,
        defaultValue: 'pending',
      },
      error_message: { type: Sequelize.TEXT, allowNull: true },
      fcm_message_id: { type: Sequelize.STRING(255), allowNull: true },
      country_code: { type: Sequelize.STRING(5), allowNull: true },
      country_name: { type: Sequelize.STRING(100), allowNull: true },
      device_type: { type: Sequelize.STRING(20), allowNull: true },
      sent_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('push_notification_history', ['push_notification_id'], { name: 'idx_pnh_push' });
    await queryInterface.addIndex('push_notification_history', ['user_id'], { name: 'idx_pnh_user' });
    await queryInterface.addIndex('push_notification_history', ['status'], { name: 'idx_pnh_status' });
    await queryInterface.addIndex('push_notification_history', ['country_code'], { name: 'idx_pnh_country' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('push_notification_history');
    await queryInterface.dropTable('push_notifications');
    await queryInterface.dropTable('push_notification_group_members');
    await queryInterface.dropTable('push_notification_groups');
    await queryInterface.changeColumn('users', 'fcm_token', {
      type: require('sequelize').STRING(255),
      allowNull: true,
      defaultValue: null,
    });
  },
};
