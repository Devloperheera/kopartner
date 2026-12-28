'use strict';

/** Emoji reactions on chat messages */
module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    if (tables.includes('booking_chat_reactions')) return;

    await queryInterface.createTable('booking_chat_reactions', {
      id: {
        type: Sequelize.STRING(36),
        primaryKey: true,
        allowNull: false,
      },
      message_id: {
        type: Sequelize.STRING(36),
        allowNull: false,
      },
      user_id: {
        type: Sequelize.STRING(36),
        allowNull: false,
      },
      emoji: {
        type: Sequelize.STRING(32),
        allowNull: false,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    try {
      await queryInterface.addIndex('booking_chat_reactions', ['message_id', 'user_id'], {
        name: 'idx_chat_reaction_msg_user',
        unique: true,
      });
    } catch (e) {
      if (!String(e.message).includes('Duplicate')) throw e;
    }
  },

  async down(queryInterface) {
    try {
      await queryInterface.dropTable('booking_chat_reactions');
    } catch (_) {}
  },
};
