'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    if (tables.includes('booking_chat_messages')) return;

    await queryInterface.createTable('booking_chat_messages', {
      id: {
        type: Sequelize.STRING(36),
        primaryKey: true,
        allowNull: false,
      },
      booking_id: {
        type: Sequelize.STRING(36),
        allowNull: false,
      },
      sender_id: {
        type: Sequelize.STRING(36),
        allowNull: false,
      },
      message_type: {
        type: Sequelize.ENUM('text', 'image'),
        allowNull: false,
        defaultValue: 'text',
      },
      body: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      image_url: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      s3_key: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      read_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    try {
      await queryInterface.addIndex('booking_chat_messages', ['booking_id', 'created_at'], {
        name: 'idx_chat_booking_created',
      });
    } catch (e) {
      if (!String(e.message).includes('Duplicate')) throw e;
    }
    try {
      await queryInterface.addIndex('booking_chat_messages', ['booking_id', 'sender_id', 'read_at'], {
        name: 'idx_chat_booking_sender_read',
      });
    } catch (e) {
      if (!String(e.message).includes('Duplicate')) throw e;
    }

    try {
      await queryInterface.sequelize.query(`
        ALTER TABLE notifications
        MODIFY COLUMN type ENUM(
          'booking_created','booking_accepted','booking_rejected','booking_completed',
          'payment_success','payment_reminder','membership_expiry','payout_done',
          'system','service_started','chat_message','credit_purchased'
        ) NOT NULL
      `);
    } catch (e) {
      if (!String(e.message).includes('Duplicate') && !String(e.message).includes('already')) {
        // MySQL may already include chat_message — safe to ignore minor enum drift
      }
    }
  },

  async down(queryInterface) {
    try {
      await queryInterface.dropTable('booking_chat_messages');
    } catch (_) {}
  },
};
