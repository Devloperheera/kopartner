'use strict';

module.exports = {
  async up(queryInterface) {
    try {
      await queryInterface.addIndex('users', ['is_deleted', 'last_login'], {
        name: 'idx_users_deleted_last_login',
      });
    } catch (e) {
      if (!String(e.message).includes('Duplicate')) throw e;
    }
  },

  async down(queryInterface) {
    try {
      await queryInterface.removeIndex('users', 'idx_users_deleted_last_login');
    } catch (_) {}
  },
};
