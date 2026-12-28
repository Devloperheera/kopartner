'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    try {
      await queryInterface.addColumn('refresh_tokens', 'has_fcm_token', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      });
    } catch (e) {
      if (!String(e.message).includes('Duplicate')) throw e;
    }
  },

  async down(queryInterface) {
    try {
      await queryInterface.removeColumn('refresh_tokens', 'has_fcm_token');
    } catch (_) {}
  },
};
